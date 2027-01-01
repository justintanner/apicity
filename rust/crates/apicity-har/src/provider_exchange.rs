//! One HAR entry as the exchange a cost is read from.

use serde_json::{json, Map, Value};

use crate::js::json::{js_order, parse};
use crate::js::text::{trim, trim_start};
use crate::outcome::content_text;
use crate::provider_hosts::provider_of_url;
use crate::scrub::is_truthy;

/// The key a capture leaves in place of a value it did not keep.
pub const PLACEHOLDER: &str = "_apicity_placeholder";

/// A body the capture dropped keeps only its size and hash.
fn is_dropped(value: &Value) -> bool {
    value.get(PLACEHOLDER).is_some()
}

fn request_body(entry: &Value) -> Value {
    let text = entry
        .pointer("/request/postData/text")
        .and_then(Value::as_str);
    let body = text.and_then(|text| parse(text).ok());
    body.filter(|body| body.is_object() && !is_dropped(body))
        .unwrap_or(Value::Null)
}

/// The data of every event of a stream that is JSON.
fn stream_frames(text: &str) -> Vec<Value> {
    text.split('\n')
        .map(|line| line.strip_suffix('\r').unwrap_or(line))
        .filter_map(|line| line.strip_prefix("data:"))
        .filter_map(|data| parse(trim(data)).ok())
        .collect()
}

fn note(entry: &Value, name: &str) -> bool {
    is_truthy(entry.get("_apicity").and_then(|notes| notes.get(name)))
}

fn response_body(entry: &Value) -> Value {
    let content = entry.pointer("/response/content");
    let kind = content
        .and_then(|content| content.get("mimeType"))
        .and_then(Value::as_str);
    let is_stream = kind.is_some_and(|kind| kind.to_lowercase().contains("event-stream"));
    let Some(text) = content
        .and_then(content_text)
        .filter(|text| !text.is_empty())
    else {
        // A stream cut before its first byte is still a stream that stopped.
        let was_cut = is_stream && note(entry, "bodyTruncated");
        return if was_cut { json!([]) } else { Value::Null };
    };
    let leading = trim_start(&text);
    if is_stream || leading.starts_with("event:") || leading.starts_with("data:") {
        return Value::Array(stream_frames(&text));
    }
    let body = parse(&text).ok().filter(|body| !is_dropped(body));
    body.unwrap_or(Value::Null)
}

/// The answer's headers by their lower-cased names.
fn response_headers(entry: &Value) -> Result<Value, NotAnExchange> {
    let headers = match entry.pointer("/response/headers") {
        None | Some(Value::Null) => return Ok(json!({})),
        Some(headers) => headers.as_array().ok_or(NotAnExchange)?,
    };
    let mut named = Map::new();
    for header in headers {
        let name = header
            .get("name")
            .and_then(Value::as_str)
            .ok_or(NotAnExchange)?;
        if let Some(value) = header.get("value") {
            named.insert(name.to_lowercase(), value.clone());
        }
    }
    let mut named = Value::Object(named);
    js_order(&mut named);
    Ok(named)
}

/// An entry that breaks the format, so no cost can be read from it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NotAnExchange;

/// The entry as an exchange: with this provider, or the one its host names.
pub fn provider_exchange(
    entry: &Value,
    provider: Option<&str>,
    dot_path: Option<&str>,
) -> Result<Value, NotAnExchange> {
    let request = entry.get("request").ok_or(NotAnExchange)?;
    let response = entry.get("response").ok_or(NotAnExchange)?;
    let url = request
        .get("url")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let mut out = Map::new();
    let mut set = |name: &str, value: Option<Value>| {
        if let Some(value) = value {
            out.insert(name.to_string(), value);
        }
    };
    set(
        "provider",
        Some(json!(provider.unwrap_or_else(|| provider_of_url(url)))),
    );
    set("dotPath", dot_path.map(Value::from));
    set("method", request.get("method").cloned());
    set("url", request.get("url").cloned());
    set("status", response.get("status").cloned());
    set("requestBody", Some(request_body(entry)));
    set("responseHeaders", Some(response_headers(entry)?));
    set("responseBody", Some(response_body(entry)));
    for name in ["bodyTruncated", "responseCut", "streamIncomplete"] {
        set(name, note(entry, name).then_some(Value::Bool(true)));
    }
    Ok(Value::Object(out))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answered(kind: &str, text: &str) -> Value {
        response_body(&json!({"response": {"content": {"mimeType": kind, "text": text}}}))
    }

    #[test]
    fn a_stream_is_read_as_its_frames() {
        let frames = answered(
            "text/event-stream",
            "data: {\"a\":1}\r\n\r\ndata: [DONE]\n\n",
        );
        assert_eq!(frames, json!([{"a": 1}]));
        assert_eq!(answered("", "\n event: x\ndata: 2\n"), json!([2]));
    }

    #[test]
    fn a_dropped_body_is_no_body() {
        assert_eq!(
            answered("application/json", "{\"_apicity_placeholder\":{}}"),
            Value::Null
        );
        assert_eq!(answered("application/json", "{\"cut"), Value::Null);
        assert_eq!(answered("application/json", ""), Value::Null);
    }

    #[test]
    fn a_stream_that_never_began_has_no_frames() {
        let entry = json!({
            "response": {"content": {"mimeType": "Text/Event-Stream"}},
            "_apicity": {"bodyTruncated": true},
        });
        assert_eq!(response_body(&entry), json!([]));
    }

    #[test]
    fn a_provider_is_known_by_its_host() {
        let entry = json!({
            "request": {"method": "GET", "url": "https://api.kie.ai/x"},
            "response": {"status": 200, "headers": [{"name": "X-A", "value": "1"}]},
        });
        let expected = json!({
            "provider": "kie",
            "dotPath": "x",
            "method": "GET",
            "url": "https://api.kie.ai/x",
            "status": 200,
            "requestBody": null,
            "responseHeaders": {"x-a": "1"},
            "responseBody": null,
        });
        assert_eq!(provider_exchange(&entry, None, Some("x")), Ok(expected));
        assert_eq!(
            provider_exchange(&json!({}), None, None),
            Err(NotAnExchange)
        );
    }
}
