//! What the TypeScript CLI does with an exception nothing expected.
//!
//! It ends with `[apicity] fatal:` and a stack trace of Node's own. The Rust
//! CLI has no such trace: it reports the same message, with the same exit
//! status, the way it reports every other failure. The tests of commands
//! that can end that way put the TypeScript CLI's crash in those words
//! before they compare.

use serde_json::json;

use super::{Case, Outcome};

/// `TypeError: message` of a crash without the kind of the error.
fn message_of(stderr: &str) -> Option<&str> {
    let error = stderr.strip_prefix("[apicity] fatal: ")?.lines().next()?;
    let (kind, message) = error.split_once(": ")?;
    kind.ends_with("Error").then_some(message)
}

/// The same outcome, a crash replaced by the report of its message.
pub fn as_reported(case: &Case, outcome: Outcome) -> Outcome {
    let Some(message) = message_of(&outcome.stderr) else {
        return outcome;
    };
    let is_machine = !case.tty || case.args.iter().any(|arg| arg == "--json");
    let stderr = match is_machine {
        true => format!(
            "{}\n",
            json!({"ok": false, "error": message, "code": "api"})
        ),
        false => format!("Error: {message}\n"),
    };
    Outcome { stderr, ..outcome }
}
