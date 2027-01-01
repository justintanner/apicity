//! Reading the command line: the flags the CLI itself owns, and one
//! endpoint's own flags against its call shape.

use std::io::Read;

use apicity_core::spec::{CallShape, CallShapeArgument};
use indexmap::IndexMap;
use serde_json::{Map, Value};

use crate::errors::{CliError, CliResult};
use crate::json_text::compact;
use crate::jstext::js_trim;
use crate::v8_json;
use apicity_node::fs as node_fs;

/// Every flag the CLI itself owns, on any command.
///
/// Endpoint flags are not here: they are derived per row from its call shape
/// (`parse_endpoint_flags`), so a provider's own `--json` path parameter
/// would not collide with this table.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct GlobalFlags {
    pub json: bool,
    pub quiet: bool,
    pub verbose: bool,
    pub help: bool,
    pub version: bool,
    pub output_dir: Option<String>,
    pub env_file: Option<String>,
    pub op_vault: Option<String>,
    pub op_token: Option<String>,
    pub paygate_secret_file: Option<String>,
    pub base_url: Option<String>,
    pub timeout: Option<String>,
    pub method: Option<String>,
    pub otp: Option<String>,
    pub data: Option<String>,
    pub data_file: Option<String>,
    pub capture_har: Option<String>,
}

/// The global flags and everything the table did not claim, in order.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ParsedGlobalFlags {
    pub flags: GlobalFlags,
    pub rest: Vec<String>,
}

/// Names every JavaScript object answers to. The TypeScript parser looks its
/// flags up in plain objects, so a token spelled like one of these finds a
/// method instead of nothing and is swallowed without a word. Kept, because
/// the argument grammar is the contract.
const OBJECT_PROTOTYPE_KEYS: [&str; 12] = [
    "constructor",
    "__defineGetter__",
    "__defineSetter__",
    "hasOwnProperty",
    "__lookupGetter__",
    "__lookupSetter__",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toString",
    "valueOf",
    "__proto__",
    "toLocaleString",
];

fn set_boolean_flag(flags: &mut GlobalFlags, arg: &str) -> bool {
    match arg {
        "--json" => flags.json = true,
        "--quiet" => flags.quiet = true,
        "--verbose" => flags.verbose = true,
        "--help" | "-h" => flags.help = true,
        "--version" => flags.version = true,
        _ => return false,
    }
    true
}

fn value_flag_slot<'a>(flags: &'a mut GlobalFlags, name: &str) -> Option<&'a mut Option<String>> {
    match name {
        "--output-dir" => Some(&mut flags.output_dir),
        "--env-file" => Some(&mut flags.env_file),
        "--op-vault" => Some(&mut flags.op_vault),
        // Both spellings are accepted, on every command.
        "--op-token" | "--op-service-token" => Some(&mut flags.op_token),
        "--paygate-secret-file" => Some(&mut flags.paygate_secret_file),
        "--base-url" => Some(&mut flags.base_url),
        "--timeout" => Some(&mut flags.timeout),
        "--method" => Some(&mut flags.method),
        "--otp" => Some(&mut flags.otp),
        "--data" => Some(&mut flags.data),
        "--data-file" => Some(&mut flags.data_file),
        _ => None,
    }
}

fn split_at_equals(arg: &str) -> (&str, Option<&str>) {
    match arg.find('=') {
        Some(index) => (&arg[..index], Some(&arg[index + 1..])),
        None => (arg, None),
    }
}

/// `--capture-har`, `--capture-har=<mode>` or `--capture-har <mode>`: the
/// mode, and whether the next token was taken as it.
fn capture_har_mode(inline: Option<&str>, next: Option<&String>) -> CliResult<(String, bool)> {
    let (mode, took_next) = match inline {
        Some(mode) => (mode.to_string(), false),
        None => match next.map(String::as_str) {
            Some(mode @ ("all" | "failures")) => (mode.to_string(), true),
            _ => ("all".to_string(), false),
        },
    };
    if mode != "all" && mode != "failures" {
        return Err(CliError::usage("--capture-har takes all or failures"));
    }
    Ok((mode, took_next))
}

/// Pull the global flags out of an argv tail, wherever they appear.
///
/// Unknown `--x` tokens are left in `rest` rather than rejected here: on the
/// endpoint form they are the row's own parameters, and only the call shape
/// knows which of those exist.
pub fn parse_global_flags(argv: &[String]) -> CliResult<ParsedGlobalFlags> {
    let mut parsed = ParsedGlobalFlags::default();
    let mut index = 0;
    while index < argv.len() {
        let arg = argv[index].as_str();
        index += 1;
        if set_boolean_flag(&mut parsed.flags, arg) || OBJECT_PROTOTYPE_KEYS.contains(&arg) {
            continue;
        }
        let (name, inline) = split_at_equals(arg);
        if name == "--capture-har" {
            let (mode, took_next) = capture_har_mode(inline, argv.get(index))?;
            parsed.flags.capture_har = Some(mode);
            if took_next {
                index += 1;
            }
            continue;
        }
        if OBJECT_PROTOTYPE_KEYS.contains(&name) {
            continue;
        }
        let Some(slot) = value_flag_slot(&mut parsed.flags, name) else {
            parsed.rest.push(arg.to_string());
            continue;
        };
        if let Some(value) = inline {
            *slot = Some(value.to_string());
            continue;
        }
        match argv.get(index) {
            Some(next) if !next.starts_with("--") => {
                *slot = Some(next.clone());
                index += 1;
            }
            _ => {
                return Err(CliError::usage(format!("{name} needs a value"))
                    .with_hint(format!("pass {name} <value> or {name}=<value>")));
            }
        }
    }
    Ok(parsed)
}

/// What one endpoint's own flags said.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct EndpointFlagValues {
    /// Positional argument values, keyed by the endpoint's parameter name.
    pub positional: IndexMap<String, String>,
    /// Request-object values, keyed by the property that carries them.
    pub fields: IndexMap<String, String>,
}

/// What a flag name means on one endpoint.
#[derive(Debug, Clone, Copy)]
enum FlagBinding<'a> {
    /// A path parameter; `legacy` marks an old overload name that is still
    /// accepted but left out of usage hints.
    Positional {
        param: &'a str,
        legacy: bool,
    },
    Field {
        property: &'a str,
    },
    Argument {
        argument: &'a CallShapeArgument,
    },
    /// A placeholder the provider fills itself: not a flag at all.
    Substituted {
        placeholder: &'a str,
    },
}

type Bindings<'a> = IndexMap<String, FlagBinding<'a>>;

fn flag_bindings(shape: Option<&CallShape>) -> Bindings<'_> {
    let mut bindings: Bindings = IndexMap::new();
    let Some(shape) = shape else {
        return bindings;
    };
    for positional in &shape.positional {
        let binding = FlagBinding::Positional {
            param: &positional.param,
            legacy: false,
        };
        // The placeholder is the documented name; the parameter name is
        // accepted too, because the URL spells `{vector_store_id}` where the
        // endpoint declares `vectorStoreId`.
        bindings.insert(format!("--{}", positional.placeholder), binding);
        bindings.insert(format!("--{}", positional.param), binding);
        if let Some(alias) = positional
            .alias
            .as_deref()
            .filter(|alias| !alias.is_empty())
        {
            if alias != positional.placeholder && alias != positional.param {
                bindings.insert(
                    format!("--{alias}"),
                    FlagBinding::Positional {
                        param: &positional.param,
                        legacy: true,
                    },
                );
            }
        }
    }
    for field in &shape.fields {
        let binding = FlagBinding::Field {
            property: &field.property,
        };
        bindings.insert(format!("--{}", field.placeholder), binding);
        bindings.insert(format!("--{}", field.property), binding);
    }
    // A string argument is a flag like a request field: the value is the
    // string as typed. Every other argument type needs JSON, so it is
    // `--data` only.
    for argument in shape.arguments.as_deref().unwrap_or(&[]) {
        let binding = FlagBinding::Argument { argument };
        bindings.insert(format!("--{}", argument.param), binding);
        if let Some(alias) = argument.alias.as_deref().filter(|alias| !alias.is_empty()) {
            bindings.insert(format!("--{alias}"), binding);
        }
    }
    for placeholder in shape.injected.iter().chain(&shape.derived) {
        bindings.insert(
            format!("--{placeholder}"),
            FlagBinding::Substituted { placeholder },
        );
    }
    bindings
}

fn describe_argument_type(kind: &str) -> String {
    match kind {
        "string[]" => "a list of strings".to_string(),
        "json" => "a JSON value".to_string(),
        "file" => "a file".to_string(),
        other => format!("a {other}"),
    }
}

fn is_callable_binding(binding: &FlagBinding) -> bool {
    match binding {
        FlagBinding::Substituted { .. } => false,
        FlagBinding::Argument { argument } => argument.kind == "string",
        FlagBinding::Positional { legacy, .. } => !legacy,
        FlagBinding::Field { .. } => true,
    }
}

fn takes_no_body(shape: Option<&CallShape>) -> bool {
    shape.is_some_and(|shape| shape.body.as_deref() == Some("none"))
}

fn has_arguments(shape: Option<&CallShape>) -> bool {
    shape.is_some_and(|shape| shape.arguments.is_some())
}

/// The hint of `unknown flag`: which flags this endpoint does take.
fn known_flags_hint(bindings: &Bindings, shape: Option<&CallShape>) -> String {
    let callable: Vec<&str> = bindings
        .iter()
        .filter(|(_, binding)| is_callable_binding(binding))
        .map(|(flag, _)| flag.as_str())
        .collect();
    if callable.is_empty() {
        if takes_no_body(shape) && !has_arguments(shape) {
            return "this endpoint takes no parameter flags or request body".to_string();
        }
        return "this endpoint takes no parameter flags; pass the request with --data".to_string();
    }
    let listed = callable.join(", ");
    if takes_no_body(shape) {
        let data = shape
            .and_then(|shape| shape.arguments.as_ref())
            .map(|arguments| {
                arguments
                    .iter()
                    .map(|argument| argument.param.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            })
            .filter(|data| !data.is_empty());
        return match data {
            Some(data) => {
                format!("this endpoint takes {listed}. Accepted keys in --data are {data}")
            }
            None => format!("this endpoint takes {listed} and no request body"),
        };
    }
    format!("this endpoint takes: {listed}; pass any other request field in --data")
}

/// The usage error of a flag that names something the caller cannot set.
fn refuse_binding(name: &str, binding: &FlagBinding) -> Option<CliError> {
    match binding {
        FlagBinding::Argument { argument } if argument.kind != "string" => Some(
            CliError::usage(format!(
                "{name} is not a flag: {} is {}",
                argument.param,
                describe_argument_type(&argument.kind)
            ))
            .with_hint(format!("pass \"{}\" inside --data", argument.param)),
        ),
        FlagBinding::Substituted { placeholder } => Some(
            CliError::usage(format!(
                "{name} is not a flag: {{{placeholder}}} is supplied by the provider"
            ))
            .with_hint(format!(
                "drop {name} — the factory fills it from the credential"
            )),
        ),
        _ => None,
    }
}

/// Only the positional placeholders are settled here. A request field can
/// also arrive inside `--data`, so `require_request_fields` checks those
/// against the merged request object instead.
fn require_all(shape: Option<&CallShape>, values: &EndpointFlagValues) -> CliResult<()> {
    let Some(shape) = shape else {
        return Ok(());
    };
    for positional in &shape.positional {
        if positional.optional || values.positional.contains_key(&positional.param) {
            continue;
        }
        let flag = format!("--{}", positional.placeholder);
        return Err(
            CliError::usage(format!("missing required flag: {flag}")).with_hint(format!(
                "{flag} is required (path parameter {{{}}})",
                positional.placeholder
            )),
        );
    }
    Ok(())
}

/// Read one endpoint's own flags against its generated call shape.
///
/// The shape decides the whole grammar: a `positional` placeholder is a flag
/// passed as an argument, a `field` placeholder is a flag merged into the
/// request object, and an `injected` or `derived` placeholder is not a flag
/// at all — naming it is a usage error rather than a silently ignored token.
pub fn parse_endpoint_flags(
    argv: &[String],
    shape: Option<&CallShape>,
) -> CliResult<EndpointFlagValues> {
    let bindings = flag_bindings(shape);
    let mut values = EndpointFlagValues::default();
    let mut index = 0;
    while index < argv.len() {
        let arg = argv[index].as_str();
        index += 1;
        if !arg.starts_with("--") {
            return Err(CliError::usage(format!("unexpected argument: {arg}"))
                .with_hint("pass every value as --<parameter> <value>"));
        }
        let (name, inline) = split_at_equals(arg);
        let Some(binding) = bindings.get(name) else {
            return Err(CliError::usage(format!("unknown flag: {name}"))
                .with_hint(known_flags_hint(&bindings, shape)));
        };
        if let Some(error) = refuse_binding(name, binding) {
            return Err(error);
        }
        let value = match inline {
            Some(value) => value.to_string(),
            None => match argv.get(index) {
                Some(next) if !next.starts_with("--") => {
                    index += 1;
                    next.clone()
                }
                _ => {
                    return Err(CliError::usage(format!("{name} needs a value"))
                        .with_hint(format!("pass {name} <value> or {name}=<value>")));
                }
            },
        };
        match binding {
            FlagBinding::Positional { param, .. } => {
                values.positional.insert(param.to_string(), value);
            }
            FlagBinding::Field { property } => {
                values.fields.insert(property.to_string(), value);
            }
            // Keep the spelling until the flag has overridden the same key
            // in --data. Normalization can then detect conflicting aliases
            // across both.
            _ => {
                values.fields.insert(name[2..].to_string(), value);
            }
        }
    }
    require_all(shape, &values)?;
    Ok(values)
}

/// Every request-field placeholder has to be filled, but not necessarily by
/// a flag: `--bucket x` and `--data '{"bucket":"x"}'` are the same request,
/// so this runs on the merged object rather than on the parsed flags.
pub fn require_request_fields(shape: Option<&CallShape>, request: Option<&Value>) -> CliResult<()> {
    let Some(shape) = shape else {
        return Ok(());
    };
    let object = request.and_then(Value::as_object);
    for field in &shape.fields {
        if object.is_some_and(|object| object.contains_key(&field.property)) {
            continue;
        }
        let flag = format!("--{}", field.placeholder);
        return Err(
            CliError::usage(format!("missing required flag: {flag}")).with_hint(format!(
                "{flag} is required (request field {})",
                field.property
            )),
        );
    }
    Ok(())
}

fn matches_argument_type(kind: &str, value: &Value) -> bool {
    match kind {
        "string" => value.is_string(),
        "number" => value.is_number(),
        "boolean" => value.is_boolean(),
        // A file is a value only the file-input step can make.
        "file" => apicity_core::Blob::from_value(value).is_some(),
        "string[]" => value
            .as_array()
            .is_some_and(|items| items.iter().all(Value::is_string)),
        _ => true,
    }
}

/// How `normalize_request` is asked to behave.
#[derive(Debug, Clone, Default)]
pub struct NormalizeRequestOptions<'a> {
    /// CLI parsing checks local file references before binding the bytes.
    pub allow_file_references: bool,
    /// Replaces the hint of the refusal of a body the endpoint cannot take.
    pub no_body_hint: Option<String>,
    /// Positional values given by flag: they decide which parameter is next.
    pub positional: Option<&'a IndexMap<String, String>>,
}

fn refuse_body(shape: &CallShape, options: &NormalizeRequestOptions) -> CliError {
    CliError::usage(format!(
        "{} {} ({}) takes no request body",
        shape.provider, shape.dot_path, shape.method
    ))
    .with_hint(
        options
            .no_body_hint
            .clone()
            .unwrap_or_else(|| "drop --data and --data-file".to_string()),
    )
}

/// An endpoint with no declared arguments: a body is passed through, unless
/// the endpoint takes none.
fn normalize_undeclared(
    shape: &CallShape,
    request: Option<Value>,
    options: &NormalizeRequestOptions,
) -> CliResult<Option<Value>> {
    if shape.body.as_deref() != Some("none") {
        return Ok(request);
    }
    let Some(request) = request else {
        return Ok(None);
    };
    let open_positional = shape.positional.iter().any(|entry| {
        entry.optional
            && !options
                .positional
                .is_some_and(|given| given.contains_key(&entry.param))
    });
    if request.is_string() && open_positional {
        return Ok(Some(request));
    }
    Err(refuse_body(shape, options))
}

/// Move one argument's alias spelling onto its declared name.
fn fold_alias(out: &mut Map<String, Value>, param: &str, alias: &str) -> CliResult<()> {
    let Some(aliased) = out.get(alias).cloned() else {
        return Ok(());
    };
    if let Some(named) = out.get(param) {
        if compact(named) != compact(&aliased) {
            return Err(
                CliError::usage(format!("both \"{param}\" and \"{alias}\" were given"))
                    .with_hint("choose one spelling for this argument"),
            );
        }
    }
    out.insert(param.to_string(), aliased);
    out.shift_remove(alias);
    Ok(())
}

fn check_argument(
    shape: &CallShape,
    argument: &CallShapeArgument,
    out: &Map<String, Value>,
    options: &NormalizeRequestOptions,
) -> CliResult<()> {
    let param = &argument.param;
    let Some(value) = out.get(param) else {
        if argument.optional {
            return Ok(());
        }
        let flag = if argument.kind == "string" {
            format!("--{param} <value>, or ")
        } else {
            String::new()
        };
        return Err(
            CliError::usage(format!("missing required argument: {param}"))
                .with_hint(format!("pass {flag}\"{param}\" inside --data")),
        );
    };
    if argument.kind == "file" && options.allow_file_references {
        return Ok(());
    }
    if matches_argument_type(&argument.kind, value) {
        return Ok(());
    }
    let hint = if argument.kind == "string" {
        format!("quote the value in --data '{{\"{param}\":\"...\"}}' to preserve digits above 2^53")
    } else {
        format!(
            "see: apicity describe {} {}",
            shape.provider, shape.dot_path
        )
    };
    Err(CliError::usage(format!(
        "\"{param}\" must be {}",
        describe_argument_type(&argument.kind)
    ))
    .with_hint(hint))
}

/// Settle the merged request against the endpoint's declared arguments.
///
/// An endpoint that takes no request object refuses a body instead of
/// passing it into the next parameter. An endpoint with declared arguments
/// accepts each one under its name or its snake_case alias, and the result
/// always carries the name: `--mediaId 1`, `--data '{"mediaId":"1"}'` and
/// `--data '{"media_id":"1"}'` are one request, and hash as one.
///
/// A `--data` value that is not a JSON object keeps the meaning it always
/// had: it is the next function argument after the positionals given by
/// flag. That is the first declared argument, or a string for an optional
/// positional that no flag filled. With no such parameter left it is
/// refused.
pub fn normalize_request(
    shape: Option<&CallShape>,
    request: Option<Value>,
    options: &NormalizeRequestOptions,
) -> CliResult<Option<Value>> {
    let Some(shape) = shape else {
        return Ok(request);
    };
    let declared = shape.arguments.as_deref().unwrap_or(&[]);
    let Some(first) = declared.first() else {
        return normalize_undeclared(shape, request, options);
    };
    let mut out: Map<String, Value> = match request {
        None => Map::new(),
        Some(Value::Object(map)) => map,
        Some(other) => {
            let mut map = Map::new();
            map.insert(first.param.clone(), other);
            map
        }
    };
    for argument in declared {
        if let Some(alias) = argument.alias.as_deref() {
            fold_alias(&mut out, &argument.param, alias)?;
        }
        check_argument(shape, argument, &out, options)?;
    }
    let mut known: Vec<&str> = Vec::new();
    let names = declared
        .iter()
        .map(|argument| argument.param.as_str())
        .chain(shape.fields.iter().map(|field| field.property.as_str()));
    for name in names {
        if !known.contains(&name) {
            known.push(name);
        }
    }
    let unknown: Vec<&str> = apicity_core::json::js_ordered(&out)
        .into_iter()
        .map(|(key, _)| key.as_str())
        .filter(|key| !known.contains(key))
        .collect();
    if !unknown.is_empty() {
        return Err(
            CliError::usage(format!("unknown request field: {}", unknown.join(", ")))
                .with_hint(format!("this endpoint takes: {}", known.join(", "))),
        );
    }
    Ok(Some(Value::Object(out)))
}

/// Everything on stdin, as text. The only stdin read in the program.
pub fn read_process_stdin() -> String {
    let mut bytes = Vec::new();
    let _ = std::io::stdin().lock().read_to_end(&mut bytes);
    String::from_utf8_lossy(&bytes).into_owned()
}

/// The request text `--data`, `--data-file` or stdin holds, if any.
fn read_body_text(flags: &GlobalFlags) -> CliResult<Option<String>> {
    match (flags.data.as_deref(), flags.data_file.as_deref()) {
        (Some("-"), _) => Ok(Some(read_process_stdin())),
        (Some(data), _) => Ok(Some(data.to_string())),
        (None, None) => Ok(None),
        (None, Some("-")) => Ok(Some(read_process_stdin())),
        (None, Some(path)) => node_fs::read_text(path).map(Some).map_err(|message| {
            CliError::usage(format!("--data-file {path} could not be read")).with_hint(message)
        }),
    }
}

/// Resolve the request body from `--data <json>`, `--data-file <path>` or
/// `--data -` (stdin).
///
/// Every failure here is a usage error: the caller mistyped the request, and
/// the parser's own message is the most useful hint there is.
pub fn resolve_request_body(flags: &GlobalFlags) -> CliResult<Option<Value>> {
    if flags.data.is_some() && flags.data_file.is_some() {
        return Err(CliError::usage("pass only one of --data and --data-file")
            .with_hint("use --data - to read the body from stdin"));
    }
    let Some(text) = read_body_text(flags)? else {
        return Ok(None);
    };
    if js_trim(&text).is_empty() {
        return Err(CliError::usage("the request body is empty")
            .with_hint("pass a JSON object to --data, --data-file or stdin"));
    }
    v8_json::parse(&text)
        .map(Some)
        .map_err(|message| CliError::usage("the request body is not valid JSON").with_hint(message))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn argv(parts: &[&str]) -> Vec<String> {
        parts.iter().map(|part| part.to_string()).collect()
    }

    #[test]
    fn global_flags_are_pulled_out_wherever_they_sit() {
        let parsed = parse_global_flags(&argv(&[
            "v1.models",
            "--json",
            "--base-url=http://x",
            "--id",
            "5",
        ]))
        .unwrap();
        assert!(parsed.flags.json);
        assert_eq!(parsed.flags.base_url.as_deref(), Some("http://x"));
        assert_eq!(parsed.rest, argv(&["v1.models", "--id", "5"]));
    }

    #[test]
    fn a_value_flag_with_nothing_after_it_is_a_usage_error() {
        let error = parse_global_flags(&argv(&["--data", "--json"])).unwrap_err();
        assert_eq!(error.message, "--data needs a value");
        assert_eq!(
            error.hint.as_deref(),
            Some("pass --data <value> or --data=<value>")
        );
    }

    #[test]
    fn capture_har_takes_an_optional_mode() {
        let bare = parse_global_flags(&argv(&["--capture-har", "x"])).unwrap();
        assert_eq!(bare.flags.capture_har.as_deref(), Some("all"));
        assert_eq!(bare.rest, argv(&["x"]));
        let named = parse_global_flags(&argv(&["--capture-har", "failures"])).unwrap();
        assert_eq!(named.flags.capture_har.as_deref(), Some("failures"));
        assert!(parse_global_flags(&argv(&["--capture-har=nope"])).is_err());
    }

    #[test]
    fn prototype_names_are_swallowed_like_the_typescript_parser_does() {
        let parsed = parse_global_flags(&argv(&["toString", "valueOf=3", "v1.x"])).unwrap();
        assert_eq!(parsed.rest, argv(&["v1.x"]));
    }
}
