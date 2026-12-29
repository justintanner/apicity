//! The endpoint form: `apicity <provider> <dotPath> [flags]`.
//!
//! Port of `runEndpoint` in `main.ts`. Every step is inside one attempt:
//! catalog, shape, flags, body, files, credentials, pay gate, call, persist,
//! write. Whatever goes wrong leaves through one classified error and the
//! same writer, so a caller reads one envelope and one exit status.

use apicity_core::paygate::{canonical_hash, ReplayStore};
use apicity_core::spec::CallShape;
use apicity_core::EndpointSpec;
use serde_json::{Map, Value};

use crate::args::{
    normalize_request, parse_endpoint_flags, parse_global_flags, require_request_fields,
    resolve_request_body, EndpointFlagValues, GlobalFlags, NormalizeRequestOptions,
};
use crate::catalog::{
    assert_delete_is_named, find_entries, provider_endpoints, provider_of, select_entry,
};
use crate::clock::now_ms;
use crate::credentials::{
    describe_env_vars, is_provider_configured_in, read_credential_sources, resolve_credentials,
    CredentialFlags,
};
use crate::discovery::{run_commands, run_describe, DiscoveryOptions};
use crate::envelope::{
    failure, resolve_output_directory, success, OutputRule, SuccessExtras, Writer,
};
use crate::errors::{classify_paygate, ClassifyContext, CliError, CliErrorCode, CliResult};
use crate::file_input::{resolve_file_inputs, FileInputs, FileOptions};
use crate::har::capture::{CallCapture, CapturedCall};
use crate::har::{capture_directory, capture_mode, CaptureMode};
use crate::invoke::{
    call_endpoint, is_carried, merge_request_fields, runtime_input, CallResult, Invocation,
};
use crate::json_text::compact;
use crate::jstext::{js_number_from_str, js_trim};
use crate::not_ported::endpoint_not_carried;
use crate::paygate::{gate_request, pass_gate, GatedCall};
use crate::paygate_ledger::{read_otp_expiry_seconds, PaygateLedgerOptions, PaygateLedgerStore};
use crate::persist::{persist_result, PersistOptions};
use crate::providers::{instantiate_provider, provider_info, InstantiateError, ProviderOverrides};
use crate::session::Session;
use crate::verbose::VerboseLog;
use apicity_node::fs as node_fs;
use apicity_paygate::{grant_directory, ledger_directory};

/// What an attempt has learned by the time it fails or succeeds: the output
/// rule in force, and what the envelope carries beside the result.
struct RunState {
    rule: OutputRule,
    verbose: bool,
    /// The `--verbose` line describing uploaded files, shown on a failure
    /// at a terminal even without `--verbose`.
    upload_summary: Option<String>,
    meta: Map<String, Value>,
    context: ClassifyContext,
    /// Set by `--capture-har`: the recording of this call.
    capture: Option<CallCapture>,
    /// Where that recording was saved.
    har: Option<String>,
}

/// Refuse endpoints the CLI cannot invoke: a WebSocket row documents a
/// session the CLI never opens, and a file nested anywhere but in a list of
/// `{path, data}` entries has no flag grammar.
fn assert_callable_entry(entry: &EndpointSpec, shape: Option<&CallShape>) -> CliResult<()> {
    if entry.method == "WS" {
        return Err(CliError::usage(format!(
            "{} {} is a WebSocket endpoint; the CLI does not open sessions",
            entry.provider, entry.dot_path
        ))
        .with_hint(format!(
            "run: apicity describe {} {} for the message schema, then open the session from code",
            entry.provider, entry.dot_path
        )));
    }
    let nested = shape
        .and_then(|shape| shape.arguments.as_ref())
        .is_some_and(|arguments| {
            arguments.iter().any(|argument| {
                argument
                    .files
                    .as_ref()
                    .is_some_and(|files| files.iter().any(|slot| slot != "[].data"))
            })
        });
    if nested {
        return Err(CliError::usage("unsupported nested file argument"));
    }
    Ok(())
}

/// What to say when a body reaches an endpoint that takes none: name the
/// rows one segment below it on the same method, which is where the
/// caller's field usually belongs.
fn no_body_hint(entry: &EndpointSpec) -> String {
    let prefix = format!("{}.", entry.dot_path);
    let related: Vec<String> = provider_endpoints(&entry.provider)
        .iter()
        .filter(|other| other.method == entry.method)
        .filter(|other| {
            other
                .dot_path
                .strip_prefix(&prefix)
                .is_some_and(|rest| !rest.contains('.'))
        })
        .take(3)
        .map(|other| {
            let mut words = vec![format!("apicity {} {}", other.provider, other.dot_path)];
            words.extend(
                other
                    .path_params
                    .iter()
                    .map(|name| format!("--{name} <value>")),
            );
            words.join(" ")
        })
        .collect();
    if related.is_empty() {
        "drop --data and --data-file".to_string()
    } else {
        format!(
            "drop --data and --data-file, or call: {}",
            related.join("; ")
        )
    }
}

/// The method `--help` describes when several share the dot path: the POST
/// row carries the request schema the caller came for.
fn preferred_help_method(entries: &[&EndpointSpec]) -> Option<String> {
    if entries.len() <= 1 {
        return None;
    }
    let post = entries.iter().find(|entry| entry.method == "POST");
    let non_ws = entries.iter().find(|entry| entry.method != "WS");
    post.or(non_ws)
        .or(entries.first())
        .map(|entry| entry.method.clone())
}

/// `--help` on the endpoint form is `apicity describe`. A dot path with
/// several methods is ambiguous for a call but not for a description: one
/// is described, and the others are named on stderr.
fn describe_for_help(
    writer: &mut Writer,
    session: &Session,
    flags: &GlobalFlags,
    provider: &str,
    dot_path: &str,
    entries: &[&EndpointSpec],
) -> CliResult<i32> {
    let method = flags
        .method
        .clone()
        .or_else(|| preferred_help_method(entries));
    if let (Some(method), true) = (&method, entries.len() > 1) {
        let wanted = method.to_uppercase();
        let others: Vec<&str> = entries
            .iter()
            .map(|entry| entry.method.as_str())
            .filter(|name| *name != wanted)
            .collect();
        writer.err(&format!(
            "[apicity] {provider} {dot_path} also answers {} \u{2014} pass --method to describe one of those",
            others.join(", ")
        ));
    }
    let options = DiscoveryOptions {
        json: flags.json,
        quiet: flags.quiet,
        flags: CredentialFlags::from_global(flags),
    };
    run_describe(
        writer,
        session,
        &options,
        provider,
        dot_path,
        method.as_deref(),
    )
}

/// Read the shared pay-gate secret, only to check approvals with. Naming a
/// secret file is arming the gate: an empty one is refused rather than read
/// as "no secret", which would let paid calls through.
fn read_paygate_secret(path: Option<&str>) -> CliResult<Option<String>> {
    let Some(path) = path.filter(|path| !path.is_empty()) else {
        return Ok(None);
    };
    let text = node_fs::read_text(path).map_err(|message| {
        CliError::usage(format!("--paygate-secret-file {path} could not be read"))
            .with_hint(message)
    })?;
    let secret = js_trim(&text);
    if secret.is_empty() {
        return Err(
            CliError::usage(format!("--paygate-secret-file {path} is empty"))
                .with_hint("write the shared pay-gate secret to that file"),
        );
    }
    Ok(Some(secret.to_string()))
}

/// What `--base-url` and `--timeout` carry into the call.
fn factory_overrides(flags: &GlobalFlags) -> CliResult<ProviderOverrides> {
    let timeout = match flags.timeout.as_deref() {
        None => None,
        Some(text) => {
            let timeout = js_number_from_str(text);
            if !timeout.is_finite() || timeout <= 0.0 {
                return Err(CliError::usage(format!("--timeout {text} is not a number"))
                    .with_hint("--timeout takes milliseconds, e.g. --timeout 30000"));
            }
            Some(timeout)
        }
    };
    Ok(ProviderOverrides {
        base_url: flags.base_url.clone(),
        timeout,
    })
}

fn missing_credential(provider: &str, tail: &str) -> CliError {
    CliError::new(
        CliErrorCode::Auth,
        format!("no credential configured for {provider}"),
    )
    .with_hint(format!("set {}{tail}", describe_env_vars(provider)))
}

/// The request one invocation settled on.
struct Bound {
    values: EndpointFlagValues,
    inputs: FileInputs,
    /// The path-free request: what is hashed, printed and recorded.
    request: Option<Value>,
}

/// Read the endpoint's flags, body and files into one request.
fn bind_request(
    entry: &EndpointSpec,
    shape: Option<&CallShape>,
    endpoint_argv: &[String],
    flags: &GlobalFlags,
    files: &FileOptions,
) -> CliResult<Bound> {
    let values = parse_endpoint_flags(endpoint_argv, shape)?;
    let body = resolve_request_body(flags)?;
    let takes_no_body = shape
        .is_some_and(|shape| shape.body.as_deref() == Some("none") && shape.arguments.is_none());
    let options = NormalizeRequestOptions {
        allow_file_references: true,
        no_body_hint: (takes_no_body && body.is_some()).then(|| no_body_hint(entry)),
        positional: Some(&values.positional),
    };
    let merged = merge_request_fields(body.clone(), &values.fields)?;
    let normalized = normalize_request(shape, merged, &options)?;
    require_request_fields(shape, normalized.as_ref())?;
    let inputs = resolve_file_inputs(shape, body.as_ref(), normalized, files)?;
    let request = inputs.request.clone().or_else(|| inputs.body.clone());
    Ok(Bound {
        values,
        inputs,
        request,
    })
}

/// Everything the call itself needs, gathered before it starts.
struct CallSetup<'a> {
    entry: &'static EndpointSpec,
    flags: &'a GlobalFlags,
    bound: &'a Bound,
    paygate_secret_file: Option<String>,
    verbose: Option<VerboseLog>,
    capture: Option<&'a CallCapture>,
}

/// Pass the pay gate and call the endpoint: the inner half of the attempt,
/// where every failure is one the gate or the provider raised.
fn invoke(
    setup: &CallSetup,
    writer: &mut Writer,
    session: &Session,
    context: &mut ClassifyContext,
) -> CliResult<CallResult> {
    let entry = setup.entry;
    let flags = setup.flags;
    let secret = read_paygate_secret(setup.paygate_secret_file.as_deref())?;
    let overrides = factory_overrides(flags)?;
    let info = provider_info(&entry.provider)
        .ok_or_else(|| missing_credential(&entry.provider, "; see apicity doctor"))?;
    let call_context = match instantiate_provider(info, &session.env, &overrides) {
        Ok(call_context) => call_context,
        Err(InstantiateError::MissingCredential) => {
            return Err(missing_credential(&entry.provider, "; see apicity doctor"));
        }
        Err(InstantiateError::Invalid(message)) => {
            return Err(CliError::new(CliErrorCode::Api, message));
        }
    };
    // Checked before the gate, so an approval is never spent on a call this
    // build cannot make.
    if !is_carried(entry) {
        return Err(endpoint_not_carried(entry));
    }
    let provider = provider_of(entry).ok_or_else(|| endpoint_not_carried(entry))?;

    let positional = &setup.bound.values.positional;
    let gated_request = gate_request(entry, positional, setup.bound.request.as_ref());
    let armed = secret.is_some() && entry.gated;
    let home = apicity_node::home_directory();
    let mut request_hash: Option<String> = None;
    let mut grant_dir: Option<String> = None;
    if armed {
        request_hash = Some(canonical_hash(&gated_request));
        grant_dir = Some(grant_directory(&session.env, &home));
        context.request_hash = request_hash.clone();
        context.gate = Some(entry.gate.clone());
        context.grant_dir = grant_dir.clone();
    }
    let started_ms = now_ms();
    let mut ledger = armed.then(|| {
        PaygateLedgerStore::new(PaygateLedgerOptions {
            ledger_dir: ledger_directory(&session.env, &home),
            provider: entry.provider.clone(),
            method: entry.method.clone(),
            dot_path: entry.dot_path.clone(),
            token_exp_seconds: read_otp_expiry_seconds(flags.otp.as_deref()),
            now_ms: started_ms,
        })
    });
    pass_gate(GatedCall {
        endpoint: entry,
        request: &gated_request,
        otp: flags.otp.as_deref(),
        secret: secret.as_deref(),
        grant_dir: grant_dir.as_deref(),
        request_hash: request_hash.as_deref(),
        cwd: &session.cwd,
        replay_store: ledger.as_mut().map(|store| store as &mut dyn ReplayStore),
        now_ms: started_ms,
    })
    .map_err(|refusal| classify_paygate(&refusal, context))?;

    let input = runtime_input(entry, positional, setup.bound.inputs.body.clone());
    call_endpoint(
        Invocation {
            provider,
            endpoint: entry,
            input,
            context: call_context,
            verbose: setup.verbose,
            capture: setup.capture,
        },
        writer,
    )
}

/// Look up where the call was recorded, unless that is known already, and
/// say so under `--verbose`.
fn note_recording(state: &mut RunState, writer: &mut Writer) {
    if state.har.is_none() {
        let capture = state.capture.as_ref();
        state.har = capture.and_then(|capture| capture.saved_file(writer));
    }
    if let (Some(file), true) = (&state.har, state.verbose) {
        writer.err(&format!("[apicity] HAR: {file}"));
    }
}

fn add_recording_to_meta(state: &mut RunState) {
    if let Some(file) = &state.har {
        state
            .meta
            .insert("har".to_string(), Value::String(file.clone()));
    }
}

/// One attempt at the endpoint form; an `Err` is reported by the caller.
fn attempt(
    provider: &str,
    argv: &[String],
    writer: &mut Writer,
    session: &mut Session,
    state: &mut RunState,
) -> CliResult<i32> {
    let parsed = parse_global_flags(argv)?;
    let flags = parsed.flags;
    state.rule = OutputRule::new(flags.json, flags.quiet, session.stdout_is_tty);
    state.verbose = flags.verbose;
    let credential_flags = CredentialFlags::from_global(&flags);

    // `apicity openai` is `apicity commands --provider openai`: the first
    // thing anyone types after learning a provider exists.
    let Some((dot_path, endpoint_argv)) = parsed.rest.split_first() else {
        let options = DiscoveryOptions {
            json: flags.json,
            quiet: flags.quiet,
            flags: credential_flags,
        };
        return run_commands(writer, session, &options, Some(provider));
    };
    if dot_path.starts_with('-') {
        return Err(CliError::usage(format!("unknown flag: {dot_path}"))
            .with_hint(format!("run: apicity commands --provider {provider}")));
    }
    state.context.dot_path = Some(dot_path.clone());

    let sources = read_credential_sources(session, &credential_flags);
    let entries = find_entries(provider, dot_path);
    if entries.is_empty() {
        return Err(
            CliError::not_found(format!("no endpoint at {provider} {dot_path}"))
                .with_hint(format!("run: apicity commands --provider {provider}")),
        );
    }
    if flags.help {
        return describe_for_help(writer, session, &flags, provider, dot_path, &entries);
    }

    let entry = select_entry(&entries, flags.method.as_deref())?;
    assert_delete_is_named(entry, flags.method.as_deref())?;
    state.context.provider = Some(entry.provider.clone());
    state.context.method = Some(entry.method.clone());
    let shape = entry.call_shape.as_ref();
    assert_callable_entry(entry, shape)?;
    let files = FileOptions {
        session,
        sources: &sources,
        paygate_secret_file: flags.paygate_secret_file.as_deref(),
    };
    let bound = bind_request(entry, shape, endpoint_argv, &flags, &files)?;
    if let Some(request) = &bound.inputs.request {
        state.meta.insert("request".to_string(), request.clone());
    }
    if let Some(descriptors) = &bound.inputs.descriptors {
        let summary = format!(
            "[apicity] upload {}",
            compact(&Value::Array(descriptors.clone()))
        );
        if state.verbose {
            writer.err(&summary);
        }
        state.upload_summary = Some(summary);
    }

    resolve_credentials(provider, &credential_flags, session)?;
    if !is_provider_configured_in(provider, &session.env) {
        return Err(missing_credential(
            provider,
            ", or pass --env-file / --op-vault; see apicity doctor",
        ));
    }

    // The scrubbing rules match upstream hosts. A custom base can place the
    // provider's credential anywhere in the URL.
    let hide_url =
        flags.base_url.is_some() && shape.is_some_and(|shape| !shape.injected.is_empty());
    let verbose = flags.verbose.then_some(VerboseLog { hide_url });

    let capture_mode = capture_mode(flags.capture_har.as_deref(), session)?;
    if capture_mode != CaptureMode::Off {
        let names = [provider, dot_path.as_str()].map(str::to_string);
        let line: Vec<String> = names.into_iter().chain(argv.iter().cloned()).collect();
        let directory = capture_directory(session);
        state.capture = Some(CallCapture::start(capture_mode, directory, &line));
    }

    let paygate_secret_file = flags.paygate_secret_file.clone().or_else(|| {
        session
            .env
            .get("APICITY_PAYGATE_SECRET_FILE")
            .map(str::to_string)
    });
    state.context.paygate_secret_file = paygate_secret_file.clone();

    let setup = CallSetup {
        entry,
        flags: &flags,
        bound: &bound,
        paygate_secret_file,
        verbose,
        capture: state.capture.as_ref(),
    };
    let result = invoke(&setup, writer, session, &mut state.context);
    if let Some(capture) = &state.capture {
        let call = CapturedCall {
            provider,
            endpoint: dot_path,
            method: &entry.method,
            input: bound.request.as_ref(),
        };
        capture.close(&call, result.as_ref().err(), writer);
    }
    let result = result?;
    note_recording(state, writer);
    let output_dir = resolve_output_directory(flags.output_dir.as_deref(), session);
    let persist = PersistOptions {
        output_dir: &output_dir,
        session,
        request: bound.request.as_ref(),
        verbose,
    };
    let data = persist_result(entry, result, &persist, writer)?;
    add_recording_to_meta(state);
    let extras = SuccessExtras {
        summary: None,
        meta: (!state.meta.is_empty()).then(|| state.meta.clone()),
    };
    Ok(success(writer, &state.rule, data.as_ref(), &extras))
}

/// Report a failed attempt: the upload summary for a person at a terminal,
/// then the error with whatever the attempt had put in `meta`.
fn report_failure(writer: &mut Writer, state: &mut RunState, error: CliError) -> i32 {
    note_recording(state, writer);
    add_recording_to_meta(state);
    if let (Some(summary), false, false) =
        (&state.upload_summary, state.rule.machine, state.verbose)
    {
        writer.err(summary);
    }
    if state.meta.is_empty() {
        return failure(writer, &state.rule, &error);
    }
    let mut meta = error.meta.clone().unwrap_or_default();
    for (key, value) in &state.meta {
        meta.insert(key.clone(), value.clone());
    }
    let with_meta = CliError {
        meta: Some(meta),
        ..error
    };
    failure(writer, &state.rule, &with_meta)
}

/// Run one endpoint invocation and answer its exit status.
pub fn run_endpoint(
    provider: &str,
    argv: &[String],
    writer: &mut Writer,
    session: &mut Session,
) -> i32 {
    let mut state = RunState {
        rule: OutputRule::new(false, false, session.stdout_is_tty),
        verbose: false,
        upload_summary: None,
        meta: Map::new(),
        context: ClassifyContext::default(),
        capture: None,
        har: None,
    };
    match attempt(provider, argv, writer, session, &mut state) {
        Ok(code) => code,
        Err(error) => report_failure(writer, &mut state, error),
    }
}
