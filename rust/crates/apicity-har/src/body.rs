//! What a recording keeps of a body.
//!
//! A recording never holds media, and nothing larger than its cap: a body
//! that does not fit is replaced by its hash and size, except that a JSON
//! request loses only its inline media and a stream keeps its head and tail.
//!
//! A body is read as it arrives, so no more of it is held than is kept.

use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::js::json::{parse, stringify};
use crate::persist::{
    long_base64_bytes, summarize_json_media_strings, summarize_multipart_form_data, MultipartField,
    OCTET_STREAM,
};
use crate::stream_completion::{decode_utf8, StreamCompletion};

/// How much of a body is kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BodyLimits {
    /// The cap: a body over it is not kept as it is.
    pub max: usize,
    /// A JSON body over the cap and up to this size is parsed, to take only
    /// its media out.
    pub hold_up_to: usize,
    /// A stream over the cap keeps this much of its end.
    pub tail: usize,
}

impl BodyLimits {
    /// Only a request is held to be summarized, and only an answer streams.
    pub const REQUEST: Self = Self {
        max: 256 * 1024,
        hold_up_to: 16 * 1024 * 1024,
        tail: 0,
    };
    pub const RESPONSE: Self = Self {
        max: 256 * 1024,
        hold_up_to: 0,
        tail: 64 * 1024,
    };
}

/// What is known of a body before it is read.
#[derive(Debug, Clone, Default)]
pub struct BodyKind {
    /// The `content-type` header.
    pub content_type: Option<String>,
    /// An event stream, which is kept line by line.
    pub is_streamed: bool,
    /// The body of an answer that has one: it is incomplete when it says it
    /// is JSON and does not parse.
    pub is_response: bool,
}

/// What is kept.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct KeptBody {
    pub text: String,
    /// The size of the whole body.
    pub bytes: usize,
    #[serde(rename = "truncated")]
    pub is_truncated: bool,
    /// The hash of the whole body.
    pub sha256: String,
    /// The body broke off, so this is what arrived.
    #[serde(rename = "failed")]
    pub has_failed: bool,
    #[serde(rename = "streamIncomplete")]
    pub is_incomplete: bool,
}

/// A form as its fields, and its files as their names, types and sizes.
pub fn kept_form(form: &[MultipartField]) -> KeptBody {
    let text = stringify(&summarize_multipart_form_data(form));
    KeptBody {
        bytes: text.len(),
        sha256: hex::encode(Sha256::digest(text.as_bytes())),
        text,
        ..KeptBody::default()
    }
}

fn is_word(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

/// What the media type says about a body, in lower case and without its
/// parameters: a form's boundary can spell `json`.
#[derive(Debug, Clone)]
struct MediaType(String);

impl MediaType {
    fn of(content_type: &str) -> Self {
        Self(
            content_type
                .split(';')
                .next()
                .unwrap_or_default()
                .to_lowercase(),
        )
    }

    fn is_form(&self) -> bool {
        let rest = self.0.strip_prefix("multipart/form-data");
        rest.is_some_and(|rest| !rest.bytes().next().is_some_and(is_word))
    }

    fn is_text(&self) -> bool {
        self.0.starts_with("text/")
            || ["json", "xml", "application/x-www-form-urlencoded"]
                .iter()
                .any(|part| self.0.contains(part))
    }

    fn mentions_json(&self) -> bool {
        self.0.contains("json")
    }

    fn is_json(&self) -> bool {
        let name = self.0.trim();
        name.ends_with("/json") || name.ends_with("+json")
    }
}

/// The last bytes of a stream, in memory bounded by the limit however the
/// stream is cut. One byte more than asked shows whether they open a line.
#[derive(Debug)]
struct RollingTail {
    hold: usize,
    kept: Vec<u8>,
    dropped: usize,
}

impl RollingTail {
    fn new(limit: usize) -> Self {
        Self {
            hold: limit.saturating_add(1),
            kept: Vec::new(),
            dropped: 0,
        }
    }

    fn compact(&mut self) {
        let start = self.kept.len().saturating_sub(self.hold);
        self.kept.drain(..start);
        self.dropped += start;
    }

    fn push(&mut self, bytes: &[u8]) {
        let skipped = bytes.len().saturating_sub(self.hold);
        if skipped > 0 {
            self.dropped += self.kept.len() + skipped;
            self.kept.clear();
        }
        self.kept.extend_from_slice(&bytes[skipped..]);
        // Waiting until it has doubled keeps this linear in the length.
        if self.kept.len() >= self.hold.saturating_mul(2) {
            self.compact();
        }
    }
}

/// An oversized JSON body with its media summarized, when that brings it
/// under the cap: a video request is mostly its data URLs, and the model and
/// limits beside them are what a cost report needs.
fn summarized_json(body: &[u8], max: usize) -> Option<String> {
    if body.len() - long_base64_bytes(body) > max {
        return None;
    }
    let mut value = parse(&decode_utf8(body)).ok()?;
    if !summarize_json_media_strings(&mut value) {
        return None;
    }
    let text = stringify(&value);
    (text.len() <= max).then_some(text)
}

/// A stream's head and tail, joined by a comment no parser reads as a frame.
/// Both keep whole lines, so no text is left open at the join.
fn joined_stream(head: &[u8], tail: &[u8], dropped: usize) -> String {
    if dropped == 0 {
        return decode_utf8(&[head, tail].concat());
    }
    let head_end = head
        .iter()
        .rposition(|byte| *byte == b'\n')
        .map_or(0, |at| at + 1);
    let line_end = tail.iter().position(|byte| *byte == b'\n');
    let mut tail_start = line_end.map_or(tail.len(), |at| at + 1);
    while matches!(tail.get(tail_start), Some(b'\n' | b'\r')) {
        tail_start += 1;
    }
    let gap = dropped + head.len() - head_end + tail_start;
    format!(
        "{}\n\n: apicity-gap {gap} bytes dropped\n\n{}",
        decode_utf8(&head[..head_end]),
        decode_utf8(&tail[tail_start..])
    )
}

/// One body on its way into a recording.
#[derive(Debug)]
pub struct BodyKeeper {
    kind: BodyKind,
    limits: BodyLimits,
    media_type: MediaType,
    /// How many of the first bytes are held.
    head_limit: usize,
    head: Vec<u8>,
    tail: Option<RollingTail>,
    completion: Option<StreamCompletion>,
    hash: Sha256,
    size: usize,
}

impl BodyKeeper {
    pub fn new(kind: BodyKind, limits: BodyLimits) -> Self {
        let media_type = MediaType::of(kind.content_type.as_deref().unwrap_or(OCTET_STREAM));
        let is_summarizable = !kind.is_streamed && media_type.mentions_json();
        let head_limit = match is_summarizable {
            _ if media_type.is_form() => usize::MAX,
            true => limits.max.max(limits.hold_up_to),
            false => limits.max,
        };
        let has_tail = kind.is_streamed && limits.tail > 0;
        Self {
            media_type,
            head_limit,
            head: Vec::new(),
            tail: has_tail.then(|| RollingTail::new(limits.tail)),
            completion: kind.is_streamed.then(StreamCompletion::default),
            hash: Sha256::new(),
            size: 0,
            kind,
            limits,
        }
    }

    /// The next bytes of the body.
    pub fn push(&mut self, bytes: &[u8]) {
        if let Some(completion) = &mut self.completion {
            completion.push(bytes);
        }
        self.hash.update(bytes);
        let room = self.head_limit.saturating_sub(self.size);
        let (head, rest) = bytes.split_at(room.min(bytes.len()));
        self.size += bytes.len();
        match &mut self.tail {
            _ if rest.is_empty() => self.head.extend_from_slice(head),
            Some(tail) => {
                self.head.extend_from_slice(head);
                tail.push(rest);
            }
            None if self.kind.is_streamed => self.head.extend_from_slice(head),
            // Past the limit this body can only become a placeholder.
            None => self.head = Vec::new(),
        }
    }

    fn is_large(&self) -> bool {
        self.size > self.limits.max
    }

    /// The stream's text up to its last line end: a frame is scrubbed alone,
    /// and only a whole one parses.
    fn stream_text(&mut self, has_failed: bool) -> String {
        let is_large = self.is_large();
        let mut text = match self.tail.take().filter(|_| is_large) {
            Some(mut tail) => {
                tail.compact();
                joined_stream(&self.head, &tail.kept, tail.dropped)
            }
            None => decode_utf8(&self.head),
        };
        if has_failed || is_large || !text.ends_with('\n') {
            text.truncate(text.rfind('\n').map_or(0, |at| at + 1));
        }
        text
    }

    /// What is known of the body before its text is.
    fn measured(&self, has_failed: bool) -> KeptBody {
        let is_incomplete = self
            .completion
            .as_ref()
            .is_some_and(StreamCompletion::is_cut);
        KeptBody {
            text: String::new(),
            bytes: self.size,
            is_truncated: self.is_large() || has_failed || is_incomplete,
            sha256: hex::encode(self.hash.clone().finalize()),
            has_failed,
            is_incomplete,
        }
    }

    /// The hash, size and type of a body that is not kept.
    fn placeholder(&self, body: KeptBody) -> KeptBody {
        let content_type = self.kind.content_type.as_deref().unwrap_or(OCTET_STREAM);
        let note = json!({"sha256": body.sha256, "bytes": body.bytes, "contentType": content_type});
        KeptBody {
            text: stringify(&json!({ "_apicity_placeholder": note })),
            ..body
        }
    }

    /// The body is over, or broke off when `has_failed`.
    pub fn finish(mut self, has_failed: bool) -> KeptBody {
        let body = self.measured(has_failed);
        let is_streamed = self.kind.is_streamed;
        let is_held = !is_streamed && self.size <= self.head_limit;
        if self.is_large() && is_held && self.media_type.mentions_json() {
            if let Some(text) = summarized_json(&self.head, self.limits.max) {
                return KeptBody {
                    text,
                    is_truncated: has_failed,
                    ..body
                };
            }
        }
        if !self.media_type.is_text() || (self.is_large() && !is_streamed) {
            return self.placeholder(body);
        }
        let text = match is_streamed {
            true => self.stream_text(has_failed),
            false => decode_utf8(&self.head),
        };
        if let Ok(mut value) = parse(&text) {
            let text = match summarize_json_media_strings(&mut value) {
                true => stringify(&value),
                false => text,
            };
            return KeptBody { text, ..body };
        }
        // An answer that says it is JSON and does not parse was cut, even
        // when the connection closed without an error.
        if !is_streamed && self.kind.is_response && self.media_type.is_json() {
            return KeptBody {
                is_truncated: true,
                is_incomplete: true,
                ..self.placeholder(body)
            };
        }
        // Nothing cut outside a stream is kept as text: the scrub rules read
        // whole documents.
        match has_failed && !is_streamed {
            true => self.placeholder(body),
            false => KeptBody { text, ..body },
        }
    }
}

/// A body that is already whole.
pub fn keep_body(kind: BodyKind, limits: BodyLimits, bytes: &[u8], has_failed: bool) -> KeptBody {
    let mut keeper = BodyKeeper::new(kind, limits);
    keeper.push(bytes);
    keeper.finish(has_failed)
}

#[cfg(test)]
mod tests {
    use super::*;

    const LIMITS: BodyLimits = BodyLimits {
        max: 24,
        hold_up_to: 4096,
        tail: 10,
    };

    fn kind(content_type: &str) -> BodyKind {
        BodyKind {
            content_type: Some(content_type.to_string()),
            is_streamed: content_type.contains("event-stream"),
            is_response: false,
        }
    }

    /// What is kept must not depend on how the body was cut.
    fn keep(kind: &BodyKind, body: &str, has_failed: bool) -> KeptBody {
        let whole = keep_body(kind.clone(), LIMITS, body.as_bytes(), has_failed);
        for size in [1, 2, 3, 7, 50] {
            let mut keeper = BodyKeeper::new(kind.clone(), LIMITS);
            body.as_bytes()
                .chunks(size)
                .for_each(|chunk| keeper.push(chunk));
            assert_eq!(keeper.finish(has_failed), whole, "in pieces of {size}");
        }
        whole
    }

    #[test]
    fn a_text_that_fits_is_kept_as_it_is() {
        let body = keep(
            &kind("application/json; charset=utf-8"),
            "{\"a\": 1}",
            false,
        );
        assert_eq!(
            (body.text.as_str(), body.bytes, body.is_truncated),
            ("{\"a\": 1}", 8, false)
        );
    }

    #[test]
    fn what_is_no_text_leaves_its_hash() {
        let body = keep(&kind("video/mp4"), "abc", false);
        assert!(body
            .text
            .starts_with("{\"_apicity_placeholder\":{\"sha256\":\"ba7816bf"));
        assert!(body
            .text
            .ends_with(",\"bytes\":3,\"contentType\":\"video/mp4\"}}"));
        assert!(!body.is_truncated);
        assert!(keep(&kind("text/plain"), &"word ".repeat(9), false).is_truncated);
    }

    #[test]
    fn a_large_request_loses_only_its_media() {
        let long = "QUJD".repeat(300);
        let body = format!("{{\"m\":\"{long}\"}}");
        let limits = BodyLimits { max: 60, ..LIMITS };
        let kept = keep_body(kind("application/json"), limits, body.as_bytes(), false);
        assert_eq!(kept.text, "{\"m\":\"<inline base64 data; 900 bytes>\"}");
        assert_eq!((kept.bytes, kept.is_truncated), (body.len(), false));
        let kept = keep(&kind("application/json"), &body, false);
        assert!(kept.text.contains("_apicity_placeholder") && kept.is_truncated);
    }

    #[test]
    fn a_long_stream_keeps_whole_lines_of_its_ends() {
        let body: String = (0..12).map(|n| format!("data: {n}\n")).collect();
        let kept = keep(&kind("text/event-stream"), &body, false);
        assert_eq!(
            kept.text,
            "data: 0\ndata: 1\ndata: 2\n\n\n: apicity-gap 65 bytes dropped\n\ndata: 11\n"
        );
        assert!(kept.is_truncated && !kept.is_incomplete);
    }

    #[test]
    fn a_stream_that_breaks_off_ends_at_a_line() {
        let kept = keep(&kind("text/event-stream"), "data: 1\ndata: 2", true);
        assert_eq!(kept.text, "data: 1\n");
        assert!(kept.has_failed && kept.is_incomplete && kept.is_truncated);
    }

    #[test]
    fn an_answer_that_is_cut_json_is_incomplete() {
        let answer = BodyKind {
            is_response: true,
            ..kind("application/problem+json")
        };
        let kept = keep(&answer, "{\"a\":", false);
        assert!(kept.is_incomplete && kept.is_truncated && !kept.has_failed);
        assert_eq!(
            keep(&kind("application/json"), "{\"a\":", false).text,
            "{\"a\":"
        );
    }
}
