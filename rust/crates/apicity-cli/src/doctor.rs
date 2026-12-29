//! `apicity doctor`: what a call would find on this host, one row per
//! check, always in the same order and always exit 0. Port of `doctor.ts`.
//!
//! No row carries a credential: paths, variable names and where a token came
//! from, never what is in them.

use std::collections::HashSet;
use std::time::Duration;

use serde_json::{json, Value};

use crate::args::parse_global_flags;
use crate::credentials::{
    is_provider_configured, is_variable_supplied, read_credential_sources, resolve_service_token,
    CredentialFlags, CredentialSetting, CredentialSources,
};
use crate::envelope::{resolve_output_directory, success, OutputRule, SuccessExtras, Writer};
use crate::errors::CliResult;
use crate::har::{capture_directory, capture_mode, is_capture_writable, CaptureMode};
use crate::jstext::{js_trim, node_join};
use crate::one_password::{
    describe_op_failure, get_provider_env_vars, parse_item_titles, OP_ITEM_LIST_TIMEOUT,
};
use crate::plugin::{detect_claude, detect_codex, read_installed_plugin, InstalledPlugin};
use crate::providers::{is_credential_optional, PROVIDERS};
use crate::session::Session;
use crate::skill::{
    baseline_skill_dir, claude_skill_link, INSTALLED_VERSION_FILE, OWNERSHIP_MARKER_FILE,
    SKILL_FILENAME,
};
use crate::subprocess::{run_subprocess, SubprocessResult};
use crate::version::package_version;
use apicity_node::fs::{can_access, is_regular_file, look_at, read_text, READABLE, WRITABLE};

/// A health check, not a wait.
const OP_VERSION_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Status {
    Ok,
    Warning,
    Error,
}

impl Status {
    fn as_str(self) -> &'static str {
        match self {
            Status::Ok => "ok",
            Status::Warning => "warning",
            Status::Error => "error",
        }
    }

    fn marker(self) -> &'static str {
        match self {
            Status::Ok => "[ok]",
            Status::Warning => "[!!]",
            Status::Error => "[XX]",
        }
    }
}

/// The answer to one check, with the command that repairs it.
#[derive(Debug, Clone, PartialEq)]
struct Finding {
    status: Status,
    message: String,
    hint: Option<String>,
}

fn ok(message: impl Into<String>) -> Finding {
    Finding {
        status: Status::Ok,
        message: message.into(),
        hint: None,
    }
}

fn warning(message: impl Into<String>, hint: &str) -> Finding {
    Finding {
        status: Status::Warning,
        message: message.into(),
        hint: Some(hint.to_string()),
    }
}

fn error(message: impl Into<String>, hint: &str) -> Finding {
    Finding {
        status: Status::Error,
        message: message.into(),
        hint: Some(hint.to_string()),
    }
}

/// Everything the checks share, looked up once.
struct Host<'a> {
    session: &'a Session,
    paygate_secret_file: Option<String>,
    output_dir: Option<String>,
    sources: CredentialSources,
    home: String,
    has_claude: bool,
    has_codex: bool,
    plugin: Option<InstalledPlugin>,
}

fn env_file(host: &Host) -> Finding {
    let location = &host.sources.env_file;
    if can_access(&location.path, READABLE) {
        return ok(&location.path);
    }
    match location.named {
        true => error(
            format!("{} could not be read", location.path),
            "check --env-file, or unset APICITY_ENV_FILE",
        ),
        false => ok("not found, using environment"),
    }
}

/// Where the token came from and how it was written. A reference is named;
/// anything else is only ever called a literal.
fn token_source(token: &CredentialSetting, host: &Host) -> String {
    let value = &token.value;
    let is_reference = value.starts_with("env:")
        || value.starts_with('$')
        || host.sources.env.truthy(value).is_some();
    let form = if is_reference {
        value.as_str()
    } else {
        "literal"
    };
    format!("{} ({form})", token.source.as_str())
}

/// The vault's item titles, or why `op` did not give them.
fn vault_titles(vault: &str, token: &str) -> Result<HashSet<String>, String> {
    let args = ["item", "list", "--vault", vault, "--format", "json"];
    let token_variable = [("OP_SERVICE_ACCOUNT_TOKEN", token)];
    let listing = run_subprocess("op", &args, OP_ITEM_LIST_TIMEOUT, &token_variable);
    if listing.code != 0 || listing.timed_out {
        return Err(describe_op_failure(&listing, Some(token)));
    }
    parse_item_titles(&listing.stdout)
        .map(HashSet::from_iter)
        .map_err(|_| "unreadable output".to_string())
}

/// The variables nothing else supplies and the vault lacks, the ones no
/// provider needs marked as such.
fn missing_items(host: &Host, titles: &HashSet<String>) -> Vec<String> {
    let names = |only_required: bool| -> Vec<&'static str> {
        let providers: Vec<&str> = PROVIDERS
            .iter()
            .map(|provider| provider.name)
            .filter(|name| !only_required || !is_credential_optional(name))
            .collect();
        get_provider_env_vars(&providers).unwrap_or_default()
    };
    let required = names(true);
    names(false)
        .into_iter()
        .filter(|name| !is_variable_supplied(&host.sources, name) && !titles.contains(*name))
        .map(|name| match required.contains(&name) {
            true => name.to_string(),
            false => format!("{name} (optional)"),
        })
        .collect()
}

fn op_version(result: &SubprocessResult) -> Result<String, Finding> {
    if result.code != 0 {
        let message = match result.timed_out {
            true => "op --version timed out",
            false => "op --version failed; the CLI is configured but not usable",
        };
        return Err(error(
            message,
            "install the 1Password CLI, or unset APICITY_OP_VAULT",
        ));
    }
    let first = js_trim(&result.stdout)
        .split('\n')
        .next()
        .unwrap_or_default();
    #[cfg(windows)]
    let first = first.trim_end_matches('\r');
    Ok(match first {
        "" => "op installed".to_string(),
        version => format!("op {version}"),
    })
}

/// Only a host that configured 1Password is checked, the way a call finds
/// the settings. `Err` ends the check early.
fn try_one_password(host: &Host) -> Result<Finding, Finding> {
    let sources = &host.sources;
    let (vault, token) = (sources.vault.as_ref(), sources.token.as_ref());
    if vault.is_none() && token.is_none() {
        return Ok(ok("not configured"));
    }
    // A reference to an unset variable fails every call before `op` runs.
    let resolved = resolve_service_token(token.map(|token| token.value.as_str()), &sources.env)
        .map_err(|unset| {
            error(
                unset.message,
                "set that variable, or run: apicity setup 1password with another --op-token",
            )
        })?
        .filter(|token| !token.is_empty());
    let op = op_version(&run_subprocess(
        "op",
        &["--version"],
        OP_VERSION_TIMEOUT,
        &[],
    ))?;
    let Some(vault) = vault else {
        let source = token.map_or("nowhere".to_string(), |token| token_source(token, host));
        return Ok(ok(format!(
            "{op}; token from {source}; op:// references resolve with it; \
             no vault, so no vault convention"
        )));
    };
    let (Some(token), Some(resolved)) = (token, resolved) else {
        return Err(error(
            format!(
                "{op}; vault {} has no token, so calls exit usage",
                vault.value
            ),
            "set --op-token or APICITY_OP_SERVICE_TOKEN, or run: apicity setup 1password",
        ));
    };
    let configured = format!(
        "{op}; vault {}; token from {}",
        vault.value,
        token_source(token, host)
    );
    let titles = vault_titles(&vault.value, &resolved).map_err(|detail| {
        error(
            format!("{configured}; op item list failed: {detail}"),
            "check the token and the vault name, then re-run apicity setup 1password",
        )
    })?;
    let missing = missing_items(host, &titles);
    if missing.is_empty() {
        return Ok(ok(configured));
    }
    Ok(warning(
        format!("{configured}; no vault item for {}", missing.join(", ")),
        "add those items, or supply the variables another way; see apicity providers",
    ))
}

fn one_password(host: &Host) -> Finding {
    try_one_password(host).unwrap_or_else(|finding| finding)
}

fn providers(host: &Host) -> Finding {
    let configured: Vec<&str> = PROVIDERS
        .iter()
        .map(|provider| provider.name)
        .filter(|name| is_provider_configured(name, &host.sources))
        .collect();
    let names = match configured.is_empty() {
        true => String::new(),
        false => format!(" ({})", configured.join(", ")),
    };
    let message = format!(
        "{} of {} configured{names}",
        configured.len(),
        PROVIDERS.len()
    );
    match configured.len() == PROVIDERS.len() {
        true => ok(message),
        false => warning(
            message,
            "run: apicity providers — it names the variable each one reads",
        ),
    }
}

/// Readable and not empty; what is in the file is the shared secret.
fn paygate(host: &Host) -> Finding {
    let named = host
        .paygate_secret_file
        .as_deref()
        .or_else(|| host.sources.env.get("APICITY_PAYGATE_SECRET_FILE"));
    let Some(path) = named.filter(|path| !path.is_empty()) else {
        return ok("not set; the pay gate is off and paid endpoints call upstream directly");
    };
    if !can_access(path, READABLE) {
        return error(
            format!("{path} could not be read"),
            "check the path and its permissions",
        );
    }
    let is_blank = read_text(path).is_ok_and(|text| js_trim(&text).is_empty());
    match is_blank {
        true => error(
            format!("{path} is empty"),
            "write the shared pay-gate secret to that file",
        ),
        false => ok(path),
    }
}

fn output_dir(host: &Host) -> Finding {
    let directory = resolve_output_directory(host.output_dir.as_deref(), host.session);
    match can_access(&directory, WRITABLE) {
        true => ok(directory),
        false => error(
            format!("{directory} is not writable"),
            "pass --output-dir, or set APICITY_OUTPUT_DIR",
        ),
    }
}

fn har_capture(host: &Host) -> Finding {
    let mode = match capture_mode(None, host.session) {
        Ok(mode) => mode,
        Err(refused) => {
            return Finding {
                status: Status::Error,
                message: refused.message,
                hint: None,
            }
        }
    };
    let directory = capture_directory(host.session);
    let is_writable = is_capture_writable(&directory);
    let answer = if is_writable { "yes" } else { "no" };
    Finding {
        status: match mode == CaptureMode::Off || is_writable {
            true => Status::Ok,
            false => Status::Warning,
        },
        message: format!("{}; {directory}; writable: {answer}", mode.as_str()),
        hint: None,
    }
}

/// Our marker beside a `SKILL.md`, both regular files, through any link.
fn is_managed_skill(directory: &str) -> bool {
    [OWNERSHIP_MARKER_FILE, SKILL_FILENAME]
        .iter()
        .all(|name| is_regular_file(&node_join(&[directory, name])))
}

fn agent_skill(host: &Host) -> Finding {
    const REPAIR: &str = "apicity skill install";
    let directory = baseline_skill_dir(&host.home);
    if look_at(&directory).is_none() {
        return warning("Not installed", REPAIR);
    }
    if !is_managed_skill(&directory) {
        return error(
            format!("{directory} was not written by the apicity CLI"),
            "Move it aside, then run: apicity skill install",
        );
    }
    let stamp = read_text(&node_join(&[&directory, INSTALLED_VERSION_FILE])).ok();
    let installed = stamp.as_deref().map_or("unknown", js_trim);
    match stamp.is_some() && installed == package_version() {
        true => ok(format!("Installed ({installed})")),
        false => warning(
            format!("Installed {installed}, CLI {}", package_version()),
            REPAIR,
        ),
    }
}

fn not_detected(agent: &str) -> Finding {
    ok(format!("{agent} not detected"))
}

fn claude_plugin(host: &Host) -> Finding {
    match (&host.plugin, host.has_claude) {
        (_, false) => not_detected("Claude Code"),
        (None, true) => warning("Not installed", "apicity setup claude"),
        (Some(record), true) => ok(format!("Installed ({})", record.key)),
    }
}

fn claude_plugin_version(host: &Host) -> Finding {
    if !host.has_claude {
        return not_detected("Claude Code");
    }
    let Some(record) = &host.plugin else {
        return ok("Plugin not installed");
    };
    match record.version.as_deref() {
        None => ok("Version not tracked"),
        Some(version) if version == package_version() => ok(format!("Matched ({version})")),
        Some(version) => warning(
            format!("Mismatched (plugin {version}, CLI {})", package_version()),
            "In Claude Code: /plugins → Marketplaces → apicity → Enable auto-update",
        ),
    }
}

fn claude_skill(host: &Host) -> Finding {
    if !host.has_claude {
        return not_detected("Claude Code");
    }
    let link = claude_skill_link(&host.home);
    if look_at(&link).is_none() {
        return error("Skill not linked", "apicity setup claude");
    }
    match is_managed_skill(&link) {
        true => ok("Linked"),
        false => error(
            format!("A skill not written by apicity occupies {link}"),
            "Move it aside, then run: apicity setup claude",
        ),
    }
}

fn codex_skill(host: &Host) -> Finding {
    if !host.has_codex {
        return not_detected("Codex");
    }
    let directory = baseline_skill_dir(&host.home);
    match is_managed_skill(&directory) {
        true => ok(format!("Installed at {directory}")),
        false => error("Shared skill not installed", "apicity setup codex"),
    }
}

/// Every row, in the only order they are ever printed in. A check that does
/// not apply says so rather than disappearing.
///
/// `Node Version` is one of those: the TypeScript CLI prints the Node it
/// runs on, and this one runs on none. The row stays, so a caller that reads
/// the list by position still finds what it expects.
fn collect_rows(host: &Host) -> Vec<(&'static str, Finding)> {
    vec![
        ("CLI Version", ok(package_version())),
        ("Node Version", ok("not used")),
        ("Env File", env_file(host)),
        ("1Password CLI", one_password(host)),
        ("Providers", providers(host)),
        ("Paygate Secret File", paygate(host)),
        ("Output Dir", output_dir(host)),
        ("HAR Capture", har_capture(host)),
        ("Agent Skill", agent_skill(host)),
        ("Claude Code Plugin", claude_plugin(host)),
        ("Claude Code Plugin Version", claude_plugin_version(host)),
        ("Claude Code Skill", claude_skill(host)),
        ("Codex Skill", codex_skill(host)),
    ]
}

fn row_json(name: &str, finding: &Finding) -> Value {
    let mut row = json!({
        "name": name,
        "status": finding.status.as_str(),
        "message": finding.message,
    });
    if let Some(hint) = &finding.hint {
        row["hint"] = json!(hint);
    }
    row
}

fn count(rows: &[(&str, Finding)], status: Status) -> usize {
    rows.iter()
        .filter(|(_, finding)| finding.status == status)
        .count()
}

const ALL_PASSED: &str = "All checks passed.";

fn summary(rows: &[(&str, Finding)]) -> String {
    let (errors, warnings) = (count(rows, Status::Error), count(rows, Status::Warning));
    match errors + warnings {
        0 => ALL_PASSED.to_string(),
        _ => format!(
            "{errors} error(s), {warnings} warning(s) of {} checks",
            rows.len()
        ),
    }
}

fn human_report(rows: &[(&str, Finding)]) -> String {
    let mut lines: Vec<String> = Vec::new();
    for (name, finding) in rows {
        lines.push(format!(
            "{} {name}: {}",
            finding.status.marker(),
            finding.message
        ));
        if let Some(hint) = &finding.hint {
            lines.push(format!("     hint: {hint}"));
        }
    }
    if count(rows, Status::Ok) == rows.len() {
        lines.push(ALL_PASSED.to_string());
    }
    lines.join("\n")
}

/// `apicity doctor [--json]`.
pub fn run_doctor(argv: &[String], writer: &mut Writer, session: &Session) -> CliResult<i32> {
    let parsed = parse_global_flags(argv)?;
    if let Some(extra) = parsed.rest.first() {
        // A confused caller reaches for this command: a stray word is no
        // reason to refuse it.
        writer.err(&format!("[apicity] ignoring unexpected argument: {extra}"));
    }
    let credential_flags = CredentialFlags::from_global(&parsed.flags);
    let host = Host {
        session,
        sources: read_credential_sources(session, &credential_flags),
        home: session.home(),
        has_claude: detect_claude(session),
        has_codex: detect_codex(session),
        plugin: read_installed_plugin(session),
        paygate_secret_file: parsed.flags.paygate_secret_file,
        output_dir: parsed.flags.output_dir,
    };
    let rows = collect_rows(&host);
    let rule = OutputRule::new(parsed.flags.json, parsed.flags.quiet, session.stdout_is_tty);
    if !rule.machine {
        writer.out(&human_report(&rows));
        return Ok(0);
    }
    let data: Vec<Value> = rows
        .iter()
        .map(|(name, finding)| row_json(name, finding))
        .collect();
    let extras = SuccessExtras {
        summary: Some(summary(&rows)),
        meta: None,
    };
    success(writer, &rule, Some(&Value::Array(data)), &extras);
    Ok(0)
}
