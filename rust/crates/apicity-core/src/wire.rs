//! JSON forms of what crosses a boundary: the WebAssembly ABI under the
//! JavaScript bindings, and any other caller that is not Rust.
//!
//! Requests, outputs and errors go out as JSON; inputs, contexts and answers
//! come in as JSON. Bytes travel base64-encoded unless the caller kept them
//! on its own side and passed a handle.

use base64::Engine;
use indexmap::IndexMap;
use serde_json::{json, Map, Value};

use crate::call::Call;
use crate::encode::sha256_hex;
use crate::error::{Error, ErrorKind};
use crate::json::js_string;
use crate::request::{Blob, Body, Context, Input, Part, Piece, PreparedRequest};
use crate::response::{HttpResponse, Output};
use crate::silence::Timer;
use crate::spec::ProviderSpec;

fn insert_some<T: Into<Value>>(map: &mut Map<String, Value>, key: &str, value: Option<T>) {
    if let Some(value) = value {
        map.insert(key.to_string(), value.into());
    }
}

/// A file value: only the fields it has.
pub fn blob_json(blob: &Blob) -> Value {
    let mut map = Map::new();
    insert_some(&mut map, "filename", blob.filename.clone());
    insert_some(&mut map, "type", blob.content_type.clone());
    insert_some(&mut map, "base64", blob.base64.clone());
    insert_some(&mut map, "path", blob.path.clone());
    insert_some(&mut map, "handle", blob.handle);
    insert_some(&mut map, "sha256", blob.sha256.clone());
    insert_some(&mut map, "size", blob.size);
    Value::Object(map)
}

fn part_json(part: &Part) -> Value {
    match part {
        Part::Text { name, value } => json!({ "name": name, "value": value }),
        Part::File { name, blob } => json!({ "name": name, "blob": blob_json(blob) }),
    }
}

fn piece_json(piece: &Piece) -> Value {
    match piece {
        Piece::Text(text) => json!({ "text": text }),
        Piece::File(blob) => json!({ "blob": blob_json(blob) }),
    }
}

/// A request body:
/// `{kind: "none" | "text" | "bytes" | "multipart" | "joined", …}`.
pub fn body_json(body: &Body) -> Value {
    match body {
        Body::None => json!({ "kind": "none" }),
        Body::Text(text) => json!({ "kind": "text", "text": text }),
        Body::Bytes(blob) => json!({ "kind": "bytes", "blob": blob_json(blob) }),
        Body::Multipart(parts) => json!({
            "kind": "multipart",
            "parts": parts.iter().map(part_json).collect::<Vec<Value>>(),
        }),
        Body::Joined(pieces) => json!({
            "kind": "joined",
            "pieces": pieces.iter().map(piece_json).collect::<Vec<Value>>(),
        }),
    }
}

/// Header pairs inside a result, where the JavaScript package hands back a
/// `Headers` object.
pub(crate) fn headers_value(headers: &[(String, String)]) -> Value {
    json!({ "$headers": headers })
}

/// Bytes inside a result: JSON has none, so they travel as a marker that
/// also names the JavaScript type a binding hands back.
pub(crate) fn inline_bytes(bytes: &[u8], js_type: &str) -> Value {
    json!({ "$bytes": {
        "as": js_type,
        "size": bytes.len(),
        "sha256": sha256_hex(bytes),
        "base64": base64::engine::general_purpose::STANDARD.encode(bytes),
    }})
}

/// A request for a transport:
/// `{method, url, headers: [[name, value]], body}`, with `waitMs` and
/// `redirect: "manual"` for one that is not simply sent.
pub fn request_json(request: &PreparedRequest) -> Value {
    let headers: Vec<Value> = request
        .headers
        .iter()
        .map(|(name, value)| json!([name, value]))
        .collect();
    let mut out = json!({
        "method": request.method,
        "url": request.url,
        "headers": headers,
        "body": body_json(&request.body),
    });
    if request.wait_ms > 0 {
        out["waitMs"] = json!(request.wait_ms);
    }
    if let Some(unsigned) = &request.unsigned {
        out["sign"] = json!({ "asked": unsigned.asked, "headers": unsigned.headers });
    }
    if request.stops_at_redirect {
        out["redirect"] = json!("manual");
    }
    out
}

/// [`request_json`] of the request that is out, with the timer it runs under:
/// `timer: {ms, whole, shared, yields}`, or none when the package sets none.
pub fn sent_json(call: &Call, request: &PreparedRequest) -> Value {
    let mut out = request_json(request);
    if let Some(timer) = call.timer() {
        let Timer {
            ms,
            whole,
            shared,
            yields,
        } = timer;
        out["timer"] = json!({ "ms": ms, "whole": whole, "shared": shared, "yields": yields });
    }
    out
}

/// What to do with the bytes of a binary result.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BytesAs {
    /// Carry them, base64-encoded.
    Base64,
    /// Leave them out: the caller still holds the body it passed in.
    Omitted,
}

/// A result: `{kind: "empty" | "json" | "text" | "bytes" | "events", …}`.
pub fn output_json(output: &Output, bytes: BytesAs) -> Value {
    match output {
        Output::Empty => json!({ "kind": "empty" }),
        Output::Json(value) => json!({ "kind": "json", "value": value }),
        Output::Text(text) => json!({ "kind": "text", "text": text }),
        Output::Events(items) => json!({ "kind": "events", "items": items }),
        Output::Bytes(payload) => {
            let mut map = Map::new();
            map.insert("kind".to_string(), json!("bytes"));
            map.insert("status".to_string(), json!(payload.status));
            insert_some(&mut map, "contentType", payload.content_type.clone());
            map.insert("size".to_string(), json!(payload.bytes.len()));
            if bytes == BytesAs::Base64 {
                let encoded = base64::engine::general_purpose::STANDARD.encode(&payload.bytes);
                map.insert("base64".to_string(), json!(encoded));
            }
            Value::Object(map)
        }
    }
}

/// The stable name of an error kind.
pub fn kind_name(kind: ErrorKind) -> &'static str {
    match kind {
        ErrorKind::Usage => "usage",
        ErrorKind::Spec => "spec",
        ErrorKind::Unsupported => "unsupported",
        ErrorKind::Auth => "auth",
        ErrorKind::Api => "api",
        ErrorKind::Network => "network",
        ErrorKind::Timeout => "timeout",
        ErrorKind::PayGate => "paygate",
    }
}

/// An error: `{kind, message}` plus whichever of `name`, `status`, `code`,
/// `body`, `hint` and `extra` it has, `noRetry` when nobody is to call again,
/// and `raised: {name, message}` when that error is its `body`.
pub fn error_json(error: &Error) -> Value {
    let mut map = Map::new();
    map.insert("kind".to_string(), json!(kind_name(error.kind)));
    insert_some(&mut map, "name", error.name.clone());
    map.insert("message".to_string(), json!(error.message));
    insert_some(&mut map, "status", error.status);
    insert_some(&mut map, "code", error.code.clone());
    insert_some(&mut map, "body", error.body.clone());
    insert_some(&mut map, "hint", error.hint.clone());
    if !error.extra.is_empty() {
        map.insert("extra".to_string(), Value::Object(error.extra.clone()));
    }
    if error.no_retry {
        map.insert("noRetry".to_string(), json!(true));
    }
    if let Some((name, message)) = &error.raised {
        let raised = json!({ "name": name, "message": message });
        map.insert("raised".to_string(), raised);
    }
    Value::Object(map)
}

/// An error of a package's own class: `{name, message, status?, code?,
/// body?}` and its other properties. A status that is none of HTTP's is one
/// of these.
pub fn error_from_json(value: &Value) -> Error {
    let mut extra = value.as_object().cloned().unwrap_or_default();
    let mut take = |key: &str| extra.shift_remove(key);
    let text = |value: Option<Value>| value.as_ref().map(js_string).unwrap_or_default();
    let (name, message) = (text(take("name")), text(take("message")));
    let (code, body, told) = (take("code"), take("body"), take("status"));
    let status = told.as_ref().and_then(Value::as_u64);
    let status = status.and_then(|status| u16::try_from(status).ok());
    if let Some(odd) = told.filter(|_| status.is_none()) {
        extra.insert("status".to_string(), odd);
    }
    Error {
        status,
        code,
        body,
        extra,
        ..Error::js(&name, message)
    }
}

/// A positional value as the URL takes it: text, however it was passed.
fn positional_text(value: &Value) -> Option<String> {
    match value {
        Value::Null => None,
        Value::String(text) => Some(text.clone()),
        other => Some(js_string(other)),
    }
}

/// Read `{positional: {name: value}, body}`: the arguments a function was
/// called with. A `body` that is not there is `undefined`; the arguments of
/// an endpoint that declares some are its fields.
pub fn input_from_json(value: &Value) -> Input {
    let positional: IndexMap<String, String> = value
        .get("positional")
        .and_then(Value::as_object)
        .map(|map| {
            map.iter()
                .filter_map(|(name, value)| Some((name.clone(), positional_text(value)?)))
                .collect()
        })
        .unwrap_or_default();
    Input::new(positional, value.get("body").cloned())
}

fn entropy_of(value: &Value) -> Vec<u8> {
    value
        .get("entropy")
        .and_then(Value::as_str)
        .and_then(|text| base64::engine::general_purpose::STANDARD.decode(text).ok())
        .unwrap_or_default()
}

/// The base URL override among a factory's options, under either spelling.
fn base_url_of(options: &Map<String, Value>) -> Option<String> {
    ["baseURL", "baseUrl"]
        .iter()
        .find_map(|key| options.get(*key).and_then(Value::as_str))
        .map(str::to_string)
}

/// Read `{options, nowMs, entropy}`: the factory options a client was made
/// with, by their JavaScript names, and the clock and random bytes a signing
/// driver reads. The credential is the option the provider names.
pub fn context_from_json(provider: &ProviderSpec, value: &Value) -> Context {
    let options = value
        .get("options")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let credential = options
        .get(&provider.option_key)
        .and_then(Value::as_str)
        .map(str::to_string);
    Context {
        credential,
        base_url: base_url_of(&options),
        options,
        now_ms: value.get("nowMs").and_then(Value::as_i64),
        entropy: entropy_of(value),
    }
}

fn header_pair(value: &Value) -> Option<(String, String)> {
    let pair = value.as_array()?;
    Some((
        pair.first()?.as_str()?.to_string(),
        pair.get(1)?.as_str()?.to_string(),
    ))
}

/// Read header pairs: `[[name, value]]` or `{name: value}`.
pub fn headers_from_json(value: Option<&Value>) -> Vec<(String, String)> {
    match value {
        Some(Value::Array(pairs)) => pairs.iter().filter_map(header_pair).collect(),
        Some(Value::Object(map)) => map
            .iter()
            .filter_map(|(name, value)| Some((name.clone(), value.as_str()?.to_string())))
            .collect(),
        _ => Vec::new(),
    }
}

/// Read `{status, statusText, headers, text | base64}`: an answer whose body
/// travels inside the JSON.
pub fn response_from_json(value: &Value) -> HttpResponse {
    let status = value.get("status").and_then(Value::as_u64).unwrap_or(0) as u16;
    let headers = headers_from_json(value.get("headers"));
    let text = value.get("text").and_then(Value::as_str);
    let decoded = value
        .get("base64")
        .and_then(Value::as_str)
        .and_then(|text| base64::engine::general_purpose::STANDARD.decode(text).ok());
    let body = decoded
        .or_else(|| text.map(|text| text.as_bytes().to_vec()))
        .unwrap_or_default();
    let status_text = value.get("statusText").and_then(Value::as_str);
    HttpResponse::new(status, headers, body).with_status_text(status_text.unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::response::Payload;

    #[test]
    fn a_request_keeps_its_body_shape() {
        let request = PreparedRequest {
            method: "POST".to_string(),
            url: "https://x.example/v1".to_string(),
            headers: vec![("content-type".to_string(), "application/json".to_string())],
            body: Body::Multipart(vec![
                Part::Text {
                    name: "purpose".to_string(),
                    value: "batch".to_string(),
                },
                Part::File {
                    name: "file".to_string(),
                    blob: Blob {
                        filename: Some("a.txt".to_string()),
                        handle: Some(3),
                        ..Blob::default()
                    },
                },
            ]),
            ..PreparedRequest::default()
        };
        assert_eq!(
            request_json(&request),
            json!({
                "method": "POST",
                "url": "https://x.example/v1",
                "headers": [["content-type", "application/json"]],
                "body": {"kind": "multipart", "parts": [
                    {"name": "purpose", "value": "batch"},
                    {"name": "file", "blob": {"filename": "a.txt", "handle": 3}},
                ]},
            })
        );
    }

    #[test]
    fn bytes_are_carried_or_left_with_the_caller() {
        let output = Output::Bytes(Payload {
            bytes: b"hi".to_vec(),
            content_type: Some("audio/mpeg".to_string()),
            status: 200,
        });
        assert_eq!(
            output_json(&output, BytesAs::Base64),
            json!({"kind": "bytes", "status": 200, "contentType": "audio/mpeg", "size": 2, "base64": "aGk="})
        );
        assert_eq!(
            output_json(&output, BytesAs::Omitted),
            json!({"kind": "bytes", "status": 200, "contentType": "audio/mpeg", "size": 2})
        );
    }

    #[test]
    fn an_answer_reads_its_body_from_text_or_base64() {
        let from_text =
            response_from_json(&json!({"status": 200, "headers": {"A": "b"}, "text": "hi"}));
        assert_eq!(from_text.body, b"hi");
        assert_eq!(from_text.header("a"), Some("b"));
        let from_bytes =
            response_from_json(&json!({"status": 404, "headers": [["x", "y"]], "base64": "aGk="}));
        assert_eq!(
            (from_bytes.status, from_bytes.body.as_slice()),
            (404, b"hi".as_slice())
        );
    }
}
