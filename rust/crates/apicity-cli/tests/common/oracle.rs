//! The single oracle gateway for all TypeScript CLI differential tests.
//!
//! Every place in `apicity-cli` tests that asks the TypeScript CLI goes
//! through [`Oracle::ask_typescript`]:
//!
//! - Default (`APICITY_ORACLE` unset or empty): reads the TypeScript CLI's
//!   normalised answer from `rust/spec/oracle/<module>.jsonl.gz` and
//!   never starts Node. A missing entry is a loud failure, never a skip.
//! - `APICITY_ORACLE=node`: runs Node as before and also compares its live
//!   answer against the committed file (except for non-default random rounds
//!   `APICITY_TEST_ROUND != 0`, which have no committed answers).
//! - `APICITY_ORACLE=write`: runs Node and rewrites
//!   `rust/spec/oracle/<module>.jsonl.gz` deterministically at process
//!   exit. Two writes on unchanged sources produce identical bytes.

use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, Once, OnceLock};
use std::thread;

use flate2::read::GzDecoder;
use flate2::{Compression, GzBuilder};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use super::blank::{fault_to_mend, Fault};
use super::calls::{run_call, Call, CallOutcome};
use super::crash::as_reported;
use super::dice;
use super::server::Server;
use super::shapes;
use super::sweep::{run_live_typescript_sweep, Swept};
use super::{
    assert_no_reports, check_all, describe_difference, drop_dac_override, environment,
    first_difference, jail, node, oracle_script, pre_run_snapshot, repo_root, run, run_in,
    take_turn, workers, write_case_files, Case, Cli, Outcome, Sandbox,
};

const ORACLE_VARIABLE: &str = "APICITY_ORACLE";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OracleMode {
    Committed,
    Node,
    Write,
}

pub fn mode() -> OracleMode {
    match std::env::var(ORACLE_VARIABLE) {
        Err(_) => OracleMode::Committed,
        Ok(value) if value.is_empty() => OracleMode::Committed,
        Ok(value) if value == "node" => OracleMode::Node,
        Ok(value) if value == "write" => OracleMode::Write,
        Ok(other) => {
            panic!("{ORACLE_VARIABLE} must be unset/empty, 'node', or 'write', got {other:?}")
        }
    }
}

pub fn uses_node() -> bool {
    mode() != OracleMode::Committed
}

pub fn require_node_for_random_round() {
    if mode() != OracleMode::Node {
        panic!(
            "Random test rounds (APICITY_TEST_ROUND != 0) have no committed answers and require \
             APICITY_ORACLE=node."
        );
    }
}

/// One static per test module. Workers borrow the same oracle as their test,
/// even when several modules are running at once.
pub struct Oracle {
    module: &'static str,
    committed: OnceLock<HashMap<String, StoredOracleAnswer>>,
}

impl Oracle {
    pub const fn new(module: &'static str) -> Self {
        Self {
            module,
            committed: OnceLock::new(),
        }
    }

    fn name(&self) -> &'static str {
        self.module.rsplit("::").next().unwrap()
    }
}

fn oracle_path(name: &str) -> PathBuf {
    repo_root()
        .join("rust/spec/oracle")
        .join(format!("{name}.jsonl.gz"))
}

fn is_false(value: &bool) -> bool {
    !*value
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NormalizedCaseKey {
    pub kind: String,
    pub args: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub env: Vec<(String, String)>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stdin_sha256: Option<String>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub tty: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub files_sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OracleAnswer {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requests: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub files: Option<String>,
}

impl OracleAnswer {
    pub fn from_outcome(outcome: Outcome) -> Self {
        Self {
            code: outcome.code,
            stdout: outcome.stdout,
            stderr: outcome.stderr,
            requests: None,
            files: None,
        }
    }

    pub fn into_outcome(self) -> Outcome {
        Outcome {
            code: self.code,
            stdout: self.stdout,
            stderr: self.stderr,
        }
    }

    pub fn from_call_outcome(call: CallOutcome) -> Self {
        Self {
            code: call.outcome.code,
            stdout: call.outcome.stdout,
            stderr: call.outcome.stderr,
            requests: Some(call.requests),
            files: Some(call.files),
        }
    }

    pub fn into_call_outcome(self) -> CallOutcome {
        CallOutcome {
            outcome: Outcome {
                code: self.code,
                stdout: self.stdout,
                stderr: self.stderr,
            },
            requests: self.requests.unwrap_or_default(),
            files: self.files.unwrap_or_default(),
        }
    }

    fn normalise_with(&self, bindings: &[(String, String)]) -> Self {
        let norm = |text: &str| normalise_text(text, bindings);
        Self {
            code: self.code,
            stdout: norm(&self.stdout),
            stderr: norm(&self.stderr),
            requests: self.requests.as_deref().map(norm),
            files: self.files.as_deref().map(norm),
        }
    }

    fn expand_with(&self, bindings: &[(String, String)]) -> Self {
        let exp = |text: &str| expand_text(text, bindings);
        Self {
            code: self.code,
            stdout: exp(&self.stdout),
            stderr: exp(&self.stderr),
            requests: self.requests.as_deref().map(exp),
            files: self.files.as_deref().map(exp),
        }
    }
}

fn normalise_text(text: &str, bindings: &[(String, String)]) -> String {
    let repo = repo_root().to_string_lossy().into_owned();
    let mut out = text.replace(&repo, "<REPO>");
    let mut sorted: Vec<&(String, String)> = bindings.iter().collect();
    sorted.sort_by(|a, b| b.1.len().cmp(&a.1.len()));
    for (placeholder, value) in sorted {
        if !value.is_empty() {
            out = out.replace(value, placeholder);
        }
    }
    out
}

fn expand_text(text: &str, bindings: &[(String, String)]) -> String {
    let repo = repo_root().to_string_lossy().into_owned();
    let mut out = text.replace("<REPO>", &repo);
    let mut sorted: Vec<&(String, String)> = bindings.iter().collect();
    sorted.sort_by(|a, b| b.0.len().cmp(&a.0.len()));
    for (placeholder, value) in sorted {
        if !placeholder.is_empty() {
            out = out.replace(placeholder, value);
        }
    }
    out
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct HarBodyRef {
    path: String,
    entry: usize,
    part: String,
    sha256: String,
}

impl HarBodyRef {
    fn placeholder(&self) -> String {
        format!(
            "\"<HAR_BODY:{}:{}:{}>\"",
            self.entry, self.part, self.sha256
        )
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct StoredOracleAnswer {
    answer: OracleAnswer,
    har_refs: Vec<HarBodyRef>,
}

impl StoredOracleAnswer {
    fn resolve_har(&self, label: &str) -> OracleAnswer {
        if self.har_refs.is_empty() {
            return self.answer.clone();
        }
        let mut answer = self.answer.clone();
        answer.stdout = expand_har_refs(&answer.stdout, &self.har_refs, label);
        answer
    }
}

const COMPACT_MIN_BYTES: usize = 4096;

fn har_entry_text<'a>(har: &'a Value, entry: usize, part: &str) -> Option<&'a str> {
    let item = har.get("log")?.get("entries")?.get(entry)?;
    match part {
        "req" => item.get("request")?.get("postData")?.get("text")?.as_str(),
        "resp" => item.get("response")?.get("content")?.get("text")?.as_str(),
        _ => None,
    }
}

fn compact_har_refs(
    key: &NormalizedCaseKey,
    stdout: &str,
    label: &str,
) -> (String, Vec<HarBodyRef>) {
    if stdout.len() < COMPACT_MIN_BYTES {
        return (stdout.to_string(), Vec::new());
    }
    if key.args.first().map(String::as_str) != Some("har")
        || key.args.get(1).map(String::as_str) != Some("show")
    {
        return (stdout.to_string(), Vec::new());
    }
    let Some(repo_arg) = key
        .args
        .iter()
        .skip(2)
        .find(|arg| arg.starts_with("<REPO>/") && arg.ends_with(".har"))
    else {
        return (stdout.to_string(), Vec::new());
    };
    let rel = &repo_arg["<REPO>/".len()..];
    let full = repo_root().join(rel);
    let Ok(raw) = fs::read_to_string(&full) else {
        return (stdout.to_string(), Vec::new());
    };
    let Ok(har) = serde_json::from_str::<Value>(&raw) else {
        return (stdout.to_string(), Vec::new());
    };
    let Some(entries) = har
        .get("log")
        .and_then(|log| log.get("entries"))
        .and_then(Value::as_array)
    else {
        return (stdout.to_string(), Vec::new());
    };
    let mut compacted = stdout.to_string();
    let mut refs = Vec::new();
    for (index, _entry) in entries.iter().enumerate() {
        for part in ["req", "resp"] {
            let Some(text) = har_entry_text(&har, index, part) else {
                continue;
            };
            if text.len() < COMPACT_MIN_BYTES {
                continue;
            }
            let encoded = serde_json::to_string(text).expect("string serializes");
            if !compacted.contains(&encoded) {
                continue;
            }
            let har_ref = HarBodyRef {
                path: repo_arg.clone(),
                entry: index,
                part: part.to_string(),
                sha256: hex::encode(Sha256::digest(text.as_bytes())),
            };
            let placeholder = har_ref.placeholder();
            if compacted.contains(&placeholder) {
                continue;
            }
            compacted = compacted.replace(&encoded, &placeholder);
            refs.push(har_ref);
        }
    }
    if !refs.is_empty() {
        let round_trip = expand_har_refs(&compacted, &refs, label);
        assert_eq!(
            round_trip, stdout,
            "lossless HAR ref compaction round-trip failed for case {label}"
        );
    }
    (compacted, refs)
}

fn expand_har_refs(stdout: &str, refs: &[HarBodyRef], label: &str) -> String {
    let mut out = stdout.to_string();
    let mut loaded: HashMap<&str, Value> = HashMap::new();
    for har_ref in refs {
        let har = loaded.entry(har_ref.path.as_str()).or_insert_with(|| {
            let rel = har_ref.path.strip_prefix("<REPO>/").unwrap_or_else(|| {
                panic!(
                    "committed oracle HAR ref path {:?} must start with <REPO>/ for case: {label}",
                    har_ref.path
                )
            });
            let full = repo_root().join(rel);
            let raw = fs::read_to_string(&full).unwrap_or_else(|error| {
                panic!(
                    "committed oracle HAR ref {} unreadable ({error}) for case: {label}",
                    full.display()
                )
            });
            serde_json::from_str(&raw).unwrap_or_else(|error| {
                panic!(
                    "committed oracle HAR ref {} invalid JSON ({error}) for case: {label}",
                    full.display()
                )
            })
        });
        let text = har_entry_text(har, har_ref.entry, &har_ref.part).unwrap_or_else(|| {
            panic!(
                "committed oracle HAR ref {}[{}].{} missing for case: {label}",
                har_ref.path, har_ref.entry, har_ref.part
            )
        });
        let actual_sha256 = hex::encode(Sha256::digest(text.as_bytes()));
        assert_eq!(
            actual_sha256, har_ref.sha256,
            "committed oracle HAR ref {}[{}].{} sha256 mismatch for case: {label}",
            har_ref.path, har_ref.entry, har_ref.part
        );
        let placeholder = har_ref.placeholder();
        assert!(
            out.contains(&placeholder),
            "committed oracle HAR ref placeholder {placeholder} missing in stdout for case: {label}"
        );
        let encoded = serde_json::to_string(text).expect("string serializes");
        out = out.replace(&placeholder, &encoded);
    }
    out
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
enum CompactText {
    Inline(String),
    Blob {
        #[serde(rename = "$blob")]
        blob: String,
    },
}

impl CompactText {
    fn from_text(text: &str, pool: &HashMap<String, String>) -> Self {
        if let Some(id) = pool.get(text) {
            Self::Blob { blob: id.clone() }
        } else {
            Self::Inline(text.to_string())
        }
    }

    fn resolve(self, blobs: &HashMap<String, String>, path: &Path, line_no: usize) -> String {
        match self {
            Self::Inline(text) => text,
            Self::Blob { blob } => blobs.get(&blob).cloned().unwrap_or_else(|| {
                panic!(
                    "{}:{line_no} references unknown oracle blob {blob}",
                    path.display()
                )
            }),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct BlobLine {
    blob: String,
    text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct OracleRecord {
    key: NormalizedCaseKey,
    code: i32,
    stdout: CompactText,
    stderr: CompactText,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    requests: Option<CompactText>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    files: Option<CompactText>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    har_refs: Vec<HarBodyRef>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
enum OracleLine {
    Blob(BlobLine),
    Record(OracleRecord),
}

#[derive(Debug, Clone)]
pub struct OracleQuery {
    pub key: NormalizedCaseKey,
    pub key_id: String,
    pub label: String,
    pub bindings: Vec<(String, String)>,
}

fn files_fingerprint(case: &Case) -> Option<String> {
    if case.arrange.is_some() {
        let snapshot = pre_run_snapshot(case);
        let mut hasher = Sha256::new();
        hasher.update(b"arranged\0");
        hasher.update(snapshot.as_bytes());
        return Some(hex::encode(hasher.finalize()));
    }
    if case.files.is_empty() && case.tools.is_empty() {
        return None;
    }
    let mut hasher = Sha256::new();
    hasher.update(b"static\0");
    hasher.update((case.files.len() as u64).to_le_bytes());
    for (path, bytes) in &case.files {
        hasher.update((path.len() as u64).to_le_bytes());
        hasher.update(path.as_bytes());
        let norm = match std::str::from_utf8(bytes) {
            Ok(text) => case.normalise_case_text(text).into_bytes(),
            Err(_) => bytes.clone(),
        };
        hasher.update((norm.len() as u64).to_le_bytes());
        hasher.update(&norm);
    }
    hasher.update((case.tools.len() as u64).to_le_bytes());
    for tool in &case.tools {
        hasher.update((tool.len() as u64).to_le_bytes());
        hasher.update(tool.as_bytes());
    }
    Some(hex::encode(hasher.finalize()))
}

impl OracleQuery {
    pub fn new(kind: impl Into<String>, case: &Case, server: Option<String>) -> Self {
        let kind = kind.into();
        let args: Vec<String> = case
            .args
            .iter()
            .map(|arg| case.normalise_case_text(arg))
            .collect();
        let env: Vec<(String, String)> = case
            .env
            .iter()
            .map(|(name, value)| (name.clone(), case.normalise_case_text(value)))
            .collect();
        let stdin_sha256 = case
            .stdin
            .as_ref()
            .map(|bytes| hex::encode(Sha256::digest(bytes)));
        let files_sha256 = files_fingerprint(case);
        let server = server.map(|text| case.normalise_case_text(&text));
        let key = NormalizedCaseKey {
            kind,
            args,
            env,
            stdin_sha256,
            tty: case.tty,
            files_sha256,
            server,
        };
        let key_id = serde_json::to_string(&key).expect("oracle key serializes");
        Self {
            key,
            key_id,
            label: case.label(),
            bindings: case.bindings.clone(),
        }
    }
}

impl Oracle {
    fn load_committed(&self) -> &HashMap<String, StoredOracleAnswer> {
        self.committed
            .get_or_init(|| read_committed(oracle_path(self.name())))
    }
}

fn read_committed(path: PathBuf) -> HashMap<String, StoredOracleAnswer> {
    let file = fs::File::open(&path).unwrap_or_else(|error| {
        panic!(
            "committed oracle file {} could not be read ({error}): run with \
                 APICITY_ORACLE=write to generate it",
            path.display()
        )
    });
    let mut text = String::new();
    GzDecoder::new(file)
        .read_to_string(&mut text)
        .unwrap_or_else(|error| panic!("{} is not valid gzipped UTF-8: {error}", path.display()));
    let mut blobs: HashMap<String, String> = HashMap::new();
    let mut map = HashMap::new();
    for (index, line) in text.lines().enumerate() {
        if line.is_empty() {
            continue;
        }
        let line_no = index + 1;
        let parsed: OracleLine = serde_json::from_str(line).unwrap_or_else(|error| {
            panic!(
                "{}:{line_no} is not valid oracle JSON: {error}",
                path.display()
            )
        });
        match parsed {
            OracleLine::Blob(blob) => {
                if blobs.insert(blob.blob.clone(), blob.text).is_some() {
                    panic!(
                        "{}:{line_no} contains duplicate oracle blob {}",
                        path.display(),
                        blob.blob
                    );
                }
            }
            OracleLine::Record(record) => {
                let key_id = serde_json::to_string(&record.key).expect("oracle key serializes");
                let answer = OracleAnswer {
                    code: record.code,
                    stdout: record.stdout.resolve(&blobs, &path, line_no),
                    stderr: record.stderr.resolve(&blobs, &path, line_no),
                    requests: record
                        .requests
                        .map(|value| value.resolve(&blobs, &path, line_no)),
                    files: record
                        .files
                        .map(|value| value.resolve(&blobs, &path, line_no)),
                };
                let stored = StoredOracleAnswer {
                    answer,
                    har_refs: record.har_refs,
                };
                if map.insert(key_id.clone(), stored).is_some() {
                    panic!(
                        "{}:{line_no} contains duplicate oracle key {key_id}",
                        path.display()
                    );
                }
            }
        }
    }
    map
}

/// The stored answers of every test of the command line, by file name.
pub fn answer_files() -> Vec<String> {
    let folder = oracle_path("").parent().expect("a folder").to_path_buf();
    let entries = fs::read_dir(&folder).expect("rust/spec/oracle must be readable");
    let mut names: Vec<String> = entries
        .flatten()
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter_map(|name| name.strip_suffix(".jsonl.gz").map(str::to_string))
        // The pay-gate program's own, which `apicity-paygate` tests with.
        .filter(|name| name != "program")
        .collect();
    names.sort();
    names
}

/// Every case of one of those files, with its answer.
pub fn stored_answers(name: &str) -> Vec<(NormalizedCaseKey, OracleAnswer)> {
    let key_of = |id: &str| serde_json::from_str(id).expect("an oracle key is JSON");
    read_committed(oracle_path(name))
        .into_iter()
        .map(|(id, stored)| (key_of(&id), stored.answer))
        .collect()
}

struct StoredEntry {
    key: NormalizedCaseKey,
    answer: OracleAnswer,
    label: String,
}

type Entries = BTreeMap<String, StoredEntry>;
static WRITTEN: Mutex<BTreeMap<&str, Entries>> = Mutex::new(BTreeMap::new());
static ANY_PANIC: AtomicBool = AtomicBool::new(false);

fn has_test_filter() -> bool {
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--" {
            continue;
        }
        if matches!(arg.as_str(), "--exact" | "--ignored" | "--skip") || arg.starts_with("--skip=")
        {
            return true;
        }
        if matches!(
            arg.as_str(),
            "--test-threads" | "--format" | "--color" | "--logfile" | "--shuffle-seed"
        ) {
            let _ = args.next();
            continue;
        }
        if !arg.starts_with('-') {
            return true;
        }
    }
    false
}

extern "C" fn flush_written_at_exit() {
    if ANY_PANIC.load(Ordering::SeqCst) {
        eprintln!("APICITY_ORACLE=write: skipping all files because a test panicked");
        return;
    }
    let Ok(mut modules) = WRITTEN.lock() else {
        return;
    };
    for (name, entries) in std::mem::take(&mut *modules) {
        if !entries.is_empty() {
            write_module(name, &entries);
        }
    }
}

fn write_module(name: &str, entries: &Entries) {
    let path = oracle_path(name);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).expect("rust/spec/oracle directory must be creatable");
    }
    let mut compacted: Vec<(&StoredEntry, String, Vec<HarBodyRef>)> =
        Vec::with_capacity(entries.len());
    let mut counts: HashMap<&str, usize> = HashMap::new();
    for entry in entries.values() {
        let (stdout, har_refs) = compact_har_refs(&entry.key, &entry.answer.stdout, &entry.label);
        compacted.push((entry, stdout, har_refs));
    }
    for (entry, stdout, _har_refs) in &compacted {
        for text in [
            Some(stdout.as_str()),
            Some(entry.answer.stderr.as_str()),
            entry.answer.requests.as_deref(),
            entry.answer.files.as_deref(),
        ]
        .into_iter()
        .flatten()
        {
            if text.len() >= COMPACT_MIN_BYTES {
                *counts.entry(text).or_insert(0) += 1;
            }
        }
    }
    let mut blobs_by_id: BTreeMap<String, String> = BTreeMap::new();
    let mut id_by_text: HashMap<String, String> = HashMap::new();
    for (text, count) in counts {
        if count >= 2 {
            let id = hex::encode(Sha256::digest(text.as_bytes()));
            blobs_by_id
                .entry(id.clone())
                .or_insert_with(|| text.to_string());
            id_by_text.insert(text.to_string(), id);
        }
    }
    let mut encoder = GzBuilder::new()
        .mtime(0)
        .operating_system(3)
        .write(Vec::new(), Compression::default());
    for (blob, text) in &blobs_by_id {
        let line = serde_json::to_string(&BlobLine {
            blob: blob.clone(),
            text: text.clone(),
        })
        .expect("oracle blob serializes");
        encoder
            .write_all(line.as_bytes())
            .expect("memory takes every byte");
        encoder.write_all(b"\n").expect("memory takes every byte");
    }
    for (entry, stdout, har_refs) in compacted {
        let record = OracleRecord {
            key: entry.key.clone(),
            code: entry.answer.code,
            stdout: CompactText::from_text(&stdout, &id_by_text),
            stderr: CompactText::from_text(&entry.answer.stderr, &id_by_text),
            requests: entry
                .answer
                .requests
                .as_deref()
                .map(|text| CompactText::from_text(text, &id_by_text)),
            files: entry
                .answer
                .files
                .as_deref()
                .map(|text| CompactText::from_text(text, &id_by_text)),
            har_refs,
        };
        let line = serde_json::to_string(&record).expect("oracle record serializes");
        encoder
            .write_all(line.as_bytes())
            .expect("memory takes every byte");
        encoder.write_all(b"\n").expect("memory takes every byte");
    }
    let gz = encoder.finish().expect("gzip stream finishes");
    let temp = path.with_file_name(format!(
        ".{}.{}.tmp",
        path.file_name().unwrap().to_string_lossy(),
        std::process::id()
    ));
    fs::write(&temp, gz).expect("temp oracle file must be writable");
    fs::rename(&temp, &path).expect("oracle file must rename atomically");
}

fn ensure_write_hook() {
    static REGISTERED: Once = Once::new();
    REGISTERED.call_once(|| {
        assert!(
            !has_test_filter(),
            "APICITY_ORACLE=write must run the entire test binary without a test filter so no \
             committed cases are dropped."
        );
        let previous = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            ANY_PANIC.store(true, Ordering::SeqCst);
            previous(info);
        }));
        // SAFETY: `flush_written_at_exit` is an `extern "C" fn()` touching only
        // static memory and filesystem I/O.
        let rc = unsafe { libc::atexit(flush_written_at_exit) };
        assert_eq!(rc, 0, "atexit registration must succeed");
    });
}

fn describe_oracle_drift(label: &str, committed: &OracleAnswer, live: &OracleAnswer) -> String {
    let mut report = format!("  {label}\n");
    if committed.code != live.code {
        report.push_str(&format!(
            "    exit status: committed {}, live node {}\n",
            committed.code, live.code
        ));
    }
    if committed.stdout != live.stdout {
        report.push_str(&format!(
            "    stdout differs (committed vs live node) at {}\n",
            first_difference(&committed.stdout, &live.stdout)
        ));
    }
    if committed.stderr != live.stderr {
        report.push_str(&format!(
            "    stderr differs (committed vs live node) at {}\n",
            first_difference(&committed.stderr, &live.stderr)
        ));
    }
    if committed.requests != live.requests {
        report.push_str(&format!(
            "    requests differ (committed vs live node) at {}\n",
            first_difference(
                committed.requests.as_deref().unwrap_or(""),
                live.requests.as_deref().unwrap_or("")
            )
        ));
    }
    if committed.files != live.files {
        report.push_str(&format!(
            "    files differ (committed vs live node) at {}\n",
            first_difference(
                committed.files.as_deref().unwrap_or(""),
                live.files.as_deref().unwrap_or("")
            )
        ));
    }
    report
}

impl Oracle {
    /// Fail on a case whose answer proves nothing, whatever the Rust CLI says:
    /// see [`super::blank`].
    fn refuse_blanks<'a>(
        &self,
        queries: &[OracleQuery],
        answers: impl IntoIterator<Item = &'a OracleAnswer>,
    ) {
        let blanks: Vec<(&OracleQuery, Fault)> = queries
            .iter()
            .zip(answers)
            .filter_map(|(query, answer)| {
                let fault = fault_to_mend(self.name(), &query.key, answer)?;
                Some((query, fault))
            })
            .collect();
        let shown = blanks.iter().take(25);
        let lines =
            shown.map(|(query, fault)| format!("  {}\n    {}", query.label, fault.explained()));
        assert!(
            blanks.is_empty(),
            "{} of {} cases prove nothing:\n{}",
            blanks.len(),
            queries.len(),
            lines.collect::<Vec<_>>().join("\n")
        );
    }

    /// The one function every TypeScript CLI oracle query passes through.
    fn ask_typescript(
        &self,
        queries: &[OracleQuery],
        run_live: impl FnOnce() -> Vec<OracleAnswer>,
    ) -> Vec<OracleAnswer> {
        drop_dac_override();
        let round = dice::round();
        if round != 0 {
            require_node_for_random_round();
        }
        match mode() {
            OracleMode::Committed => {
                let committed = self.load_committed();
                let path = oracle_path(self.name());
                let stored: Vec<&StoredOracleAnswer> = queries
                    .iter()
                    .map(|query| {
                        committed.get(&query.key_id).unwrap_or_else(|| {
                            panic!(
                                "missing committed oracle answer in {} for case: {}\nkey: {}\nRun \
                             with APICITY_ORACLE=write to regenerate.",
                                path.display(),
                                query.label,
                                query.key_id
                            )
                        })
                    })
                    .collect();
                self.refuse_blanks(queries, stored.iter().map(|stored| &stored.answer));
                queries
                    .iter()
                    .zip(stored)
                    .map(|(query, stored)| {
                        stored
                            .resolve_har(&query.label)
                            .expand_with(&query.bindings)
                    })
                    .collect()
            }
            OracleMode::Node => {
                let live = run_live();
                assert_eq!(live.len(), queries.len(), "one live answer per query");
                self.refuse_blanks(queries, &live);
                if round == 0 {
                    let committed = self.load_committed();
                    let path = oracle_path(self.name());
                    let mut diffs = Vec::new();
                    for (query, answer) in queries.iter().zip(&live) {
                        let normalised = answer.normalise_with(&query.bindings);
                        match committed.get(&query.key_id) {
                            None => diffs.push(format!(
                                "  {} (missing from committed oracle {})\n    key: {}",
                                query.label,
                                path.display(),
                                query.key_id
                            )),
                            Some(stored) => {
                                let resolved = stored.resolve_har(&query.label);
                                if resolved != normalised {
                                    diffs.push(describe_oracle_drift(
                                        &query.label,
                                        &resolved,
                                        &normalised,
                                    ));
                                }
                            }
                        }
                    }
                    assert!(
                        diffs.is_empty(),
                        "APICITY_ORACLE=node: {} of {} cases differ from committed oracle {}:\n{}",
                        diffs.len(),
                        queries.len(),
                        path.display(),
                        diffs.into_iter().take(25).collect::<Vec<_>>().join("\n")
                    );
                }
                live
            }
            OracleMode::Write => {
                ensure_write_hook();
                let live = run_live();
                assert_eq!(live.len(), queries.len(), "one live answer per query");
                self.refuse_blanks(queries, &live);
                let mut modules = WRITTEN.lock().unwrap();
                let store = modules.entry(self.name()).or_default();
                for (query, answer) in queries.iter().zip(&live) {
                    let normalised = answer.normalise_with(&query.bindings);
                    if let Some(existing) = store.get(&query.key_id) {
                        assert_eq!(
                            existing.answer,
                            normalised,
                            "oracle key collision in {}: case {} disagrees with previous case {}\nkey: {}",
                            self.name(),
                            query.label,
                            existing.label,
                            query.key_id
                        );
                    } else {
                        store.insert(
                            query.key_id.clone(),
                            StoredEntry {
                                key: query.key.clone(),
                                answer: normalised,
                                label: query.label.clone(),
                            },
                        );
                    }
                }
                live
            }
        }
    }

    /// Ask the TypeScript CLI for one standalone case (`Outcome` only).
    pub fn typescript_outcome(&self, case: &Case) -> Outcome {
        self.typescript_outcome_in("outcome", case, None)
    }

    /// Ask the TypeScript CLI for one case in a sandbox with an optional server origin.
    pub fn typescript_outcome_in(
        &self,
        kind: &str,
        case: &Case,
        server_origin: Option<&str>,
    ) -> Outcome {
        self.typescript_outcome_transformed(kind, case, server_origin, |outcome| outcome)
    }

    /// Ask the TypeScript CLI for one case in a sandbox with an optional server
    /// origin, applying `transform` to the live Node answer before storing or
    /// comparing (e.g. `shapes::stable` on media filenames that embed the clock).
    pub fn typescript_outcome_transformed(
        &self,
        kind: &str,
        case: &Case,
        server_origin: Option<&str>,
        transform: impl FnOnce(Outcome) -> Outcome,
    ) -> Outcome {
        let query = OracleQuery::new(kind, case, None);
        let mut answers = self.ask_typescript(&[query], || {
            let sandbox = match server_origin {
                Some(origin) => Sandbox::with_server(origin),
                None => Sandbox::new(),
            };
            vec![OracleAnswer::from_outcome(transform(run_in(
                Cli::TypeScript,
                case,
                &sandbox,
            )))]
        });
        answers.remove(0).into_outcome()
    }

    /// Ask the TypeScript CLI for one `Call` (`Outcome` + requests + files).
    pub fn typescript_call(&self, call: &Call, server: &Server) -> CallOutcome {
        self.typescript_call_transformed("call", call, server, |outcome| outcome)
    }

    /// Ask the TypeScript CLI for one `Call`, applying `transform` to the live
    /// Node answer before storing/comparing (e.g. `as_reported` or `doctor`'s
    /// Node version placeholder).
    pub fn typescript_call_transformed(
        &self,
        kind: &str,
        call: &Call,
        server: &Server,
        transform: impl FnOnce(CallOutcome) -> CallOutcome,
    ) -> CallOutcome {
        let mut query = OracleQuery::new(kind, &call.case, Some(call.server_key()));
        query.bindings.push((
            "{elsewhere}".to_string(),
            format!("localhost:{}", server.port()),
        ));
        let mut answers = self.ask_typescript(&[query], || {
            let outcome = transform(run_call(Cli::TypeScript, call, server));
            vec![OracleAnswer::from_call_outcome(outcome)]
        });
        answers.remove(0).into_call_outcome()
    }

    /// Ask the TypeScript CLI for a sweep of calls (`CallOutcome` per call).
    pub fn typescript_sweep(&self, calls: &[Swept]) -> Vec<CallOutcome> {
        let queries: Vec<OracleQuery> = calls
            .iter()
            .map(|call| OracleQuery::new("sweep", &call.case, Some(call.server_key())))
            .collect();
        let answers = self.ask_typescript(&queries, || {
            run_live_typescript_sweep(calls)
                .into_iter()
                .map(OracleAnswer::from_call_outcome)
                .collect()
        });
        answers
            .into_iter()
            .map(OracleAnswer::into_call_outcome)
            .collect()
    }

    /// Ask the TypeScript CLI for one full-disk stdout test case (`tests/cli/stdout.rs`).
    pub fn typescript_full_disk(
        &self,
        case: &Case,
        blocks: u32,
        run_live: impl FnOnce() -> Outcome,
    ) -> Outcome {
        let query = OracleQuery::new(format!("full_disk:{blocks}"), case, None);
        let mut answers =
            self.ask_typescript(&[query], || vec![OracleAnswer::from_outcome(run_live())]);
        answers.remove(0).into_outcome()
    }

    /// What the TypeScript CLI answers to each case (from the committed oracle by
    /// default, or from batched Node processes under `APICITY_ORACLE=node|write`).
    pub fn run_typescript_batch(&self, cases: &[Case]) -> Vec<Outcome> {
        let queries: Vec<OracleQuery> = cases
            .iter()
            .map(|case| OracleQuery::new("batch", case, None))
            .collect();
        self.ask_typescript(&queries, || {
            run_live_typescript_batch(cases)
                .into_iter()
                .map(OracleAnswer::from_outcome)
                .collect()
        })
        .into_iter()
        .map(OracleAnswer::into_outcome)
        .collect()
    }

    /// Both CLIs must print the same and exit the same for every case, with the
    /// TypeScript side answered in batches.
    pub fn assert_same_batched(&self, what: &str, cases: Vec<Case>) {
        let expected = self.run_typescript_batch(&cases);
        assert_as_expected(what, cases, expected);
    }

    /// The same for commands the TypeScript CLI can crash in: see
    /// [`super::crash`].
    pub fn assert_same_or_crashed(&self, what: &str, cases: Vec<Case>) {
        let queries: Vec<OracleQuery> = cases
            .iter()
            .map(|case| OracleQuery::new("batch_reported", case, None))
            .collect();
        let expected: Vec<Outcome> = self
            .ask_typescript(&queries, || {
                run_live_typescript_batch(&cases)
                    .into_iter()
                    .zip(&cases)
                    .map(|(outcome, case)| OracleAnswer::from_outcome(as_reported(case, outcome)))
                    .collect()
            })
            .into_iter()
            .map(OracleAnswer::into_outcome)
            .collect();
        assert_as_expected(what, cases, expected);
    }
}

fn batch_script() -> &'static Path {
    Path::new(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/common/oracle_batch.mjs"
    ))
}

fn case_json(case: &Case, sandbox: &Sandbox, mark: Option<String>) -> Value {
    let args: Vec<String> = case.args.iter().map(|arg| sandbox.expand(arg)).collect();
    let env: serde_json::Map<String, Value> = environment(case, sandbox)
        .into_iter()
        .map(|(name, value)| (name, Value::String(value)))
        .collect();
    json!({
        "args": args,
        "env": env,
        "cwd": sandbox.work(),
        "stdin": case.stdin.as_ref().map(|bytes| String::from_utf8_lossy(bytes).into_owned()),
        "tty": case.tty,
        "mark": mark,
    })
}

fn outcome_of(answer: &Value, sandbox: &Sandbox) -> Outcome {
    let text = |key: &str| sandbox.normalise(answer[key].as_str().unwrap_or_default());
    Outcome {
        stdout: text("stdout"),
        // A `--verbose` line says how long the call took.
        stderr: shapes::stable(&shapes::without_node_notes(&text("stderr"))),
        code: answer["code"].as_i64().unwrap_or(-1) as i32,
    }
}

/// Run a list of cases through one Node process, in order.
fn run_list(cases: &[Case]) -> Vec<Outcome> {
    let sandboxes: Vec<Sandbox> = cases.iter().map(|_| Sandbox::new()).collect();
    run_in_one_process(cases, &sandboxes, |_| None)
}

/// Run a list of cases through one Node process, in order, each in its own
/// sandbox. `mark` is a URL to request just before a case starts.
pub fn run_in_one_process(
    cases: &[Case],
    sandboxes: &[Sandbox],
    mark: impl Fn(usize) -> Option<String>,
) -> Vec<Outcome> {
    drop_dac_override();
    let list: Vec<Value> = cases
        .iter()
        .zip(sandboxes)
        .enumerate()
        .map(|(index, (case, sandbox))| {
            write_case_files(case, sandbox);
            case_json(case, sandbox, mark(index))
        })
        .collect();
    let home = Sandbox::new();
    let cases_path = home.root.join("cases.json");
    fs::write(&cases_path, Value::Array(list).to_string()).expect("the case list is writable");
    let main = oracle_script().with_file_name("main.js");
    let mut words: Vec<std::ffi::OsString> = Vec::new();
    words.extend(jail().unwrap_or_default().iter().map(|word| word.into()));
    words.extend([
        node().into(),
        batch_script().into(),
        main.into(),
        cases_path.into(),
    ]);
    let _turn = take_turn();
    let output = super::output(
        Command::new(&words[0])
            .args(&words[1..])
            .env_clear()
            .envs(environment(&Case::default(), &home))
            .current_dir(home.work()),
    )
    .expect("Node must start");
    assert!(
        output.status.success(),
        "the batch run of the TypeScript CLI failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let answers: Vec<Value> =
        serde_json::from_slice(&output.stdout).expect("the batch run prints a JSON array");
    assert_eq!(answers.len(), cases.len(), "one answer per case");
    answers
        .iter()
        .zip(sandboxes)
        .map(|(answer, sandbox)| outcome_of(answer, sandbox))
        .collect()
}

fn run_live_typescript_batch(cases: &[Case]) -> Vec<Outcome> {
    let size = cases.len().div_ceil(workers()).max(1);
    thread::scope(|scope| {
        let handles: Vec<_> = cases
            .chunks(size)
            .map(|chunk| scope.spawn(move || run_list(chunk)))
            .collect();
        handles
            .into_iter()
            .flat_map(|handle| handle.join().expect("a batch run must finish"))
            .collect()
    })
}

fn assert_as_expected(what: &str, cases: Vec<Case>, expected: Vec<Outcome>) {
    assert!(!cases.is_empty(), "{what}: no cases");
    let pairs: Vec<(&Case, &Outcome)> = cases.iter().zip(&expected).collect();
    let reports = check_all(&pairs, |(case, typescript)| {
        let mut rust = run(Cli::Rust, case);
        rust.stderr = shapes::stable(&rust.stderr);
        describe_difference(case, typescript, &rust)
    });
    assert_no_reports(what, cases.len(), reports);
}
