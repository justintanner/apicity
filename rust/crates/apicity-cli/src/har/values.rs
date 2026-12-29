//! Small rules the reports over recordings share: how values are read,
//! ordered and shortened. Port of `har-report-values.ts`, except what only
//! `har report` needs.

use std::cmp::Ordering;

use apicity_har::js::json::cmp_utf16;
use serde_json::{Map, Value};

use crate::clock::iso_string;
use crate::js_date::parse_date;
use crate::v8_json;

pub use apicity_har::provider_exchange::PLACEHOLDER;

/// `a < b` between texts that may be missing, a missing one first.
pub fn compare_optional(left: Option<&str>, right: Option<&str>) -> Ordering {
    match (left, right) {
        (Some(left), Some(right)) => cmp_utf16(left, right),
        (left, right) => left.is_some().cmp(&right.is_some()),
    }
}

/// Texts in JavaScript's order, each once.
pub fn sorted_unique<'a>(texts: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    let mut texts: Vec<String> = texts.into_iter().map(str::to_string).collect();
    texts.sort_by(|left, right| cmp_utf16(left, right));
    texts.dedup();
    texts
}

/// A date as an ISO timestamp, or `None` for anything that is no date.
pub fn timestamp(value: Option<&Value>) -> Option<String> {
    value.and_then(Value::as_str).and_then(timestamp_of)
}

pub fn timestamp_of(text: &str) -> Option<String> {
    parse_date(text).map(iso_string)
}

/// `<inline ... data URL` or `<inline base64 data;`: what a capture writes
/// for media inside a body it kept.
fn is_inline_note(text: &str) -> bool {
    text.strip_prefix("<inline ").is_some_and(|rest| {
        let line_end = rest
            .find(['\n', '\r', '\u{2028}', '\u{2029}'])
            .unwrap_or(rest.len());
        rest.starts_with("base64 data;") || rest[..line_end].contains("data URL")
    })
}

/// True for what a capture writes where a value was.
pub fn is_placeholder(value: &Value) -> bool {
    match value {
        Value::Object(map) => map.len() == 1 && map.contains_key(PLACEHOLDER),
        Value::String(text) => is_inline_note(text),
        _ => false,
    }
}

/// A text read as a JSON object, unless it is a placeholder.
pub fn json_object(text: Option<&Value>) -> Option<Map<String, Value>> {
    let value = v8_json::parse(text?.as_str()?).ok()?;
    match value {
        value if is_placeholder(&value) => None,
        Value::Object(map) => Some(map),
        _ => None,
    }
}

/// What JavaScript takes for true.
pub fn is_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(flag) => *flag,
        Value::Number(number) => number.as_f64().is_some_and(|number| number != 0.0),
        Value::String(text) => !text.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

/// The JSON object a request sent, for a method that sends one.
pub fn request_body(entry: &Value) -> Option<Map<String, Value>> {
    let request = entry.get("request")?;
    let method = request.get("method")?.as_str()?.to_uppercase();
    let post_data = request.get("postData")?;
    let is_json = post_data
        .get("mimeType")
        .and_then(Value::as_str)?
        .contains("json");
    if !is_json || ["GET", "HEAD", "DELETE"].contains(&method.as_str()) {
        return None;
    }
    json_object(post_data.get("text"))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn placeholders_are_recognized() {
        assert!(is_placeholder(&json!({PLACEHOLDER: {"bytes": 1}})));
        assert!(!is_placeholder(&json!({PLACEHOLDER: 1, "a": 2})));
        assert!(is_placeholder(&json!("<inline base64 data; 3 bytes>")));
        assert!(is_placeholder(&json!(
            "<inline image/png data URL; 3 bytes>"
        )));
        assert!(!is_placeholder(&json!("<inline x\ndata URL>")));
    }

    #[test]
    fn a_body_is_an_object_sent_as_json() {
        let entry = |method: &str, kind: &str, text: &str| json!({"request": {"method": method, "postData": {"mimeType": kind, "text": text}}});
        assert!(request_body(&entry("post", "application/json", "{\"a\":1}")).is_some());
        assert!(request_body(&entry("GET", "application/json", "{\"a\":1}")).is_none());
        assert!(request_body(&entry("POST", "text/plain", "{\"a\":1}")).is_none());
        assert!(request_body(&entry("POST", "application/json", "[1]")).is_none());
    }

    #[test]
    fn texts_sort_by_code_unit() {
        assert_eq!(
            sorted_unique(["b", "\u{FF21}", "😀", "a", "b"]),
            ["a", "b", "😀", "\u{FF21}"]
        );
        assert_eq!(compare_optional(None, Some("a")), Ordering::Less);
    }
}
