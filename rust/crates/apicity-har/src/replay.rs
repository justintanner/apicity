//! Replaying a Polly recording: a live request's identity, the entry that
//! answers it, and the answer.
//!
//! Polly finds a recorded answer by identity. It hashes the request's method,
//! URL, headers and body into an id, counts how many earlier requests of the
//! same test had that id, and takes the entry whose `_id` and `_order` equal
//! the two. This module computes both from a request's plain parts under the
//! configuration `tests/harness.ts` gives Polly.

use std::collections::HashMap;

use crate::error::HarError;
use crate::js::base64;
use crate::js::text::{lower, upper};
use crate::md5;
use crate::persist::{redact_persisted_har_secrets, summarize_json_request_body_media};
use crate::polly::{identity_text, PollyIdentityOptions, HARNESS_EXCLUDED_HEADERS};
use crate::types::{Har, HarEntry, HarNameValue};
use crate::url_parse::polly_identity_url;

/// The data URL prefix the harness's `FileReader` polyfill
/// (`tests/integration-setup.ts`) gives every blob, whatever its type.
pub const BLOB_DATA_URL_PREFIX: &str = "data:application/octet-stream;base64,";

/// How a recording matches requests: the harness's `matchRequestsBy`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MatchConfig {
    /// Lower-case header names left out of the identity.
    pub exclude_headers: Vec<String>,
    /// False when headers are not part of the identity.
    pub headers: bool,
    /// False for the harness's upload and body-ignoring recordings.
    pub body: bool,
    /// True for `setupPollyByStoredBody`: a text body is summarized and
    /// redacted as `beforePersist` would before its identity is hashed.
    pub stored_body: bool,
    /// True when a repeated request takes the next entry with the same id.
    pub order: bool,
}

impl MatchConfig {
    /// `setupPolly` and `setupPollyWithPersistScrubber`: method, URL without
    /// its fragment, headers minus the excluded ones, body and order.
    pub fn harness() -> MatchConfig {
        MatchConfig {
            exclude_headers: HARNESS_EXCLUDED_HEADERS.map(String::from).to_vec(),
            headers: true,
            body: true,
            stored_body: false,
            order: true,
        }
    }

    /// `setupPollyForFileUploads` and `setupPollyIgnoringBody`: the same
    /// without the body.
    pub fn harness_ignoring_body() -> MatchConfig {
        MatchConfig {
            body: false,
            ..MatchConfig::harness()
        }
    }

    /// `setupPollyByStoredBody`: the same, with each text request body
    /// normalized through the harness's media-summary and secret-redaction
    /// rules before hashing.
    pub fn harness_stored_body() -> MatchConfig {
        MatchConfig {
            stored_body: true,
            ..MatchConfig::harness()
        }
    }

    /// The options [`crate::polly::polly_entry_id`] takes for a recording
    /// matched this way.
    pub fn identity_options(&self) -> PollyIdentityOptions {
        PollyIdentityOptions {
            exclude_headers: self.exclude_headers.clone(),
            headers: self.headers,
            body: self.body,
        }
    }
}

/// One field of a `FormData` body.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FormValue<'a> {
    Text(&'a str),
    /// A `Blob` or `File`: its bytes. The name and type are not hashed.
    File(&'a [u8]),
}

/// One `FormData` entry, in the order it was appended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FormField<'a> {
    pub name: &'a str,
    pub value: FormValue<'a>,
}

/// A request body as the client handed it to `fetch`. Polly hashes each kind
/// differently, so the kind has to be the one the TypeScript client uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RequestBody<'a> {
    /// No body was passed.
    None,
    /// A string. An empty string counts as no body.
    Text(&'a str),
    /// A `Buffer`, a typed array or an `ArrayBuffer`: hashed as base64, even
    /// when empty.
    Bytes(&'a [u8]),
    /// A `FormData`: hashed as `name=value` lines joined by CR LF, a file's
    /// value being the data URL of its bytes.
    Form(&'a [FormField<'a>]),
    /// A `Blob`: hashed as the data URL of its bytes.
    Blob(&'a [u8]),
}

/// A request as the client built it, before any transport.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PollyRequest<'a> {
    pub method: &'a str,
    /// The URL passed to `fetch`, absolute.
    pub url: &'a str,
    /// The headers the client passed to `fetch`: no `content-length`, no
    /// `host`, and no `content-type` the transport would add for a form.
    pub headers: &'a [(String, String)],
    pub body: RequestBody<'a>,
}

/// The data URL the harness's `FileReader` polyfill reads a blob as.
fn blob_data_url(bytes: &[u8]) -> String {
    format!("{BLOB_DATA_URL_PREFIX}{}", base64::encode(bytes))
}

/// What Polly's `formData` serializer makes of a form.
fn form_text(fields: &[FormField<'_>]) -> String {
    let lines: Vec<String> = fields
        .iter()
        .map(|field| match field.value {
            FormValue::Text(text) => format!("{}={text}", field.name),
            FormValue::File(bytes) => format!("{}={}", field.name, blob_data_url(bytes)),
        })
        .collect();
    lines.join("\r\n")
}

/// The string Polly hashes for a body, or none when the body is left out of
/// the identity.
pub fn body_identity(body: &RequestBody<'_>) -> Option<String> {
    match body {
        RequestBody::None => None,
        RequestBody::Text(text) => (!text.is_empty()).then(|| (*text).to_string()),
        RequestBody::Bytes(bytes) => Some(base64::encode(bytes)),
        RequestBody::Form(fields) => Some(form_text(fields)),
        RequestBody::Blob(bytes) => Some(blob_data_url(bytes)),
    }
}

/// True for the bytes `Headers` trims from a value's ends.
fn is_http_space(ch: char) -> bool {
    matches!(ch, '\t' | '\n' | '\r' | ' ')
}

/// The headers as `new Headers(init)` lists them and Polly then keys them:
/// names lower-cased, values trimmed, a repeated name's values joined with
/// `", "`, and the excluded names removed.
fn identity_headers(headers: &[(String, String)], exclude: &[String]) -> Vec<(String, String)> {
    let mut combined: Vec<(String, String)> = Vec::with_capacity(headers.len());
    for (name, value) in headers {
        let name = lower(name);
        if exclude.contains(&name) {
            continue;
        }
        let value = value.trim_matches(is_http_space);
        match combined.iter_mut().find(|(known, _)| *known == name) {
            Some((_, joined)) => {
                joined.push_str(", ");
                joined.push_str(value);
            }
            None => combined.push((name, value.to_string())),
        }
    }
    combined
}

/// The value of `wanted` from `headers` as `Headers.get` returns it, or
/// empty when absent.
fn request_header(headers: &[(String, String)], wanted: &str) -> String {
    let mut joined = String::new();
    for (name, value) in headers {
        if !name.eq_ignore_ascii_case(wanted) {
            continue;
        }
        let value = value.trim_matches(is_http_space);
        if !joined.is_empty() {
            joined.push_str(", ");
        }
        joined.push_str(value);
    }
    joined
}

/// What `tests/harness.ts` (`storedRequestBody`) hashes for a text request
/// body when a recording uses `setupPollyByStoredBody`.
pub fn stored_request_body(text: &str, mime_type: &str) -> String {
    let mut probe = serde_json::json!({
        "request": {
            "postData": {
                "mimeType": mime_type,
                "text": text,
            }
        }
    });
    summarize_json_request_body_media(&mut probe);
    redact_persisted_har_secrets(&mut probe);
    probe
        .pointer("/request/postData/text")
        .and_then(|value| value.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| text.to_string())
}

/// The text Polly hashes for a request: its identifiers with sorted keys.
/// Printing this next to an entry's stored request is the quickest way to see
/// why a request does not match.
pub fn request_identity(
    request: &PollyRequest<'_>,
    config: &MatchConfig,
) -> Result<String, HarError> {
    let url = polly_identity_url(request.url)?;
    let headers = config
        .headers
        .then(|| identity_headers(request.headers, &config.exclude_headers));
    let borrowed: Option<Vec<(String, &str)>> = headers.as_ref().map(|headers| {
        headers
            .iter()
            .map(|(name, value)| (name.clone(), value.as_str()))
            .collect()
    });
    let body = if config.body {
        match (&request.body, body_identity(&request.body)) {
            (RequestBody::Text(_), Some(text)) if config.stored_body => {
                let mime_type = request_header(request.headers, "content-type");
                Some(stored_request_body(&text, &mime_type))
            }
            (_, other) => other,
        }
    } else {
        None
    };
    // The fetch adapter reads a missing method as GET.
    let method = if request.method.is_empty() {
        "GET".to_string()
    } else {
        upper(request.method)
    };
    Ok(identity_text(&method, &url, borrowed, body.as_deref()))
}

/// The id Polly gives a request: the MD5 of [`request_identity`]. It equals
/// the `_id` of the entry recorded for the same request.
pub fn request_id(request: &PollyRequest<'_>, config: &MatchConfig) -> Result<String, HarError> {
    Ok(md5::hex_digest(
        request_identity(request, config)?.as_bytes(),
    ))
}

/// The entry with this `_id` and `_order`: Polly's `findEntry`.
pub fn find_entry_by_id<'h>(recording: &'h Har, id: &str, order: u64) -> Option<&'h HarEntry> {
    recording
        .log
        .entries
        .iter()
        .find(|entry| entry.id.as_deref() == Some(id) && entry.order == Some(order))
}

/// The entry Polly's replay would answer `request` with.
///
/// `order` is how many earlier requests of the same test had the same id;
/// [`ReplaySession`] keeps that count. It is ignored (taken as 0) when the
/// configuration does not match on order.
pub fn find_entry<'h>(
    recording: &'h Har,
    request: &PollyRequest<'_>,
    config: &MatchConfig,
    order: u64,
) -> Result<Option<&'h HarEntry>, HarError> {
    let id = request_id(request, config)?;
    let order = if config.order { order } else { 0 };
    Ok(find_entry_by_id(recording, &id, order))
}

/// What a replayed request resolved to.
#[derive(Debug, Clone, PartialEq)]
pub struct Replayed<'h> {
    /// The request's Polly id.
    pub id: String,
    /// How many earlier requests of this session had the same id.
    pub order: u64,
    /// The recorded entry, or none when the recording has no answer: the
    /// case Polly reports as "Recording for the following request is not
    /// found".
    pub entry: Option<&'h HarEntry>,
}

/// One test's worth of replay against one recording. It counts requests per
/// id the way a Polly instance does, so the second identical request gets the
/// entry with `_order` 1.
#[derive(Debug, Clone)]
pub struct ReplaySession<'h> {
    recording: &'h Har,
    config: MatchConfig,
    seen: HashMap<String, u64>,
}

impl<'h> ReplaySession<'h> {
    pub fn new(recording: &'h Har, config: MatchConfig) -> ReplaySession<'h> {
        ReplaySession {
            recording,
            config,
            seen: HashMap::new(),
        }
    }

    /// Identifies `request` and finds its entry. Every request counts toward
    /// the order of later ones with the same id, found or not.
    pub fn replay(&mut self, request: &PollyRequest<'_>) -> Result<Replayed<'h>, HarError> {
        let id = request_id(request, &self.config)?;
        let seen = self.seen.entry(id.clone()).or_insert(0);
        let order = if self.config.order { *seen } else { 0 };
        *seen += 1;
        Ok(Replayed {
            entry: find_entry_by_id(self.recording, &id, order),
            id,
            order,
        })
    }
}

/// A recorded answer as Polly hands it back to `fetch`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RecordedResponse {
    pub status: u16,
    /// Polly's own reason phrase for the status, not the recorded one.
    pub status_text: String,
    /// Lower-case names in sorted order, as `Headers` lists them; a name
    /// recorded more than once has its values joined with `","`.
    pub headers: Vec<(String, String)>,
    /// The body bytes. `None` when the response has no body at all: no
    /// recorded text, or an empty 204.
    pub body: Option<Vec<u8>>,
}

/// The reason phrase Polly gives a status code, `OK` for one it does not
/// know.
pub fn polly_status_text(status: u16) -> &'static str {
    match status {
        100 => "Continue",
        101 => "Switching Protocols",
        201 => "Created",
        202 => "Accepted",
        203 => "Non-Authoritative Information",
        204 => "No Content",
        205 => "Reset Content",
        206 => "Partial Content",
        207 => "Multi-Status",
        300 => "Multiple Choice",
        301 => "Moved Permanently",
        302 => "Found",
        303 => "See Other",
        304 => "Not Modified",
        305 => "Use Proxy",
        307 => "Temporary Redirect",
        400 => "Bad Request",
        401 => "Unauthorized",
        402 => "Payment Required",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        406 => "Not Acceptable",
        407 => "Proxy Authentication Required",
        408 => "Request Timeout",
        409 => "Conflict",
        410 => "Gone",
        411 => "Length Required",
        412 => "Precondition Failed",
        413 => "Request Entity Too Large",
        414 => "Request-URI Too Long",
        415 => "Unsupported Media Type",
        416 => "Requested Range Not Satisfiable",
        417 => "Expectation Failed",
        422 => "Unprocessable Entity",
        500 => "Internal Server Error",
        501 => "Not Implemented",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        504 => "Gateway Timeout",
        505 => "HTTP Version Not Supported",
        _ => "OK",
    }
}

/// A recorded header's values so far, as Polly's reduction holds them.
enum Joined {
    /// One value, kept as a string.
    One(String),
    /// Several values, or one marked `_fromType: "array"`.
    Many(Vec<String>),
}

impl Joined {
    /// True for what JavaScript treats as false: the empty string.
    fn is_empty_text(&self) -> bool {
        matches!(self, Joined::One(text) if text.is_empty())
    }

    /// `String(value)`: an array's items joined with a comma.
    fn into_text(self) -> String {
        match self {
            Joined::One(text) => text,
            Joined::Many(values) => values.join(","),
        }
    }
}

/// A fresh value for a header: an array when Polly recorded it as one.
fn first_value(header: &HarNameValue) -> Joined {
    let from_array = header
        .extra
        .get("_fromType")
        .and_then(|value| value.as_str())
        == Some("array");
    if from_array {
        Joined::Many(vec![header.value.clone()])
    } else {
        Joined::One(header.value.clone())
    }
}

/// Polly's `normalizeHeaders`, then its lower-casing header store, then the
/// `Headers` object `fetch` builds from that.
fn replayed_headers(recorded: &[HarNameValue]) -> Vec<(String, String)> {
    // Keyed by the name as recorded.
    let mut by_name: Vec<(&str, Joined)> = Vec::with_capacity(recorded.len());
    for header in recorded {
        let at = by_name.iter().position(|(name, _)| *name == header.name);
        match at {
            Some(at) if !by_name[at].1.is_empty_text() => {
                let slot = &mut by_name[at].1;
                if let Joined::One(text) = slot {
                    *slot = Joined::Many(vec![std::mem::take(text)]);
                }
                if let Joined::Many(values) = slot {
                    values.push(header.value.clone());
                }
            }
            Some(at) => by_name[at].1 = first_value(header),
            None => by_name.push((&header.name, first_value(header))),
        }
    }
    // Keyed by the lower-case name: a later spelling replaces an earlier one.
    let mut lowered: Vec<(String, String)> = Vec::with_capacity(by_name.len());
    for (name, joined) in by_name {
        let name = lower(name);
        let value = joined.into_text().trim_matches(is_http_space).to_string();
        match lowered.iter_mut().find(|(known, _)| *known == name) {
            Some((_, slot)) => *slot = value,
            None => lowered.push((name, value)),
        }
    }
    lowered.sort_by(|left, right| left.0.cmp(&right.0));
    lowered
}

/// The body Polly passes to `Response`: none for an empty 204 or when no text
/// was recorded, the decoded bytes when the entry names an encoding, else the
/// text's UTF-8 bytes.
fn replayed_body(entry: &HarEntry, status: u16) -> Result<Option<Vec<u8>>, HarError> {
    let content = &entry.response.content;
    let encoding = content.encoding.as_deref().filter(|name| !name.is_empty());
    let Some(text) = content.text.as_deref() else {
        return match encoding {
            None => Ok(None),
            Some(name) => Err(HarError::Shape(format!(
                "response content names the encoding {name} but has no text"
            ))),
        };
    };
    if status == 204 && text.is_empty() {
        return Ok(None);
    }
    match encoding {
        None => Ok(Some(text.as_bytes().to_vec())),
        Some(name) if name.eq_ignore_ascii_case("base64") => Ok(Some(base64::decode(text))),
        Some(name) => Err(HarError::Shape(format!(
            "response content encoding {name} is not one Polly writes"
        ))),
    }
}

/// The answer Polly's replay gives for `entry`: status, Polly's reason
/// phrase, the headers as `fetch` exposes them and the body bytes.
///
/// The recorded `content-encoding` header stays even though the body is
/// already decoded, exactly as in a Polly replay.
pub fn response_of(entry: &HarEntry) -> Result<RecordedResponse, HarError> {
    let status = u16::try_from(entry.response.status)
        .ok()
        .filter(|status| (100..600).contains(status))
        .ok_or_else(|| {
            HarError::Shape(format!(
                "response status {} is outside 100..599",
                entry.response.status
            ))
        })?;
    Ok(RecordedResponse {
        status,
        status_text: polly_status_text(status).to_string(),
        headers: replayed_headers(&entry.response.headers),
        body: replayed_body(entry, status)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn header(name: &str, value: &str) -> HarNameValue {
        HarNameValue::new(name, value)
    }

    #[test]
    fn bodies_hash_by_kind() {
        assert_eq!(body_identity(&RequestBody::None), None);
        assert_eq!(body_identity(&RequestBody::Text("")), None);
        assert_eq!(
            body_identity(&RequestBody::Text("{}")),
            Some("{}".to_string())
        );
        assert_eq!(body_identity(&RequestBody::Bytes(b"")), Some(String::new()));
        assert_eq!(
            body_identity(&RequestBody::Bytes(b"abc")),
            Some("YWJj".to_string())
        );
        assert_eq!(
            body_identity(&RequestBody::Blob(b"abc")),
            Some("data:application/octet-stream;base64,YWJj".to_string())
        );
        let fields = [
            FormField {
                name: "model",
                value: FormValue::Text("scribe_v3"),
            },
            FormField {
                name: "file",
                value: FormValue::File(b"abc"),
            },
        ];
        assert_eq!(
            body_identity(&RequestBody::Form(&fields)),
            Some("model=scribe_v3\r\nfile=data:application/octet-stream;base64,YWJj".to_string())
        );
        assert_eq!(body_identity(&RequestBody::Form(&[])), Some(String::new()));
    }

    #[test]
    fn identity_headers_follow_the_headers_class() {
        let headers = vec![
            ("Content-Type".to_string(), " application/json ".to_string()),
            ("Authorization".to_string(), "Bearer x".to_string()),
            ("x-a".to_string(), "1".to_string()),
            ("X-A".to_string(), "2".to_string()),
        ];
        let config = MatchConfig::harness();
        assert_eq!(
            identity_headers(&headers, &config.exclude_headers),
            vec![
                ("content-type".to_string(), "application/json".to_string()),
                ("x-a".to_string(), "1, 2".to_string()),
            ]
        );
    }

    #[test]
    fn stored_body_matches_inline_media_placeholder() {
        let headers = vec![("content-type".to_string(), "application/json".to_string())];
        let raw = r#"{"image_url":"data:image/jpeg;base64,AAAA","prompt":"hi"}"#;
        let stored = r#"{"image_url":"<inline image/jpeg data URL — replace with a real URL or upload>","prompt":"hi"}"#;
        let raw_req = PollyRequest {
            method: "POST",
            url: "https://fal.run/example",
            headers: &headers,
            body: RequestBody::Text(raw),
        };
        let stored_req = PollyRequest {
            method: "POST",
            url: "https://fal.run/example",
            headers: &headers,
            body: RequestBody::Text(stored),
        };
        let config = MatchConfig::harness_stored_body();
        assert_eq!(
            request_id(&raw_req, &config).unwrap(),
            request_id(&stored_req, &MatchConfig::harness()).unwrap()
        );
        assert_eq!(
            request_id(&stored_req, &config).unwrap(),
            request_id(&stored_req, &MatchConfig::harness()).unwrap()
        );
    }

    #[test]
    fn replayed_headers_join_repeats_with_a_comma() {
        let recorded = vec![
            header("Set-Cookie", "a=1"),
            header("content-type", "text/plain"),
            header("Set-Cookie", "b=2"),
            header("X-Empty", ""),
            header("X-Empty", "later"),
        ];
        assert_eq!(
            replayed_headers(&recorded),
            vec![
                ("content-type".to_string(), "text/plain".to_string()),
                ("set-cookie".to_string(), "a=1,b=2".to_string()),
                ("x-empty".to_string(), "later".to_string()),
            ]
        );
    }
}
