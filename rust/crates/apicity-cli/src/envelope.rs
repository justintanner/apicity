//! The two output streams and the one rule that decides what goes on them.
//!
//! `--json`, or a stdout that is not a terminal, selects the envelopes: a
//! success is one pretty JSON document on stdout, a failure one compact JSON
//! line on stderr. A terminal without `--json` gets the data alone, and a
//! failure as `Error:` and `hint:` lines.

use std::io::{self, Write};

use serde_json::{Map, Value};

use crate::commands::BUILTIN_COMMANDS;
use crate::errors::CliError;
use crate::help::help_topics_line;
use crate::json_text::{compact, pretty};
use crate::jstext::pad_end;
use crate::patient::Patient;
use crate::session::Session;

/// Stdout and stderr. Stdout is buffered and flushed before anything goes to
/// stderr and at exit, so lines keep the order they were written in.
pub struct Writer {
    out: io::BufWriter<Patient<io::Stdout>>,
    /// Why some of the output did not reach stdout, for example a full disk.
    lost: Option<io::Error>,
}

impl Default for Writer {
    fn default() -> Self {
        Self::new()
    }
}

impl Writer {
    pub fn new() -> Self {
        Self {
            out: io::BufWriter::with_capacity(64 * 1024, Patient(io::stdout())),
            lost: None,
        }
    }

    /// Remember the first failure. A reader that closed the pipe has all it
    /// wants, so that is none.
    fn note(&mut self, result: io::Result<()>) {
        let failure = result
            .err()
            .filter(|error| error.kind() != io::ErrorKind::BrokenPipe);
        if self.lost.is_none() {
            self.lost = failure;
        }
    }

    /// One line on stdout.
    pub fn out(&mut self, text: &str) {
        self.raw(text);
        self.raw("\n");
    }

    /// Bytes on stdout exactly as given, with no newline added.
    pub fn raw(&mut self, text: &str) {
        let written = self.out.write_all(text.as_bytes());
        self.note(written);
    }

    /// One line on stderr. There is nowhere to say that this one failed.
    pub fn err(&mut self, text: &str) {
        self.flush();
        let mut stderr = Patient(io::stderr().lock());
        let _ = stderr.write_all(text.as_bytes());
        let _ = stderr.write_all(b"\n");
    }

    fn flush(&mut self) {
        let flushed = self.out.flush();
        self.note(flushed);
    }

    /// Write what is still held back, and answer the exit status: a command
    /// that succeeded has failed after all when its output was lost.
    pub fn finish(mut self, code: i32) -> i32 {
        self.flush();
        let Some(error) = self.lost.take() else {
            return code;
        };
        self.err(&format!(
            "[apicity] fatal: the output could not be written: {error}"
        ));
        if code == 0 {
            1
        } else {
            code
        }
    }
}

/// The inputs of the output decision for one command.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OutputRule {
    pub json: bool,
    pub quiet: bool,
    /// `--json`, or a stdout that is not a terminal.
    pub machine: bool,
}

impl OutputRule {
    pub fn new(json: bool, quiet: bool, stdout_is_tty: bool) -> Self {
        Self {
            json,
            quiet,
            machine: json || !stdout_is_tty,
        }
    }
}

/// What a success envelope may carry beside its data.
#[derive(Debug, Clone, Default)]
pub struct SuccessExtras {
    pub summary: Option<String>,
    pub meta: Option<Map<String, Value>>,
}

/// `JSON.stringify(data, undefined, 2)`, where no data at all is the text
/// `undefined`, as `String(undefined)` gives it.
fn pretty_data(data: Option<&Value>) -> String {
    data.map(pretty).unwrap_or_else(|| "undefined".to_string())
}

fn compact_data(data: Option<&Value>) -> String {
    data.map(compact).unwrap_or_else(|| "undefined".to_string())
}

fn success_envelope(data: Option<&Value>, extras: &SuccessExtras) -> Value {
    let mut envelope = Map::new();
    envelope.insert("ok".to_string(), Value::Bool(true));
    // An endpoint that returns nothing has no `data` key at all.
    if let Some(data) = data {
        envelope.insert("data".to_string(), data.clone());
    }
    if let Some(summary) = &extras.summary {
        envelope.insert("summary".to_string(), Value::String(summary.clone()));
    }
    if let Some(meta) = &extras.meta {
        envelope.insert("meta".to_string(), Value::Object(meta.clone()));
    }
    Value::Object(envelope)
}

/// Print a success under the output rule and answer exit status 0.
///
/// `--quiet` is the "just the data" escape hatch in both modes; with
/// `--json` it is compact, one line a shell can hand to another program.
pub fn success(
    writer: &mut Writer,
    rule: &OutputRule,
    data: Option<&Value>,
    extras: &SuccessExtras,
) -> i32 {
    if rule.quiet {
        let text = if rule.json {
            compact_data(data)
        } else {
            pretty_data(data)
        };
        writer.out(&text);
        return 0;
    }
    if !rule.machine {
        writer.out(&pretty_data(data));
        return 0;
    }
    writer.out(&pretty(&success_envelope(data, extras)));
    0
}

/// The failure envelope: `{ok: false, error, code, hint?, meta?}`.
pub fn error_envelope(error: &CliError) -> Value {
    let mut envelope = Map::new();
    envelope.insert("ok".to_string(), Value::Bool(false));
    envelope.insert("error".to_string(), Value::String(error.message.clone()));
    envelope.insert(
        "code".to_string(),
        Value::String(error.code.as_str().to_string()),
    );
    if let Some(hint) = &error.hint {
        envelope.insert("hint".to_string(), Value::String(hint.clone()));
    }
    if let Some(meta) = &error.meta {
        envelope.insert("meta".to_string(), Value::Object(meta.clone()));
    }
    Value::Object(envelope)
}

/// Print a failure under the output rule and answer its exit status.
pub fn failure(writer: &mut Writer, rule: &OutputRule, error: &CliError) -> i32 {
    if rule.machine {
        writer.err(&compact(&error_envelope(error)));
        return error.exit();
    }
    writer.err(&format!("Error: {}", error.message));
    if let Some(hint) = &error.hint {
        writer.err(&format!("hint: {hint}"));
    }
    error.exit()
}

/// The text `apicity`, `apicity help` and `apicity --help` print.
pub fn usage_text() -> String {
    let width = BUILTIN_COMMANDS
        .iter()
        .map(|command| command.name.len())
        .max()
        .unwrap_or(0);
    let mut lines: Vec<String> = vec![
        "apicity — command-line interface for every @apicity provider endpoint.".to_string(),
        String::new(),
        "Usage:".to_string(),
        "  apicity <command> [flags]".to_string(),
        String::new(),
        "Commands:".to_string(),
    ];
    for command in BUILTIN_COMMANDS {
        lines.push(format!(
            "  {}  {}",
            pad_end(command.name, width),
            command.summary
        ));
    }
    lines.push(String::new());
    lines.push(
        "  apicity <provider>            shorthand for: commands --provider <provider>".to_string(),
    );
    lines.push(String::new());
    lines.push(help_topics_line());
    lines.join("\n")
}

pub fn print_usage(writer: &mut Writer) {
    writer.out(&usage_text());
}

/// Where binary results and downloaded media land: `--output-dir`, else
/// `APICITY_OUTPUT_DIR`, else `CLAUDE_PROJECT_DIR` (set for every agent
/// session this CLI is meant to run inside), else the working directory.
pub fn resolve_output_directory(explicit: Option<&str>, session: &Session) -> String {
    if let Some(explicit) = explicit {
        return explicit.to_string();
    }
    if let Some(value) = session.env.get("APICITY_OUTPUT_DIR") {
        return value.to_string();
    }
    if let Some(value) = session.env.get("CLAUDE_PROJECT_DIR") {
        return value.to_string();
    }
    session.cwd.clone()
}
