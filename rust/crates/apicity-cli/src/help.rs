//! `apicity help <topic>`: the four topics and their text.

use crate::credentials::provider_env_vars;
use crate::envelope::Writer;
use crate::errors::CliErrorCode;
use crate::jstext::pad_end;
use crate::providers::{is_credential_optional, PROVIDERS};

pub const HELP_TOPICS: [&str; 4] = ["output", "exit-codes", "environment", "agents"];

/// The exit-code table, grouped by status: a caller branching on `code`
/// reads the left column, a shell script the right one.
pub fn exit_code_table() -> String {
    let mut rows: Vec<(i32, Vec<&'static str>)> = Vec::new();
    for code in CliErrorCode::ALL {
        match rows.iter_mut().find(|(exit, _)| *exit == code.exit()) {
            Some((_, codes)) => codes.push(code.as_str()),
            None => rows.push((code.exit(), vec![code.as_str()])),
        }
    }
    rows.sort_by_key(|(exit, _)| *exit);
    let joined: Vec<(i32, String)> = rows
        .into_iter()
        .map(|(exit, codes)| (exit, codes.join(", ")))
        .collect();
    let width = joined
        .iter()
        .map(|(_, codes)| codes.len())
        .max()
        .unwrap_or(0);
    let mut lines = vec![
        format!("{}  exit", pad_end("code", width)),
        format!("{}  0", pad_end("0", width)),
    ];
    for (exit, codes) in joined {
        lines.push(format!("{}  {exit}", pad_end(&codes, width)));
    }
    lines.join("\n")
}

/// The providers discovery reports as configured whatever the sources hold,
/// split by whether they read a variable at all. Derived, so the topic
/// cannot fall behind the table.
fn always_configured_rows() -> Vec<String> {
    let mut always: Vec<&str> = PROVIDERS
        .iter()
        .map(|info| info.name)
        .filter(|name| is_credential_optional(name))
        .collect();
    always.sort_unstable();
    let keyless: Vec<&str> = always
        .iter()
        .copied()
        .filter(|name| provider_env_vars(name).is_empty())
        .collect();
    let optional: Vec<&str> = always
        .iter()
        .copied()
        .filter(|name| !provider_env_vars(name).is_empty())
        .collect();
    vec![
        format!("  no credential         {}", keyless.join(", ")),
        format!("  optional credential   {}", optional.join(", ")),
    ]
}

const OUTPUT_TEXT: &str = "apicity help output — what a command prints

Success goes to stdout, failure to stderr, and never both for one
invocation. Whenever stdout is not a terminal — a pipe, a file, an
agent — or `--json` is passed, a failure is exactly one JSON document:

  {\"ok\": false, \"error\": \"...\", \"code\": \"...\", \"hint\": \"...\"}

`code` is the stable contract — see `apicity help exit-codes`. `hint`,
when present, is one line naming what to run or set next. At a terminal
without `--json` the same failure prints as `Error:` and `hint:` lines,
on stderr, with the same exit status.

Success follows the same rule. Piped or with `--json`, a call,
`doctor`, `setup`, `skill install` and the discovery commands
(`commands`, `describe`, `providers`) print one JSON document, with
the result under `data`:

  {\"ok\": true, \"data\": ..., \"summary\": \"...\"}

`--quiet` prints `data` alone, compactly with `--json`. At a terminal
without `--json`, `commands` and `providers` print an aligned table
and `describe` a text block, meant for a human reader.";

const ENVIRONMENT_HEAD: &str = "apicity help environment — credentials and configuration

Every provider reads its credential from the environment. Run
`apicity providers` for the env var names and which are set; the CLI
prints names only and never a value.

A call fills the addressed provider's variables, and no other
provider's; for each variable the first source that has one wins:

  1. a value already set in the process environment
  2. a literal in the env file: --env-file, else APICITY_ENV_FILE,
     else ~/.config/apicity/.env
  3. an op://<vault>/<item>/<field> reference, in the environment or
     the env file (the `op run --env-file` format); all of a call's
     references resolve in one `op inject`, with the configured token
     or op's own sign-in
  4. the vault convention op://<vault>/<VAR>/password, when --op-vault
     and --op-token (APICITY_OP_VAULT, APICITY_OP_SERVICE_TOKEN) are
     both set

Persist the vault and token once, and every later call uses them:

  apicity setup 1password --op-vault <vault> --op-token env:<VAR>

`env:<VAR>` stores the name of the variable that holds the token, so
the token itself never touches the file. `apicity doctor` checks it.

These providers are always reported as configured, whatever the
sources above hold:
";

const ENVIRONMENT_TAIL: &str = "
Any other provider is reported as configured when each of its variables
has a source above. That check never runs `op`.

`apicity commands` and `apicity describe` need no credential: they read
a generated catalog rather than calling upstream.

Other variables the CLI reads:

  APICITY_HAR_CAPTURE           all, failures or off (default off)
  APICITY_HAR_DIR               capture dir (default ~/.config/apicity/har)
  --capture-har [all|failures]  endpoint-only override; bare means all
  apicity har list|show|scrub   inspect captures; scrub --check before sharing
  apicity har report <path...> [--provider p[,p]] [--endpoint dot.path]
    [--since iso] [--baseline dir | --no-baseline] [--json]
    Markdown even when redirected; --json emits the versioned report envelope.
  apicity har cost <path...> [--provider p[,p]] [--endpoint dot.path]
    [--model m] [--since iso] [--tolerance 0.02] [--json]
    Estimate against actual per endpoint and model, with rate corrections.
  APICITY_OUTPUT_DIR            where media lands, as --output-dir
  CLAUDE_PROJECT_DIR            where media lands when neither is set
  APICITY_PAYGATE_SECRET_FILE   arms the pay gate, as --paygate-secret-file
  APICITY_PAYGATE_GRANT_DIR     where provider grants live (default ~/.config/apicity/paygate-grants)
  APICITY_PAYGATE_LEDGER_DIR    consumed-OTP ledger dir (default ~/.config/apicity/paygate-consumed)
  APICITY_SETUP_AGENT           which agent `apicity setup agents` connects";

const AGENTS_TEXT: &str = "apicity help agents — using this CLI from an agent

Discovery is three steps, all of them offline:

  apicity providers --json              which providers exist and are set
  apicity commands --provider <p> --json   that provider's endpoints
  apicity describe <p> <dotPath> --json    one endpoint in full

`describe` answers the request schema, a recorded example payload and
the call shape. Read both parameter lists: `pathParams` are positional
arguments and `requestParams` are properties of the request object.
Passing one where the other belongs is the single most common mistake.

A dotPath carrying more than one method exits `ambiguous` (8) until you
pass `--method`.";

fn exit_codes_text() -> String {
    [
        "apicity help exit-codes — every status the CLI returns".to_string(),
        String::new(),
        exit_code_table(),
        String::new(),
        "Branch on the `code` field of the error envelope, not on the number:".to_string(),
        "several codes share a status and the numbers may gain siblings.".to_string(),
    ]
    .join("\n")
}

fn environment_text() -> String {
    format!(
        "{ENVIRONMENT_HEAD}\n{}\n{ENVIRONMENT_TAIL}",
        always_configured_rows().join("\n")
    )
}

/// The text of one topic; `None` for a name that is not a topic.
pub fn help_topic_text(topic: &str) -> Option<String> {
    match topic {
        "output" => Some(OUTPUT_TEXT.to_string()),
        "exit-codes" => Some(exit_codes_text()),
        "environment" => Some(environment_text()),
        "agents" => Some(AGENTS_TEXT.to_string()),
        _ => None,
    }
}

pub fn print_help_topic(writer: &mut Writer, topic: &str) -> bool {
    match help_topic_text(topic) {
        Some(text) => {
            writer.out(&text);
            true
        }
        None => false,
    }
}

/// The one-line pointer usage prints under its command list.
pub fn help_topics_line() -> String {
    format!(
        "Help topics: {} — run \"apicity help <topic>\".",
        HELP_TOPICS.join(", ")
    )
}
