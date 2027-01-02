//! Where a provider's credential comes from: the process environment, the
//! env file, an `op://` reference, or the 1Password vault convention.

use std::path::Path;

use indexmap::IndexMap;

use crate::args::GlobalFlags;
use crate::env_file::{
    apply_env_file_entries, env_file_references, is_op_reference, parse_env_file, read_env_file,
    EnvFileEntry,
};
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::jstext::node_join;
use crate::one_password::{fill_one_password_env, resolve_one_password_references};
use crate::providers::{is_credential_optional, provider_info};
use crate::session::{Env, Session};

/// This provider's credential variables, primary first. Names only — a
/// caller that prints these must never print their values.
pub fn provider_env_vars(name: &str) -> Vec<&'static str> {
    let Some(info) = provider_info(name) else {
        return Vec::new();
    };
    std::iter::once(info.env_var)
        .chain(info.extra_env_vars.iter().copied())
        .filter(|env_var| !env_var.is_empty())
        .collect()
}

/// The credential flags, as the command line gave them.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct CredentialFlags {
    pub env_file: Option<String>,
    pub op_vault: Option<String>,
    pub op_token: Option<String>,
}

impl CredentialFlags {
    pub fn from_global(flags: &GlobalFlags) -> Self {
        Self {
            env_file: flags.env_file.clone(),
            op_vault: flags.op_vault.clone(),
            op_token: flags.op_token.clone(),
        }
    }
}

/// The env file a call falls back to when no flag or variable names one.
pub fn default_env_file_path(session: &Session) -> String {
    node_join(&[&session.home(), ".config", "apicity", ".env"])
}

/// Where a command finds its env file.
#[derive(Debug, Clone, PartialEq)]
pub struct EnvFileLocation {
    pub path: String,
    /// True when `--env-file` or `APICITY_ENV_FILE` named it, so a call that
    /// cannot read it fails; false for the default path, read only if
    /// present.
    pub named: bool,
}

/// The env file a call loads, `setup 1password` writes and discovery reads:
/// `--env-file`, else a non-empty `APICITY_ENV_FILE`, else
/// `~/.config/apicity/.env`.
pub fn locate_env_file(session: &Session, env: &Env, flags: &CredentialFlags) -> EnvFileLocation {
    let named = flags
        .env_file
        .as_deref()
        .or_else(|| env.get("APICITY_ENV_FILE"));
    match named {
        Some(path) if !path.is_empty() => EnvFileLocation {
            path: path.to_string(),
            named: true,
        },
        _ => EnvFileLocation {
            path: default_env_file_path(session),
            named: false,
        },
    }
}

/// Where a 1Password setting was found.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SettingSource {
    Flag,
    Environment,
    EnvFile,
}

impl SettingSource {
    pub fn as_str(self) -> &'static str {
        match self {
            SettingSource::Flag => "flag",
            SettingSource::Environment => "environment",
            SettingSource::EnvFile => "env file",
        }
    }
}

/// One 1Password setting, and where it was found.
#[derive(Debug, Clone, PartialEq)]
pub struct CredentialSetting {
    /// As written: a token is never resolved when it is read here.
    pub value: String,
    pub source: SettingSource,
}

/// Everything the CLI knows, offline, about where credentials come from.
#[derive(Debug, Clone)]
pub struct CredentialSources {
    /// The env file a call would load, whether or not it could be read.
    pub env_file: EnvFileLocation,
    /// A copy of the environment with the env file's literals applied
    /// exactly as a call applies them.
    pub env: Env,
    /// The env file's `op://` references, first occurrence per variable.
    pub references: IndexMap<String, String>,
    pub vault: Option<CredentialSetting>,
    pub token: Option<CredentialSetting>,
}

fn read_env_file_entries(path: &str) -> Vec<EnvFileEntry> {
    match std::fs::read(path) {
        Ok(bytes) => parse_env_file(&String::from_utf8_lossy(&bytes)),
        Err(_) => Vec::new(),
    }
}

/// A setting the way a call picks it — the flag when one was given, else the
/// environment with the env file applied — labelled with where it came from.
fn credential_setting(
    flag: Option<&str>,
    name: &str,
    env: &Env,
    merged: &Env,
) -> Option<CredentialSetting> {
    let value = flag
        .or_else(|| merged.get(name))
        .filter(|value| !value.is_empty())?;
    let source = if flag.is_some() {
        SettingSource::Flag
    } else if env.get(name) == Some(value) {
        SettingSource::Environment
    } else {
        SettingSource::EnvFile
    };
    Some(CredentialSetting {
        value: value.to_string(),
        source,
    })
}

/// Read what a call would read, without doing anything a call does.
///
/// It never fails, never changes the environment and never runs `op`: an
/// env file that is absent or unreadable contributes nothing. `providers`,
/// `commands`, `describe` and doctor all answer "configured" from this, so
/// the persisted setup counts everywhere it counts for a call.
pub fn read_credential_sources(session: &Session, flags: &CredentialFlags) -> CredentialSources {
    let env = &session.env;
    let env_file = locate_env_file(session, env, flags);
    let entries = read_env_file_entries(&env_file.path);
    let mut merged = env.clone();
    apply_env_file_entries(&entries, &mut merged);
    let vault = credential_setting(flags.op_vault.as_deref(), "APICITY_OP_VAULT", env, &merged);
    let token = credential_setting(
        flags.op_token.as_deref(),
        "APICITY_OP_SERVICE_TOKEN",
        env,
        &merged,
    );
    CredentialSources {
        env_file,
        env: merged,
        references: env_file_references(&entries),
        vault,
        token,
    }
}

/// Supplied by a process value, an env-file literal or an unresolved
/// reference.
pub fn is_variable_supplied(sources: &CredentialSources, env_var: &str) -> bool {
    sources.env.is_set(env_var) || sources.references.contains_key(env_var)
}

/// Would a call build this provider from `env` as it stands? Mirrors the
/// conditions under which the provider is refused for want of a credential.
pub fn is_provider_configured_in(name: &str, env: &Env) -> bool {
    if provider_info(name).is_none() {
        return false;
    }
    if is_credential_optional(name) {
        return true;
    }
    provider_env_vars(name)
        .iter()
        .all(|env_var| env.is_set(env_var))
}

/// Does the CLI know where each of this provider's credentials comes from?
/// A process value, an env-file literal, an `op://` reference in either, or
/// the vault convention when a vault and a token are both configured, all
/// count. Answering reads `sources` alone: no `op` is spawned.
pub fn is_provider_configured(name: &str, sources: &CredentialSources) -> bool {
    if provider_info(name).is_none() {
        return false;
    }
    if is_credential_optional(name) {
        return true;
    }
    if sources.vault.is_some() && sources.token.is_some() {
        return true;
    }
    provider_env_vars(name)
        .iter()
        .all(|env_var| is_variable_supplied(sources, env_var))
}

fn required_env(name: &str, env: &Env) -> CliResult<String> {
    if name.is_empty() {
        return Err(CliError::usage("--op-token env reference is empty."));
    }
    match env.truthy(name) {
        Some(value) => Ok(value.to_string()),
        None => Err(CliError::usage(format!(
            "--op-token env reference {name} is not set."
        ))),
    }
}

/// Accept a service-account token in four forms: a literal token, `env:VAR`,
/// `$VAR`, and a bare variable name.
pub fn resolve_service_token(token_or_ref: Option<&str>, env: &Env) -> CliResult<Option<String>> {
    let Some(token_or_ref) = token_or_ref.filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    if let Some(name) = token_or_ref.strip_prefix("env:") {
        return required_env(name, env).map(Some);
    }
    if let Some(name) = token_or_ref.strip_prefix('$') {
        return required_env(name, env).map(Some);
    }
    Ok(Some(
        env.get(token_or_ref).unwrap_or(token_or_ref).to_string(),
    ))
}

/// The variable names to name in an `auth` hint: "S3_ACCESS_KEY_ID and
/// S3_SECRET_ACCESS_KEY" reads as an instruction.
pub fn describe_env_vars(name: &str) -> String {
    let vars = provider_env_vars(name);
    match vars.split_last() {
        None => "no credential".to_string(),
        Some((only, [])) => only.to_string(),
        Some((last, rest)) => format!("{} and {last}", rest.join(", ")),
    }
}

/// The env file's assignments, as a call reads them: a named file must be
/// readable, the default one is read only when it exists.
fn call_env_file_entries(location: &EnvFileLocation) -> CliResult<Vec<EnvFileEntry>> {
    if location.named {
        return read_env_file(&location.path)
            .map(|content| parse_env_file(&content))
            .map_err(|message| {
                CliError::usage(message)
                    .with_hint("check the --env-file path, or unset APICITY_ENV_FILE")
            });
    }
    if !Path::new(&location.path).exists() {
        return Ok(Vec::new());
    }
    read_env_file(&location.path)
        .map(|content| parse_env_file(&content))
        .map_err(|message| CliError::new(CliErrorCode::Api, message))
}

/// The `op://` references of the addressed provider's variables: the process
/// environment's before the env file's.
fn provider_references(
    provider: &str,
    env: &Env,
    file_references: &IndexMap<String, String>,
) -> IndexMap<String, String> {
    let settings = provider_info(provider)
        .map(|info| info.settings_env_vars)
        .unwrap_or(&[]);
    let mut references = IndexMap::new();
    for env_var in provider_env_vars(provider)
        .into_iter()
        .chain(settings.iter().copied())
    {
        let value = env.get(env_var);
        let from_env = value.filter(|value| is_op_reference(value));
        if value.is_some_and(|value| !value.is_empty()) && from_env.is_none() {
            continue;
        }
        let reference = from_env.or_else(|| file_references.get(env_var).map(String::as_str));
        if let Some(reference) = reference {
            references.insert(env_var.to_string(), reference.to_string());
        }
    }
    references
}

/// Fill `session.env` with whatever the addressed provider needs. For each
/// of its variables the first source that has one wins:
///
/// 1. a literal already set in the process;
/// 2. a literal in the env file;
/// 3. an `op://` reference, the process environment's before the env
///    file's, all of them resolved in one `op inject`;
/// 4. for credentials only, the vault convention
///    `op://<vault>/<VAR>/password`, when a vault and a token are both
///    configured.
///
/// This is deliberately not a check that fails when nothing is configured:
/// a call must work with no env file and no vault at all.
pub fn resolve_credentials(
    provider: &str,
    flags: &CredentialFlags,
    session: &mut Session,
) -> CliResult<()> {
    let location = locate_env_file(session, &session.env, flags);
    let entries = call_env_file_entries(&location)?;
    apply_env_file_entries(&entries, &mut session.env);
    let env = &mut session.env;

    let vault = flags
        .op_vault
        .clone()
        .or_else(|| env.get("APICITY_OP_VAULT").map(str::to_string))
        .filter(|vault| !vault.is_empty());
    let token_ref = flags
        .op_token
        .clone()
        .or_else(|| env.get("APICITY_OP_SERVICE_TOKEN").map(str::to_string));
    let token = resolve_service_token(token_ref.as_deref(), env)?.filter(|token| !token.is_empty());
    // The vault convention needs both halves. A token alone is valid: it
    // authenticates `op://` references, which name their own vault.
    if vault.is_some() && token.is_none() {
        return Err(CliError::usage(
            "--op-token is required when --op-vault is set.",
        ));
    }

    let references = provider_references(provider, env, &env_file_references(&entries));
    if !references.is_empty() {
        resolve_one_password_references(&references, env, token.as_deref()).map_err(|message| {
            CliError::new(CliErrorCode::Auth, message)
                .with_hint("check the op:// reference and op's sign-in; see apicity doctor")
        })?;
    }

    let (Some(vault), Some(token)) = (vault, token) else {
        return Ok(());
    };
    // A call reads one provider's variables: reading every provider's would
    // cost a lookup per variable for endpoints that need none of them.
    fill_one_password_env(&vault, &token, &[provider], env).map_err(|message| {
        CliError::new(CliErrorCode::Auth, message)
            .with_hint(format!("check op://{vault}/<VAR>/password for {provider}"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session(pairs: &[(&str, &str)]) -> Session {
        Session {
            env: Env::from_pairs(pairs.iter().copied()),
            stdout_is_tty: false,
            cwd: "/".to_string(),
        }
    }

    #[test]
    fn env_var_lists_read_as_instructions() {
        assert_eq!(describe_env_vars("openai"), "OPENAI_API_KEY");
        assert_eq!(
            describe_env_vars("s3"),
            "S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY"
        );
        assert_eq!(
            describe_env_vars("b2"),
            "B2_ACCESS_KEY_ID, B2_SECRET_ACCESS_KEY and B2_REGION"
        );
        assert_eq!(describe_env_vars("binance"), "no credential");
    }

    #[test]
    fn the_env_file_is_located_by_flag_then_variable_then_home() {
        let session = session(&[("HOME", "/h"), ("APICITY_ENV_FILE", "/e/.env")]);
        let flagged = CredentialFlags {
            env_file: Some("/f/.env".to_string()),
            ..CredentialFlags::default()
        };
        assert_eq!(
            locate_env_file(&session, &session.env, &flagged).path,
            "/f/.env"
        );
        let from_env = locate_env_file(&session, &session.env, &CredentialFlags::default());
        assert_eq!(from_env.path, "/e/.env");
        assert!(from_env.named);
        let bare = session_without_env_file();
        let default = locate_env_file(&bare, &bare.env, &CredentialFlags::default());
        assert_eq!(
            default.path,
            node_join(&["/h", ".config", "apicity", ".env"])
        );
        assert!(!default.named);
    }

    fn session_without_env_file() -> Session {
        session(&[("HOME", "/h")])
    }

    #[test]
    fn a_service_token_resolves_in_each_of_its_forms() {
        let env = Env::from_pairs([("TOK", "secret")]);
        let resolve = |text: &str| resolve_service_token(Some(text), &env);
        assert_eq!(resolve("literal").unwrap().as_deref(), Some("literal"));
        assert_eq!(resolve("env:TOK").unwrap().as_deref(), Some("secret"));
        assert_eq!(resolve("$TOK").unwrap().as_deref(), Some("secret"));
        assert_eq!(resolve("TOK").unwrap().as_deref(), Some("secret"));
        assert_eq!(
            resolve("env:NOPE").unwrap_err().message,
            "--op-token env reference NOPE is not set."
        );
        assert_eq!(
            resolve("env:").unwrap_err().message,
            "--op-token env reference is empty."
        );
    }

    #[test]
    fn configured_counts_a_vault_with_a_token() {
        let session = session(&[("HOME", "/nonexistent-apicity-home")]);
        let bare = read_credential_sources(&session, &CredentialFlags::default());
        assert!(!is_provider_configured("openai", &bare));
        assert!(is_provider_configured("binance", &bare));
        let flags = CredentialFlags {
            op_vault: Some("v".to_string()),
            op_token: Some("t".to_string()),
            ..CredentialFlags::default()
        };
        let armed = read_credential_sources(&session, &flags);
        assert!(is_provider_configured("openai", &armed));
        assert!(!is_provider_configured("nope", &armed));
    }

    /// Runs `check` with a fake `op` first on `PATH`. `PATH` belongs to the
    /// whole test binary, so this starts the one test `name` again in a
    /// process of its own, and `check` runs there. It gets a function that
    /// writes what `op item list` prints and what `op inject` does.
    #[cfg(unix)]
    fn with_an_op_of_our_own(name: &str, check: impl FnOnce(&str, &dyn Fn(&str, &str))) {
        use std::os::unix::fs::PermissionsExt;
        use std::process::Command;
        const DIR: &str = "APICITY_TEST_OP_DIR";
        if let Ok(dir) = std::env::var(DIR) {
            let op = |titles: &str, inject: &str| {
                let script = format!(
                    "#!/bin/sh\ncase \"$1\" in\n  item) echo '{titles}' ;;\n  inject) {inject} ;;\nesac\n"
                );
                let path = format!("{dir}/op");
                std::fs::write(&path, script).unwrap();
                std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
            };
            return check(&dir, &op);
        }
        let dir = std::env::temp_dir().join(format!("apicity-{name}-{}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let output = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", &format!("credentials::tests::{name}")])
            .env(DIR, &dir)
            .env("PATH", format!("{}:/usr/bin:/bin", dir.display()))
            .output()
            .unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
        let said = String::from_utf8_lossy(&output.stdout);
        assert!(output.status.success(), "{said}");
        assert!(said.contains("1 passed"), "{said}");
    }

    #[cfg(unix)]
    const ANSWERS: &str = "echo >> \"${0%/*}/injected\"; sed -e \"s/{{.*}}/from-op/\" \"$3\"";

    /// What a call finds set after `provider` was resolved, of its own
    /// variables and those `file`, its env file, names. With `vault`, a vault
    /// and a token are set too.
    #[cfg(unix)]
    fn resolved(
        dir: &str,
        provider: &str,
        file: &str,
        vault: bool,
    ) -> (Option<String>, Vec<(String, String)>) {
        let env_file = format!("{dir}/keys.env");
        std::fs::write(&env_file, file).unwrap();
        let mut pairs = vec![("UNRELATED", "keep"), ("APICITY_ENV_FILE", &env_file)];
        if vault {
            pairs.push(("APICITY_OP_VAULT", "V"));
            pairs.push(("APICITY_OP_SERVICE_TOKEN", "t"));
        }
        let mut session = session(&pairs);
        let flags = CredentialFlags::default();
        let error = resolve_credentials(provider, &flags, &mut session).err();
        assert_eq!(session.env.get("UNRELATED"), Some("keep"));
        let settings = provider_info(provider).unwrap().settings_env_vars;
        let names: std::collections::BTreeSet<_> = provider_env_vars(provider)
            .into_iter()
            .chain(settings.iter().copied())
            .chain(file.lines().filter_map(|line| line.split('=').next()))
            .collect();
        let set = names.into_iter().filter_map(|name| {
            let value = session.env.get(name)?;
            Some((name.to_string(), value.to_string()))
        });
        (error.map(|error| error.message), set.collect())
    }

    #[cfg(unix)]
    fn from_op(names: &[&str]) -> Vec<(String, String)> {
        let mut names = names.to_vec();
        names.sort_unstable();
        let set = names
            .iter()
            .map(|name| (name.to_string(), "from-op".into()));
        set.collect()
    }

    /// cli-provider-settings, "does not export unresolved file references on
    /// failure" and "does not introduce a new … input", and
    /// cli-one-password-multiline, "rejects … output without exporting …". No
    /// command line can show a variable that stayed unset: the call has ended.
    /// Each failure is followed by an `op` that answers.
    #[cfg(unix)]
    #[test]
    fn a_failed_resolution_exports_nothing() {
        const FAILS: &str = "echo synthetic failure >&2; exit 1";
        with_an_op_of_our_own("a_failed_resolution_exports_nothing", |dir, op| {
            for (provider, name) in [
                ("s3", "S3_REGION"),
                ("s3", "S3_ENDPOINT"),
                ("b2", "B2_ENDPOINT"),
                ("flow2api", "FLOW2API_BASE_URL"),
                ("polymarket", "POLYMARKET_SIGNATURE_TYPE"),
            ] {
                let file = format!("{name}=op://Settings/item/field\n");
                op("[]", FAILS);
                let (error, set) = resolved(dir, provider, &file, false);
                assert!(error.unwrap().ends_with(": synthetic failure"));
                assert_eq!(set, [], "a setting was exported");
                op("[]", ANSWERS);
                let (error, set) = resolved(dir, provider, &file, false);
                assert_eq!((error, set), (None, from_op(&[name])));
            }

            // Two variables that are no input of their provider: `op` is not
            // asked for them, and where it is asked for the key beside them,
            // only the key is set.
            for (provider, name, key) in [
                ("fireworks", "FIREWORKS_ACCOUNT_ID", "FIREWORKS_API_KEY"),
                ("xai", "XAI_MANAGEMENT_API_KEY", "XAI_API_KEY"),
            ] {
                let alone = format!("{name}=op://V/item/field\n");
                let beside = format!("{alone}{key}=op://V/key/field\n");
                op("[]", FAILS);
                let (error, set) = resolved(dir, provider, &alone, false);
                assert_eq!(error, None, "op was asked for {name}");
                assert_eq!(set, [], "a new input was exported");
                let (error, set) = resolved(dir, provider, &beside, false);
                assert!(error.unwrap().ends_with(": synthetic failure"));
                assert_eq!(set, [], "a new input was exported");
                op("[]", ANSWERS);
                let (error, set) = resolved(dir, provider, &beside, false);
                assert_eq!((error, set), (None, from_op(&[key])));
            }

            let names = ["B2_ACCESS_KEY_ID", "B2_SECRET_ACCESS_KEY", "B2_REGION"];
            let titles = names.map(|name| format!("{{\"title\":\"{name}\"}}"));
            let titles = format!("[{}]", titles.join(","));
            let file = names.map(|name| format!("{name}=op://v/{name}/f\n"));
            for (file, vault) in [(file.concat(), false), (String::new(), true)] {
                for fault in [
                    // Every frame twice, the last one lost, another name, NUL.
                    format!("{ANSWERS}; {ANSWERS}"),
                    format!("{{ {ANSWERS}; }} | sed -e \"\\$d\""),
                    format!("{{ {ANSWERS}; }} | sed -e \"s/^B2_REGION=/OTHER_KEY=/\""),
                    "tr \"{\" \"\\000\" < \"$3\"".to_string(),
                ] {
                    op(&titles, &fault);
                    let (error, set) = resolved(dir, "b2", &file, vault);
                    let message = "1Password op inject returned malformed batch output.";
                    assert_eq!(error.as_deref(), Some(message), "{fault}");
                    assert_eq!(set, [], "a broken batch was exported");
                }
                op(&titles, ANSWERS);
                let (error, set) = resolved(dir, "b2", &file, vault);
                assert_eq!((error, set), (None, from_op(&names)));
            }
        });
    }

    /// cli-one-password, "skips a credential-optional provider's absent
    /// items", and cli-credentials, "runs a … call when the vault lacks its
    /// items": `op inject` is not run, nothing is set, and the call goes on.
    #[cfg(unix)]
    #[test]
    fn what_the_vault_lacks_is_not_exported() {
        with_an_op_of_our_own("what_the_vault_lacks_is_not_exported", |dir, op| {
            let injected = || std::fs::remove_file(format!("{dir}/injected")).is_ok();
            for provider in ["polymarket", "simplefunctions", "thesportsdb", "youtube"] {
                op("[{\"title\":\"OPENAI_API_KEY\"}]", ANSWERS);
                let (error, set) = resolved(dir, provider, "", true);
                assert_eq!(error, None, "{provider}");
                assert_eq!(set, [], "an absent item was exported");
                assert!(!injected(), "op inject ran for {provider}");

                let names = provider_env_vars(provider);
                let titles = names
                    .iter()
                    .map(|name| format!("{{\"title\":\"{name}\"}}"))
                    .collect::<Vec<_>>();
                op(&format!("[{}]", titles.join(",")), ANSWERS);
                let (error, set) = resolved(dir, provider, "", true);
                assert_eq!((error, set), (None, from_op(&names)));
                assert!(injected(), "op inject did not run for {provider}");
            }
        });
    }

    /// cli-one-password, "decides per provider when one fill names several".
    /// A call names one provider, so only a test gives a list.
    #[cfg(unix)]
    #[test]
    fn one_fill_decides_for_each_of_its_providers() {
        with_an_op_of_our_own("one_fill_decides_for_each_of_its_providers", |_, op| {
            let fill = |title: &str| {
                op(&format!("[{{\"title\":\"{title}\"}}]"), ANSWERS);
                let mut env = Env::from_pairs([]);
                let filled = fill_one_password_env("V", "t", &["openai", "youtube"], &mut env);
                let set = ["OPENAI_API_KEY", "YOUTUBE_ACCESS_TOKEN"]
                    .map(|name| env.get(name).map(str::to_string));
                (filled, set)
            };
            let (filled, set) = fill("OPENAI_API_KEY");
            assert_eq!(filled, Ok(()));
            assert_eq!(set, [Some("from-op".to_string()), None]);
            let (filled, set) = fill("YOUTUBE_ACCESS_TOKEN");
            let missing = filled.unwrap_err();
            assert!(missing.starts_with("Missing 1Password secret for OPENAI_API_KEY."));
            assert_eq!(set, [None, None]);
        });
    }
}
