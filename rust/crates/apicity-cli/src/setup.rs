//! `apicity setup`: connect the coding agents on this host. Port of the
//! agent half of `setup.ts`; `setup_one_password` holds the other one.
//!
//! The skill is always installed first: it is the half that works on every
//! host, so a plugin install that fails still leaves a usable skill.

use std::time::Duration;

use serde_json::{json, Map, Value};

use crate::args::parse_global_flags;
use crate::credentials::CredentialFlags;
use crate::envelope::{success, OutputRule, SuccessExtras, Writer};
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::jstext::js_trim;
use crate::plugin::{
    detect_claude, detect_codex, find_claude_binary, read_installed_plugin, MARKETPLACE_NAME,
    MARKETPLACE_SOURCE, PLUGIN_KEY,
};
use crate::session::Session;
use crate::setup_one_password::{remove_one_password_setup, setup_one_password};
use crate::skill::{install_skill, remove_skill};
use crate::subprocess::{run_subprocess, SubprocessResult};

const MARKETPLACE_TIMEOUT: Duration = Duration::from_secs(60);
const PLUGIN_TIMEOUT: Duration = Duration::from_secs(120);

const SETUP_AGENT_VAR: &str = "APICITY_SETUP_AGENT";
const USAGE_HINT: &str = "run: apicity setup [claude|codex|agents|1password] [--remove]";

/// What a caller runs by hand where this CLI could not.
fn manual_commands() -> [String; 3] {
    [
        format!("claude plugin marketplace add {MARKETPLACE_SOURCE}"),
        format!("claude plugin marketplace update {MARKETPLACE_NAME}"),
        format!("claude plugin install {PLUGIN_KEY}"),
    ]
}

fn incomplete(message: String, hint_start: &str) -> CliError {
    let commands = manual_commands();
    let mut meta = Map::new();
    meta.insert("manual_commands".to_string(), json!(commands));
    CliError::new(CliErrorCode::SetupIncomplete, message)
        .with_hint(format!("{hint_start}: {}", commands.join("; ")))
        .with_meta(meta)
}

fn codex_missing() -> CliError {
    CliError::new(CliErrorCode::SetupIncomplete, "Codex was not found")
        .with_hint("Codex was not found; the shared skill is installed at ~/.agents/skills/apicity")
}

fn failure_text(result: &SubprocessResult) -> String {
    if result.timed_out {
        return "timed out".to_string();
    }
    let output = match result.stderr.is_empty() {
        true => &result.stdout,
        false => &result.stderr,
    };
    let first = js_trim(output).split('\n').next().unwrap_or_default();
    #[cfg(windows)]
    let first = first.trim_end_matches('\r');
    match first {
        "" => format!("exit {}", result.code),
        line => line.to_string(),
    }
}

/// Add the marketplace, refresh it, install the plugin, and check Claude
/// Code's own record of it.
///
/// The first two steps only warn: `marketplace add` fails when it is already
/// there, and a failed refresh installs the cached copy.
fn connect_claude(session: &Session, warnings: &mut Vec<String>) -> CliResult<()> {
    let Some(claude) = find_claude_binary(session) else {
        return Err(incomplete(
            "Claude Code was not found".to_string(),
            "Claude Code was not found; run",
        ));
    };
    for (step, name) in [("add", MARKETPLACE_SOURCE), ("update", MARKETPLACE_NAME)] {
        let args = ["plugin", "marketplace", step, name];
        let result = run_subprocess(&claude, &args, MARKETPLACE_TIMEOUT, &[]);
        if result.code != 0 {
            warnings.push(format!(
                "claude plugin marketplace {step} failed, continuing: {}",
                failure_text(&result)
            ));
        }
    }
    let install = run_subprocess(
        &claude,
        &["plugin", "install", PLUGIN_KEY],
        PLUGIN_TIMEOUT,
        &[],
    );
    if install.code != 0 {
        return Err(incomplete(
            format!(
                "claude plugin install {PLUGIN_KEY} failed: {}",
                failure_text(&install)
            ),
            "run by hand",
        ));
    }
    if read_installed_plugin(session).is_none() {
        return Err(incomplete(
            format!(
                "claude plugin install {PLUGIN_KEY} reported success but \
                 installed_plugins.json does not record it"
            ),
            "run by hand",
        ));
    }
    Ok(())
}

fn setup_claude(session: &Session) -> CliResult<Value> {
    install_skill(session)?;
    let mut warnings = Vec::new();
    connect_claude(session, &mut warnings)?;
    let mut result = json!({"plugin_installed": true, "agent_detected": true});
    if !warnings.is_empty() {
        result["warnings"] = json!(warnings);
    }
    Ok(result)
}

/// Codex has no plugins: it reads the shared skill directly, so connecting
/// it is finding it.
fn setup_codex(session: &Session) -> CliResult<Value> {
    install_skill(session)?;
    if !detect_codex(session) {
        return Err(codex_missing());
    }
    Ok(json!({"plugin_installed": false, "agent_detected": true}))
}

/// The agents `apicity setup agents` connects.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
struct Agents {
    claude: bool,
    codex: bool,
}

impl Agents {
    fn count(self) -> usize {
        usize::from(self.claude) + usize::from(self.codex)
    }
}

/// What `APICITY_SETUP_AGENT` asks for. A typo never fails the command: it
/// finishes without asking anybody anything.
fn read_selector(session: &Session, warnings: &mut Vec<String>) -> Option<String> {
    let raw = session.env.truthy(SETUP_AGENT_VAR)?;
    let value = js_trim(raw).to_lowercase();
    if matches!(value.as_str(), "claude" | "codex" | "all" | "none") {
        return Some(value);
    }
    warnings.push(format!(
        "{SETUP_AGENT_VAR}={raw} is not one of claude, codex, all, none; detecting instead"
    ));
    None
}

fn choose_agents(selector: Option<&str>, detected: Agents, warnings: &mut Vec<String>) -> Agents {
    match selector {
        Some("none") => Agents::default(),
        Some("claude") => Agents {
            claude: true,
            codex: false,
        },
        Some("codex") => Agents {
            claude: false,
            codex: true,
        },
        Some(_) => {
            for (name, is_there) in [("claude", detected.claude), ("codex", detected.codex)] {
                if !is_there {
                    warnings.push(format!("{name} was not detected; skipped"));
                }
            }
            detected
        }
        None if detected.count() > 1 => {
            warnings.push(
                "several agents detected; installed the skill only — run: \
                 apicity setup claude, apicity setup codex"
                    .to_string(),
            );
            Agents::default()
        }
        None => detected,
    }
}

/// Install the skill, then connect whichever agent is unambiguous.
fn setup_agents(session: &Session) -> CliResult<Value> {
    install_skill(session)?;
    let mut warnings = Vec::new();
    let detected = Agents {
        claude: detect_claude(session),
        codex: detect_codex(session),
    };
    let selector = read_selector(session, &mut warnings);
    let chosen = choose_agents(selector.as_deref(), detected, &mut warnings);
    if chosen.claude {
        connect_claude(session, &mut warnings)?;
    }
    if chosen.codex && !detected.codex {
        return Err(codex_missing());
    }
    Ok(json!({
        "plugin_installed": chosen.claude,
        "agent_detected": detected.claude || detected.codex,
        "agents": [
            {"id": "claude", "detected": detected.claude, "connected": chosen.claude},
            {"id": "codex", "detected": detected.codex, "connected": chosen.codex},
        ],
        "warnings": warnings,
    }))
}

/// Undo everything this CLI wrote. The plugin uninstall is best effort: a
/// `claude` that is gone or broken must not strand the rest.
fn remove_setup(session: &Session) -> CliResult<Value> {
    let mut removed: Vec<String> = Vec::new();
    if let (Some(record), Some(claude)) =
        (read_installed_plugin(session), find_claude_binary(session))
    {
        let args = ["plugin", "uninstall", &record.key];
        if run_subprocess(&claude, &args, PLUGIN_TIMEOUT, &[]).code == 0 {
            removed.push(record.key);
        }
    }
    let skill = remove_skill(session)?;
    removed.extend(skill.removed);
    Ok(json!({"removed": removed, "kept": skill.kept}))
}

/// The setup command line, read.
struct SetupCommand {
    form: String,
    remove: bool,
    verify: bool,
}

fn read_command(rest: &[String]) -> CliResult<SetupCommand> {
    let has = |flag: &str| rest.iter().any(|arg| arg == flag);
    let positional: Vec<&String> = rest
        .iter()
        .filter(|arg| *arg != "--remove" && *arg != "--no-verify")
        .collect();
    if let Some(unknown) = positional.iter().find(|arg| arg.starts_with('-')) {
        return Err(CliError::usage(format!("unknown flag: {unknown}")).with_hint(USAGE_HINT));
    }
    if let Some(extra) = positional.get(1) {
        return Err(CliError::usage(format!("unexpected argument: {extra}")).with_hint(USAGE_HINT));
    }
    let form = positional.first().map_or("agents", |form| form.as_str());
    if !matches!(form, "claude" | "codex" | "agents" | "1password") {
        return Err(CliError::not_found(format!("unknown setup target: {form}"))
            .with_hint("run: apicity setup claude, codex, agents, or 1password"));
    }
    if has("--no-verify") && form != "1password" {
        return Err(CliError::usage("unknown flag: --no-verify")
            .with_hint("only apicity setup 1password takes --no-verify"));
    }
    Ok(SetupCommand {
        form: form.to_string(),
        remove: has("--remove"),
        verify: !has("--no-verify"),
    })
}

fn run_form(
    command: &SetupCommand,
    flags: &CredentialFlags,
    session: &Session,
) -> CliResult<Value> {
    match (command.form.as_str(), command.remove) {
        // This form edits the env file and nothing else; no other opens it.
        ("1password", true) => remove_one_password_setup(session, flags),
        ("1password", false) => setup_one_password(session, flags, command.verify),
        (_, true) => remove_setup(session),
        ("claude", false) => setup_claude(session),
        ("codex", false) => setup_codex(session),
        (_, false) => setup_agents(session),
    }
}

fn summary(command: &SetupCommand) -> String {
    match (command.form.as_str(), command.remove) {
        ("1password", true) => "apicity setup 1password removed".to_string(),
        (_, true) => "apicity setup removed".to_string(),
        (form, false) => format!("apicity setup {form} complete"),
    }
}

/// `apicity setup [claude|codex|agents|1password] [--remove] [--json]`, and
/// `--no-verify` for `1password` alone.
pub fn run_setup_command(
    argv: &[String],
    writer: &mut Writer,
    session: &Session,
) -> CliResult<i32> {
    let parsed = parse_global_flags(argv)?;
    let command = read_command(&parsed.rest)?;
    let flags = CredentialFlags::from_global(&parsed.flags);
    let result = run_form(&command, &flags, session)?;
    let rule = OutputRule::new(parsed.flags.json, parsed.flags.quiet, session.stdout_is_tty);
    let extras = SuccessExtras {
        summary: Some(summary(&command)),
        meta: None,
    };
    Ok(success(writer, &rule, Some(&result), &extras))
}
