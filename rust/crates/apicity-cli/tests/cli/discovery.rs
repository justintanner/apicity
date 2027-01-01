//! Tier 2, differential: `commands`, `describe` and `providers`, endpoint
//! selection and its errors, and where "configured" comes from. Each case
//! runs on the TypeScript CLI and on the Rust CLI; stdout, stderr and the
//! exit status must be equal.
//!
//! There are thousands of cases, one per endpoint and form, so the
//! TypeScript CLI answers them in batches (`common/oracle.rs`); the Rust CLI
//! runs once per case.

#![cfg(unix)]

use crate::common;
use common::oracle::Oracle;
use common::{both_forms, case, line, Case};
use serde_json::Value;

static ORACLE: Oracle = Oracle::new(module_path!());

/// One catalog row, as the TypeScript CLI's `commands --json` lists it.
struct Row {
    provider: String,
    dot_path: String,
    method: String,
}

/// The catalog the TypeScript CLI lists: the source of truth for which
/// endpoints exist.
fn oracle_rows() -> Vec<Row> {
    let outcomes = ORACLE.run_typescript_batch(&[line("commands --json --quiet")]);
    let outcome = &outcomes[0];
    assert_eq!(outcome.code, 0, "the TypeScript CLI must list its commands");
    let parsed: Value =
        serde_json::from_str(&outcome.stdout).expect("commands --json --quiet prints JSON");
    let text = |row: &Value, key: &str| row[key].as_str().unwrap_or_default().to_string();
    parsed
        .as_array()
        .expect("commands prints an array")
        .iter()
        .map(|row| Row {
            provider: text(row, "provider"),
            dot_path: text(row, "dotPath"),
            method: text(row, "method"),
        })
        .collect()
}

fn providers_of(rows: &[Row]) -> Vec<String> {
    let mut names: Vec<String> = Vec::new();
    for row in rows {
        if !names.contains(&row.provider) {
            names.push(row.provider.clone());
        }
    }
    names
}

#[test]
fn commands_lists_the_same_catalog_in_every_form() {
    let cases: Vec<Case> = [
        "commands",
        "commands --json",
        "commands --quiet",
        "commands --json --quiet",
        "commands extra words",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same_batched("commands", both_forms(cases));
}

#[test]
fn commands_per_provider_is_the_same_for_every_provider() {
    let rows = oracle_rows();
    let providers = providers_of(&rows);
    assert!(providers.len() >= 38, "the catalog names every provider");
    let mut cases = Vec::new();
    for provider in &providers {
        cases.push(case(&["commands", "--provider", provider]));
        cases.push(case(&["commands", "--provider", provider]).tty());
        cases.push(case(&[
            "commands",
            "--provider",
            provider,
            "--json",
            "--quiet",
        ]));
        cases.push(case(&[
            "commands",
            &format!("--provider={provider}"),
            "--quiet",
        ]));
        // The shorthand: a provider alone lists its commands.
        cases.push(case(&[provider]));
        cases.push(case(&[provider]).tty());
        cases.push(case(&[provider, "--json"]));
        cases.push(case(&[provider, "--quiet"]).tty());
    }
    for unknown in ["nope", "OpenAI", "", "openai,xai"] {
        cases.push(case(&["commands", "--provider", unknown]));
        cases.push(case(&["commands", "--provider", unknown, "--json"]).tty());
    }
    ORACLE.assert_same_batched("commands --provider", cases);
}

#[test]
fn describe_is_the_same_for_every_endpoint_as_json() {
    let rows = oracle_rows();
    assert!(rows.len() > 2000, "the catalog holds every endpoint");
    let cases: Vec<Case> = rows
        .iter()
        .map(|row| {
            case(&[
                "describe",
                &row.provider,
                &row.dot_path,
                "--method",
                &row.method,
            ])
        })
        .collect();
    ORACLE.assert_same_batched("describe (envelope)", cases);
}

#[test]
fn describe_is_the_same_for_every_endpoint_at_a_terminal() {
    let rows = oracle_rows();
    let cases: Vec<Case> = rows
        .iter()
        .map(|row| {
            case(&[
                "describe",
                &row.provider,
                &row.dot_path,
                "--method",
                &row.method,
            ])
            .tty()
        })
        .collect();
    ORACLE.assert_same_batched("describe (terminal text)", cases);
}

#[test]
fn describe_without_a_method_selects_or_refuses_the_same() {
    let rows = oracle_rows();
    let mut seen: Vec<(String, String)> = Vec::new();
    let mut cases = Vec::new();
    for row in &rows {
        let key = (row.provider.clone(), row.dot_path.clone());
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        let shared = rows
            .iter()
            .filter(|other| other.provider == row.provider && other.dot_path == row.dot_path)
            .count();
        // Every dotPath several methods share, and one in eight of the rest.
        if shared > 1 || seen.len().is_multiple_of(8) {
            cases.push(case(&["describe", &row.provider, &row.dot_path]));
            cases.push(case(&["describe", &row.provider, &row.dot_path, "--quiet"]).tty());
        }
    }
    assert!(cases.len() > 300, "the sample covers the shared dotPaths");
    ORACLE.assert_same_batched("describe without --method", cases);
}

#[test]
fn describe_output_flags_and_selection_errors_are_the_same() {
    let cases: Vec<Case> = [
        "describe openai v1.chat.completions",
        "describe openai v1.chat.completions --json",
        "describe openai v1.chat.completions --method POST",
        "describe openai v1.chat.completions --method POST --json",
        "describe openai v1.chat.completions --method POST --quiet",
        "describe openai v1.chat.completions --method POST --json --quiet",
        "describe openai v1.chat.completions --method post",
        "describe openai v1.chat.completions --method=Get",
        "describe openai v1.chat.completions --method HEAD",
        "describe openai v1.chat.completions --method HEAD --json",
        "describe openai v1.chat.completions --method WS",
        "describe openai v1.nope",
        "describe openai v1.nope --method GET",
        "describe openai v1.nope --json",
        "describe openai V1.MODELS",
        "describe openai v1",
        "describe openai v1.chat",
        "describe nope v1.models",
        "describe nope v1.models --method GET --json",
        "describe OpenAI v1.models",
        "describe openai realtime --method WS",
        "describe openai realtime",
        "describe xai v1.realtime",
        "describe anthropic v1.files --method POST",
        "describe anthropic v1.skills.create",
        "describe xai v1.files --method POST",
        "describe s3 object.get",
        "describe polymarket clob.order --method POST",
        "describe kie api.v1.jobs.createTask",
        "describe openai v1.files --method GET",
        "describe openai v1.files --method DELETE",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same_batched("describe flags and selection errors", both_forms(cases));
}

#[test]
fn providers_reports_the_same_without_credentials() {
    let cases: Vec<Case> = [
        "providers",
        "providers --json",
        "providers --quiet",
        "providers --json --quiet",
        "providers extra",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same_batched("providers without credentials", both_forms(cases));
}

/// A provider key no provider ever issued, for "configured" checks.
const FAKE: &str = "test-key";

#[test]
fn providers_reports_the_same_with_credentials_in_the_environment() {
    let cases = vec![
        line("providers").env("OPENAI_API_KEY", FAKE),
        line("providers --json")
            .env("OPENAI_API_KEY", FAKE)
            .env("XAI_API_KEY", FAKE),
        line("providers").env("OPENAI_API_KEY", ""),
        line("providers")
            .env("S3_ACCESS_KEY_ID", FAKE)
            .env("S3_SECRET_ACCESS_KEY", FAKE),
        line("providers").env("S3_ACCESS_KEY_ID", FAKE),
        line("providers")
            .env("B2_ACCESS_KEY_ID", FAKE)
            .env("B2_SECRET_ACCESS_KEY", FAKE)
            .env("B2_REGION", "us-west-004"),
        line("providers")
            .env("POLYMARKET_PRIVATE_KEY", FAKE)
            .env("POLYMARKET_API_KEY", FAKE)
            .env("POLYMARKET_API_SECRET", FAKE)
            .env("POLYMARKET_API_PASSPHRASE", FAKE),
        line("providers").env("POLYMARKET_PRIVATE_KEY", FAKE),
        line("providers")
            .env("GOOGLE_API_KEY", FAKE)
            .env("GOOGLE_OAUTH_TOKEN", FAKE)
            .env("FAL_API_KEY", FAKE)
            .env("FAL_ADMIN_API_KEY", FAKE),
        line("providers")
            .env("FLOW2API_API_KEY", FAKE)
            .env("FLOW2API_BASE_URL", "http://127.0.0.1:9"),
        line("providers --quiet")
            .env("YOUTUBE_API_KEY", FAKE)
            .env("THESPORTSDB_API_KEY", FAKE),
        line("commands --provider openai").env("OPENAI_API_KEY", FAKE),
        line("commands --provider s3 --json").env("S3_ACCESS_KEY_ID", FAKE),
        line("commands")
            .env("OPENAI_API_KEY", FAKE)
            .env("KIE_API_KEY", FAKE),
        line("describe openai v1.models --method GET").env("OPENAI_API_KEY", FAKE),
        line("describe xai v1.models").env("OPENAI_API_KEY", FAKE),
        line("openai").env("OPENAI_API_KEY", FAKE),
    ];
    ORACLE.assert_same_batched(
        "providers with credentials in the environment",
        both_forms(cases),
    );
}

const ENV_FILE: &str = "\
# a comment
OPENAI_API_KEY=test-key
export XAI_API_KEY=\"test-key\"
KIE_API_KEY='test-key'
ANTHROPIC_API_KEY=op://Vault/ANTHROPIC_API_KEY/password
FAL_API_KEY=
  ELEVENLABS_API_KEY = test-key
not an assignment
S3_ACCESS_KEY_ID=test-key
S3_SECRET_ACCESS_KEY=op://Vault/S3/secret
";

#[test]
fn providers_reports_the_same_from_an_env_file() {
    let named = "{sandbox}/home/keys.env";
    let cases = vec![
        case(&["providers", "--env-file", named]).file("home/keys.env", ENV_FILE),
        case(&["providers", &format!("--env-file={named}"), "--json"])
            .file("home/keys.env", ENV_FILE),
        case(&["providers"])
            .env("APICITY_ENV_FILE", named)
            .file("home/keys.env", ENV_FILE),
        // The flag wins over the variable.
        case(&["providers", "--env-file", named])
            .env("APICITY_ENV_FILE", "{sandbox}/home/other.env")
            .file("home/keys.env", ENV_FILE)
            .file("home/other.env", "TELEGRAM_BOT_TOKEN=test-key\n"),
        // The default file, in the home directory.
        case(&["providers"]).file("home/.config/apicity/.env", ENV_FILE),
        case(&["providers"])
            .env("APICITY_ENV_FILE", "")
            .file("home/.config/apicity/.env", ENV_FILE),
        // The process environment wins over the file.
        case(&["providers", "--env-file", named])
            .env("ANTHROPIC_API_KEY", FAKE)
            .env("OPENAI_API_KEY", "")
            .file("home/keys.env", ENV_FILE),
        // A file that is not there, a directory, an empty file.
        case(&["providers", "--env-file", "{sandbox}/home/missing.env"]),
        case(&["providers", "--env-file", "{sandbox}/home"]),
        case(&["providers", "--env-file", named]).file("home/keys.env", ""),
        case(&["providers"]).env("APICITY_ENV_FILE", "{sandbox}/home/missing.env"),
        case(&["commands", "--provider", "anthropic", "--env-file", named])
            .file("home/keys.env", ENV_FILE),
        case(&["describe", "s3", "object.get", "--env-file", named])
            .file("home/keys.env", ENV_FILE),
        case(&[
            "describe",
            "openai",
            "v1.models",
            "--env-file",
            "{sandbox}/home/missing.env",
        ]),
        case(&["anthropic", "--env-file", named]).file("home/keys.env", ENV_FILE),
        // A relative path is read from the working directory.
        case(&["providers", "--env-file", "keys.env"]).file("work/keys.env", ENV_FILE),
    ];
    ORACLE.assert_same_batched("providers from an env file", both_forms(cases));
}

#[test]
fn providers_reports_the_same_for_a_vault_and_a_token() {
    // Discovery only counts what the settings point at; it starts no
    // credential helper, and none is reachable on this PATH.
    let cases = vec![
        line("providers --op-vault Vault --op-token token"),
        line("providers --op-vault Vault"),
        line("providers --op-token token"),
        line("providers --op-vault=Vault --op-service-token=token --json"),
        line("providers")
            .env("APICITY_OP_VAULT", "Vault")
            .env("OP_SERVICE_ACCOUNT_TOKEN", "token"),
        line("providers").env("APICITY_OP_VAULT", "Vault"),
        line("providers --op-vault Vault").env("OP_SERVICE_ACCOUNT_TOKEN", "token"),
        line("providers --op-vault Vault --op-token env:OP_TOKEN").env("OP_TOKEN", "token"),
        line("providers --op-vault Vault --op-token env:OP_TOKEN"),
        line("providers").file(
            "home/.config/apicity/.env",
            "APICITY_OP_VAULT=Vault\nOP_SERVICE_ACCOUNT_TOKEN=token\n",
        ),
        line("commands --provider openai --op-vault Vault --op-token token"),
        line("describe openai v1.models --op-vault Vault --op-token token"),
    ];
    ORACLE.assert_same_batched("providers with a vault and a token", both_forms(cases));
}
