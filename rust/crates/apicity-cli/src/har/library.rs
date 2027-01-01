//! `apicity har list`, `show` and `scrub`: look through the recordings of
//! the capture directory, and clean one that was edited or made elsewhere.

use std::path::Path;

use apicity_har::js::json::{stringify, stringify_pretty};
use apicity_har::scrub::{entries_of, scrub_har, unreadable};
use serde_json::{json, Map, Value};

use crate::envelope::{success, OutputRule, SuccessExtras, Writer};
use crate::errors::{CliError, CliResult};
use crate::har::arguments::{read_arguments, HarArguments};
use crate::har::capture_directory;
use crate::har::index::{indexed_path, read_index, text_of};
use crate::js_date::parse_date;
use crate::json_text::js_number;
use crate::jstext::node_resolve;
use crate::session::Session;
use crate::v8_json;
use apicity_node::fs::{read_text, write_text};

/// One of the three commands this module answers.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LibraryCommand {
    List,
    Show,
    Scrub,
}

impl LibraryCommand {
    pub fn parse(name: &str) -> Option<Self> {
        match name {
            "list" => Some(Self::List),
            "show" => Some(Self::Show),
            "scrub" => Some(Self::Scrub),
            _ => None,
        }
    }

    fn value_flags(self) -> &'static [&'static str] {
        match self {
            Self::List => &["dir", "since", "provider"],
            Self::Show => &["dir"],
            Self::Scrub => &[],
        }
    }

    fn switches(self) -> &'static [&'static str] {
        match self {
            Self::List => &["json", "failures"],
            Self::Show => &["json", "bodies"],
            Self::Scrub => &["json", "check"],
        }
    }
}

/// Why a file or the index could not be used, in Node's words.
fn unusable(reason: String) -> CliError {
    CliError::usage("could not read or update HAR captures").with_hint(reason)
}

fn is_since(row: &Value, since: Option<i64>) -> bool {
    since.is_none_or(|since| parse_date(text_of(row, "ts")).is_some_and(|ts| ts >= since))
}

/// The rows the flags ask for, the newest first.
fn chosen_rows(arguments: &HarArguments, directory: &str) -> CliResult<Vec<Value>> {
    let since = match arguments.values.get("since") {
        None => None,
        Some(text) => {
            Some(parse_date(text).ok_or_else(|| CliError::usage("--since needs an ISO date"))?)
        }
    };
    let provider = arguments.values.get("provider");
    let mut rows = read_index(directory).map_err(unusable)?;
    rows.retain(|row| {
        is_since(row, since)
            && provider.is_none_or(|provider| text_of(row, "provider") == provider)
            && (!arguments.switches.contains("failures") || text_of(row, "outcome") != "ok")
    });
    rows.sort_by(|left, right| text_of(right, "ts").cmp(text_of(left, "ts")));
    Ok(rows)
}

fn status_cell(row: &Value) -> String {
    match row.get("status") {
        None | Some(Value::Null) => "-".to_string(),
        Some(Value::Number(number)) => js_number(number),
        Some(Value::String(text)) => text.clone(),
        Some(other) => stringify(other),
    }
}

fn rows_text(rows: &[Value]) -> String {
    let mut lines = vec!["ts\tprovider\tendpoint\toutcome\tstatus\tfile".to_string()];
    lines.extend(rows.iter().map(|row| {
        let mut cells: Vec<String> = ["ts", "provider", "endpoint", "outcome"]
            .iter()
            .map(|field| text_of(row, field).to_string())
            .collect();
        cells.push(status_cell(row));
        cells.push(text_of(row, "file").to_string());
        cells.join("\t")
    }));
    lines.join("\n")
}

fn list(
    arguments: &HarArguments,
    directory: &str,
    rule: &OutputRule,
    writer: &mut Writer,
) -> CliResult<i32> {
    if !arguments.paths.is_empty() {
        return Err(CliError::usage("har list takes no positional arguments"));
    }
    let rows = chosen_rows(arguments, directory)?;
    if rule.machine {
        return Ok(success(
            writer,
            rule,
            Some(&Value::Array(rows)),
            &SuccessExtras::default(),
        ));
    }
    writer.out(&rows_text(&rows));
    Ok(0)
}

/// A file as it was named, or the recording with that call id or name.
fn find_recording(target: &str, directory: &str) -> CliResult<String> {
    if Path::new(target).exists() {
        return Ok(target.to_string());
    }
    let rows = read_index(directory).map_err(unusable)?;
    let row = rows
        .iter()
        .find(|row| text_of(row, "callId") == target || text_of(row, "file") == target)
        .ok_or_else(|| CliError::not_found(format!("capture not found: {target}")))?;
    indexed_path(directory, text_of(row, "file")).map_err(unusable)
}

fn read_recording(file: &str) -> Result<Value, String> {
    v8_json::parse(&read_text(file)?)
}

/// `parent.name.member`, or what JavaScript says when `parent.name` has no
/// members to read.
fn member<'a>(
    parent: &'a Value,
    name: &str,
    member: &str,
) -> Result<(&'a Value, Option<&'a Value>), String> {
    match parent.get(name) {
        Some(value) if !value.is_null() => Ok((value, value.get(member))),
        missing => Err(unreadable(missing, member)),
    }
}

/// One line of `show`: the request and its answer without their bodies,
/// unless they are asked for.
fn entry_summary(entry: &Value, with_bodies: bool) -> Result<Value, String> {
    let (request, method) = member(entry, "request", "method")?;
    let (response, status) = member(entry, "response", "status")?;
    let (content, size) = member(response, "content", "size")?;
    let notes = entry.get("_apicity");
    let note = |name: &str| notes.and_then(|notes| notes.get(name));
    let bodies = [
        ("request", request.get("postData")),
        ("response", Some(content)),
    ];
    let mut summary = Map::new();
    for (name, value) in [
        ("method", method),
        ("url", request.get("url")),
        ("status", status),
        ("size", size),
        ("role", note("role")),
        ("pollRepeat", note("pollRepeat")),
    ]
    .into_iter()
    .chain(bodies.into_iter().filter(|_| with_bodies))
    {
        if let Some(value) = value {
            summary.insert(name.to_string(), value.clone());
        }
    }
    Ok(Value::Object(summary))
}

/// What a recording says about its call, then its exchanges. The call's
/// input is a request body too, and shown only with them.
fn recording_summary(file: &str, with_bodies: bool) -> Result<Value, String> {
    let mut har = read_recording(file)?;
    scrub_har(&mut har)?;
    let entries = entries_of(&mut har)?
        .iter()
        .map(|entry| entry_summary(entry, with_bodies))
        .collect::<Result<Vec<Value>, String>>()?;
    let mut summary = Map::new();
    summary.insert("file".to_string(), json!(file));
    if let Some(notes) = har.pointer("/log/_apicity").and_then(Value::as_object) {
        for (name, value) in notes {
            summary.insert(name.clone(), value.clone());
        }
    }
    summary.insert("entries".to_string(), Value::Array(entries));
    if !with_bodies {
        summary.shift_remove("input");
    }
    Ok(Value::Object(summary))
}

fn show(
    arguments: &HarArguments,
    directory: &str,
    rule: &OutputRule,
    writer: &mut Writer,
) -> CliResult<i32> {
    let [target] = arguments.paths.as_slice() else {
        return Err(CliError::usage("har show needs one file or callId"));
    };
    let file = find_recording(target, directory)?;
    let summary =
        recording_summary(&file, arguments.switches.contains("bodies")).map_err(unusable)?;
    Ok(success(
        writer,
        rule,
        Some(&summary),
        &SuccessExtras::default(),
    ))
}

/// Scrub one file and say whether that changed it. With `check_only` the
/// file is left as it is.
fn scrub_file(file: &str, check_only: bool) -> Result<bool, String> {
    let mut har = read_recording(file)?;
    let before = stringify(&har);
    scrub_har(&mut har)?;
    let has_changed = before != stringify(&har);
    if has_changed && !check_only {
        write_text(file, &format!("{}\n", stringify_pretty(&har)))?;
    }
    Ok(has_changed)
}

fn scrub(arguments: &HarArguments, rule: &OutputRule, writer: &mut Writer) -> CliResult<i32> {
    if arguments.paths.is_empty() {
        return Err(CliError::usage("har scrub needs one or more files"));
    }
    let check_only = arguments.switches.contains("check");
    let mut results: Vec<Value> = Vec::new();
    let mut needs_scrubbing = false;
    for file in &arguments.paths {
        let changed = scrub_file(file, check_only).map_err(unusable)?;
        if changed && check_only {
            writer.err(&format!("needs scrubbing: {file}"));
            needs_scrubbing = true;
        }
        results.push(json!({"file": file, "changed": changed}));
    }
    success(
        writer,
        rule,
        Some(&Value::Array(results)),
        &SuccessExtras::default(),
    );
    Ok(i32::from(needs_scrubbing))
}

/// Run one of the three commands.
pub fn run_library_command(
    command: LibraryCommand,
    args: &[String],
    writer: &mut Writer,
    session: &Session,
) -> CliResult<i32> {
    let arguments = read_arguments(args, command.value_flags(), command.switches())?;
    let rule = OutputRule::new(
        arguments.switches.contains("json"),
        false,
        session.stdout_is_tty,
    );
    // These stay usable when `APICITY_HAR_CAPTURE` is mistyped: only the
    // directory setting is read.
    let directory = match arguments.values.get("dir") {
        Some(directory) => node_resolve(&session.cwd, directory),
        None => capture_directory(session),
    };
    match command {
        LibraryCommand::List => list(&arguments, &directory, &rule, writer),
        LibraryCommand::Show => show(&arguments, &directory, &rule, writer),
        LibraryCommand::Scrub => scrub(&arguments, &rule, writer),
    }
}
