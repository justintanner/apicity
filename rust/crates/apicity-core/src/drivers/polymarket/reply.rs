//! Read an answer the way the provider's request helpers read it.
//!
//! The spec's declarative response rule cannot say this: on an error the
//! provider prefers the body's `error` over its `message`, keeps a text body
//! as text, and on success decides between JSON and text by the content
//! type. So answers are read here, rule for rule, for the endpoints this
//! driver requests and for the ones a binding does (`readers::polymarket`).

use serde_json::Value;

use crate::error::{Error, Result};
use crate::response::{HttpResponse, Output};
use crate::v8_json;

use super::errors::{polymarket_error, request_failed};

/// `res.headers.get("content-type") ?? ""`: every value of the header,
/// joined the way `Headers` joins them.
fn content_type(response: &HttpResponse) -> String {
    response
        .headers
        .iter()
        .filter(|(name, _)| name == "content-type")
        .map(|(_, value)| value.as_str())
        .collect::<Vec<_>>()
        .join(", ")
}

fn is_json(response: &HttpResponse) -> bool {
    content_type(response).contains("application/json")
}

/// `readErrorBody(res)`: parsed JSON for a JSON answer (`null` when it does
/// not parse), else the text.
fn error_body(response: &HttpResponse) -> Value {
    let text = response.text();
    if is_json(response) {
        return v8_json::parse(&text).unwrap_or(Value::Null);
    }
    Value::String(text)
}

/// A non-empty string property of an error body.
fn detail<'a>(body: &'a Value, key: &str) -> Option<&'a str> {
    body.get(key)
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
}

/// `formatErrorMessage(status, body)`: the body when it is text, else its
/// `error`, else its `message`, else the status alone.
fn error_message(status: u16, body: &Value) -> String {
    let text = match body {
        Value::String(text) if !text.is_empty() => Some(text.as_str()),
        Value::Object(_) => detail(body, "error").or_else(|| detail(body, "message")),
        _ => None,
    };
    match text {
        Some(text) => format!("Polymarket API error {status}: {text}"),
        None => format!("Polymarket API error: {status}"),
    }
}

/// The `PolymarketError` for an answer that is not 2xx.
pub fn http_error(response: &HttpResponse) -> Error {
    let body = error_body(response);
    polymarket_error(error_message(response.status, &body), response.status, body)
}

/// `JSON.parse(text)`, failing as the provider reports it: the
/// `SyntaxError` wrapped in a 500.
fn parse_json(text: &str) -> Result<Value> {
    v8_json::parse(text).map_err(|message| request_failed(&format!("SyntaxError: {message}")))
}

/// `readSuccessBody(res)`: nothing for a 204 or an empty body, parsed JSON
/// for a JSON answer, else the text.
fn success_body(response: &HttpResponse) -> Result<Output> {
    if response.status == 204 {
        return Ok(Output::Empty);
    }
    let text = response.text();
    if text.is_empty() {
        return Ok(Output::Empty);
    }
    if is_json(response) {
        return parse_json(&text).map(Output::Json);
    }
    Ok(Output::Text(text))
}

/// The result of a request made through the provider's request helpers.
pub fn read(response: &HttpResponse) -> Result<Output> {
    if !response.is_success() {
        return Err(http_error(response));
    }
    success_body(response)
}

/// The result of `getJson`, which the order flow uses for market metadata:
/// a 2xx answer is always parsed as JSON, whatever its content type.
pub fn read_json(response: &HttpResponse) -> Result<Value> {
    if !response.is_success() {
        return Err(http_error(response));
    }
    parse_json(&response.text())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn answer(status: u16, content_type: Option<&str>, body: &str) -> HttpResponse {
        let headers = content_type
            .map(|value| vec![("Content-Type".to_string(), value.to_string())])
            .unwrap_or_default();
        HttpResponse::new(status, headers, body.as_bytes().to_vec())
    }

    const JSON_TYPE: Option<&str> = Some("application/json");

    #[test]
    fn a_success_is_json_text_or_nothing() {
        assert_eq!(
            read(&answer(200, JSON_TYPE, "{\"ok\":true}")).unwrap(),
            Output::Json(json!({"ok": true}))
        );
        assert_eq!(
            read(&answer(200, JSON_TYPE, "null")).unwrap(),
            Output::Json(Value::Null)
        );
        assert_eq!(
            read(&answer(200, Some("text/plain; charset=utf-8"), "accepted")).unwrap(),
            Output::Text("accepted".to_string())
        );
        assert_eq!(
            read(&answer(200, None, "{\"ok\":true}")).unwrap(),
            Output::Text("{\"ok\":true}".to_string())
        );
        assert_eq!(read(&answer(200, JSON_TYPE, "")).unwrap(), Output::Empty);
        assert_eq!(
            read(&answer(204, JSON_TYPE, "{\"ignored\":1}")).unwrap(),
            Output::Empty
        );
        assert_eq!(
            read(&answer(
                201,
                Some("application/problem+json, application/json"),
                "[1]"
            ))
            .unwrap(),
            Output::Json(json!([1]))
        );
        let bom = HttpResponse::new(
            200,
            vec![("content-type".to_string(), "application/json".to_string())],
            b"\xef\xbb\xbf{\"a\":1}".to_vec(),
        );
        assert_eq!(read(&bom).unwrap(), Output::Json(json!({"a": 1})));
    }

    #[test]
    fn two_content_type_headers_are_read_as_one() {
        let response = HttpResponse::new(
            200,
            vec![
                ("content-type".to_string(), "text/plain".to_string()),
                ("content-type".to_string(), "application/json".to_string()),
            ],
            b"[2]".to_vec(),
        );
        assert_eq!(read(&response).unwrap(), Output::Json(json!([2])));
    }

    /// The provider wraps V8's own message. Finding that message is
    /// [`crate::v8_json`]'s work, which knows V8's words for an answer that
    /// does not begin like JSON; this answer is one of those.
    #[test]
    fn a_success_that_is_not_json_is_a_failed_request() {
        let error = read(&answer(200, JSON_TYPE, "accepted")).unwrap_err();
        assert_eq!(error.name.as_deref(), Some("PolymarketError"));
        assert_eq!(
            error.message,
            "Polymarket request failed: SyntaxError: Unexpected token 'a', \"accepted\" is not valid JSON"
        );
        assert_eq!(error.status, Some(500));
        assert_eq!(error.body, Some(Value::Null));
    }

    /// The messages and bodies are the oracle's for the same answers.
    #[test]
    fn an_error_names_what_the_server_said() {
        let rows = [
            (
                answer(400, JSON_TYPE, "{\"error\":\"not enough balance\"}"),
                "Polymarket API error 400: not enough balance",
                json!({"error": "not enough balance"}),
            ),
            (
                answer(500, Some("text/plain"), "tick down"),
                "Polymarket API error 500: tick down",
                json!("tick down"),
            ),
            (
                answer(404, JSON_TYPE, "{\"message\":\"gone\"}"),
                "Polymarket API error 404: gone",
                json!({"message": "gone"}),
            ),
            (
                answer(400, JSON_TYPE, "{\"message\":\"m\",\"error\":\"e\"}"),
                "Polymarket API error 400: e",
                json!({"message": "m", "error": "e"}),
            ),
            (
                answer(400, JSON_TYPE, "{\"error\":\"\",\"message\":\"m\"}"),
                "Polymarket API error 400: m",
                json!({"error": "", "message": "m"}),
            ),
            (
                answer(400, JSON_TYPE, "{\"error\":{\"code\":1}}"),
                "Polymarket API error: 400",
                json!({"error": {"code": 1}}),
            ),
            (
                answer(502, JSON_TYPE, "<html>"),
                "Polymarket API error: 502",
                Value::Null,
            ),
            (
                answer(500, JSON_TYPE, ""),
                "Polymarket API error: 500",
                Value::Null,
            ),
            (
                answer(500, None, ""),
                "Polymarket API error: 500",
                json!(""),
            ),
            (
                answer(429, JSON_TYPE, "\"slow down\""),
                "Polymarket API error 429: slow down",
                json!("slow down"),
            ),
            (
                answer(400, JSON_TYPE, "[\"x\"]"),
                "Polymarket API error: 400",
                json!(["x"]),
            ),
            (
                answer(301, None, "moved"),
                "Polymarket API error 301: moved",
                json!("moved"),
            ),
        ];
        for (response, message, body) in rows {
            let error = read(&response).unwrap_err();
            assert_eq!(error.message, message);
            assert_eq!(error.status, Some(response.status));
            assert_eq!(error.body, Some(body));
            assert_eq!(error.name.as_deref(), Some("PolymarketError"));
        }
    }

    #[test]
    fn market_metadata_is_always_parsed_as_json() {
        assert_eq!(
            read_json(&answer(
                200,
                Some("text/plain"),
                "{\"minimum_tick_size\":0.01}"
            ))
            .unwrap(),
            json!({"minimum_tick_size": 0.01})
        );
        assert_eq!(
            read_json(&answer(204, JSON_TYPE, "")).unwrap_err().message,
            "Polymarket request failed: SyntaxError: Unexpected end of JSON input"
        );
        assert_eq!(
            read_json(&answer(500, Some("text/plain"), "tick down"))
                .unwrap_err()
                .message,
            "Polymarket API error 500: tick down"
        );
    }
}
