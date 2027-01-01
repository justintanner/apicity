//! Did a recorded exchange work?

use serde_json::{Map, Value};

use crate::js::base64;
use crate::js::json::parse;
use crate::js::text::trim;

/// A recorded body as text, base64 content decoded.
pub fn content_text(content: &Value) -> Option<String> {
    let text = content.get("text")?.as_str()?;
    match content.get("encoding").and_then(Value::as_str) {
        Some("base64") => Some(String::from_utf8_lossy(&base64::decode(text)).into_owned()),
        _ => Some(text.to_string()),
    }
}

/// The answer's body, when it is a JSON object.
pub fn response_object(entry: &Value) -> Option<Map<String, Value>> {
    let text = content_text(entry.pointer("/response/content")?)?;
    match parse(&text) {
        Ok(Value::Object(body)) => Some(body),
        _ => None,
    }
}

fn has_error(body: &Map<String, Value>) -> bool {
    body.get("error").is_some_and(|error| !error.is_null())
}

/// A failure that came with a 2xx status. KIE also passes on answers of the
/// vendors behind it, so an answer without a numeric code is not a failure.
fn is_failure_envelope(provider: &str, entry: &Value) -> bool {
    if !["kie", "xai"].contains(&provider) {
        return false;
    }
    response_object(entry).is_some_and(|body| {
        let code = body.get("code").and_then(Value::as_f64);
        has_error(&body) || (provider == "kie" && code.is_some_and(|code| code != 200.0))
    })
}

/// The status an entry has, `NaN` for one without.
pub fn status_of(entry: &Value) -> f64 {
    match entry.pointer("/response/status") {
        // `Number(text)`, as far as a status goes.
        Some(Value::String(text)) => trim(text).parse().unwrap_or(f64::NAN),
        status => status.and_then(Value::as_f64).unwrap_or(f64::NAN),
    }
}

/// Whether this exchange shows a request that works.
pub fn exchange_succeeded(provider: &str, entry: &Value) -> bool {
    (200.0..300.0).contains(&status_of(entry)) && !is_failure_envelope(provider, entry)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn succeeded(provider: &str, status: Value, body: &str) -> bool {
        let entry = json!({"response": {"status": status, "content": {"text": body}}});
        exchange_succeeded(provider, &entry)
    }

    #[test]
    fn a_status_alone_decides_for_most_providers() {
        assert!(succeeded("openai", json!(201), "{\"error\":\"x\"}"));
        assert!(succeeded("openai", json!(" 200 "), ""));
        assert!(!succeeded("openai", json!(302), ""));
        assert!(!succeeded("openai", json!("ok"), ""));
        assert!(!succeeded("openai", json!(null), ""));
    }

    #[test]
    fn kie_and_xai_say_no_with_a_200() {
        let ok = || json!(200);
        assert!(!succeeded("kie", ok(), "{\"code\":422}"));
        assert!(succeeded("kie", ok(), "{\"code\":\"422\"}"));
        assert!(succeeded("kie", ok(), "{\"code\":200,\"error\":null}"));
        assert!(!succeeded("xai", ok(), "{\"error\":\"x\"}"));
        assert!(succeeded("xai", ok(), "{\"code\":422}"));
    }
}
