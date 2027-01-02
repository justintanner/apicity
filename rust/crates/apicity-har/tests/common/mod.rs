//! Shared by the integration tests: the committed recordings, the fixture
//! files, and the request each entry was recorded from.
//!
//! Everything here reads. Nothing under `tests/recordings` or
//! `tests/fixtures` is ever written.

#![allow(dead_code)]

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use apicity_har::js::json;
use apicity_har::{
    parse_har, request_id, stored_headers, FormField, FormValue, Har, HarEntry, MatchConfig,
    PollyRequest, RequestBody,
};
use sha2::{Digest, Sha256};

/// The repository root, found from this crate's manifest directory.
pub fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .canonicalize()
        .expect("the repository root exists")
}

/// Every file under `dir`, sorted by path.
pub fn files_under(dir: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    collect_files(dir, &mut out);
    out.sort();
    out
}

fn collect_files(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_files(&path, out);
        } else {
            out.push(path);
        }
    }
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

/// One committed recording.
pub struct Loaded {
    /// The path relative to the repository root, with `/` separators.
    pub relative: String,
    /// The file's text.
    pub text: String,
    pub har: Har,
}

impl Loaded {
    pub fn name(&self) -> &str {
        self.har.log.recording_name.as_deref().unwrap_or("")
    }
}

/// Every `recording.har` under `tests/recordings`, parsed once per test
/// binary.
pub fn corpus() -> &'static [Loaded] {
    static CORPUS: OnceLock<Vec<Loaded>> = OnceLock::new();
    CORPUS.get_or_init(load_corpus)
}

fn load_corpus() -> Vec<Loaded> {
    let root = repo_root();
    files_under(&root.join("tests/recordings"))
        .into_iter()
        .filter(|path| path.file_name().is_some_and(|name| name == "recording.har"))
        .map(|path| load_recording(&root, &path))
        .collect()
}

fn load_recording(root: &Path, path: &Path) -> Loaded {
    let text =
        std::fs::read_to_string(path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    let har =
        parse_har(text.as_bytes()).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    let relative = path
        .strip_prefix(root)
        .expect("a recording lies under the repository root")
        .to_string_lossy()
        .replace('\\', "/");
    Loaded {
        relative,
        text,
        har,
    }
}

/// Bytes a test may have uploaded, and where they come from.
pub struct Candidate {
    pub source: String,
    pub bytes: Vec<u8>,
    pub sha256: String,
}

impl Candidate {
    fn new(source: String, bytes: Vec<u8>) -> Candidate {
        Candidate {
            sha256: sha256_hex(&bytes),
            source,
            bytes,
        }
    }
}

/// A body a test builds in its own source instead of reading a fixture file.
/// The content is `pieces` joined by `joiner`; each piece is a string literal
/// of the named test.
struct InlineBody {
    test: &'static str,
    pieces: &'static [&'static str],
    joiner: &'static str,
}

const INLINE_BODIES: &[InlineBody] = &[
    InlineBody {
        test: "tests/integration/b2-object-core.test.ts",
        pieces: &["hello from @apicity/b2 object core test\\n"],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/elevenlabs-audio-native.test.ts",
        pieces: &[
            "<html><body><h1>Apicity Audio Native</h1>",
            "<p>A short article used to exercise the Audio Native project flow.</p>",
            "</body></html>",
        ],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/elevenlabs-convai-knowledge-base.test.ts",
        pieces: &["Apicity knowledge base file upload route test."],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/xai-collections-documents-add.test.ts",
        pieces: &["Test document content"],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/xai-collections-documents-batchget.test.ts",
        pieces: &["Content 1"],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/xai-collections-documents-batchget.test.ts",
        pieces: &["Content 2"],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/xai-collections-documents-delete.test.ts",
        pieces: &["Test content for deletion"],
        joiner: "",
    },
    InlineBody {
        test: "tests/integration/xai-documents-search.test.ts",
        pieces: &[
            "Apicity documents-search fixture.",
            "The searchable keyword is aurora-test-vector.",
        ],
        joiner: "\n",
    },
];

/// A data URL a test writes inline in its own source instead of reading a
/// fixture file.
struct InlineDataUrl {
    test: &'static str,
    literal: &'static str,
    extension: &'static str,
}

const INLINE_DATA_URLS: &[InlineDataUrl] = &[InlineDataUrl {
    test: "tests/integration/alibaba-qwen-audio-asr.test.ts",
    literal: "data:audio/wav;base64,UklGRg==",
    extension: ".wav",
}];

fn inline_data_url_candidate(root: &Path, entry: &InlineDataUrl) -> Candidate {
    let source = std::fs::read_to_string(root.join(entry.test))
        .unwrap_or_else(|error| panic!("{}: {error}", entry.test));
    assert!(
        source.contains(&format!("\"{}\"", entry.literal)),
        "{} no longer holds the string literal {:?}: update INLINE_DATA_URLS",
        entry.test,
        entry.literal
    );
    let payload = entry
        .literal
        .split_once(";base64,")
        .map(|(_, payload)| payload)
        .expect("an inline data URL carries ;base64,");
    let bytes = apicity_har::js::base64::decode(payload);
    Candidate::new(
        format!("{}#inline{}", entry.test, entry.extension),
        bytes,
    )
}

/// The content of an inline body, after checking that the named test still
/// spells each piece. A piece is written as it appears in the TypeScript
/// source, so `\\n` here is the two characters `\n` there and a line feed in
/// the body.
fn inline_candidate(root: &Path, body: &InlineBody) -> Candidate {
    let source = std::fs::read_to_string(root.join(body.test))
        .unwrap_or_else(|error| panic!("{}: {error}", body.test));
    for piece in body.pieces {
        assert!(
            source.contains(&format!("\"{piece}\"")),
            "{} no longer holds the string literal {piece:?}: update INLINE_BODIES",
            body.test
        );
    }
    let content = body
        .pieces
        .iter()
        .map(|piece| piece.replace("\\n", "\n"))
        .collect::<Vec<String>>()
        .join(body.joiner);
    Candidate::new(format!("{} (inline)", body.test), content.into_bytes())
}

/// Every byte string a test could have uploaded: each file under
/// `tests/fixtures`, and the bodies tests build inline.
pub struct Pool {
    pub candidates: Vec<Candidate>,
    by_size: HashMap<usize, Vec<usize>>,
}

impl Pool {
    fn new(candidates: Vec<Candidate>) -> Pool {
        let mut by_size: HashMap<usize, Vec<usize>> = HashMap::new();
        for (index, candidate) in candidates.iter().enumerate() {
            by_size
                .entry(candidate.bytes.len())
                .or_default()
                .push(index);
        }
        Pool {
            candidates,
            by_size,
        }
    }

    pub fn of_size(&self, size: usize) -> Vec<&Candidate> {
        self.by_size
            .get(&size)
            .map(|indexes| {
                indexes
                    .iter()
                    .map(|index| &self.candidates[*index])
                    .collect()
            })
            .unwrap_or_default()
    }

    pub fn with_extension(&self, extensions: &[&str]) -> Vec<&Candidate> {
        self.candidates
            .iter()
            .filter(|candidate| extensions.iter().any(|ext| candidate.source.ends_with(ext)))
            .collect()
    }
}

pub fn pool() -> &'static Pool {
    static POOL: OnceLock<Pool> = OnceLock::new();
    POOL.get_or_init(load_pool)
}

fn load_pool() -> Pool {
    let root = repo_root();
    let mut candidates: Vec<Candidate> = files_under(&root.join("tests/fixtures"))
        .into_iter()
        .map(|path| {
            let bytes =
                std::fs::read(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
            let source = path
                .strip_prefix(&root)
                .expect("a fixture lies under the repository root")
                .to_string_lossy()
                .replace('\\', "/");
            Candidate::new(source, bytes)
        })
        .collect();
    candidates.extend(
        INLINE_BODIES
            .iter()
            .map(|body| inline_candidate(&root, body)),
    );
    candidates.extend(
        INLINE_DATA_URLS
            .iter()
            .map(|entry| inline_data_url_candidate(&root, entry)),
    );
    Pool::new(candidates)
}

/// One field of a form as it was sent.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SentValue {
    Text(String),
    File(Vec<u8>),
}

/// A request body as the test sent it, before the harness rewrote it for the
/// recording.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SentBody {
    None,
    Text(String),
    Bytes(Vec<u8>),
    Form(Vec<(String, SentValue)>),
}

/// How the sent request of an entry was established.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Recovery {
    /// The stored request hashes to the entry's `_id` as it stands.
    Stored,
    /// The stored body is the UTF-8 text of bytes the client sent as a typed
    /// array.
    BytesOfText,
    /// The stored body has no text; the bytes are a repository file.
    BytesFromFile,
    /// The stored body is the harness's multipart summary; the form was
    /// rebuilt from it, with each file's bytes found by size.
    Form,
    /// The stored JSON body had inline media summarized; each placeholder was
    /// put back from a repository file.
    JsonMedia,
}

/// The request an entry was recorded from.
pub struct Sent {
    pub recovery: Recovery,
    pub body: SentBody,
    /// Where each rebuilt byte string came from.
    pub sources: Vec<String>,
}

/// Runs `use_request` over the request made of an entry's stored method, URL
/// and headers and the given body.
pub fn with_request<T>(
    entry: &HarEntry,
    body: &SentBody,
    use_request: impl FnOnce(&PollyRequest<'_>) -> T,
) -> T {
    let headers = stored_headers(entry);
    let fields: Vec<FormField<'_>> = match body {
        SentBody::Form(fields) => fields
            .iter()
            .map(|(name, value)| FormField {
                name,
                value: match value {
                    SentValue::Text(text) => FormValue::Text(text),
                    SentValue::File(bytes) => FormValue::File(bytes),
                },
            })
            .collect(),
        _ => Vec::new(),
    };
    let request_body = match body {
        SentBody::None => RequestBody::None,
        SentBody::Text(text) => RequestBody::Text(text),
        SentBody::Bytes(bytes) => RequestBody::Bytes(bytes),
        SentBody::Form(_) => RequestBody::Form(&fields),
    };
    use_request(&PollyRequest {
        method: &entry.request.method,
        url: &entry.request.url,
        headers: &headers,
        body: request_body,
    })
}

/// True when `body` on the entry's stored request hashes to the entry's
/// `_id`.
fn reproduces(entry: &HarEntry, body: &SentBody, config: &MatchConfig) -> bool {
    let id = with_request(entry, body, |request| request_id(request, config));
    id.ok().as_deref() == entry.id.as_deref()
}

fn stored_text(entry: &HarEntry) -> Option<&str> {
    entry
        .request
        .post_data
        .as_ref()
        .and_then(|post_data| post_data.text.as_deref())
}

fn stored_header<'a>(entry: &'a HarEntry, name: &str) -> Option<&'a str> {
    entry
        .request
        .headers
        .iter()
        .find(|header| header.name.eq_ignore_ascii_case(name))
        .map(|header| header.value.as_str())
}

/// The decoded response bodies of a recording, which a later request of the
/// same test may upload again.
fn response_candidates(har: &Har) -> Vec<Candidate> {
    har.log
        .entries
        .iter()
        .enumerate()
        .filter_map(|(index, entry)| {
            let body = apicity_har::response_of(entry).ok()?.body?;
            Some(Candidate::new(format!("response of entry {index}"), body))
        })
        .collect()
}

/// Every way to pick one item from each list, in order.
fn combinations<'a, T>(lists: &'a [Vec<&'a T>]) -> Vec<Vec<&'a T>> {
    let mut out: Vec<Vec<&'a T>> = vec![Vec::new()];
    for list in lists {
        let mut next: Vec<Vec<&'a T>> = Vec::with_capacity(out.len() * list.len());
        for prefix in &out {
            for item in list {
                let mut longer = prefix.clone();
                longer.push(*item);
                next.push(longer);
            }
        }
        out = next;
    }
    out
}

/// One field of the harness's multipart summary: a string value, or the
/// description of a file.
enum SummaryField {
    Text(String),
    File { size: usize },
}

/// The fields of a multipart summary (`{"_multipart":true,...}`) in order, a
/// repeated name once per value. None when the text is not such a summary.
fn summary_fields(text: &str) -> Option<Vec<(String, SummaryField)>> {
    let value = json::parse(text).ok()?;
    let object = value.as_object()?;
    if object.get("_multipart") != Some(&serde_json::Value::Bool(true)) {
        return None;
    }
    let mut fields: Vec<(String, SummaryField)> = Vec::new();
    for (name, value) in object {
        if name == "_multipart" {
            continue;
        }
        let items: Vec<&serde_json::Value> = match value {
            serde_json::Value::Array(items) => items.iter().collect(),
            single => vec![single],
        };
        for item in items {
            fields.push((name.clone(), summary_field(item)?));
        }
    }
    Some(fields)
}

fn summary_field(item: &serde_json::Value) -> Option<SummaryField> {
    if let Some(text) = item.as_str() {
        return Some(SummaryField::Text(text.to_string()));
    }
    let file = item.as_object()?;
    if file.get("_file") != Some(&serde_json::Value::Bool(true)) {
        return None;
    }
    let size = usize::try_from(file.get("size")?.as_u64()?).ok()?;
    Some(SummaryField::File { size })
}

/// Rebuilds the form behind a multipart summary: each file field takes the
/// candidate of its size that makes the request hash to the entry's `_id`.
fn recover_form(
    entry: &HarEntry,
    text: &str,
    config: &MatchConfig,
    pool: &Pool,
    responses: &[Candidate],
) -> Option<Sent> {
    let fields = summary_fields(text)?;
    let lists: Vec<Vec<&Candidate>> = fields
        .iter()
        .filter_map(|(_, field)| match field {
            SummaryField::File { size } => {
                let mut list = pool.of_size(*size);
                list.extend(responses.iter().filter(|c| c.bytes.len() == *size));
                Some(list)
            }
            SummaryField::Text(_) => None,
        })
        .collect();
    for picks in combinations(&lists) {
        let mut files = picks.iter();
        let form: Vec<(String, SentValue)> = fields
            .iter()
            .map(|(name, field)| {
                let value = match field {
                    SummaryField::Text(text) => SentValue::Text(text.clone()),
                    SummaryField::File { .. } => {
                        SentValue::File(files.next().expect("one pick per file").bytes.clone())
                    }
                };
                (name.clone(), value)
            })
            .collect();
        let body = SentBody::Form(form);
        if reproduces(entry, &body, config) {
            return Some(Sent {
                recovery: Recovery::Form,
                body,
                sources: picks.iter().map(|pick| pick.source.clone()).collect(),
            });
        }
    }
    None
}

/// A summarized media string inside a stored JSON body: where it sits in the
/// text, and which candidates could stand behind it.
struct MediaSlot<'a> {
    start: usize,
    end: usize,
    /// The text that leads the base64 payload: a data URL header, or nothing.
    prefix: String,
    candidates: Vec<&'a Candidate>,
}

const DATA_URL_TAIL: &str = " data URL — replace with a real URL or upload>\"";
const INLINE_HEAD: &str = "\"<inline ";

/// The file extensions that carry a media type.
fn extensions_of(mime: &str) -> &'static [&'static str] {
    match mime {
        "image/jpeg" => &[".jpg", ".jpeg"],
        "image/png" => &[".png"],
        "video/mp4" => &[".mp4"],
        "audio/mpeg" | "audio/mp3" => &[".mp3"],
        "audio/wav" | "audio/x-wav" => &[".wav"],
        _ => &[],
    }
}

/// Finds the placeholders `summarizeJsonMediaStrings` leaves in a JSON body:
/// `"<inline MIME data URL — replace with a real URL or upload>"` and
/// `"<inline base64 data; N bytes>"`.
fn media_slots<'a>(text: &str, pool: &'a Pool) -> Vec<MediaSlot<'a>> {
    let mut slots: Vec<MediaSlot<'a>> = Vec::new();
    let mut from = 0;
    while let Some(found) = text[from..].find(INLINE_HEAD) {
        let start = from + found;
        let inner = start + INLINE_HEAD.len();
        let Some(close) = text[inner..].find(">\"") else {
            break;
        };
        let end = inner + close + 2;
        let literal = &text[start..end];
        if let Some(mime) = literal
            .strip_prefix(INLINE_HEAD)
            .and_then(|rest| rest.strip_suffix(DATA_URL_TAIL))
        {
            slots.push(MediaSlot {
                start,
                end,
                prefix: format!("data:{mime};base64,"),
                candidates: pool.with_extension(extensions_of(mime)),
            });
        } else if let Some(size) = literal
            .strip_prefix("\"<inline base64 data; ")
            .and_then(|rest| rest.strip_suffix(" bytes>\""))
            .and_then(|digits| digits.parse::<usize>().ok())
        {
            slots.push(MediaSlot {
                start,
                end,
                prefix: String::new(),
                candidates: pool.of_size(size),
            });
        }
        from = end;
    }
    slots
}

/// Puts media back into a summarized JSON body: each placeholder takes the
/// candidate that makes the request hash to the entry's `_id`.
fn recover_json_media(
    entry: &HarEntry,
    text: &str,
    config: &MatchConfig,
    pool: &Pool,
) -> Option<Sent> {
    let slots = media_slots(text, pool);
    if slots.is_empty() {
        return None;
    }
    let lists: Vec<Vec<&Candidate>> = slots.iter().map(|slot| slot.candidates.clone()).collect();
    for picks in combinations(&lists) {
        let mut rebuilt = String::with_capacity(text.len() + 4 * 1024 * 1024);
        let mut at = 0;
        for (slot, pick) in slots.iter().zip(&picks) {
            rebuilt.push_str(&text[at..slot.start]);
            rebuilt.push('"');
            rebuilt.push_str(&slot.prefix);
            rebuilt.push_str(&apicity_har::js::base64::encode(&pick.bytes));
            rebuilt.push('"');
            at = slot.end;
        }
        rebuilt.push_str(&text[at..]);
        let body = SentBody::Text(rebuilt);
        if reproduces(entry, &body, config) {
            return Some(Sent {
                recovery: Recovery::JsonMedia,
                body,
                sources: picks.iter().map(|pick| pick.source.clone()).collect(),
            });
        }
    }
    None
}

/// Finds the bytes of a body the recording kept no text of: the repository
/// file whose SHA-256 the request's `x-amz-content-sha256` header names, or,
/// without that header, any candidate that fits.
fn recover_bytes(entry: &HarEntry, config: &MatchConfig, pool: &Pool) -> Option<Sent> {
    let named = stored_header(entry, "x-amz-content-sha256");
    for candidate in &pool.candidates {
        if named.is_some_and(|sha256| sha256 != candidate.sha256) {
            continue;
        }
        let body = SentBody::Bytes(candidate.bytes.clone());
        if reproduces(entry, &body, config) {
            return Some(Sent {
                recovery: Recovery::BytesFromFile,
                body,
                sources: vec![candidate.source.clone()],
            });
        }
    }
    None
}

/// The request an entry was recorded from, or none when the bytes it hashed
/// are neither in the recording nor in the repository.
///
/// The harness rewrites some bodies after Polly has hashed them: a form
/// becomes a summary, inline media becomes a placeholder, a typed array
/// becomes its text or nothing. Each of those is undone here, and the result
/// is accepted only when it hashes to the entry's stored `_id`.
pub fn sent_request(recording: &Loaded, index: usize, config: &MatchConfig) -> Option<Sent> {
    let entry = &recording.har.log.entries[index];
    let text = stored_text(entry);
    let stored = text.map_or(SentBody::None, |text| SentBody::Text(text.to_string()));
    if reproduces(entry, &stored, config) {
        return Some(Sent {
            recovery: Recovery::Stored,
            body: stored,
            sources: Vec::new(),
        });
    }
    let pool = pool();
    let Some(text) = text else {
        return recover_bytes(entry, config, pool);
    };
    let as_bytes = SentBody::Bytes(text.as_bytes().to_vec());
    if reproduces(entry, &as_bytes, config) {
        return Some(Sent {
            recovery: Recovery::BytesOfText,
            body: as_bytes,
            sources: Vec::new(),
        });
    }
    let responses = response_candidates(&recording.har);
    recover_form(entry, text, config, pool, &responses)
        .or_else(|| recover_json_media(entry, text, config, pool))
}
