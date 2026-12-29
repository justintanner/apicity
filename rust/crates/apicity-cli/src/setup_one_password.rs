//! `apicity setup 1password`: keep a vault and a service-account token in
//! the env file every call loads, and check the pair once.

use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::Path;

use serde_json::{json, Map, Value};

use crate::credentials::{locate_env_file, resolve_service_token, CredentialFlags};
use crate::env_file::{remove_env_file_assignments, set_env_file_assignments};
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::jstext::node_dirname;
use crate::one_password::{describe_op_failure, OP_ITEM_LIST_TIMEOUT};
use crate::session::Session;
use crate::subprocess::run_subprocess;
use apicity_node::fs::{make_directories, read_text, syscall_error, write_text};

/// The two lines this command owns in the env file.
const VARIABLES: [&str; 2] = ["APICITY_OP_VAULT", "APICITY_OP_SERVICE_TOKEN"];

fn missing_input(flag: &str, variable: &str) -> CliError {
    CliError::usage(format!(
        "apicity setup 1password needs {flag} (or {variable})"
    ))
    .with_hint(
        "run: apicity setup 1password --op-vault <vault> --op-token env:OP_SERVICE_ACCOUNT_TOKEN",
    )
}

/// One of the two settings: its flag, else the process's variable, never the
/// file being written. A line break would write a variable of its own.
fn setting(
    given: Option<&str>,
    flag: &str,
    variable: &str,
    session: &Session,
) -> CliResult<String> {
    given
        .or_else(|| session.env.get(variable))
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .ok_or_else(|| missing_input(flag, variable))
}

fn one_line(flag: &str, value: &str) -> CliResult<()> {
    if value.contains(['\r', '\n']) {
        return Err(CliError::usage(format!("{flag} must be a single line"))
            .with_hint("pass a value with no line break in it"));
    }
    Ok(())
}

fn set_mode(path: &str, mode: u32) -> Result<(), String> {
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode))
        .map_err(|error| syscall_error(&error, "chmod", path))
}

/// Create the file for its owner's eyes only, whatever the umask says.
fn create_private(path: &str, text: &str) -> Result<(), String> {
    use std::io::Write;
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)
        .map_err(|error| syscall_error(&error, "open", path))?;
    file.write_all(text.as_bytes())
        .map_err(|error| syscall_error(&error, "write", path))?;
    set_mode(path, 0o600)
}

fn try_edit(path: &str, edit: impl FnOnce(&str) -> String) -> Result<(), String> {
    let directory = node_dirname(path);
    if !Path::new(&directory).exists() {
        make_directories(&directory, 0o700)?;
        set_mode(&directory, 0o700)?;
    }
    if !Path::new(path).exists() {
        return create_private(path, &edit(""));
    }
    let before = read_text(path)?;
    let after = edit(&before);
    match after == before {
        true => Ok(()),
        false => write_text(path, &after),
    }
}

/// Apply `edit` to the env file, creating it if need be. An existing file
/// keeps its mode, and one the edit leaves alone is not rewritten.
fn edit_env_file(path: &str, edit: impl FnOnce(&str) -> String) -> CliResult<()> {
    try_edit(path, edit).map_err(|cause| {
        CliError::new(
            CliErrorCode::Api,
            format!("{path} could not be written: {cause}"),
        )
        .with_hint("check --env-file, or unset APICITY_ENV_FILE")
    })
}

fn saved_meta(env_file: &str) -> Map<String, Value> {
    let mut meta = Map::new();
    meta.insert("env_file".to_string(), json!(env_file));
    meta.insert("variables".to_string(), json!(VARIABLES));
    meta
}

/// Ask `op` for the vault's items with the token, which reaches it only
/// through its environment. The two lines are already saved, so every
/// failure says so and names the way back.
fn verify_pair(session: &Session, vault: &str, token: &str, env_file: &str) -> CliResult<()> {
    let meta = || saved_meta(env_file);
    let resolved = resolve_service_token(Some(token), &session.env)
        .map_err(|error| {
            CliError::new(error.code, error.message)
                .with_hint(format!(
                    "the vault and token were saved to {env_file}; set that variable, \
                     or re-run with --no-verify"
                ))
                .with_meta(meta())
        })?
        .unwrap_or_default();
    let args = ["item", "list", "--vault", vault, "--format", "json"];
    let token_variable = [("OP_SERVICE_ACCOUNT_TOKEN", resolved.as_str())];
    let probe = run_subprocess("op", &args, OP_ITEM_LIST_TIMEOUT, &token_variable);
    if probe.not_found {
        return Err(CliError::new(
            CliErrorCode::SetupIncomplete,
            format!(
                "the 1Password CLI `op` was not found; the vault and token were saved to {env_file}"
            ),
        )
        .with_hint(
            "install the 1Password CLI (https://developer.1password.com/docs/cli/), then run: \
             apicity doctor",
        )
        .with_meta(meta()));
    }
    if probe.timed_out {
        return Err(CliError::new(
            CliErrorCode::Network,
            format!(
                "op item list --vault {vault} timed out after {} ms",
                OP_ITEM_LIST_TIMEOUT.as_millis()
            ),
        )
        .with_hint("re-run apicity setup 1password, or pass --no-verify")
        .with_meta(meta()));
    }
    if probe.code != 0 {
        return Err(CliError::new(
            CliErrorCode::Auth,
            format!(
                "1Password rejected vault {vault} or the service-account token: {}",
                describe_op_failure(&probe, Some(&resolved))
            ),
        )
        .with_hint(
            "fix the vault or the token, then re-run apicity setup 1password or run: \
             apicity doctor",
        )
        .with_meta(meta()));
    }
    Ok(())
}

/// Save the pair, then check it. The token is written as it was given, so
/// the `env:VAR` form keeps the secret itself off the disk.
pub fn setup_one_password(
    session: &Session,
    flags: &CredentialFlags,
    verify: bool,
) -> CliResult<Value> {
    let vault = setting(
        flags.op_vault.as_deref(),
        "--op-vault",
        VARIABLES[0],
        session,
    )?;
    let token = setting(
        flags.op_token.as_deref(),
        "--op-token",
        VARIABLES[1],
        session,
    )?;
    one_line("--op-vault", &vault)?;
    one_line("--op-token", &token)?;

    let env_file = locate_env_file(session, &session.env, flags).path;
    let assignments = [
        (VARIABLES[0].to_string(), vault.clone()),
        (VARIABLES[1].to_string(), token.clone()),
    ];
    edit_env_file(&env_file, |content| {
        set_env_file_assignments(content, &assignments)
    })?;
    if verify {
        verify_pair(session, &vault, &token, &env_file)?;
    }
    Ok(json!({
        "env_file": env_file,
        "variables": VARIABLES,
        "vault": vault,
        "verified": verify,
    }))
}

/// Delete the lines that assign the two variables, and nothing else.
pub fn remove_one_password_setup(session: &Session, flags: &CredentialFlags) -> CliResult<Value> {
    let env_file = locate_env_file(session, &session.env, flags).path;
    let mut removed: Vec<String> = Vec::new();
    if Path::new(&env_file).exists() {
        edit_env_file(&env_file, |content| {
            let edit = remove_env_file_assignments(content, &VARIABLES);
            removed = edit.removed;
            edit.content
        })?;
    }
    Ok(json!({"env_file": env_file, "removed": removed}))
}
