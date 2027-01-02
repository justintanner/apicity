//! Resolving credentials through the 1Password CLI, `op`.
//!
//! Two routes: explicit `op://vault/item/field` references, and the vault
//! convention `op://<vault>/<VAR>/password`. Either way every value of one
//! call comes back from a single `op inject`, and no value is ever printed.

use std::fs;
use std::time::Duration;

use indexmap::IndexMap;

use crate::json_text::quote;
use crate::jstext::{js_trim, node_join};
use crate::providers::{is_credential_optional, provider_info};
use crate::random::{random_uuid, temp_suffix};
use crate::session::Env;
use crate::subprocess::{run_subprocess, SubprocessResult};
use crate::v8_json;
use apicity_node::fs::open_create_truncate;

/// Every `op` call gets ten seconds.
pub const DEFAULT_OP_TIMEOUT: Duration = Duration::from_millis(10_000);

/// The `op item list` budget for the `setup 1password` probe and doctor's
/// vault listing: the same ten seconds.
pub const OP_ITEM_LIST_TIMEOUT: Duration = DEFAULT_OP_TIMEOUT;

const OP_NOT_FOUND: &str = "1Password CLI `op` was not found in PATH.";

const MALFORMED_BATCH: &str = "1Password op inject returned malformed batch output.";

/// The credential variables of `providers`, primary first, without repeats.
pub fn get_provider_env_vars(providers: &[&str]) -> Result<Vec<&'static str>, String> {
    let mut env_vars: Vec<&'static str> = Vec::new();
    for provider in providers {
        let Some(info) = provider_info(provider) else {
            return Err(format!("Unknown provider in --providers: {provider}"));
        };
        let named = std::iter::once(info.env_var).chain(info.extra_env_vars.iter().copied());
        for env_var in named {
            if !env_var.is_empty() && !env_vars.contains(&env_var) {
                env_vars.push(env_var);
            }
        }
    }
    Ok(env_vars)
}

/// The variables whose missing item fails a fill: every variable of a named
/// provider, except those of a provider whose credential is optional.
fn required_env_vars(providers: &[&str]) -> Result<Vec<&'static str>, String> {
    let required: Vec<&str> = providers
        .iter()
        .copied()
        .filter(|provider| !is_credential_optional(provider))
        .collect();
    get_provider_env_vars(&required)
}

/// The vault convention: one item per variable, its secret in `password`.
pub fn one_password_ref(vault: &str, env_var: &str) -> String {
    format!("op://{vault}/{env_var}/password")
}

fn has_resolved_value(value: Option<&str>) -> bool {
    value.is_some_and(|value| !value.is_empty() && !value.starts_with("op://"))
}

fn token_env(token: Option<&str>) -> Vec<(&'static str, &str)> {
    match token.filter(|token| !token.is_empty()) {
        Some(token) => vec![("OP_SERVICE_ACCOUNT_TOKEN", token)],
        None => Vec::new(),
    }
}

fn redact(text: &str, secret: Option<&str>) -> String {
    match secret.filter(|secret| !secret.is_empty()) {
        Some(secret) => text.replace(secret, "***"),
        None => text.to_string(),
    }
}

/// One line saying why an `op` run failed, for a doctor row or a setup
/// error: "timed out", else `op`'s first stderr line, else its exit status.
/// Every occurrence of the service-account token is replaced by `***`.
pub fn describe_op_failure(result: &SubprocessResult, token: Option<&str>) -> String {
    if result.timed_out {
        return "timed out".to_string();
    }
    let first = js_trim(&result.stderr).split('\n').next().unwrap_or("");
    let line = js_trim(first);
    if line.is_empty() {
        return format!("exit {}", result.code);
    }
    redact(line, token)
}

/// A signal by its name, for a child this CLI did not end itself.
fn signal_name(signal: i32) -> String {
    let name = match signal {
        1 => "SIGHUP",
        2 => "SIGINT",
        3 => "SIGQUIT",
        4 => "SIGILL",
        6 => "SIGABRT",
        8 => "SIGFPE",
        9 => "SIGKILL",
        11 => "SIGSEGV",
        13 => "SIGPIPE",
        15 => "SIGTERM",
        _ => return format!("signal {signal}"),
    };
    name.to_string()
}

/// Run `op` and answer its stdout, or the one line that says why not.
fn run_op(args: &[&str], timeout: Duration, token: Option<&str>) -> Result<String, String> {
    let result = run_subprocess("op", args, timeout, &token_env(token));
    if result.not_found {
        return Err(OP_NOT_FOUND.to_string());
    }
    let command = args.join(" ");
    if result.timed_out && result.foreign_signal.is_none() {
        return Err(format!(
            "1Password CLI `op {command}` timed out after {}ms.",
            timeout.as_millis()
        ));
    }
    if result.code != 0 {
        let stderr = js_trim(&result.stderr);
        if !stderr.is_empty() {
            return Err(stderr.to_string());
        }
        let ending = match result.foreign_signal {
            Some(signal) => signal_name(signal),
            None => result.code.to_string(),
        };
        return Err(format!(
            "1Password CLI `op {command}` exited with {ending}."
        ));
    }
    Ok(result.stdout)
}

/// The item titles in `op item list --format json` output.
pub fn parse_item_titles(stdout: &str) -> Result<Vec<String>, String> {
    let parsed = v8_json::parse(stdout)?;
    let Some(items) = parsed.as_array() else {
        return Err("Expected `op item list --format json` to return an array.".to_string());
    };
    Ok(items
        .iter()
        .filter_map(|item| item.as_object()?.get("title")?.as_str())
        .map(str::to_string)
        .collect())
}

/// How much of `op item list`'s output is read: Node's own limit here.
const MAX_LISTING: usize = 2 * 1024 * 1024;

/// The titles of every item in `vault`.
pub fn list_one_password_item_titles(
    vault: &str,
    timeout: Duration,
    token: Option<&str>,
) -> Result<Vec<String>, String> {
    let args = ["item", "list", "--vault", vault, "--format", "json"];
    let result = run_subprocess("op", &args, timeout, &token_env(token));
    if result.not_found {
        return Err(OP_NOT_FOUND.to_string());
    }
    if result.never_started {
        return Err(result.stderr);
    }
    if result.stdout.len() > MAX_LISTING {
        return Err("stdout maxBuffer length exceeded".to_string());
    }
    if result.timed_out || result.code != 0 {
        return Err(format!(
            "Command failed: op {}\n{}",
            args.join(" "),
            result.stderr
        ));
    }
    parse_item_titles(&result.stdout)
}

/// `os.tmpdir()`.
fn temp_root() -> String {
    #[cfg(windows)]
    {
        let named = ["TEMP", "TMP"]
            .iter()
            .find_map(|name| std::env::var(name).ok().filter(|value| !value.is_empty()));
        let root = named.unwrap_or_else(|| std::env::temp_dir().to_string_lossy().into_owned());
        let trimmed = root.trim_end_matches(['\\', '/']);
        if trimmed.len() == 2 && trimmed.as_bytes()[1] == b':' {
            return format!("{trimmed}\\");
        }
        return if trimmed.is_empty() {
            root
        } else {
            trimmed.to_string()
        };
    }
    #[cfg(not(windows))]
    {
        let named = ["TMPDIR", "TMP", "TEMP"]
            .iter()
            .find_map(|name| std::env::var(name).ok().filter(|value| !value.is_empty()));
        let root = named.unwrap_or_else(|| "/tmp".to_string());
        if root.len() > 1 && root.ends_with('/') {
            return root[..root.len() - 1].to_string();
        }
        root
    }
}

fn write_private(path: &str, content: &str) -> std::io::Result<()> {
    use std::io::Write;
    let mut file = open_create_truncate(path, 0o600)?;
    file.write_all(content.as_bytes())
}

#[cfg(unix)]
fn create_private_dir(path: &str) -> std::io::Result<()> {
    use std::os::unix::fs::DirBuilderExt;
    fs::DirBuilder::new().mode(0o700).create(path)
}

#[cfg(not(unix))]
fn create_private_dir(path: &str) -> std::io::Result<()> {
    fs::create_dir(path)
}

/// Run `op inject` over a template, handed to it as a private temporary
/// file.
///
/// The file holds `op://` references only, never a value: the resolved
/// values come back on stdout. It lives in a fresh 0700 directory, is
/// written 0600, and is removed as soon as `op` exits.
pub fn inject_one_password_secrets(
    template: &str,
    timeout: Duration,
    token: Option<&str>,
) -> Result<String, String> {
    let dir = node_join(&[
        &temp_root(),
        &format!("apicity-op-inject-{}", temp_suffix()),
    ]);
    create_private_dir(&dir).map_err(|error| error.to_string())?;
    let file = node_join(&[&dir, "template"]);
    let outcome = write_private(&file, template)
        .map_err(|error| error.to_string())
        .and_then(|()| run_op(&["inject", "--in-file", &file], timeout, token));
    let _ = fs::remove_dir_all(&dir);
    outcome
}

/// One `op inject` template and what frames each value in its output.
struct InjectionBatch {
    template: String,
    delimiter: String,
    env_vars: Vec<String>,
}

/// Newlines and `KEY=` text are valid value bytes, so each substitution is
/// framed with a fresh marker instead.
fn create_injection_batch(entries: &[(String, String)]) -> InjectionBatch {
    let delimiter = format!("\n__APICITY_OP_{}__\n", random_uuid());
    let lines: Vec<String> = entries
        .iter()
        .map(|(env_var, reference)| format!("{env_var}={{{{ {reference} }}}}"))
        .collect();
    InjectionBatch {
        template: format!("{delimiter}{}{delimiter}", lines.join(&delimiter)),
        env_vars: entries.iter().map(|(env_var, _)| env_var.clone()).collect(),
        delimiter,
    }
}

/// The value of each variable in what `op inject` printed. The output holds
/// resolved credentials, so no error here ever quotes it.
fn parse_injected_env(
    injected: &str,
    batch: &InjectionBatch,
) -> Result<IndexMap<String, String>, String> {
    let mut values = IndexMap::new();
    if injected.is_empty() {
        return Ok(values);
    }
    let parts: Vec<&str> = injected.split(batch.delimiter.as_str()).collect();
    let framed = parts.len() == batch.env_vars.len() + 2
        && parts.first() == Some(&"")
        && parts.last() == Some(&"");
    if !framed {
        return Err(MALFORMED_BATCH.to_string());
    }
    for (index, env_var) in batch.env_vars.iter().enumerate() {
        let prefix = format!("{env_var}=");
        let part = parts[index + 1];
        // NUL cannot be represented in a process environment.
        if !part.starts_with(&prefix) || part.contains('\0') {
            return Err(MALFORMED_BATCH.to_string());
        }
        values.insert(env_var.clone(), part[prefix.len()..].to_string());
    }
    Ok(values)
}

/// "A from op://…" or "A from op://…, B from op://…", names only.
fn describe_references(entries: &[(String, String)]) -> String {
    entries
        .iter()
        .map(|(env_var, reference)| format!("{env_var} from {reference}"))
        .collect::<Vec<_>>()
        .join(", ")
}

fn is_malformed_reference(reference: &str) -> bool {
    reference.contains('\r')
        || reference.contains('\n')
        || reference.contains("{{")
        || reference.contains("}}")
}

/// Resolve `op://` references in exactly one `op inject` run, however many
/// there are, and set each variable in `env`.
///
/// A reference holding CR, LF, `{{` or `}}` could not sit in the inject
/// template, so it is refused before anything is spawned. A failure names
/// the variables and their references and never a value.
pub fn resolve_one_password_references(
    references: &IndexMap<String, String>,
    env: &mut Env,
    token: Option<&str>,
) -> Result<(), String> {
    let entries: Vec<(String, String)> = references
        .iter()
        .map(|(env_var, reference)| (env_var.clone(), reference.clone()))
        .collect();
    if entries.is_empty() {
        return Ok(());
    }
    for (env_var, reference) in &entries {
        if is_malformed_reference(reference) {
            return Err(format!(
                "{env_var} holds a malformed op:// reference: {}",
                quote(reference)
            ));
        }
    }
    let batch = create_injection_batch(&entries);
    let injected = inject_one_password_secrets(&batch.template, DEFAULT_OP_TIMEOUT, token)
        .map_err(|message| {
            format!(
                "1Password could not resolve {}: {}",
                describe_references(&entries),
                redact(&message, token)
            )
        })?;
    let values = parse_injected_env(&injected, &batch)?;
    let unresolved: Vec<(String, String)> = entries
        .iter()
        .filter(|(env_var, _)| !has_resolved_value(values.get(env_var).map(String::as_str)))
        .cloned()
        .collect();
    if !unresolved.is_empty() {
        return Err(format!(
            "1Password could not resolve {}: op inject returned no value",
            describe_references(&unresolved)
        ));
    }
    for (env_var, _) in &entries {
        if let Some(value) = values.get(env_var) {
            env.set(env_var, value);
        }
    }
    Ok(())
}

fn missing_secret(vault: &str, env_var: &str) -> String {
    format!(
        "Missing 1Password secret for {env_var}. Expected {}.",
        one_password_ref(vault, env_var)
    )
}

/// Fill `env` with the vault convention's value of every variable
/// `providers` name and the environment does not already resolve.
///
/// A named provider's variables are required: an item the vault lacks, or
/// one that resolves to no value, fails the fill. A provider whose
/// credential is optional is the exception: its variables resolve when the
/// vault has them and are skipped when it does not.
pub fn fill_one_password_env(
    vault: &str,
    token: &str,
    providers: &[&str],
    env: &mut Env,
) -> Result<(), String> {
    let provider_env_vars = get_provider_env_vars(providers)?;
    let required = required_env_vars(providers)?;
    let missing: Vec<&str> = provider_env_vars
        .into_iter()
        .filter(|env_var| !has_resolved_value(env.get(env_var)))
        .collect();
    if missing.is_empty() {
        return Ok(());
    }
    let titles = list_one_password_item_titles(vault, DEFAULT_OP_TIMEOUT, Some(token))?;
    let has_item = |env_var: &str| titles.iter().any(|title| title == env_var);
    let missing_required = missing
        .iter()
        .find(|env_var| required.contains(env_var) && !has_item(env_var));
    if let Some(env_var) = missing_required {
        return Err(missing_secret(vault, env_var));
    }
    let available: Vec<&str> = missing
        .iter()
        .copied()
        .filter(|env_var| has_item(env_var))
        .collect();
    if available.is_empty() {
        return Ok(());
    }
    let entries: Vec<(String, String)> = available
        .iter()
        .map(|env_var| (env_var.to_string(), one_password_ref(vault, env_var)))
        .collect();
    let batch = create_injection_batch(&entries);
    let injected = inject_one_password_secrets(&batch.template, DEFAULT_OP_TIMEOUT, Some(token))?;
    let values = parse_injected_env(&injected, &batch)?;
    for env_var in available {
        let value = values.get(env_var).map(String::as_str);
        if has_resolved_value(value) {
            env.set(env_var, value.unwrap_or(""));
        } else if required.contains(&env_var) {
            return Err(missing_secret(vault, env_var));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entries(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
        pairs
            .iter()
            .map(|(name, reference)| (name.to_string(), reference.to_string()))
            .collect()
    }

    /// The two rules for a list of providers. A call names one, so only these
    /// tests give more: cli-one-password.test.ts, "rejects unknown providers"
    /// and "decides per provider when one fill names several".
    #[test]
    fn a_list_with_a_name_nobody_knows_is_refused() {
        assert_eq!(
            get_provider_env_vars(&["openai", "missing"]).unwrap_err(),
            "Unknown provider in --providers: missing"
        );
    }

    #[test]
    fn of_several_providers_each_keeps_its_own_class() {
        let several = ["openai", "youtube"];
        let all = get_provider_env_vars(&several).unwrap();
        assert!(all.contains(&"OPENAI_API_KEY") && all.contains(&"YOUTUBE_ACCESS_TOKEN"));
        assert_eq!(required_env_vars(&several).unwrap(), ["OPENAI_API_KEY"]);
    }

    #[test]
    fn a_batch_frames_every_substitution() {
        let batch = create_injection_batch(&entries(&[("A", "op://v/a/f"), ("B", "op://v/b/f")]));
        let expected = format!(
            "{d}A={{{{ op://v/a/f }}}}{d}B={{{{ op://v/b/f }}}}{d}",
            d = batch.delimiter
        );
        assert_eq!(batch.template, expected);
        let injected = format!("{d}A=one\ntwo{d}B=three{d}", d = batch.delimiter);
        let values = parse_injected_env(&injected, &batch).unwrap();
        assert_eq!(values["A"], "one\ntwo");
        assert_eq!(values["B"], "three");
    }

    #[test]
    fn output_that_lost_its_frame_is_refused_without_quoting_it() {
        let batch = create_injection_batch(&entries(&[("A", "op://v/a/f")]));
        assert_eq!(
            parse_injected_env("A=secret", &batch).unwrap_err(),
            MALFORMED_BATCH
        );
    }

    #[test]
    fn item_titles_are_read_from_the_listing() {
        let titles = parse_item_titles(r#"[{"title":"A"},{"id":1},"x",{"title":2}]"#).unwrap();
        assert_eq!(titles, vec!["A".to_string()]);
        assert!(parse_item_titles("{}").is_err());
    }

    #[test]
    fn an_op_failure_is_one_redacted_line() {
        let result = SubprocessResult {
            code: 1,
            stderr: "  [ERROR] bad token tok123\nmore\n".to_string(),
            ..SubprocessResult::default()
        };
        assert_eq!(
            describe_op_failure(&result, Some("tok123")),
            "[ERROR] bad token ***"
        );
        let silent = SubprocessResult {
            code: 6,
            ..SubprocessResult::default()
        };
        assert_eq!(describe_op_failure(&silent, None), "exit 6");
    }
}
