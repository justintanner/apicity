//! Save what a call returned: bytes become a file, and media a JSON result
//! links to or carries inline is saved beside it.
//!
//! Port of `output.ts`. A binary result is written and reported as
//! `{savedTo, bytes}`. A JSON result is walked for URL fields, inline base64
//! media and `gs://` URIs; each is saved into the output directory and a
//! sibling `<key>_savedTo` names the file. Saving is best effort: a failed
//! download is reported in that sibling as `error: <why>` and the call
//! still succeeds.
//!
//! The JavaScript starts every save at once and writes each sibling when
//! its own save ends, so the order of new keys on one object follows the
//! network. Here the saves also run at once, but their siblings are written
//! in the order the walk found them.

use std::error::Error;
use std::fs;
use std::io::Read;
use std::thread;
use std::time::{Duration, Instant};

use apicity_core::encode::encode_uri_component;
use apicity_core::json::js_ordered;
use apicity_core::node_base64::decode_lenient;
use apicity_transport::{fetch_reason, follow, send_once, Outgoing, SendFailure};
use serde_json::{Map, Value};
use url::Url;

use crate::client::downloader;
use crate::clock::{file_stamp, now_ms};
use crate::json_text::compact;
use crate::jstext::{js_trim, node_dirname, node_join, node_resolve};
use crate::v8_json;
use crate::verbose::CallOutcome;
use apicity_node::fs::{error_code, open_create_truncate, syscall_error};

const URL_KEYS: [&str; 12] = [
    "url",
    "downloadUrl",
    "download_url",
    "audio_url",
    "audioUrl",
    "video_url",
    "videoUrl",
    "image_url",
    "imageUrl",
    "fileUrl",
    "file_url",
    "maskUrl",
];

/// Keys that hold a list of links to finished media: `resultUrls` (KIE) and
/// `outputs` (WaveSpeed predictions). Request echoes such as `image_urls`
/// are lists of the caller's own inputs, so they are left out.
const URL_LIST_KEYS: [&str; 2] = ["resultUrls", "outputs"];

/// Keys that hold a task's result as a JSON string: `resultJson` (KIE).
const JSON_RESULT_KEYS: [&str; 1] = ["resultJson"];

/// The keys that mark an upload ticket: nothing exists at its other URLs
/// until the caller has sent the bytes, so none of them is fetched.
const UPLOAD_TARGET_KEYS: [&str; 2] = ["upload_url", "uploadUrl"];

/// Content types that mark a web page, not a file: a link to read. Its
/// download stops at the headers and the URL comes back as sent.
const PAGE_CONTENT_TYPES: [&str; 2] = ["text/html", "application/xhtml+xml"];

/// How long one download may go without progress before it is abandoned.
pub const DOWNLOAD_STALL_TIMEOUT_MS: u64 = 60_000;

const GCS_URI_KEYS: [&str; 1] = ["gcsUri"];
const INTERACTIONS_MEDIA_TYPES: [&str; 3] = ["image", "video", "audio"];
const AUDIO_BASE64_KEYS: [&str; 2] = ["audio_base64", "audio_base_64"];

/// What a save into the output directory needs to know.
#[derive(Debug, Clone)]
pub struct DownloadOptions {
    pub stall_timeout_ms: u64,
    /// An OAuth2 bearer token for `gs://` URIs, fetched through the GCS
    /// JSON API.
    pub gcs_auth_token: Option<String>,
    /// The format the caller asked for (ElevenLabs' `output_format`), used
    /// when an inline audio payload states no media type of its own.
    pub output_format: Option<String>,
    /// The directory relative paths resolve against.
    pub cwd: String,
}

/// Told about every download once its status arrives or it fails: the URL,
/// how it ended and the milliseconds it took. `--verbose` prints them.
pub type DownloadLog<'a> = dyn Fn(&str, CallOutcome, u128) + Sync + 'a;

fn contains_ignoring_case(text: &str, needle: &str) -> bool {
    text.to_ascii_lowercase().contains(needle)
}

/// The extension a dot path suggests when nothing states one.
pub fn guess_extension(dot_path: &str) -> &'static str {
    const AUDIO: [&str; 8] = [
        "speech",
        "tts",
        "audio",
        "voice",
        "sound",
        "stt",
        "transcrib",
        "translat",
    ];
    if AUDIO
        .iter()
        .any(|hint| contains_ignoring_case(dot_path, hint))
    {
        return "mp3";
    }
    if contains_ignoring_case(dot_path, "video") {
        return "mp4";
    }
    if contains_ignoring_case(dot_path, "image") {
        return "png";
    }
    "bin"
}

/// A file written into the output directory.
#[derive(Debug, Clone, PartialEq)]
pub struct Saved {
    pub saved_to: String,
    pub bytes: usize,
}

/// `mkdir(path, {recursive: true})`, failing with Node's message.
fn make_directories(path: &str) -> Result<(), String> {
    let mut pending = vec![path.to_string()];
    while let Some(next) = pending.pop() {
        let Err(error) = fs::create_dir(&next) else {
            continue;
        };
        let code = error_code(&error);
        if code == "ENOENT" {
            let parent = node_dirname(&next);
            if parent != next {
                pending.push(next);
                pending.push(parent);
                continue;
            }
            return Err(syscall_error(&error, "mkdir", &next));
        }
        if matches!(code, "EACCES" | "ENOSPC" | "ENOTDIR" | "EPERM") {
            if fs::metadata(&next).is_ok_and(|found| found.is_dir()) {
                continue;
            }
            return Err(syscall_error(&error, "mkdir", &next));
        }
        match fs::metadata(&next) {
            Ok(found) if found.is_dir() => {}
            Ok(_) if code == "EEXIST" && !pending.is_empty() => {
                return Err(format!("ENOTDIR: not a directory, mkdir '{next}'"));
            }
            Ok(_) => return Err(format!("EEXIST: file already exists, mkdir '{next}'")),
            Err(_) => return Err(syscall_error(&error, "mkdir", &next)),
        }
    }
    Ok(())
}

/// A file name with every character outside `[A-Za-z0-9._-]` replaced.
fn safe_name(base_name: &str) -> String {
    let mut out = String::with_capacity(base_name.len());
    for ch in base_name.chars() {
        if ch.is_ascii_alphanumeric() || matches!(ch, '.' | '_' | '-') {
            out.push(ch);
        } else {
            // JavaScript replaces each UTF-16 unit.
            (0..ch.len_utf16()).for_each(|_| out.push('_'));
        }
    }
    out
}

/// Write `bytes` into the output directory under a safe form of
/// `base_name`. The error is Node's message for the failed call.
pub fn write_binary(
    bytes: &[u8],
    base_name: &str,
    out_dir: &str,
    cwd: &str,
) -> Result<Saved, String> {
    let directory = node_resolve(cwd, out_dir);
    make_directories(&directory)?;
    let file = node_join(&[&directory, &safe_name(base_name)]);
    let opened = open_create_truncate(&file, 0o666);
    let written = opened.and_then(|mut handle| std::io::Write::write_all(&mut handle, bytes));
    written.map_err(|error| syscall_error(&error, "open", &file))?;
    Ok(Saved {
        saved_to: file,
        bytes: bytes.len(),
    })
}

fn is_filled_string(value: Option<&Value>) -> Option<&str> {
    value
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
}

fn is_http_url(value: Option<&Value>) -> Option<&str> {
    value
        .and_then(Value::as_str)
        .filter(|text| text.starts_with("http://") || text.starts_with("https://"))
}

/// `gs://<bucket>/<object>`: the bucket and the object path.
fn gcs_parts(uri: &str) -> Option<(&str, &str)> {
    let rest = uri.strip_prefix("gs://")?;
    let (bucket, object) = rest.split_once('/')?;
    (!bucket.is_empty() && !object.is_empty()).then_some((bucket, object))
}

fn gcs_download_url(bucket: &str, object: &str) -> String {
    format!(
        "https://storage.googleapis.com/storage/v1/b/{}/o/{}?alt=media",
        encode_uri_component(bucket),
        encode_uri_component(object)
    )
}

/// A short lower-case extension after the last dot of `path`.
fn ext_after_last_dot(path: &str) -> Option<String> {
    let (_, ext) = path.rsplit_once('.')?;
    let ext = ext.to_lowercase();
    let short = (2..=5).contains(&ext.len());
    let plain = ext
        .bytes()
        .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit());
    (short && plain).then_some(ext)
}

fn ext_from_content_type(content_type: &str) -> Option<String> {
    let mime = js_trim(content_type.split(';').next().unwrap_or("")).to_lowercase();
    if mime == "audio/mpeg" {
        return Some("mp3".to_string());
    }
    if mime == "application/pdf" {
        return Some("pdf".to_string());
    }
    let media = ["image/", "video/", "audio/"]
        .iter()
        .any(|family| mime.starts_with(family));
    if !media {
        return None;
    }
    let (_, sub) = mime.split_once('/')?;
    (!sub.is_empty()).then(|| sub.to_string())
}

fn ext_from_mime_field(value: Option<&Value>) -> Option<String> {
    ext_from_content_type(value?.as_str()?)
}

fn is_format_word(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_alphanumeric())
}

/// The extension in a format string such as `mp3_44100_128`, `pcm_16000`,
/// `webp`, or a media type like `audio/mpeg`.
pub fn ext_from_output_format(value: Option<&Value>) -> Option<String> {
    let trimmed = js_trim(value?.as_str()?);
    if let Some(ext) = ext_from_content_type(trimmed) {
        return Some(ext);
    }
    let (head, tail) = match trimmed.split_once('_') {
        Some((head, tail)) => (head, Some(tail)),
        None => (trimmed, None),
    };
    let tail_fits = tail.is_none_or(|tail| {
        !tail.is_empty()
            && tail
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
    });
    (is_format_word(head) && tail_fits).then(|| head.to_lowercase())
}

/// One step into a JSON document.
#[derive(Debug, Clone, PartialEq)]
enum Step {
    Key(String),
    Index(usize),
}

type JsonPath = Vec<Step>;

fn object_at<'a>(root: &'a mut Value, path: &[Step]) -> Option<&'a mut Map<String, Value>> {
    let mut node = root;
    for step in path {
        node = match step {
            Step::Key(key) => node.as_object_mut()?.get_mut(key)?,
            Step::Index(index) => node.as_array_mut()?.get_mut(*index)?,
        };
    }
    node.as_object_mut()
}

/// Where a saved path, or the reason there is none, is written.
#[derive(Debug, Clone)]
enum Report {
    /// `parent[<key>_savedTo] = path`.
    Field { parent: JsonPath, key: String },
    /// One slot of the list `parent[<key>_savedTo]` holds.
    ListItem {
        parent: JsonPath,
        key: String,
        list: usize,
        index: usize,
    },
}

/// Inline base64 media found by the walk, with the extension it saves under.
#[derive(Debug, Clone)]
struct Base64Media {
    parent: JsonPath,
    key: String,
    data: String,
    ext: String,
}

#[derive(Debug, Clone)]
enum Task {
    Http {
        url: String,
        /// The media type the result states, when it states one.
        mime_type: Option<Value>,
        reports: Vec<Report>,
    },
    Base64(Base64Media),
    Gcs {
        parent: JsonPath,
        key: String,
        bucket: String,
        object: String,
        /// The `mimeType` beside the URI.
        mime_type: Option<Value>,
    },
}

/// Everything the walk collects.
#[derive(Default)]
struct Found {
    tasks: Vec<Task>,
    /// The identity of each link task, by its index in `tasks`.
    links: Vec<(String, usize)>,
    /// The saved paths of each list key, one slot per item.
    lists: Vec<Vec<Value>>,
}

impl Found {
    /// One download per link, however often the result repeats it. The
    /// stated type names the file, so it is part of the link's identity.
    fn add_link(&mut self, url: &str, report: Report, mime_type: Option<&Value>) {
        let identity = compact(&Value::Array(vec![
            Value::String(url.to_string()),
            mime_type.cloned().unwrap_or(Value::Null),
        ]));
        if let Some((_, index)) = self.links.iter().find(|(known, _)| *known == identity) {
            if let Task::Http { reports, .. } = &mut self.tasks[*index] {
                reports.push(report);
            }
            return;
        }
        self.links.push((identity, self.tasks.len()));
        self.tasks.push(Task::Http {
            url: url.to_string(),
            mime_type: mime_type.cloned(),
            reports: vec![report],
        });
    }

    fn add_link_list(&mut self, parent: &JsonPath, key: &str, items: &[Value]) {
        let list = self.lists.len();
        self.lists.push(vec![Value::Null; items.len()]);
        for (index, item) in items.iter().enumerate() {
            let Some(url) = is_http_url(Some(item)) else {
                continue;
            };
            let report = Report::ListItem {
                parent: parent.clone(),
                key: key.to_string(),
                list,
                index,
            };
            self.add_link(url, report, None);
        }
    }
}

fn is_upload_ticket(node: &Map<String, Value>) -> bool {
    UPLOAD_TARGET_KEYS
        .iter()
        .any(|key| is_http_url(node.get(*key)).is_some())
}

/// What the walk is looking at: one key of one object.
struct Visit<'a> {
    parent: &'a Map<String, Value>,
    parent_path: &'a JsonPath,
    key: &'a str,
    value: &'a Value,
    /// The objects above `parent`, nearest last.
    ancestors: &'a [&'a Map<String, Value>],
}

impl<'a> Visit<'a> {
    /// `parent` and then the objects above it, nearest first.
    fn lineage(&self) -> impl Iterator<Item = &'a Map<String, Value>> + '_ {
        std::iter::once(self.parent).chain(self.ancestors.iter().rev().copied())
    }
}

fn is_interactions_media(node: &Map<String, Value>) -> bool {
    let kind = node.get("type").and_then(Value::as_str);
    let Some(mime) = node.get("mime_type").and_then(Value::as_str) else {
        return false;
    };
    let family = js_trim(mime).to_ascii_lowercase();
    kind.is_some_and(|kind| INTERACTIONS_MEDIA_TYPES.contains(&kind))
        && ["image/", "video/", "audio/"]
            .iter()
            .any(|prefix| family.starts_with(prefix))
}

/// OpenAI states the format once, as `output_format` on the response root;
/// xAI puts a `mime_type` on each item. With neither, the endpoint decides,
/// and then OpenAI's default, PNG.
fn b64_json_extension(visit: &Visit, base_hint: &str) -> String {
    let stated = visit
        .lineage()
        .filter_map(|node| node.get("output_format").and_then(Value::as_str))
        .find(|format| is_format_word(format));
    if let Some(format) = stated {
        return format.to_lowercase();
    }
    if let Some(ext) = ext_from_mime_field(visit.parent.get("mime_type")) {
        return ext;
    }
    match guess_extension(base_hint) {
        "bin" => "png".to_string(),
        guessed => guessed.to_string(),
    }
}

/// ElevenLabs previews carry `media_type` beside the audio; speech with
/// timestamps states no type, so its format comes from the request's
/// `output_format`, falling back to ElevenLabs' default MP3.
fn audio_base64_extension(visit: &Visit, output_format: Option<&str>) -> String {
    let from_mime = ["media_type", "mime_type", "mimeType"]
        .iter()
        .find_map(|key| ext_from_mime_field(visit.parent.get(*key)));
    if let Some(ext) = from_mime {
        return ext;
    }
    let from_node = visit
        .lineage()
        .find_map(|node| ext_from_output_format(node.get("output_format")));
    if let Some(ext) = from_node {
        return ext;
    }
    let requested = output_format.map(|format| Value::String(format.to_string()));
    ext_from_output_format(requested.as_ref()).unwrap_or_else(|| "mp3".to_string())
}

fn child_path(parent: &JsonPath, key: &str) -> JsonPath {
    let mut path = parent.clone();
    path.push(Step::Key(key.to_string()));
    path
}

/// The inline base64 media this key holds, if any: Gemini's `inlineData`,
/// Gemini Interactions' typed `data`, Vertex AI's `bytesBase64Encoded`,
/// OpenAI's `b64_json` and ElevenLabs' `audio_base64` / `audio_base_64`.
fn find_base64_media(
    visit: &Visit,
    base_hint: &str,
    output_format: Option<&str>,
) -> Option<Base64Media> {
    if let ("inlineData", Value::Object(inline)) = (visit.key, visit.value) {
        let data = is_filled_string(inline.get("data"))?;
        let mime = inline.get("mimeType")?.as_str()?;
        let ext =
            ext_from_content_type(mime).unwrap_or_else(|| guess_extension(base_hint).to_string());
        return Some(Base64Media {
            parent: child_path(visit.parent_path, "inlineData"),
            key: "data".to_string(),
            data: data.to_string(),
            ext,
        });
    }
    let data = is_filled_string(Some(visit.value))?;
    let ext = if visit.key == "data" && is_interactions_media(visit.parent) {
        ext_from_mime_field(visit.parent.get("mime_type"))
    } else {
        None
    };
    let ext = match (ext, visit.key) {
        (Some(ext), _) => ext,
        (None, "bytesBase64Encoded") => ext_from_mime_field(visit.parent.get("mimeType"))
            .unwrap_or_else(|| guess_extension(base_hint).to_string()),
        (None, "b64_json") => b64_json_extension(visit, base_hint),
        (None, key) if AUDIO_BASE64_KEYS.contains(&key) => {
            audio_base64_extension(visit, output_format)
        }
        _ => return None,
    };
    Some(Base64Media {
        parent: visit.parent_path.clone(),
        key: visit.key.to_string(),
        data: data.to_string(),
        ext,
    })
}

/// Visit every key of every object below `node`, in JavaScript's key order.
fn walk<'a>(
    node: &'a Value,
    path: &mut JsonPath,
    ancestors: &mut Vec<&'a Map<String, Value>>,
    visit: &mut dyn FnMut(&Visit),
) {
    match node {
        Value::Array(items) => {
            for (index, item) in items.iter().enumerate() {
                path.push(Step::Index(index));
                walk(item, path, ancestors, visit);
                path.pop();
            }
        }
        Value::Object(map) => {
            for (key, value) in js_ordered(map) {
                visit(&Visit {
                    parent: map,
                    parent_path: path,
                    key,
                    value,
                    ancestors,
                });
                ancestors.push(map);
                path.push(Step::Key(key.clone()));
                walk(value, path, ancestors, visit);
                path.pop();
                ancestors.pop();
            }
        }
        _ => {}
    }
}

fn walk_document(root: &Value, visit: &mut dyn FnMut(&Visit)) {
    walk(root, &mut Vec::new(), &mut Vec::new(), visit);
}

fn push_unique(links: &mut Vec<Value>, url: &str) {
    if !links.iter().any(|known| known.as_str() == Some(url)) {
        links.push(Value::String(url.to_string()));
    }
}

/// The media links inside a JSON string, each once, in the order they
/// appear. Its keys follow the same rules as the result's own.
fn links_in_json(text: &str) -> Vec<Value> {
    let Ok(parsed) = v8_json::parse(text) else {
        return Vec::new();
    };
    let mut links: Vec<Value> = Vec::new();
    walk_document(&parsed, &mut |visit| {
        if is_upload_ticket(visit.parent) {
            return;
        }
        if URL_KEYS.contains(&visit.key) {
            if let Some(url) = is_http_url(Some(visit.value)) {
                push_unique(&mut links, url);
            }
        }
        if let (true, Value::Array(items)) = (URL_LIST_KEYS.contains(&visit.key), visit.value) {
            for url in items.iter().filter_map(|item| is_http_url(Some(item))) {
                push_unique(&mut links, url);
            }
        }
    });
    links
}

/// Decide what one key of the result is: a link, a list of links, inline
/// media, a GCS URI, or nothing to save.
fn collect(found: &mut Found, visit: &Visit, base_hint: &str, output_format: Option<&str>) {
    let ticket = is_upload_ticket(visit.parent);
    if let (true, Some(url)) = (
        URL_KEYS.contains(&visit.key),
        is_http_url(Some(visit.value)),
    ) {
        if !ticket {
            let report = Report::Field {
                parent: visit.parent_path.clone(),
                key: visit.key.to_string(),
            };
            found.add_link(url, report, None);
        }
        return;
    }
    if let (true, Value::Array(items)) = (URL_LIST_KEYS.contains(&visit.key), visit.value) {
        if !ticket {
            found.add_link_list(visit.parent_path, visit.key, items);
        }
        return;
    }
    if let (true, Some(text)) = (
        JSON_RESULT_KEYS.contains(&visit.key),
        is_filled_string(Some(visit.value)),
    ) {
        if !ticket {
            found.add_link_list(visit.parent_path, visit.key, &links_in_json(text));
        }
        return;
    }
    if let ("fileData", Value::Object(file)) = (visit.key, visit.value) {
        if let Some(url) = is_http_url(file.get("fileUri")) {
            let report = Report::Field {
                parent: child_path(visit.parent_path, "fileData"),
                key: "fileUri".to_string(),
            };
            found.add_link(url, report, file.get("mimeType"));
            return;
        }
    }
    if let Some(media) = find_base64_media(visit, base_hint, output_format) {
        found.tasks.push(Task::Base64(media));
        return;
    }
    let gcs = visit
        .value
        .as_str()
        .filter(|_| GCS_URI_KEYS.contains(&visit.key))
        .and_then(gcs_parts);
    if let Some((bucket, object)) = gcs {
        found.tasks.push(Task::Gcs {
            parent: visit.parent_path.clone(),
            key: visit.key.to_string(),
            bucket: bucket.to_string(),
            object: object.to_string(),
            mime_type: visit.parent.get("mimeType").cloned(),
        });
    }
}

/// A downloaded body and the type its answer stated.
struct Fetched {
    bytes: Vec<u8>,
    content_type: String,
}

fn is_page(content_type: &str) -> bool {
    let mime = js_trim(content_type.split(';').next().unwrap_or("")).to_lowercase();
    PAGE_CONTENT_TYPES.contains(&mime.as_str())
}

fn is_timeout(error: &std::io::Error) -> bool {
    matches!(
        error.kind(),
        std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock
    )
}

fn stalled(stall_timeout_ms: u64) -> String {
    format!("download stalled: no data for {stall_timeout_ms} ms")
}

/// What a request without an answer died of. The kind of the error below it
/// decides: each system words a timeout in its own way.
fn download_failure(error: &ureq::Transport) -> SendFailure {
    let causes = std::iter::successors(error.source(), |&cause| cause.source());
    let mut io_errors = causes.filter_map(|cause| cause.downcast_ref::<std::io::Error>());
    match io_errors.any(is_timeout) {
        true => SendFailure::TimedOut,
        false => SendFailure::NoAnswer,
    }
}

/// The message of a download that got no answer.
fn download_message(failure: &SendFailure, url: &str, stall_timeout_ms: u64) -> String {
    match failure {
        SendFailure::TimedOut => stalled(stall_timeout_ms),
        other => fetch_reason(other, url),
    }
}

fn download_request(url: &str, bearer: Option<&str>) -> Outgoing {
    let authorization = |token| ("authorization".to_string(), format!("Bearer {token}"));
    Outgoing {
        method: "GET".to_string(),
        url: url.to_string(),
        headers: bearer.map(authorization).into_iter().collect(),
        body: None,
        stops_at_redirect: false,
    }
}

/// Send the GET, go where it is sent on, and answer once the status and
/// headers are in.
fn open_download(
    url: &str,
    stall_timeout_ms: u64,
    bearer: Option<&str>,
    log: &DownloadLog,
) -> Result<ureq::Response, String> {
    let agent = downloader(Duration::from_millis(stall_timeout_ms));
    let send = |request: &Outgoing| {
        send_once(&agent, request, None).map_err(|error| download_failure(&error))
    };
    let first = download_request(url, bearer);
    let started = Instant::now();
    let sent = match first.refusal() {
        Some(refused) => Err(SendFailure::Refused(refused)),
        None => follow(&first, send),
    };
    let outcome = match &sent {
        Ok(response) => CallOutcome::Status(response.status()),
        Err(failure) => CallOutcome::of_failure(failure),
    };
    log(url, outcome, started.elapsed().as_millis());
    sent.map_err(|failure| download_message(&failure, url, stall_timeout_ms))
}

/// GET `url` and buffer its body, giving up once it has gone the stall
/// timeout without progress. The stall message names no URL, so a signed
/// query string never reaches it. A web page answers `None`, unread.
fn fetch_body(
    url: &str,
    bearer: Option<&str>,
    target: &SaveTarget,
) -> Result<Option<Fetched>, String> {
    let stall_timeout_ms = target.options.stall_timeout_ms;
    let response = open_download(url, stall_timeout_ms, bearer, target.log)?;
    if !(200..300).contains(&response.status()) {
        return Err(format!("HTTP {} fetching {url}", response.status()));
    }
    let content_type = response.header("content-type").unwrap_or("").to_string();
    if is_page(&content_type) {
        return Ok(None);
    }
    let mut bytes = Vec::new();
    match response.into_reader().read_to_end(&mut bytes) {
        Ok(_) => Ok(Some(Fetched {
            bytes,
            content_type,
        })),
        Err(error) if is_timeout(&error) => Err(stalled(stall_timeout_ms)),
        Err(_) => Err("terminated".to_string()),
    }
}

/// Where and under what name saves go.
struct SaveTarget<'a> {
    base_hint: &'a str,
    suffix: String,
    out_dir: &'a str,
    options: &'a DownloadOptions,
    log: &'a DownloadLog<'a>,
}

impl SaveTarget<'_> {
    /// Save `bytes` as `<hint>__<time><suffix>.<ext>`.
    fn save(&self, bytes: &[u8], ext: &str) -> Result<Saved, String> {
        let stamp = file_stamp(now_ms());
        let base_name = format!("{}__{stamp}{}.{ext}", self.base_hint, self.suffix);
        write_binary(bytes, &base_name, self.out_dir, &self.options.cwd)
    }
}

/// The saved path, or `None` when the URL answered a web page.
fn download_one(
    url: &str,
    mime_type: Option<&Value>,
    target: &SaveTarget,
) -> Result<Option<String>, String> {
    let Some(body) = fetch_body(url, None, target)? else {
        return Ok(None);
    };
    let ext = ext_from_mime_field(mime_type)
        .or_else(|| ext_from_content_type(&body.content_type))
        .or_else(|| ext_after_last_dot(Url::parse(url).ok()?.path()))
        .unwrap_or_else(|| "bin".to_string());
    target
        .save(&body.bytes, &ext)
        .map(|saved| Some(saved.saved_to))
}

fn download_gcs_one(
    bucket: &str,
    object: &str,
    mime_type: Option<&Value>,
    target: &SaveTarget,
) -> Result<Option<String>, String> {
    let url = gcs_download_url(bucket, object);
    download_gcs_from(&url, object, mime_type, target)
}

/// The same once the object has an address; only it is sent the token.
fn download_gcs_from(
    url: &str,
    object: &str,
    mime_type: Option<&Value>,
    target: &SaveTarget,
) -> Result<Option<String>, String> {
    let token = target.options.gcs_auth_token.as_deref();
    let Some(body) = fetch_body(url, token, target)? else {
        return Ok(None);
    };
    let ext = ext_from_content_type(&body.content_type)
        .or_else(|| ext_from_mime_field(mime_type))
        .or_else(|| ext_after_last_dot(object))
        .unwrap_or_else(|| "bin".to_string());
    target
        .save(&body.bytes, &ext)
        .map(|saved| Some(saved.saved_to))
}

/// How one save ended.
enum Outcome {
    /// A link or GCS URI: the path, or `None` for a web page.
    Path(Result<Option<String>, String>),
    /// Inline media: the file it was written to.
    Inline(Result<Saved, String>),
}

fn run_task(task: &Task, target: &SaveTarget) -> Outcome {
    match task {
        Task::Http { url, mime_type, .. } => {
            Outcome::Path(download_one(url, mime_type.as_ref(), target))
        }
        Task::Base64(media) => {
            Outcome::Inline(target.save(&decode_lenient(&media.data), &media.ext))
        }
        Task::Gcs {
            bucket,
            object,
            mime_type,
            ..
        } => Outcome::Path(download_gcs_one(bucket, object, mime_type.as_ref(), target)),
    }
}

fn saved_to_key(key: &str) -> String {
    format!("{key}_savedTo")
}

fn set_field(root: &mut Value, parent: &JsonPath, key: String, value: Value) {
    if let Some(object) = object_at(root, parent) {
        object.insert(key, value);
    }
}

fn apply_report(root: &mut Value, lists: &mut [Vec<Value>], report: &Report, saved_to: &str) {
    match report {
        Report::Field { parent, key } => {
            set_field(
                root,
                parent,
                saved_to_key(key),
                Value::String(saved_to.to_string()),
            );
        }
        Report::ListItem {
            parent,
            key,
            list,
            index,
        } => {
            lists[*list][*index] = Value::String(saved_to.to_string());
            set_field(
                root,
                parent,
                saved_to_key(key),
                Value::Array(lists[*list].clone()),
            );
        }
    }
}

fn error_text(message: &str) -> String {
    format!("error: {message}")
}

fn apply_inline(root: &mut Value, media: &Base64Media, outcome: Result<Saved, String>) {
    let Some(object) = object_at(root, &media.parent) else {
        return;
    };
    match outcome {
        Ok(saved) => {
            object.insert(saved_to_key(&media.key), Value::String(saved.saved_to));
            object.insert(
                format!("{}_bytes", media.key),
                Value::from(saved.bytes as u64),
            );
            object.insert(
                media.key.clone(),
                Value::String(format!("<saved: {} bytes>", saved.bytes)),
            );
        }
        Err(message) => {
            object.insert(
                saved_to_key(&media.key),
                Value::String(error_text(&message)),
            );
        }
    }
}

fn apply_outcome(root: &mut Value, lists: &mut [Vec<Value>], task: &Task, outcome: Outcome) {
    match (task, outcome) {
        (Task::Base64(media), Outcome::Inline(saved)) => apply_inline(root, media, saved),
        (Task::Http { reports, .. }, Outcome::Path(path)) => {
            let saved_to = match path {
                Ok(Some(path)) => path,
                Ok(None) => return,
                Err(message) => error_text(&message),
            };
            for report in reports {
                apply_report(root, lists, report, &saved_to);
            }
        }
        (Task::Gcs { parent, key, .. }, Outcome::Path(path)) => {
            let saved_to = match path {
                Ok(Some(path)) => path,
                Ok(None) => return,
                Err(message) => error_text(&message),
            };
            set_field(root, parent, saved_to_key(key), Value::String(saved_to));
        }
        _ => {}
    }
}

/// Run every save at once and answer their outcomes in task order.
fn run_all(
    tasks: &[Task],
    out_dir: &str,
    base_hint: &str,
    options: &DownloadOptions,
    log: &DownloadLog,
) -> Vec<Outcome> {
    thread::scope(|scope| {
        let handles: Vec<_> = tasks
            .iter()
            .enumerate()
            .map(|(index, task)| {
                // The saves run at once, so their millisecond timestamps can
                // match: when there are several, each name also carries the
                // item's number.
                let suffix = if tasks.len() > 1 {
                    format!("-{}", index + 1)
                } else {
                    String::new()
                };
                scope.spawn(move || {
                    let target = SaveTarget {
                        base_hint,
                        suffix,
                        out_dir,
                        options,
                        log,
                    };
                    run_task(task, &target)
                })
            })
            .collect();
        handles
            .into_iter()
            .map(|handle| {
                handle
                    .join()
                    .unwrap_or_else(|_| Outcome::Path(Err("fetch failed".to_string())))
            })
            .collect()
    })
}

/// Walk a JSON result, save every piece of media it links to or carries,
/// and answer the result with a `<key>_savedTo` sibling beside each one. An
/// inline payload is replaced by `<saved: N bytes>` once written.
pub fn download_urls_in_result(
    result: Value,
    out_dir: &str,
    base_hint: &str,
    options: &DownloadOptions,
    log: &DownloadLog,
) -> Value {
    let mut found = Found::default();
    walk_document(&result, &mut |visit| {
        collect(
            &mut found,
            visit,
            base_hint,
            options.output_format.as_deref(),
        );
    });
    if found.tasks.is_empty() {
        return result;
    }
    let outcomes = run_all(&found.tasks, out_dir, base_hint, options, log);
    let mut cloned = result;
    for (task, outcome) in found.tasks.iter().zip(outcomes) {
        apply_outcome(&mut cloned, &mut found.lists, task, outcome);
    }
    cloned
}

#[cfg(test)]
mod tests {
    use std::io::Write;
    use std::net::TcpListener;

    use super::*;
    use serde_json::json;

    fn string(text: &str) -> Value {
        Value::String(text.to_string())
    }

    #[test]
    fn an_extension_comes_from_the_dot_path() {
        assert_eq!(guess_extension("v1.audio.speech"), "mp3");
        assert_eq!(guess_extension("v1.videos.generations"), "mp4");
        assert_eq!(guess_extension("openai__v1.images"), "png");
        assert_eq!(guess_extension("v1.files.content"), "bin");
        assert_eq!(guess_extension("v1.TTS"), "mp3");
    }

    #[test]
    fn an_output_format_names_its_extension() {
        let ext = |text: &str| ext_from_output_format(Some(&string(text)));
        assert_eq!(ext("mp3_44100_128").as_deref(), Some("mp3"));
        assert_eq!(ext("pcm_16000").as_deref(), Some("pcm"));
        assert_eq!(ext(" WAV ").as_deref(), Some("wav"));
        assert_eq!(ext("audio/mpeg").as_deref(), Some("mp3"));
        assert_eq!(ext("image/webp; q=1").as_deref(), Some("webp"));
        assert_eq!(ext("mp3_"), None);
        assert_eq!(ext("_x"), None);
        assert_eq!(ext("a-b"), None);
        assert_eq!(ext_from_output_format(Some(&json!(3))), None);
    }

    #[test]
    fn a_file_name_keeps_only_safe_characters() {
        assert_eq!(
            safe_name("openai__v1.x__2026-01-01T00-00-00-000Z.png"),
            "openai__v1.x__2026-01-01T00-00-00-000Z.png"
        );
        assert_eq!(safe_name("a b/c\u{e9}\u{1f600}"), "a_b_c___");
    }

    #[test]
    fn the_walk_finds_links_lists_and_inline_media() {
        let result = json!({
            "url": "https://a.example/1.png",
            "nested": {"video_url": "https://a.example/2.mp4", "url": "https://a.example/1.png"},
            "outputs": ["https://a.example/3.png", 7, "https://a.example/1.png"],
            "resultJson": "{\"resultUrls\":[\"https://a.example/4.png\"]}",
            "ticket": {"upload_url": "https://u.example/put", "file_url": "https://a.example/5"},
            "data": [{"b64_json": "aGk="}],
            "gcsUri": "gs://bucket/dir/clip.mp4",
            "image_urls": ["https://in.example/x.png"],
        });
        let mut found = Found::default();
        walk_document(&result, &mut |visit| {
            collect(&mut found, visit, "openai__v1.images", None)
        });
        let kinds: Vec<String> = found
            .tasks
            .iter()
            .map(|task| match task {
                Task::Http { url, reports, .. } => format!("{url} x{}", reports.len()),
                Task::Base64(media) => format!("base64 {}.{}", media.key, media.ext),
                Task::Gcs { bucket, object, .. } => format!("gs://{bucket}/{object}"),
            })
            .collect();
        assert_eq!(
            kinds,
            [
                "https://a.example/1.png x3",
                "https://a.example/2.mp4 x1",
                "https://a.example/3.png x1",
                "https://a.example/4.png x1",
                "base64 b64_json.png",
                "gs://bucket/dir/clip.mp4",
            ]
        );
    }

    #[test]
    fn a_gcs_uri_becomes_a_json_api_url() {
        let (bucket, object) = gcs_parts("gs://my bucket/a/b c.mp4").unwrap();
        assert_eq!(
            gcs_download_url(bucket, object),
            "https://storage.googleapis.com/storage/v1/b/my%20bucket/o/a%2Fb%20c.mp4?alt=media"
        );
        assert_eq!(gcs_parts("gs://bucket"), None);
        assert_eq!(gcs_parts("gs://bucket/"), None);
    }

    /// Answer one request on a port of this machine: `head`, then each chunk
    /// after a pause. The connection stays open until the other end leaves
    /// it. The thread ends with the text of the request.
    fn serve_once(
        head: &'static str,
        chunks: Vec<&'static [u8]>,
        pause: Duration,
    ) -> (String, thread::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
        let address = listener.local_addr().expect("an address");
        let serving = thread::spawn(move || {
            let (mut socket, _) = listener.accept().expect("a download connects");
            let mut request = Vec::new();
            let mut byte = [0u8; 1];
            while !request.ends_with(b"\r\n\r\n") && matches!(socket.read(&mut byte), Ok(1)) {
                request.push(byte[0]);
            }
            let _ = socket.write_all(head.as_bytes());
            for chunk in chunks {
                thread::sleep(pause);
                let _ = socket.write_all(chunk);
            }
            let _ = socket.read(&mut byte);
            String::from_utf8_lossy(&request).into_owned()
        });
        (format!("http://{address}/clip"), serving)
    }

    /// An empty directory of the test's own, gone when this is dropped.
    struct Folder(std::path::PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let id = std::process::id();
            let path = std::env::temp_dir().join(format!("apicity-output-{name}-{id}"));
            fs::create_dir(&path).expect("a new directory");
            Self(path)
        }

        fn path(&self) -> &str {
            self.0.to_str().expect("a directory with a plain name")
        }

        fn is_empty(&self) -> bool {
            let mut entries = fs::read_dir(&self.0).expect("a readable directory");
            entries.next().is_none()
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn options_in(folder: &Folder, stall_timeout_ms: u64) -> DownloadOptions {
        DownloadOptions {
            stall_timeout_ms,
            gcs_auth_token: None,
            output_format: None,
            cwd: folder.path().to_string(),
        }
    }

    /// What is reported of a link to `url` after a download into `folder`.
    fn saved_from(url: &str, folder: &Folder, stall_timeout_ms: u64) -> String {
        let options = options_in(folder, stall_timeout_ms);
        let result = json!({"video_url": url});
        let out = folder.path();
        let saved = download_urls_in_result(result, out, "test", &options, &|_, _, _| {});
        let report = saved["video_url_savedTo"].as_str();
        report.expect("a report beside the link").to_string()
    }

    #[test]
    fn a_download_that_stalls_is_abandoned() {
        const HEAD: &str = "HTTP/1.1 200 OK\r\ncontent-type: video/mp4\r\n\r\n";
        // One goes quiet in its body, the other before its headers.
        for (head, chunks) in [(HEAD, vec![&b"x"[..]]), ("", vec![])] {
            let folder = Folder::new("stall");
            let (url, serving) = serve_once(head, chunks, Duration::ZERO);
            assert_eq!(
                saved_from(&url, &folder, 200),
                "error: download stalled: no data for 200 ms"
            );
            assert!(folder.is_empty(), "nothing is saved of it");
            serving.join().expect("the server ends");
        }
        assert_eq!(DOWNLOAD_STALL_TIMEOUT_MS, 60_000);
    }

    /// Windows words a timeout without "timed out".
    #[test]
    fn a_timeout_is_known_by_its_kind_not_by_its_words() {
        use std::io::ErrorKind;
        let windows = "A connection attempt failed because the connected party did not \
                       properly respond after a period of time";
        for (kind, words, is_late) in [
            (ErrorKind::TimedOut, windows, true),
            (ErrorKind::WouldBlock, "", true),
            (ErrorKind::ConnectionRefused, "not a timeout", false),
        ] {
            let error = ureq::Error::from(std::io::Error::new(kind, words));
            let error = error.into_transport().expect("no answer came");
            let failure = download_failure(&error);
            assert_eq!(matches!(failure, SendFailure::TimedOut), is_late, "{kind}");
        }
    }

    /// The time counts from the last data, not from the start.
    #[test]
    fn a_slow_download_that_goes_on_is_saved() {
        let head = "HTTP/1.1 200 OK\r\ncontent-type: audio/mpeg\r\ncontent-length: 8\r\n\r\n";
        let folder = Folder::new("slow");
        let pause = Duration::from_millis(200);
        let (url, serving) = serve_once(head, vec![&b"x"[..]; 8], pause);
        let started = Instant::now();
        let saved = saved_from(&url, &folder, 1_000);
        assert!(started.elapsed() > Duration::from_secs(1), "it was slow");
        assert_eq!(fs::read(&saved).expect(&saved), b"xxxxxxxx");
        serving.join().expect("the server ends");
    }

    #[test]
    fn a_gcs_object_is_fetched_with_the_token_and_saved() {
        let head = "HTTP/1.1 200 OK\r\ncontent-type: video/mp4\r\ncontent-length: 3\r\n\r\n";
        for token in [Some("test-token"), None] {
            let folder = Folder::new("gcs");
            let (url, serving) = serve_once(head, vec![b"abc"], Duration::ZERO);
            let options = DownloadOptions {
                gcs_auth_token: token.map(str::to_string),
                ..options_in(&folder, 5_000)
            };
            let target = SaveTarget {
                base_hint: "test",
                suffix: String::new(),
                out_dir: folder.path(),
                options: &options,
                log: &|_, _, _| {},
            };
            let saved = download_gcs_from(&url, "out/sample", None, &target);
            let saved = saved.expect("an answer").expect("a file");
            assert!(saved.ends_with(".mp4"), "{saved}");
            assert_eq!(fs::read(&saved).expect(&saved), b"abc");
            let request = serving.join().expect("the server ends").to_lowercase();
            let sent = request
                .lines()
                .find(|line| line.starts_with("authorization:"));
            assert_eq!(sent, token.map(|_| "authorization: bearer test-token"));
        }
    }
}
