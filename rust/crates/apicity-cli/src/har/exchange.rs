//! One exchange of the CLI's transport as a HAR entry. What a recording
//! keeps, and what is taken out of it, is `apicity-har`'s to say.

use apicity_core::encode::encode_uri_component;
use apicity_core::{Blob, Body, HttpResponse, Part, PreparedRequest};
use apicity_har::body::{keep_body, kept_form, BodyKind, BodyLimits, KeptBody};
use apicity_har::capture::Captured;
use apicity_har::exchange::{
    entry_of, fingerprint, header, sorted_headers, Answered, Exchange as Recording, Sent,
};
use apicity_har::js::base64;
use apicity_har::persist::{MultipartField, MultipartValue, OCTET_STREAM};
use apicity_transport::{Exchange, Outgoing, SendFailure};
use serde_json::{json, Value};

use crate::clock::iso_string;

/// The size of a file part, from its inline bytes or from the disk.
fn part_size(blob: &Blob) -> u64 {
    if let Some(encoded) = &blob.base64 {
        return base64::decode(encoded).len() as u64;
    }
    let info = blob
        .path
        .as_deref()
        .and_then(|path| std::fs::metadata(path).ok());
    info.map_or(0, |info| info.len())
}

fn form_field(part: &Part) -> MultipartField {
    match part {
        Part::Text { name, value } => MultipartField {
            name: name.clone(),
            value: MultipartValue::Text(value.clone()),
        },
        Part::File { name, blob } => MultipartField {
            name: name.clone(),
            value: MultipartValue::File {
                filename: Some(blob.filename.clone().unwrap_or_else(|| "blob".to_string())),
                content_type: blob
                    .content_type
                    .clone()
                    .filter(|kind| !kind.is_empty())
                    .unwrap_or_else(|| OCTET_STREAM.to_string()),
                size: part_size(blob),
            },
        },
    }
}

/// The form a request sends, if it sends one.
pub fn form_of(request: &PreparedRequest) -> Option<Vec<MultipartField>> {
    match &request.body {
        Body::Multipart(parts) => Some(parts.iter().map(form_field).collect()),
        _ => None,
    }
}

/// What is kept of a request's body. Once a request is abandoned nothing of
/// it is read.
fn sent_body(
    bytes: &[u8],
    content_type: Option<&str>,
    form: Option<Vec<MultipartField>>,
    was_abandoned: bool,
) -> KeptBody {
    if let (Some(form), false) = (form, was_abandoned) {
        return kept_form(&form);
    }
    let kind = BodyKind {
        content_type: content_type.map(str::to_string),
        ..BodyKind::default()
    };
    let bytes = if was_abandoned { &[] } else { bytes };
    keep_body(kind, BodyLimits::REQUEST, bytes, was_abandoned)
}

fn sent(
    request: &Outgoing,
    url: &str,
    form: Option<Vec<MultipartField>>,
    was_abandoned: bool,
) -> Sent {
    let headers = sorted_headers(&request.headers);
    let content_type = header(&headers, "content-type");
    let body = request
        .body
        .as_deref()
        .map(|bytes| sent_body(bytes, content_type, form, was_abandoned));
    Sent {
        method: request.method.clone(),
        url: url.to_string(),
        body,
        headers,
    }
}

/// `fetch` gives these statuses no body at all, so there is nothing to call
/// incomplete.
fn has_no_body(method: &str, status: u16) -> bool {
    method == "HEAD" || matches!(status, 101 | 103 | 204 | 205 | 304)
}

fn is_event_stream(headers: &[(String, String)]) -> bool {
    let content_type = header(headers, "content-type");
    content_type.is_some_and(|kind| kind.to_lowercase().contains("text/event-stream"))
}

fn answered(exchange: &Exchange, answer: &HttpResponse) -> Answered {
    let headers = sorted_headers(&answer.headers);
    let kind = BodyKind {
        content_type: header(&headers, "content-type").map(str::to_string),
        is_streamed: is_event_stream(&headers),
        is_response: !has_no_body(&exchange.sent.method, answer.status),
    };
    Answered {
        status: answer.status,
        status_text: answer.status_text.clone(),
        body: keep_body(
            kind,
            BodyLimits::RESPONSE,
            &answer.body,
            exchange.cut.is_some(),
        ),
        headers,
    }
}

/// The entry, and its fingerprint. The URL parsed when the request was made,
/// so scrubbing it cannot fail.
fn captured(recording: &Recording) -> Captured {
    Captured {
        entry: entry_of(recording).unwrap_or(Value::Null),
        fingerprint: Some(fingerprint(recording)),
    }
}

/// An entry, and what the capture needs to know of it.
#[derive(Debug)]
pub struct Recorded {
    pub captured: Captured,
    /// A body broke off: the call failed on the network.
    pub is_cut: bool,
}

/// The entry for one exchange. `url` is what `request_url` made of the
/// request's own.
pub fn record(exchange: &Exchange, url: &str, form: Option<Vec<MultipartField>>) -> Recorded {
    let was_abandoned = matches!(exchange.answer, Err(SendFailure::TimedOut));
    let sent = sent(&exchange.sent, url, form, was_abandoned);
    let answer = exchange
        .answer
        .as_ref()
        .ok()
        .map(|answer| answered(exchange, answer));
    let duration = u64::try_from(exchange.elapsed.as_millis()).unwrap_or(u64::MAX);
    let recording = Recording {
        sent: &sent,
        answered: answer.as_ref(),
        is_streamed: answer
            .as_ref()
            .is_some_and(|answer| is_event_stream(&answer.headers)),
        role: None,
        started_at: &iso_string(exchange.started_ms),
        duration: json!(duration),
    };
    Recorded {
        captured: captured(&recording),
        is_cut: was_abandoned || answer.as_ref().is_some_and(|answer| answer.body.has_failed),
    }
}

/// The entry for a call that failed before it sent anything.
pub fn record_local(endpoint: &str, method: &str, started_ms: i64) -> Captured {
    let sent = Sent {
        method: method.to_string(),
        url: format!("https://local.invalid/{}", encode_uri_component(endpoint)),
        ..Sent::default()
    };
    captured(&Recording {
        sent: &sent,
        answered: None,
        is_streamed: false,
        role: None,
        started_at: &iso_string(started_ms),
        duration: json!(0),
    })
}
