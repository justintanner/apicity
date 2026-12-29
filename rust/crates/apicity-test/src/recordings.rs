//! The TypeScript integration suite, replayed by Rust.
//!
//! `rust/spec/traces` holds every provider call the vitest suite makes while
//! it replays `tests/recordings`: the arguments, the client options, the
//! recorded exchanges the call used and how it ended. For each call this
//! runner builds the request with the Rust core, computes the id Polly would
//! look it up under, and wants the very entry the TypeScript call used. The
//! recorded answer then goes back through the core, and the call must return
//! or raise what the TypeScript one did.
//!
//! Recordings are read, never written.

use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use apicity_core::{
    drivers, Blob, Body, Call, Catalog, Context, EndpointSpec, HttpResponse, Input, Part, Piece,
    PreparedRequest, ProviderSpec, Step,
};
use apicity_har::{
    find_entry_by_id, request_id, response_of, FormField, FormValue, HarEntry, MatchConfig,
    PollyRequest, Recording, RequestBody,
};
use base64::Engine;
use serde_json::{Map, Value};

use crate::markers::{file_facts, marker};
use crate::outcome::diff_outcome;
use crate::vectors::{positional_of, read_vectors};
use crate::Tally;

/// The clock a call runs under when its test did not pin one.
const DEFAULT_NOW_MS: i64 = 1_767_323_045_678;

/// What one pass over the traces covered.
#[derive(Default)]
pub struct RecordingTallies {
    pub calls: Tally,
    /// The recordings and test files whose calls were replayed.
    pub recordings: BTreeSet<String>,
    pub files: BTreeSet<String>,
}

impl RecordingTallies {
    fn absorb(&mut self, other: RecordingTallies) {
        self.calls.merge(other.calls);
        self.recordings.extend(other.recordings);
        self.files.extend(other.files);
    }
}

struct Suite<'a> {
    catalog: &'a Catalog,
    repo: &'a Path,
    verbose: bool,
}

/// One recorded exchange a call used.
struct Exchange<'v> {
    recording: &'v str,
    id: &'v str,
    order: u64,
}

fn text<'v>(value: &'v Value, name: &str) -> &'v str {
    value.get(name).and_then(Value::as_str).unwrap_or("")
}

fn exchanges_of(call: &Value) -> Vec<Exchange<'_>> {
    let list = call.get("exchanges").and_then(Value::as_array);
    list.into_iter()
        .flatten()
        .map(|exchange| Exchange {
            recording: text(exchange, "recording"),
            id: text(exchange, "id"),
            order: exchange.get("order").and_then(Value::as_u64).unwrap_or(0),
        })
        .collect()
}

/// The catalog endpoint a call reached: its own, or the one an older or
/// variant spelling of the function stands for.
fn endpoint_ref(call: &Value) -> Option<&Value> {
    ["endpoint", "legacyOf", "variantOf"]
        .iter()
        .find_map(|key| call.get(*key).filter(|value| value.is_object()))
}

/// What a call reached: the function at its own path when the spec has one,
/// else the endpoint it stands for.
fn callable_of<'s>(
    suite: &'s Suite,
    provider: &'s ProviderSpec,
    call: &Value,
) -> Option<&'s EndpointSpec> {
    let path = text(call, "accessPath");
    let own = provider
        .functions
        .iter()
        .find(|function| function.access_path.as_deref() == Some(path));
    own.or_else(|| {
        let endpoint = endpoint_ref(call)?;
        let method = text(endpoint, "method");
        suite
            .catalog
            .endpoint(&provider.provider, method, text(endpoint, "dotPath"))
    })
}

/// The options the test built its client with, less what only JavaScript can
/// use (`$fn`: a `fetch` stand-in, a signer callback) or leaves out.
fn client_options(call: &Value) -> Map<String, Value> {
    call.pointer("/client/args/0")
        .and_then(Value::as_object)
        .map(|options| {
            options
                .iter()
                .filter(|(_, value)| marker(value, "$fn").is_none() && !is_undefined(value))
                .map(|(key, value)| (key.clone(), value.clone()))
                .collect()
        })
        .unwrap_or_default()
}

fn is_undefined(value: &Value) -> bool {
    marker(value, "$undefined").is_some()
}

fn encode(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

/// A `$text` marker's string: a prefix and the base64 of a fixture file or
/// of a run of zero bytes (`rust/migrate/trace/lib/compact.mjs`).
fn long_text(repo: &Path, described: &Value) -> Result<Value, String> {
    let bytes = match described.get("zeros").and_then(Value::as_u64) {
        Some(count) => vec![0; count as usize],
        None => {
            let path = text(described, "path");
            fs::read(repo.join(path)).map_err(|error| format!("{path}: {error}"))?
        }
    };
    let prefix = text(described, "prefix");
    Ok(Value::String(format!("{prefix}{}", encode(&bytes))))
}

/// A file argument as the core reads one, its bytes written out when the
/// trace says only that they are zero.
fn file_argument(mut blob: Map<String, Value>) -> Value {
    if blob.remove("zeros").is_some() {
        let size = blob.get("size").and_then(Value::as_u64).unwrap_or(0);
        let zeros = encode(&vec![0; size as usize]);
        blob.insert("base64".to_string(), Value::String(zeros));
    }
    serde_json::json!({ "$blob": blob })
}

/// The argument a trace describes: every marker replaced by its value, and
/// a property that held `undefined` left out.
fn expand(repo: &Path, value: &Value) -> Result<Value, String> {
    if let Some(described) = marker(value, "$text") {
        return long_text(repo, described);
    }
    if let Some(facts) = file_facts(value) {
        return Ok(file_argument(facts));
    }
    match value {
        Value::Array(items) => items.iter().map(|item| expand(repo, item)).collect(),
        Value::Object(map) => map
            .iter()
            .filter(|(_, item)| !is_undefined(item))
            .map(|(key, item)| Ok((key.clone(), expand(repo, item)?)))
            .collect::<Result<Map<String, Value>, String>>()
            .map(Value::Object),
        other => Ok(other.clone()),
    }
}

/// The request object of a call.
fn request_body(repo: &Path, call: &Value) -> Result<Option<Value>, String> {
    call.pointer("/input/body")
        .map(|raw| expand(repo, raw))
        .transpose()
}

fn context_of(provider: &ProviderSpec, call: &Value) -> Context {
    let options = client_options(call);
    let option = |name: &str| {
        options
            .get(name)
            .and_then(Value::as_str)
            .map(str::to_string)
    };
    Context {
        credential: option(&provider.option_key),
        base_url: option("baseURL").or_else(|| option("baseUrl")),
        now_ms: call
            .pointer("/pinned/now")
            .and_then(Value::as_i64)
            .or(Some(DEFAULT_NOW_MS)),
        entropy: vec![0x80; 4096],
        options,
    }
}

/// The bytes of a file argument: inlined, or a fixture named by its path.
fn blob_bytes(suite: &Suite, blob: &Blob) -> Result<Vec<u8>, String> {
    if let Some(encoded) = &blob.base64 {
        return base64::engine::general_purpose::STANDARD
            .decode(encoded)
            .map_err(|error| format!("a file argument is not base64: {error}"));
    }
    let path = blob.path.as_deref().ok_or("a file argument has no bytes")?;
    fs::read(suite.repo.join(path)).map_err(|error| format!("{path}: {error}"))
}

/// A joined body as it goes out.
fn joined_bytes(suite: &Suite, pieces: &[Piece]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    for piece in pieces {
        match piece {
            Piece::Text(text) => out.extend_from_slice(text.as_bytes()),
            Piece::File(blob) => out.extend(blob_bytes(suite, blob)?),
        }
    }
    Ok(out)
}

/// The bytes of every file a request carries, in order.
fn file_bytes(suite: &Suite, body: &Body) -> Result<Vec<Vec<u8>>, String> {
    match body {
        Body::Bytes(blob) => Ok(vec![blob_bytes(suite, blob)?]),
        Body::Joined(pieces) => Ok(vec![joined_bytes(suite, pieces)?]),
        Body::Multipart(parts) => parts
            .iter()
            .filter_map(|part| match part {
                Part::File { blob, .. } => Some(blob_bytes(suite, blob)),
                Part::Text { .. } => None,
            })
            .collect(),
        Body::None | Body::Text(_) => Ok(Vec::new()),
    }
}

fn form_fields<'r>(parts: &'r [Part], files: &'r [Vec<u8>]) -> Vec<FormField<'r>> {
    let mut files = files.iter();
    parts
        .iter()
        .map(|part| match part {
            Part::Text { name, value } => FormField {
                name,
                value: FormValue::Text(value),
            },
            Part::File { name, .. } => FormField {
                name,
                value: FormValue::File(files.next().map(Vec::as_slice).unwrap_or(&[])),
            },
        })
        .collect()
}

/// The ids Polly may have given `request`. The hash of a binary body depends
/// on whether JavaScript held it as a buffer or a `Blob`; the bytes sent are
/// the same, so either is a match.
fn request_ids(
    suite: &Suite,
    request: &PreparedRequest,
    config: &MatchConfig,
) -> Result<Vec<String>, String> {
    let files = file_bytes(suite, &request.body)?;
    let fields = match &request.body {
        Body::Multipart(parts) => form_fields(parts, &files),
        _ => Vec::new(),
    };
    let bodies: Vec<RequestBody> = match &request.body {
        Body::None => vec![RequestBody::None],
        Body::Text(text) => vec![RequestBody::Text(text)],
        Body::Bytes(_) | Body::Joined(_) => {
            vec![RequestBody::Bytes(&files[0]), RequestBody::Blob(&files[0])]
        }
        Body::Multipart(_) => vec![RequestBody::Form(&fields)],
    };
    bodies
        .into_iter()
        .map(|body| {
            let polly = PollyRequest {
                method: &request.method,
                url: &request.url,
                headers: &request.headers,
                body,
            };
            request_id(&polly, config).map_err(|error| format!("no Polly id: {error}"))
        })
        .collect()
}

fn clip(text: &str) -> String {
    text.chars().take(260).collect()
}

/// A body as text for a failure message, with a file shown by its facts.
fn body_summary(body: &Body) -> String {
    let file = |blob: &Blob| {
        format!(
            "<file {:?} {:?} {:?} bytes>",
            blob.filename, blob.content_type, blob.size
        )
    };
    match body {
        Body::None => String::new(),
        Body::Text(text) => text.clone(),
        Body::Bytes(blob) => file(blob),
        Body::Joined(pieces) => pieces
            .iter()
            .map(|piece| match piece {
                Piece::Text(text) => text.clone(),
                Piece::File(blob) => file(blob),
            })
            .collect(),
        Body::Multipart(parts) => parts
            .iter()
            .map(|part| match part {
                Part::Text { name, value } => format!("{name}={value}"),
                Part::File { name, blob } => format!("{name}={}", file(blob)),
            })
            .collect::<Vec<_>>()
            .join("; "),
    }
}

/// Where a request that has no recorded answer parts from the entry the
/// TypeScript call used.
fn describe_mismatch(request: &PreparedRequest, entry: Option<&HarEntry>) -> String {
    let Some(entry) = entry else {
        return "the recording has no such entry".to_string();
    };
    let recorded = &entry.request;
    if request.method != recorded.method {
        return format!("method {} != {}", request.method, recorded.method);
    }
    if request.url != recorded.url {
        return format!("url {} != {}", clip(&request.url), clip(&recorded.url));
    }
    let sent = body_summary(&request.body);
    let stored = recorded
        .post_data
        .as_ref()
        .and_then(|data| data.text.clone())
        .unwrap_or_default();
    if sent != stored {
        let same = sent
            .bytes()
            .zip(stored.bytes())
            .take_while(|(a, b)| a == b)
            .count();
        let from = |text: &str| {
            let tail = text
                .as_bytes()
                .get(same.saturating_sub(30)..)
                .unwrap_or(b"");
            clip(&String::from_utf8_lossy(tail))
        };
        return format!(
            "body from byte {same}: {} != {}",
            from(&sent),
            from(&stored)
        );
    }
    let names: Vec<&str> = request
        .headers
        .iter()
        .map(|(name, _)| name.as_str())
        .collect();
    let stored: Vec<&str> = recorded
        .headers
        .iter()
        .map(|header| header.name.as_str())
        .collect();
    format!("headers {names:?} != {stored:?}")
}

/// The recorded answers a call read, loaded once per test.
#[derive(Default)]
struct Shelf {
    loaded: HashMap<String, Recording>,
}

impl Shelf {
    fn recording(&mut self, suite: &Suite, name: &str) -> Result<&Recording, String> {
        if !self.loaded.contains_key(name) {
            let path = suite
                .repo
                .join("tests/recordings")
                .join(name)
                .join("recording.har");
            let recording =
                Recording::load(&path).map_err(|error| format!("{}: {error}", path.display()))?;
            self.loaded.insert(name.to_string(), recording);
        }
        self.loaded
            .get(name)
            .ok_or_else(|| format!("{name}: not loaded"))
    }
}

/// Send `request` to the recording: the entry it reaches must be `exchange`.
fn recorded_answer(
    suite: &Suite,
    shelf: &mut Shelf,
    request: &PreparedRequest,
    exchange: &Exchange,
) -> Result<HttpResponse, String> {
    let recording = shelf.recording(suite, exchange.recording)?;
    let entry = find_entry_by_id(recording.har(), exchange.id, exchange.order);
    let ids = request_ids(suite, request, recording.config())?;
    if !ids.iter().any(|id| id == exchange.id) {
        return Err(describe_mismatch(request, entry));
    }
    let entry = entry.ok_or("the recording has no such entry")?;
    let answer = response_of(entry).map_err(|error| error.to_string())?;
    Ok(HttpResponse::new(
        answer.status,
        answer.headers,
        answer.body.unwrap_or_default(),
    ))
}

/// Run one call to its end against its recorded exchanges.
fn replay_call(
    suite: &Suite,
    shelf: &mut Shelf,
    provider: &ProviderSpec,
    endpoint: &EndpointSpec,
    call: &Value,
) -> Option<String> {
    let empty = Value::Null;
    let raw = call.get("input").unwrap_or(&empty);
    let body = match request_body(suite.repo, call) {
        Ok(body) => body,
        Err(message) => return Some(format!("unreadable input: {message}")),
    };
    let input = Input::from_cli(endpoint, positional_of(raw), body);
    let outcome = call.get("outcome").unwrap_or(&empty);
    let started = Call::start(provider, endpoint, input, context_of(provider, call));
    let (mut running, mut request) = match started {
        Ok(started) => started,
        Err(error) => return Some(format!("no request: {error}")),
    };
    let exchanges = exchanges_of(call);
    for (index, exchange) in exchanges.iter().enumerate() {
        let answer = match recorded_answer(suite, shelf, &request, exchange) {
            Ok(answer) => answer,
            Err(diff) => return Some(format!("request {index}: {diff}")),
        };
        let whole = serde_json::from_slice(&answer.body).unwrap_or(Value::Null);
        let result = match running.advance(answer) {
            Ok(Step::Send(next)) => {
                request = next;
                continue;
            }
            Ok(Step::Done(output)) => Ok(output),
            Err(error) => Err(error),
        };
        if index + 1 < exchanges.len() {
            return Some(format!(
                "ended after {} exchanges, the TypeScript call made {}",
                index + 1,
                exchanges.len()
            ));
        }
        return diff_outcome(outcome, &whole, &result);
    }
    Some(format!(
        "wants more than the {} recorded exchanges",
        exchanges.len()
    ))
}

/// Why a call cannot be replayed at all, or `None` when it can.
fn skip_reason(call: &Value, endpoint: Option<&EndpointSpec>) -> Option<&'static str> {
    if exchanges_of(call).is_empty() {
        return Some("the call used no recording (a stub, or it failed before sending)");
    }
    let Some(endpoint) = endpoint else {
        return Some("the function is not a catalog endpoint");
    };
    if !call.get("input").is_some_and(Value::is_object) {
        return Some("the arguments could not be read back as an input");
    }
    let driven = drivers::lookup(endpoint).is_some();
    if endpoint.http.is_none() && !driven {
        return Some(match endpoint.transport.as_str() {
            "http" => "the endpoint has no request binding",
            _ => "the endpoint's driver is not written",
        });
    }
    if endpoint.response.is_none() && !driven {
        return Some("the endpoint has no response rule");
    }
    None
}

fn run_call(suite: &Suite, shelf: &mut Shelf, call: &Value, tallies: &mut RecordingTallies) {
    let provider = text(call, "provider");
    let found = suite
        .catalog
        .provider(provider)
        .and_then(|spec| Some((spec, callable_of(suite, spec, call)?)));
    if let Some(reason) = skip_reason(call, found.map(|(_, endpoint)| endpoint)) {
        tallies.calls.skip(reason);
        return;
    }
    let Some((spec, endpoint)) = found else {
        return;
    };
    let file = call
        .pointer("/test/file")
        .and_then(Value::as_str)
        .unwrap_or("");
    let label = format!("{provider} {} [{file}]", text(call, "accessPath"));
    match replay_call(suite, shelf, spec, endpoint, call) {
        Some(diff) => tallies.calls.fail(format!("{label}: {diff}")),
        None => {
            if suite.verbose {
                println!("ok {label}");
            }
            tallies.calls.pass();
            tallies.files.insert(file.to_string());
            tallies.recordings.extend(
                exchanges_of(call)
                    .iter()
                    .map(|exchange| exchange.recording.to_string()),
            );
        }
    }
}

/// The calls of one test, in the order it made them.
fn calls_by_test(lines: Vec<Value>) -> Vec<Vec<Value>> {
    let mut groups: Vec<Vec<Value>> = Vec::new();
    for line in lines {
        let same = groups
            .last()
            .and_then(|group| group.last())
            .is_some_and(|last| last.get("test") == line.get("test"));
        match groups.last_mut().filter(|_| same) {
            Some(group) => group.push(line),
            None => groups.push(vec![line]),
        }
    }
    groups
}

/// Replay every traced call under `traces` against `repo/tests/recordings`.
pub fn run(
    catalog: &Catalog,
    traces: &Path,
    repo: &Path,
    providers: &[String],
    verbose: bool,
) -> RecordingTallies {
    let mut total = RecordingTallies::default();
    let mut lines = Vec::new();
    for line in read_vectors(traces, providers) {
        match line {
            // `unattributed.jsonl.gz` lists requests a test sent itself.
            Ok(line) if line.get("provider").is_some() => lines.push(line),
            Ok(_) => {}
            Err(message) => total.calls.fail(message),
        }
    }
    let tests = calls_by_test(lines);
    let suite = Suite {
        catalog,
        repo,
        verbose,
    };
    let next = AtomicUsize::new(0);
    let shared = Mutex::new(total);
    let workers = std::thread::available_parallelism().map_or(1, usize::from);
    std::thread::scope(|scope| {
        for _ in 0..workers {
            scope.spawn(|| {
                let mut mine = RecordingTallies::default();
                while let Some(calls) = tests.get(next.fetch_add(1, Ordering::Relaxed)) {
                    let mut shelf = Shelf::default();
                    for call in calls {
                        run_call(&suite, &mut shelf, call, &mut mine);
                    }
                }
                if let Ok(mut total) = shared.lock() {
                    total.absorb(mine);
                }
            });
        }
    });
    let mut total = shared.into_inner().unwrap_or_default();
    total.calls.failures.sort();
    total
}

/// The repository a workspace root belongs to.
pub fn repo_of(root: &Path) -> PathBuf {
    root.parent().map(Path::to_path_buf).unwrap_or_default()
}
