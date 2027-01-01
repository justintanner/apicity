//! Record one endpoint call: `--capture-har` and `APICITY_HAR_CAPTURE`.
//!
//! Port of `capture.ts` in `@apicity/har` and of `startCapture` in `har.ts`.
//! A recording holds what the provider was asked and what it answered, with
//! every credential taken out before the first byte reaches the disk. The
//! call itself never depends on it: a capture that fails says so once on
//! stderr and is given up.

use std::cell::{Ref, RefCell};
use std::fs::OpenOptions;
use std::io::Write;

use apicity_core::PreparedRequest;
use apicity_har::capture::{capture_files, CaptureFiles, Captured};
use apicity_har::exchange::request_url;
use apicity_har::persist::summarize_input_media;
use apicity_transport::{refused_header, Exchange};
use serde_json::{json, Map, Value};

use crate::clock::{iso_string, now_ms};
use crate::envelope::Writer;
use crate::errors::CliError;
use crate::har::exchange::{form_of, record, record_local, Recorded};
use crate::har::index::{indexed_path, read_index, text_of};
use crate::har::CaptureMode;
use crate::jstext::{node_dirname, node_join};
use crate::random::random_uuid;
use crate::version::package_version;
use apicity_node::fs::{make_directories, syscall_error};

/// What made the call. The TypeScript build names its Node here.
const RUNTIME: &str = "rust";

/// The call a recording is of.
#[derive(Debug, Clone, Copy)]
pub struct CapturedCall<'a> {
    pub provider: &'a str,
    pub endpoint: &'a str,
    pub method: &'a str,
    /// The request as the caller gave it, files as their descriptions.
    pub input: Option<&'a Value>,
}

/// What has been recorded of the call so far.
#[derive(Default)]
struct Scope {
    exchanges: Vec<Recorded>,
    status: Option<u16>,
    has_network_error: bool,
    is_disabled: bool,
}

/// The capture of one call.
pub struct CallCapture {
    mode: CaptureMode,
    directory: String,
    call_id: String,
    started_ms: i64,
    context: Value,
    scope: RefCell<Scope>,
}

/// The command line with its argument names and none of its values, which
/// can hold a prompt, a path or a key.
fn redacted_argv(argv: &[String]) -> Vec<String> {
    argv.iter()
        .enumerate()
        .map(|(index, arg)| match (index, arg.split_once('=')) {
            (0 | 1, _) => arg.clone(),
            (_, _) if !arg.starts_with("--") => "***".to_string(),
            (_, Some((name, _))) => format!("{name}=***"),
            (_, None) => arg.clone(),
        })
        .collect()
}

fn error_details(error: &CliError) -> Value {
    let mut details = Map::new();
    details.insert("name".to_string(), json!("CliError"));
    details.insert("message".to_string(), json!(error.message));
    let status = error.meta.as_ref().and_then(|meta| meta.get("status"));
    if let Some(status) = status.filter(|status| status.is_number()) {
        details.insert("status".to_string(), status.clone());
    }
    details.insert("code".to_string(), json!(error.code.as_str()));
    Value::Object(details)
}

fn append(path: &str, text: &str) -> Result<(), String> {
    OpenOptions::new()
        .append(true)
        .create(true)
        .open(path)
        .and_then(|mut file| file.write_all(text.as_bytes()))
        .map_err(|error| syscall_error(&error, "open", path))
}

fn write_new(path: &str, text: &str) -> Result<(), String> {
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .and_then(|mut file| file.write_all(text.as_bytes()))
        .map_err(|error| syscall_error(&error, "open", path))
}

impl CallCapture {
    /// Start recording into `directory`. `argv` is the whole command line
    /// from the provider's name on.
    pub fn start(mode: CaptureMode, directory: String, argv: &[String]) -> Self {
        Self {
            mode,
            directory,
            call_id: random_uuid(),
            started_ms: now_ms(),
            context: json!({"argv": redacted_argv(argv), "cli": package_version()}),
            scope: RefCell::default(),
        }
    }

    fn scope(&self) -> Ref<'_, Scope> {
        self.scope.borrow()
    }

    fn give_up(&self, writer: &mut Writer) {
        let mut scope = self.scope.borrow_mut();
        if !scope.is_disabled {
            scope.is_disabled = true;
            writer.err("[apicity] HAR capture failed");
        }
    }

    /// The URL a request is recorded under, or `None` when it is not
    /// recorded: one `fetch` would refuse to build ends the capture, and the
    /// call goes on to fail in its own words.
    pub fn admit(&self, request: &PreparedRequest, writer: &mut Writer) -> Option<String> {
        if self.scope().is_disabled {
            return None;
        }
        let url = request_url(&request.url).filter(|_| refused_header(&request.headers).is_none());
        if url.is_none() {
            self.give_up(writer);
        }
        url
    }

    /// Keep one exchange. `url` is what [`Self::admit`] answered.
    pub fn record(&self, exchange: &Exchange, url: &str) {
        let recorded = record(exchange, url, form_of(exchange.request));
        let mut scope = self.scope.borrow_mut();
        scope.status = exchange
            .answer
            .as_ref()
            .map(|answer| answer.status)
            .ok()
            .or(scope.status);
        scope.has_network_error |= exchange.failure().is_some() || recorded.is_cut;
        scope.exchanges.push(recorded);
    }

    fn outcome(&self, failed: Option<&CliError>) -> &'static str {
        let scope = self.scope();
        match failed {
            _ if scope.has_network_error => "network_error",
            None => "ok",
            Some(_) if scope.exchanges.is_empty() => "local_error",
            Some(_) => "provider_error",
        }
    }

    /// What the capture notes about the call as a whole.
    fn metadata(&self, call: &CapturedCall, failed: Option<&CliError>) -> Map<String, Value> {
        let mut meta = Map::new();
        meta.insert("provider".to_string(), json!(call.provider));
        meta.insert("endpoint".to_string(), json!(call.endpoint));
        if let Some(input) = call.input {
            meta.insert("input".to_string(), summarize_input_media(input));
        }
        meta.insert("method".to_string(), json!(call.method));
        meta.insert("callId".to_string(), json!(self.call_id));
        meta.insert("outcome".to_string(), json!(self.outcome(failed)));
        meta.insert("context".to_string(), self.context.clone());
        meta.insert("apicityVersion".to_string(), json!(package_version()));
        meta.insert("runtime".to_string(), json!(RUNTIME));
        meta.insert("startedAt".to_string(), json!(iso_string(self.started_ms)));
        let duration = (now_ms() - self.started_ms).max(0);
        meta.insert("durationMs".to_string(), json!(duration));
        if let Some(status) = self.scope().status {
            meta.insert("status".to_string(), json!(status));
        }
        if let Some(error) = failed.map(error_details) {
            let status = error.get("status").cloned().unwrap_or(json!(0));
            meta.insert("error".to_string(), error);
            meta.insert("status".to_string(), status);
        }
        meta
    }

    fn exchanges(&self, call: &CapturedCall, failed: Option<&CliError>) -> Vec<Captured> {
        let scope = self.scope();
        match failed {
            Some(error) if scope.exchanges.is_empty() => {
                let mut local = record_local(call.endpoint, call.method, self.started_ms);
                local.entry["_apicity"] = json!({"kind": "local", "error": error_details(error)});
                vec![local]
            }
            _ => scope
                .exchanges
                .iter()
                .map(|recorded| recorded.captured.clone())
                .collect(),
        }
    }

    /// Write the recording, then its index row. The directory is made, for
    /// its owner only, when there is something to put in it.
    fn save(&self, files: &CaptureFiles) -> Result<(), String> {
        make_directories(&self.directory, 0o700)?;
        let target = node_join(&[&self.directory, &files.file]);
        make_directories(&node_dirname(&target), 0o777)?;
        write_new(&target, &files.text)?;
        append(&node_join(&[&self.directory, "index.jsonl"]), &files.row)
    }

    /// The call is over: write what was recorded, unless only failures are
    /// wanted and this was none.
    pub fn close(&self, call: &CapturedCall, failed: Option<&CliError>, writer: &mut Writer) {
        let is_wanted = self.mode == CaptureMode::All || self.outcome(failed) != "ok";
        if self.scope().is_disabled || !is_wanted {
            return;
        }
        let meta = Value::Object(self.metadata(call, failed));
        let files = capture_files(package_version(), meta, self.exchanges(call, failed));
        if files.and_then(|files| self.save(&files)).is_err() {
            self.give_up(writer);
        }
    }

    /// Where the recording is, according to the index.
    pub fn saved_file(&self, writer: &mut Writer) -> Option<String> {
        let found = read_index(&self.directory).and_then(|rows| {
            rows.iter()
                .find(|row| text_of(row, "callId") == self.call_id)
                .map(|row| indexed_path(&self.directory, text_of(row, "file")))
                .transpose()
        });
        found.unwrap_or_else(|_| {
            writer.err("[apicity] HAR capture index could not be read");
            None
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_line_keeps_its_names_only() {
        let argv = [
            "fal",
            "queue.x",
            "queue.x",
            "--data={\"a\":1}",
            "--json",
            "-v",
            "sk-1",
        ];
        let argv: Vec<String> = argv.map(str::to_string).to_vec();
        assert_eq!(
            redacted_argv(&argv),
            [
                "fal",
                "queue.x",
                "***",
                "--data=***",
                "--json",
                "***",
                "***"
            ]
        );
    }
}
