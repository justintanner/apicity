//! Header, cookie, Telegram and Polymarket scrub rules: the port of
//! `har-scrub.ts`.
//!
//! A recording here is one HAR entry as parsed JSON. The rules read the
//! fields the TypeScript types name and leave any other shape alone.

use serde_json::{Map, Value};
use url::Url;

use crate::har_secrets::{persisted_request_header_placeholder, redact_url_secrets};
use crate::js::json::{parse as parse_json, stringify};
use crate::js::text::{find_ignore_case, is_space, lower};
use crate::scan::{is_one_of_ignore_case, redact_quoted_fields};

/// What a scrubbed value becomes.
pub const REDACTED_HAR_VALUE: &str = "***";

/// Response headers that name an account, a request or a trace.
const SENSITIVE_RESPONSE_HEADER_NAMES: [&str; 17] = [
    "anthropic-organization-id",
    "cf-ray",
    "cookie",
    "openai-organization",
    "openai-project",
    "origin-cf-ray",
    "request-id",
    "set-cookie",
    "traceresponse",
    "x-amz-id-2",
    "x-amz-request-id",
    "x-amzn-requestid",
    "x-amzn-trace-id",
    "x-dashscope-inner-user-group",
    "x-dashscope-inner-user-meta",
    "x-mbx-uuid",
    "x-request-id",
];

/// Telegram JSON keys whose value is a credential or a payment detail, with
/// `-` and `_` removed and in lower case.
const TELEGRAM_REDACT_VALUE_KEYS: [&str; 14] = [
    "credentials",
    "encryptedcredentials",
    "invoicepayload",
    "orderinfo",
    "passportdata",
    "payload",
    "providerdata",
    "providerpaymentchargeid",
    "providertoken",
    "secret",
    "secrettoken",
    "securedata",
    "shippingaddress",
    "telegrampaymentchargeid",
];

/// Telegram passport error hashes.
const TELEGRAM_REDACT_PASSPORT_ERROR_KEYS: [&str; 5] = [
    "datahash",
    "elementhash",
    "elementhashes",
    "filehash",
    "filehashes",
];

/// Telegram file identifiers, which let a bot fetch the file again.
const TELEGRAM_REDACT_FILE_KEYS: [&str; 2] = ["fileid", "fileuniqueid"];

/// The Telegram fields the text rule redacts when a body is not JSON, one
/// list per pass of the TypeScript rule.
const TELEGRAM_TEXT_FIELDS: [&[&str]; 3] = [
    &[
        "secret_token",
        "provider_token",
        "payload",
        "invoice_payload",
        "provider_data",
    ],
    &["telegram_payment_charge_id", "provider_payment_charge_id"],
    &[
        "file_id",
        "file_unique_id",
        "data_hash",
        "file_hash",
        "element_hash",
    ],
];

/// The Polymarket credential fields the text rule redacts.
const POLYMARKET_TEXT_FIELDS: [&str; 6] = [
    "apiKey",
    "api_key",
    "secret",
    "passphrase",
    "privateKey",
    "private_key",
];

/// How a builder or relayer field name starts.
const BUILDER_PREFIXES: [&str; 3] = ["builder", "relayer", "relay"];

/// How a builder or relayer credential field name ends.
const BUILDER_SUFFIXES: [&str; 5] = ["key", "secret", "signature", "token", "passphrase"];

/// A header name in lower case with `_` read as `-`.
fn normalized_header_name(name: &str) -> String {
    lower(name).replace('_', "-")
}

/// True for a builder, relayer or relay header that carries a credential.
fn is_builder_or_relayer_secret_header(name: &str) -> bool {
    const PARTIES: [&str; 3] = ["builder", "relayer", "relay"];
    const SECRETS: [&str; 10] = [
        "api-key",
        "apikey",
        "key",
        "passphrase",
        "secret",
        "signature",
        "token",
        "address",
        "timestamp",
        "nonce",
    ];
    let normalized = normalized_header_name(name);
    PARTIES.iter().any(|party| normalized.contains(party))
        && SECRETS.iter().any(|secret| normalized.contains(secret))
}

/// True for a request header whose value a scrubbed HAR must not hold.
pub fn is_sensitive_request_header_name(name: &str) -> bool {
    let normalized = normalized_header_name(name);
    if normalized.is_empty() {
        return false;
    }
    persisted_request_header_placeholder(&normalized).is_some()
        || is_builder_or_relayer_secret_header(name)
}

/// `/(^|-)request-id$/.test(name)`.
fn ends_with_request_id(lower_name: &str) -> bool {
    lower_name == "request-id" || lower_name.ends_with("-request-id")
}

/// True for a response header a scrubbed HAR drops: account, project, rate
/// limit, request and trace identifiers.
pub fn is_sensitive_response_header_name(name: &str) -> bool {
    if name.is_empty() {
        return false;
    }
    let name = lower(name);
    SENSITIVE_RESPONSE_HEADER_NAMES.contains(&name.as_str())
        || name.contains("organization")
        || name.contains("project")
        || name.starts_with("ratelimit-")
        || name.starts_with("x-rate-limit-")
        || name.starts_with("x-ratelimit-")
        || name.ends_with("cf-ray")
        || ends_with_request_id(&name)
        || name.ends_with("requestid")
        || name.contains("trace")
}

/// A header's `name`, when it is a string.
fn header_name(header: &Value) -> Option<&str> {
    header.get("name").and_then(Value::as_str)
}

/// True for a request `cookie` header, however its name is spelled.
fn is_request_cookie_header(header: &Value) -> bool {
    header_name(header).is_some_and(|name| normalized_header_name(name) == "cookie")
}

/// `/^Key\s/i.test(value)`: a fal key is sent as `Key <secret>`.
fn starts_with_key_scheme(value: &str) -> bool {
    value.len() > 3
        && value.as_bytes()[..3].eq_ignore_ascii_case(b"Key")
        && value[3..].chars().next().is_some_and(is_space)
}

/// The placeholder a sensitive request header gets.
fn redact_header_value(name: &str, value: Option<&str>) -> &'static str {
    if normalized_header_name(name) != "authorization" {
        return REDACTED_HAR_VALUE;
    }
    if starts_with_key_scheme(value.unwrap_or("")) {
        "Key ***"
    } else {
        "Bearer ***"
    }
}

/// Writes the placeholder over one header's value when its name is sensitive.
fn redact_sensitive_request_header(header: &mut Value) {
    let Some(name) = header_name(header).map(str::to_string) else {
        return;
    };
    if !is_sensitive_request_header_name(&name) {
        return;
    }
    let placeholder = redact_header_value(&name, header.get("value").and_then(Value::as_str));
    if let Value::Object(fields) = header {
        fields.insert("value".to_string(), Value::String(placeholder.to_string()));
    }
}

/// Drops request `cookie` headers and writes placeholders over credentials.
pub fn scrub_sensitive_request_headers(headers: &mut Vec<Value>) {
    headers.retain(|header| !is_request_cookie_header(header));
    headers.iter_mut().for_each(redact_sensitive_request_header);
}

/// Drops the response headers [`is_sensitive_response_header_name`] names.
pub fn scrub_sensitive_response_headers(headers: &mut Vec<Value>) {
    headers.retain(|header| !header_name(header).is_some_and(is_sensitive_response_header_name));
}

/// Empties a response's cookie list.
pub fn scrub_response_cookies(cookies: &mut Vec<Value>) {
    cookies.clear();
}

/// Empties a request's cookie list.
pub fn scrub_request_cookies(cookies: &mut Vec<Value>) {
    cookies.clear();
}

/// The array stored at `recording[side][field]`.
fn list_mut<'v>(recording: &'v mut Value, side: &str, field: &str) -> Option<&'v mut Vec<Value>> {
    recording.get_mut(side)?.get_mut(field)?.as_array_mut()
}

/// The string stored at `recording[side][holder][field]`.
fn body_text<'v>(recording: &'v Value, side: &str, holder: &str) -> Option<&'v str> {
    recording.get(side)?.get(holder)?.get("text")?.as_str()
}

/// The request URL, when it is a non-empty string.
fn request_url(recording: &Value) -> Option<&str> {
    recording
        .get("request")?
        .get("url")?
        .as_str()
        .filter(|url| !url.is_empty())
}

/// Scrubs a recording's response headers and cookies.
pub fn scrub_sensitive_response(recording: &mut Value) {
    if let Some(headers) = list_mut(recording, "response", "headers") {
        scrub_sensitive_response_headers(headers);
    }
    if let Some(cookies) = list_mut(recording, "response", "cookies") {
        scrub_response_cookies(cookies);
    }
}

/// `/NEEDLE/i.test(text)` for an ASCII needle.
fn contains_ignore_case(text: &str, needle: &str) -> bool {
    find_ignore_case(text, needle, 0).is_some()
}

/// True when a request goes to Polymarket's order book.
fn is_polymarket_url(url: Option<&str>) -> bool {
    let Some(url) = url else {
        return false;
    };
    match Url::parse(url) {
        Ok(parsed) => parsed.host_str() == Some("clob.polymarket.com"),
        Err(_) => contains_ignore_case(url, "clob.polymarket.com"),
    }
}

/// True when a request goes to the Telegram Bot API.
fn is_telegram_bot_api_url(url: Option<&str>) -> bool {
    let Some(url) = url else {
        return false;
    };
    match Url::parse(url) {
        Ok(parsed) => {
            parsed.scheme() == "https"
                && parsed.host_str() == Some("api.telegram.org")
                && parsed.path().starts_with("/bot")
        }
        Err(_) => contains_ignore_case(url, "https://api.telegram.org/bot"),
    }
}

/// An object key in lower case without `-` and `_`.
fn normalized_object_key(key: &str) -> String {
    lower(key).replace(['-', '_'], "")
}

/// True for a Telegram key whose whole value is replaced.
fn should_redact_telegram_json_key(key: &str) -> bool {
    if key.is_empty() {
        return false;
    }
    let normalized = normalized_object_key(key);
    let normalized = normalized.as_str();
    TELEGRAM_REDACT_VALUE_KEYS.contains(&normalized)
        || TELEGRAM_REDACT_PASSPORT_ERROR_KEYS.contains(&normalized)
        || TELEGRAM_REDACT_FILE_KEYS.contains(&normalized)
}

/// Writes the placeholder over a value; true when it held something else.
fn write_placeholder(value: &mut Value) -> bool {
    let redacted = value.as_str() != Some(REDACTED_HAR_VALUE);
    *value = Value::String(REDACTED_HAR_VALUE.to_string());
    redacted
}

/// Redacts one member of a Telegram object: a secret key loses its whole
/// value, whatever its type.
fn redact_telegram_member(key: &str, value: &mut Value) -> bool {
    if should_redact_telegram_json_key(key) {
        return write_placeholder(value);
    }
    redact_telegram_json_value(value)
}

/// Redacts a parsed Telegram body in place; true when a value changed.
fn redact_telegram_json_value(value: &mut Value) -> bool {
    match value {
        Value::String(text) => {
            let clean = redact_url_secrets(text);
            let redacted = clean != *text;
            *text = clean;
            redacted
        }
        Value::Array(items) => items.iter_mut().fold(false, |redacted, item| {
            redact_telegram_json_value(item) | redacted
        }),
        Value::Object(map) => map.iter_mut().fold(false, |redacted, (key, item)| {
            redact_telegram_member(key, item) | redacted
        }),
        _ => false,
    }
}

/// The text rule for a Telegram body that is not one JSON document.
fn redact_telegram_loose_text(text: &str) -> String {
    TELEGRAM_TEXT_FIELDS
        .iter()
        .fold(redact_url_secrets(text), |text, fields| {
            redact_quoted_fields(&text, &|key| is_one_of_ignore_case(key, fields))
        })
}

/// The compact JSON of a redacted body, keeping the original's final newline.
fn rewritten_json(value: &Value, original: &str) -> String {
    let mut text = stringify(value);
    if original.ends_with('\n') {
        text.push('\n');
    }
    text
}

/// A Telegram request or response body with its secrets redacted. A body
/// with nothing to redact keeps its exact text.
fn redact_telegram_json_text(text: &str) -> String {
    let Ok(mut parsed) = parse_json(text) else {
        return redact_telegram_loose_text(text);
    };
    if !redact_telegram_json_value(&mut parsed) {
        return text.to_string();
    }
    rewritten_json(&parsed, text)
}

/// Writes a new request body text and the size that goes with it.
fn write_request_post_data_text(recording: &mut Value, text: String) {
    let Some(request) = recording.get_mut("request").and_then(Value::as_object_mut) else {
        return;
    };
    let size = text.len();
    let Some(post_data) = request.get_mut("postData").and_then(Value::as_object_mut) else {
        return;
    };
    if post_data.get("text").and_then(Value::as_str) == Some(text.as_str()) {
        return;
    }
    post_data.insert("text".to_string(), Value::String(text));
    request.insert("bodySize".to_string(), Value::from(size));
}

/// Writes a new response body text and the sizes that go with it.
fn write_response_content_text(recording: &mut Value, text: String) {
    let Some(response) = recording.get_mut("response").and_then(Value::as_object_mut) else {
        return;
    };
    let size = text.len();
    let Some(content) = response.get_mut("content").and_then(Value::as_object_mut) else {
        return;
    };
    if content.get("text").and_then(Value::as_str) == Some(text.as_str()) {
        return;
    }
    content.insert("text".to_string(), Value::String(text));
    content.insert("size".to_string(), Value::from(size));
    response.insert("bodySize".to_string(), Value::from(size));
}

/// Applies one text rule to the request and response bodies that have text.
fn rewrite_bodies(recording: &mut Value, rule: fn(&str) -> String) {
    let request_text = body_text(recording, "request", "postData")
        .filter(|text| !text.is_empty())
        .map(rule);
    if let Some(text) = request_text {
        write_request_post_data_text(recording, text);
    }
    let response_text = body_text(recording, "response", "content")
        .filter(|text| !text.is_empty())
        .map(rule);
    if let Some(text) = response_text {
        write_response_content_text(recording, text);
    }
}

/// Redacts the bot token in any request URL, and the bodies of a Telegram
/// Bot API exchange.
fn scrub_telegram_artifacts(recording: &mut Value) {
    let is_telegram = is_telegram_bot_api_url(request_url(recording));
    let clean_url = request_url(recording).map(redact_url_secrets);
    if let (Some(url), Some(request)) = (
        clean_url,
        recording.get_mut("request").and_then(Value::as_object_mut),
    ) {
        request.insert("url".to_string(), Value::String(url));
    }
    if is_telegram {
        rewrite_bodies(recording, redact_telegram_json_text);
    }
}

/// True when an object holds an API key, a secret or a passphrase beside its
/// other keys.
fn object_looks_like_api_credentials(value: &Map<String, Value>) -> bool {
    value.keys().any(|key| {
        matches!(
            normalized_object_key(key).as_str(),
            "apikey" | "secret" | "passphrase"
        )
    })
}

/// True for a Polymarket key whose string value is a credential.
fn should_redact_polymarket_json_key(key: &str, parent_has_credentials: bool) -> bool {
    const ENDINGS: [&str; 4] = ["apikey", "secret", "passphrase", "privatekey"];
    if key.is_empty() {
        return false;
    }
    let normalized = normalized_object_key(key);
    if ENDINGS.iter().any(|ending| normalized.ends_with(ending)) || normalized == "signature" {
        return true;
    }
    if normalized == "key" && parent_has_credentials {
        return true;
    }
    (normalized.contains("builder") || normalized.contains("relayer"))
        && ["key", "secret", "signature", "token", "passphrase"]
            .iter()
            .any(|part| normalized.contains(part))
}

/// Redacts one member of a Polymarket object: only a string under a
/// credential key changes.
fn redact_polymarket_member(key: &str, value: &mut Value, parent_has_credentials: bool) -> bool {
    if value.is_string() && should_redact_polymarket_json_key(key, parent_has_credentials) {
        return write_placeholder(value);
    }
    redact_polymarket_json_value(value)
}

/// Redacts a parsed Polymarket body in place; true when a value changed.
fn redact_polymarket_json_value(value: &mut Value) -> bool {
    match value {
        Value::Array(items) => items.iter_mut().fold(false, |redacted, item| {
            redact_polymarket_json_value(item) | redacted
        }),
        Value::Object(map) => {
            let has_credentials = object_looks_like_api_credentials(map);
            map.iter_mut().fold(false, |redacted, (key, item)| {
                redact_polymarket_member(key, item, has_credentials) | redacted
            })
        }
        _ => false,
    }
}

/// True for a key the pattern
/// `(?:builder|relayer|relay)[^"]*(?:key|secret|signature|token|passphrase)`
/// accepts, in any letter case.
fn is_builder_text_field(key: &str) -> bool {
    let key = key.to_ascii_lowercase();
    BUILDER_PREFIXES.iter().any(|prefix| {
        key.strip_prefix(prefix)
            .is_some_and(|rest| BUILDER_SUFFIXES.iter().any(|suffix| rest.ends_with(suffix)))
    })
}

/// The text rule for a Polymarket body that is not one JSON document.
fn redact_polymarket_loose_text(text: &str) -> String {
    let credentials = redact_quoted_fields(text, &|key| {
        is_one_of_ignore_case(key, &POLYMARKET_TEXT_FIELDS)
    });
    let builders = redact_quoted_fields(&credentials, &is_builder_text_field);
    redact_quoted_fields(&builders, &|key| key.eq_ignore_ascii_case("signature"))
}

/// A Polymarket request or response body with its credentials and signatures
/// redacted. A body with nothing to redact keeps its exact text.
fn redact_polymarket_json_text(text: &str) -> String {
    let Ok(mut parsed) = parse_json(text) else {
        return redact_polymarket_loose_text(text);
    };
    if !redact_polymarket_json_value(&mut parsed) {
        return text.to_string();
    }
    rewritten_json(&parsed, text)
}

/// Redacts API credentials and order signatures in the bodies of an exchange
/// with Polymarket's order book.
pub fn scrub_polymarket_auth_artifacts(recording: &mut Value) {
    if !is_polymarket_url(request_url(recording)) {
        return;
    }
    rewrite_bodies(recording, redact_polymarket_json_text);
}

/// Every header, cookie and provider rule of this module, in the order the
/// harness applies them.
pub fn scrub_sensitive_recording(recording: &mut Value) {
    if let Some(headers) = list_mut(recording, "request", "headers") {
        scrub_sensitive_request_headers(headers);
    }
    if let Some(cookies) = list_mut(recording, "request", "cookies") {
        scrub_request_cookies(cookies);
    }
    scrub_sensitive_response(recording);
    scrub_telegram_artifacts(recording);
    scrub_polymarket_auth_artifacts(recording);
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn request_headers_keep_their_scheme() {
        let mut headers = vec![
            json!({"name": "Authorization", "value": "Key abc"}),
            json!({"name": "authorization", "value": "Bearer abc"}),
            json!({"name": "Cookie", "value": "a=b"}),
            json!({"name": "POLY_API_KEY", "value": "abc"}),
            json!({"name": "x-builder-signature", "value": "abc"}),
            json!({"name": "accept", "value": "*/*"}),
        ];
        scrub_sensitive_request_headers(&mut headers);
        assert_eq!(
            headers,
            vec![
                json!({"name": "Authorization", "value": "Key ***"}),
                json!({"name": "authorization", "value": "Bearer ***"}),
                json!({"name": "POLY_API_KEY", "value": "***"}),
                json!({"name": "x-builder-signature", "value": "***"}),
                json!({"name": "accept", "value": "*/*"}),
            ]
        );
    }

    #[test]
    fn response_headers_lose_identifiers() {
        for name in [
            "CF-RAY",
            "x-ratelimit-remaining",
            "My-Request-Id",
            "traceparent",
            "openai-project",
        ] {
            assert!(is_sensitive_response_header_name(name), "{name}");
        }
        for name in ["content-type", "x-request-identity", "date"] {
            assert!(!is_sensitive_response_header_name(name), "{name}");
        }
    }

    #[test]
    fn a_builder_field_needs_a_credential_ending() {
        assert!(is_builder_text_field("builderApiKey"));
        assert!(is_builder_text_field("RELAY_token"));
        assert!(!is_builder_text_field("relayer"));
        assert!(!is_builder_text_field("my_builder_key"));
    }
}
