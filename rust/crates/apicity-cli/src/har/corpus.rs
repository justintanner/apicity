//! The recordings a report reads: find the files, read them, and put each
//! exchange with the endpoint it called. Port of `har-report-load.ts`.
//!
//! A file this CLI captured names its call, so all its exchanges belong to
//! that one call. A recording of the test suite has no such note; there every
//! exchange is a call of its own.

use std::collections::HashSet;
use std::fs;

use apicity_core::EndpointSpec;
use apicity_har::js::json::cmp_utf16;
use apicity_har::matching::{find_matching_row, matches_whole_url, EndpointPattern};
use apicity_har::outcome::{exchange_succeeded, status_of};
use apicity_har::scrub::scrub_har;
use serde::Serialize;
use serde_json::Value;

use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::har::masked_url::{masked_url, MaskedUrl};
use crate::har::values::timestamp;
use crate::jstext::{node_basename, node_dirname};
use crate::v8_json;
use apicity_node::fs::read_text;

/// How a call ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Outcome {
    Ok,
    ProviderError,
    LocalError,
    NetworkError,
}

impl Outcome {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "ok" => Some(Self::Ok),
            "provider_error" => Some(Self::ProviderError),
            "local_error" => Some(Self::LocalError),
            "network_error" => Some(Self::NetworkError),
            _ => None,
        }
    }
}

/// How an exchange was put with its endpoint.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MatchedBy {
    Strict,
    Lenient,
    SoleEntry,
}

/// One exchange of a file, by its place there.
#[derive(Debug, Clone)]
pub struct Exchange {
    pub entry: Value,
    pub index: usize,
}

#[derive(Debug, Clone)]
pub struct MatchedExchange {
    pub exchange: Exchange,
    pub matched_by: MatchedBy,
}

/// One call of an endpoint.
#[derive(Debug, Clone)]
pub struct Call {
    pub endpoint: &'static EndpointSpec,
    pub file: String,
    /// What the capture noted about the call; `None` in a recording.
    pub meta: Option<Value>,
    /// The exchanges with the endpoint itself.
    pub primary: Vec<MatchedExchange>,
    /// Everything else the call sent: uploads, downloads, polls.
    pub auxiliary: Vec<Value>,
    /// Failures before anything was sent.
    pub local: Vec<Value>,
    pub outcome: Outcome,
    pub time: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UnreadableFile {
    pub file: String,
    pub reason: &'static str,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Skipped {
    pub malformed_entries: usize,
    pub local_entries: usize,
    pub before_since: usize,
    pub no_timestamp: usize,
}

/// `openai POST v1.chat.completions`: the name of a catalog row.
pub fn row_key(endpoint: &EndpointSpec) -> String {
    format!(
        "{} {} {}",
        endpoint.provider, endpoint.method, endpoint.dot_path
    )
}

/// What was read, as a report says it.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Inputs {
    pub paths: Vec<String>,
    pub files: usize,
    pub annotated_files: usize,
    pub legacy_files: usize,
    pub duplicate_files: usize,
    pub unreadable: Vec<UnreadableFile>,
    pub entries: usize,
    pub skipped: Skipped,
}

/// An exchange no catalog row claims.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Unmatched {
    pub method: String,
    #[serde(flatten)]
    pub url: MaskedUrl,
    pub provider_hint: Option<String>,
    pub count: usize,
}

/// A captured call whose endpoint cannot be told.
#[derive(Debug, Clone, Serialize)]
pub struct Unresolved {
    pub provider: String,
    pub endpoint: String,
    pub reason: &'static str,
    pub count: usize,
    pub files: Vec<String>,
}

#[derive(Debug, Default)]
pub struct Corpus {
    pub calls: Vec<Call>,
    pub inputs: Inputs,
    pub unmatched: Vec<Unmatched>,
    pub unresolved: Vec<Unresolved>,
    /// Every file read, by its real path.
    pub real_paths: HashSet<String>,
}

/// What a caller wants of the files.
#[derive(Debug, Clone, Default)]
pub struct LoadOptions<'a> {
    /// Leave out calls before this timestamp, and calls without one.
    pub since: Option<&'a str>,
    /// Committed recordings are scrubbed already.
    pub is_scrubbed: bool,
    /// Real paths not to read.
    pub exclude: HashSet<String>,
}

/// The files to read, found one path at a time.
struct Search<'a> {
    corpus: &'a mut Corpus,
    exclude: &'a HashSet<String>,
    files: Vec<String>,
}

impl Search<'_> {
    fn cannot_read(&mut self, path: &str) {
        let reason = "read-error";
        self.corpus.inputs.unreadable.push(UnreadableFile {
            file: path.to_string(),
            reason,
        });
    }

    /// Take a file, or everything under a directory. A link to a file is
    /// followed, a link to a directory is not.
    fn collect(&mut self, path: &str) {
        let is_link = fs::symlink_metadata(path).is_ok_and(|look| look.is_symlink());
        let Ok(look) = fs::metadata(path) else {
            return self.cannot_read(path);
        };
        if look.is_file() {
            return self.take_file(path);
        }
        if look.is_dir() && !is_link {
            self.collect_directory(path);
        }
    }

    fn collect_directory(&mut self, path: &str) {
        let Ok(names) = recording_names(path) else {
            return self.cannot_read(path);
        };
        #[cfg(windows)]
        let separator = if path.ends_with(['/', '\\']) { "" } else { "/" };
        #[cfg(not(windows))]
        let separator = if path.ends_with('/') { "" } else { "/" };
        for name in names {
            self.collect(&format!("{path}{separator}{name}"));
        }
    }

    fn take_file(&mut self, path: &str) {
        let Ok(real) = fs::canonicalize(path) else {
            return self.cannot_read(path);
        };
        let real = real.to_string_lossy().into_owned();
        if self.exclude.contains(&real) {
            return;
        }
        if !self.corpus.real_paths.insert(real) {
            self.corpus.inputs.duplicate_files += 1;
            return;
        }
        self.files.push(path.replace('\\', "/"));
    }
}

/// The directories and `.har` files of a directory, in JavaScript's order.
fn recording_names(path: &str) -> std::io::Result<Vec<String>> {
    let mut names: Vec<String> = Vec::new();
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        let kind = entry.file_type()?;
        let is_skipped = name.starts_with('.') || name == "node_modules";
        if !is_skipped && (kind.is_dir() || (kind.is_file() && name.ends_with(".har"))) {
            names.push(name);
        }
    }
    names.sort_by(|left, right| cmp_utf16(left, right));
    Ok(names)
}

/// Every file under the paths, sorted. A path that is not there is an error;
/// anything else that cannot be read is noted and left out.
fn find_files(
    paths: &[String],
    exclude: &HashSet<String>,
    corpus: &mut Corpus,
) -> CliResult<Vec<String>> {
    let mut search = Search {
        corpus,
        exclude,
        files: Vec::new(),
    };
    for path in paths {
        let is_missing =
            fs::metadata(path).is_err_and(|error| error.kind() == std::io::ErrorKind::NotFound);
        if is_missing {
            return Err(CliError::not_found(format!("path not found: {path}"))
                .with_hint("extract archives first"));
        }
        search.collect(path);
    }
    let mut files = search.files;
    files.sort_by(|left, right| cmp_utf16(left, right));
    Ok(files)
}

fn read_recording(file: &str) -> Result<Value, &'static str> {
    // `JSON.parse` never sees a file that cannot be read.
    let text = read_text(file).map_err(|_| "read-error")?;
    let har = v8_json::parse(&text).map_err(|_| "invalid-json")?;
    let has_entries = har.pointer("/log/entries").is_some_and(Value::is_array);
    has_entries.then_some(har).ok_or("not-a-har")
}

fn is_whole(entry: &Value) -> bool {
    let at = |pointer: &str| entry.pointer(pointer);
    let is_text = |value: Option<&Value>| value.is_some_and(Value::is_string);
    let has_objects = ["request", "response"]
        .iter()
        .all(|name| entry.get(name).is_some_and(Value::is_object));
    has_objects
        && is_text(at("/request/method"))
        && is_text(at("/request/url"))
        && at("/response/status").is_some_and(Value::is_number)
}

/// Take the entries out of a recording. Each keeps its place in the file,
/// and one that is no exchange is left out.
fn take_entries(har: &mut Value) -> (Vec<Exchange>, usize) {
    let entries = har["log"]["entries"]
        .as_array_mut()
        .map(std::mem::take)
        .unwrap_or_default();
    let count = entries.len();
    let whole = entries
        .into_iter()
        .enumerate()
        .filter(|(_, entry)| is_whole(entry))
        .map(|(index, entry)| Exchange { entry, index })
        .collect();
    (whole, count)
}

/// Scrub a recording whose entries were taken out, and them with it.
fn scrub_taken(har: &mut Value, exchanges: &mut [Exchange]) -> Result<(), String> {
    let entries = exchanges
        .iter_mut()
        .map(|exchange| exchange.entry.take())
        .collect();
    har["log"]["entries"] = Value::Array(entries);
    scrub_har(har)?;
    let scrubbed = har["log"]["entries"]
        .as_array_mut()
        .map(std::mem::take)
        .unwrap_or_default();
    for (exchange, entry) in exchanges.iter_mut().zip(scrubbed) {
        exchange.entry = entry;
    }
    Ok(())
}

/// What a capture noted about its call; a recording has nothing to take.
fn take_meta(har: &mut Value) -> Option<Value> {
    let meta = har.pointer_mut("/log/_apicity")?;
    let names_its_call = ["provider", "endpoint"]
        .iter()
        .all(|name| meta.get(name).is_some_and(Value::is_string));
    names_its_call.then(|| meta.take())
}

pub fn text_in<'a>(value: &'a Value, name: &str) -> &'a str {
    value.get(name).and_then(Value::as_str).unwrap_or_default()
}

fn is_local(exchange: &Exchange) -> bool {
    exchange
        .entry
        .pointer("/_apicity/kind")
        .and_then(Value::as_str)
        == Some("local")
}

/// The number a test run puts behind a folder's name: `kie_1234`.
fn without_number(name: &str) -> Option<&str> {
    let (head, digits) = name.rsplit_once('_')?;
    (!digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit())).then_some(head)
}

/// The provider a recording belongs to, by its name or by its folders.
fn provider_of_recording(har: &Value, file: &str, rows: &Rows) -> Option<String> {
    let recording = har.pointer("/log/_recordingName").and_then(Value::as_str);
    let named = recording.map(|name| match name.split('/').next().unwrap_or_default() {
        "google-flow" => "googleflow",
        first => first,
    });
    if let Some(provider) = named.filter(|name| rows.has_provider(name)) {
        return Some(provider.to_string());
    }
    let mut folder = node_dirname(file);
    while folder != node_dirname(&folder) {
        let name = node_basename(&folder);
        if let Some(provider) = without_number(&name).filter(|name| rows.has_provider(name)) {
            return Some(provider.to_string());
        }
        folder = node_dirname(&folder);
    }
    None
}

/// One endpoint of the catalog, ready to be compared with requests.
struct Row {
    endpoint: &'static EndpointSpec,
    pattern: EndpointPattern,
}

impl Row {
    fn new(endpoint: &'static EndpointSpec) -> Self {
        let EndpointSpec {
            provider,
            method,
            full_url,
            ..
        } = endpoint;
        Self {
            endpoint,
            pattern: EndpointPattern::new(provider, method, full_url),
        }
    }
}

impl AsRef<EndpointPattern> for Row {
    fn as_ref(&self) -> &EndpointPattern {
        &self.pattern
    }
}

/// The catalog.
pub struct Rows {
    rows: Vec<Row>,
}

impl Rows {
    pub fn new(endpoints: &[&'static EndpointSpec]) -> Self {
        Self {
            rows: endpoints
                .iter()
                .map(|endpoint| Row::new(endpoint))
                .collect(),
        }
    }

    pub fn has_provider(&self, provider: &str) -> bool {
        self.rows
            .iter()
            .any(|row| row.endpoint.provider == provider)
    }

    /// The endpoint a request went to, `provider` being the likely one.
    pub fn find(&self, entry: &Value, provider: &str) -> Option<&'static EndpointSpec> {
        find_matching_row(entry, &self.rows, Some(provider)).map(|row| row.endpoint)
    }

    fn of_call(&self, meta: &Value) -> Vec<&Row> {
        let (provider, dot_path) = (text_in(meta, "provider"), text_in(meta, "endpoint"));
        self.rows
            .iter()
            .filter(|row| row.endpoint.provider == provider && row.endpoint.dot_path == dot_path)
            .collect()
    }
}

fn outcome_of(entry: &Value, endpoint: &EndpointSpec) -> Outcome {
    if exchange_succeeded(&endpoint.provider, entry) {
        return Outcome::Ok;
    }
    match status_of(entry) == 0.0 {
        true => Outcome::NetworkError,
        false => Outcome::ProviderError,
    }
}

fn matched_by(entry: &Value, row: &Row) -> MatchedBy {
    match matches_whole_url(entry, &row.pattern) {
        true => MatchedBy::Strict,
        false => MatchedBy::Lenient,
    }
}

/// The only row with this method, if there is only one.
fn sole_row<'a>(rows: &[&'a Row], method: &str) -> Option<&'a Row> {
    let mut matching = rows.iter().filter(|row| row.pattern.has_method(method));
    let first = matching.next().copied();
    first.filter(|_| matching.next().is_none())
}

/// The exchanges of a captured call that went to its endpoint, and the rest.
struct Sorted<'a> {
    row: Option<&'a Row>,
    primary: Vec<MatchedExchange>,
    auxiliary: Vec<Exchange>,
}

fn sort_exchanges<'a>(http: Vec<Exchange>, candidates: &[&'a Row], provider: &str) -> Sorted<'a> {
    let mut sorted = Sorted {
        row: None,
        primary: Vec::new(),
        auxiliary: Vec::new(),
    };
    for exchange in http {
        match find_matching_row(&exchange.entry, candidates, Some(provider)) {
            Some(&row) => {
                sorted.row = sorted.row.or(Some(row));
                let matched_by = matched_by(&exchange.entry, row);
                sorted.primary.push(MatchedExchange {
                    exchange,
                    matched_by,
                });
            }
            None => sorted.auxiliary.push(exchange),
        }
    }
    // The only exchange of a call went to its endpoint, wherever it went.
    if sorted.primary.is_empty() && sorted.auxiliary.len() == 1 {
        let method = sorted.auxiliary[0].entry["request"]["method"]
            .as_str()
            .unwrap_or_default();
        sorted.row = sole_row(candidates, method);
        if sorted.row.is_some() {
            sorted.primary = sorted
                .auxiliary
                .drain(..)
                .map(|exchange| MatchedExchange {
                    exchange,
                    matched_by: MatchedBy::SoleEntry,
                })
                .collect();
        }
    }
    sorted
}

/// One file, read and scrubbed.
struct Recording {
    file: String,
    har: Value,
    http: Vec<Exchange>,
    local: Vec<Exchange>,
}

/// Puts the exchanges of one file after another into the corpus.
struct Loader<'a> {
    corpus: Corpus,
    rows: &'a Rows,
    since: Option<&'a str>,
}

impl Loader<'_> {
    /// False for a call that is too old or cannot say when it was.
    fn keeps(&mut self, time: Option<&str>) -> bool {
        let skipped = &mut self.corpus.inputs.skipped;
        match (self.since, time) {
            (None, _) => true,
            (Some(_), None) => {
                skipped.no_timestamp += 1;
                false
            }
            (Some(since), Some(time)) if cmp_utf16(time, since).is_lt() => {
                skipped.before_since += 1;
                false
            }
            _ => true,
        }
    }

    /// Add a captured call. Gives its exchanges back when no endpoint of the
    /// catalog can be told for it.
    fn add_captured(&mut self, meta: Value, recording: Recording) -> Option<Recording> {
        let provider = text_in(&meta, "provider").to_string();
        let candidates = self.rows.of_call(&meta);
        let first_time = recording.first_time();
        let started = meta.get("startedAt").filter(|value| !value.is_null());
        let time = timestamp(started.or(first_time.as_ref()));
        if !self.keeps(time.as_deref()) {
            return None;
        }
        let Recording {
            file,
            har,
            http,
            local,
        } = recording;
        let sorted = sort_exchanges(http, &candidates, &provider);
        let method = meta.get("method").and_then(Value::as_str);
        let row = sorted
            .row
            .or_else(|| {
                candidates
                    .first()
                    .copied()
                    .filter(|_| candidates.len() == 1)
            })
            .or_else(|| sole_row(&candidates, method?));
        let Some(row) = row else {
            self.corpus.unresolved.push(Unresolved {
                provider,
                endpoint: text_in(&meta, "endpoint").to_string(),
                reason: if candidates.is_empty() {
                    "not-in-catalog"
                } else {
                    "method-ambiguous"
                },
                count: 1,
                files: vec![file.clone()],
            });
            // Nothing matched, so every exchange is still among the rest.
            return Some(Recording {
                file,
                har,
                http: sorted.auxiliary,
                local,
            });
        };
        let noted = meta
            .get("outcome")
            .and_then(Value::as_str)
            .and_then(Outcome::parse);
        let derived = match (sorted.primary.first(), local.is_empty()) {
            (Some(first), _) => outcome_of(&first.exchange.entry, row.endpoint),
            (None, false) => Outcome::LocalError,
            (None, true) => Outcome::ProviderError,
        };
        self.corpus.calls.push(Call {
            endpoint: row.endpoint,
            file,
            meta: Some(meta),
            primary: sorted.primary,
            auxiliary: entries_only(sorted.auxiliary),
            local: entries_only(local),
            outcome: noted.unwrap_or(derived),
            time,
        });
        None
    }

    /// Add every exchange of a recording as a call of its own.
    fn add_recorded(&mut self, recording: Recording, hint: Option<&str>, is_captured: bool) {
        self.corpus.inputs.skipped.local_entries += recording.local.len();
        for exchange in recording.http {
            let time = timestamp(exchange.entry.get("startedDateTime"));
            if !is_captured && !self.keeps(time.as_deref()) {
                continue;
            }
            let Some(row) = find_matching_row(&exchange.entry, &self.rows.rows, hint) else {
                let request = &exchange.entry["request"];
                self.corpus.unmatched.push(Unmatched {
                    method: text_in(request, "method").to_string(),
                    url: masked_url(text_in(request, "url")),
                    provider_hint: hint.map(str::to_string),
                    count: 1,
                });
                continue;
            };
            self.corpus.calls.push(Call {
                endpoint: row.endpoint,
                file: recording.file.clone(),
                meta: None,
                outcome: outcome_of(&exchange.entry, row.endpoint),
                primary: vec![MatchedExchange {
                    matched_by: matched_by(&exchange.entry, row),
                    exchange,
                }],
                auxiliary: Vec::new(),
                local: Vec::new(),
                time,
            });
        }
    }
}

impl Recording {
    fn first_time(&self) -> Option<Value> {
        let first = self
            .http
            .iter()
            .chain(&self.local)
            .min_by_key(|exchange| exchange.index)?;
        first.entry.get("startedDateTime").cloned()
    }
}

fn entries_only(exchanges: Vec<Exchange>) -> Vec<Value> {
    exchanges
        .into_iter()
        .map(|exchange| exchange.entry)
        .collect()
}

fn load_file(loader: &mut Loader, file: String, is_scrubbed: bool) -> CliResult<()> {
    let mut har = match read_recording(&file) {
        Ok(har) => har,
        Err(reason) => {
            loader
                .corpus
                .inputs
                .unreadable
                .push(UnreadableFile { file, reason });
            return Ok(());
        }
    };
    let (mut exchanges, count) = take_entries(&mut har);
    let inputs = &mut loader.corpus.inputs;
    inputs.entries += count;
    inputs.skipped.malformed_entries += count - exchanges.len();
    if !is_scrubbed {
        scrub_taken(&mut har, &mut exchanges).map_err(crash)?;
    }
    let meta = take_meta(&mut har);
    let inputs = &mut loader.corpus.inputs;
    inputs.files += 1;
    match meta {
        Some(_) => inputs.annotated_files += 1,
        None => inputs.legacy_files += 1,
    }
    let (local, http) = exchanges.into_iter().partition(is_local);
    let recording = Recording {
        file,
        har,
        http,
        local,
    };
    let Some(meta) = meta else {
        let hint = provider_of_recording(&recording.har, &recording.file, loader.rows);
        loader.add_recorded(recording, hint.as_deref(), false);
        return Ok(());
    };
    let provider = text_in(&meta, "provider").to_string();
    let hint = Some(provider.as_str()).filter(|provider| loader.rows.has_provider(provider));
    if let Some(recording) = loader.add_captured(meta, recording) {
        loader.add_recorded(recording, hint, true);
    }
    Ok(())
}

/// What nothing expected. The TypeScript CLI ends with a stack trace here,
/// and the same exit status.
fn crash(message: String) -> CliError {
    CliError::new(CliErrorCode::Api, message)
}

/// Read every recording under the paths.
pub fn load_corpus(paths: &[String], rows: &Rows, options: &LoadOptions) -> CliResult<Corpus> {
    let mut corpus = Corpus::default();
    corpus.inputs.paths = paths.to_vec();
    let files = find_files(paths, &options.exclude, &mut corpus)?;
    let mut loader = Loader {
        corpus,
        rows,
        since: options.since,
    };
    for file in files {
        load_file(&mut loader, file, options.is_scrubbed)?;
    }
    let mut corpus = loader.corpus;
    corpus
        .inputs
        .unreadable
        .sort_by(|left, right| cmp_utf16(&left.file, &right.file));
    Ok(corpus)
}
