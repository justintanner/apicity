//! What the harness and the capture do to an entry before it reaches disk:
//! secret redaction, media and multipart summaries, and the id of a request
//! whose URL held a secret. The port of `persist.ts`.
//!
//! A recording is one HAR entry as parsed JSON, in JavaScript key order. The
//! rules read the fields the TypeScript types name and leave any other shape
//! alone, where the TypeScript would raise a `TypeError`.

use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::har_scrub::scrub_sensitive_recording;
use crate::har_secrets::{
    is_signed_url_query_param, redact_fal_checkpoints_in_place, redact_url_secrets,
};
use crate::js::base64 as js_base64;
use crate::js::json::{
    parse as parse_json, set as js_set, stable_stringify as js_stable_stringify, stringify,
};
use crate::js::text::{
    has_space, is_space, lower, starts_with_ignore_case, trim, trim_start, utf16_len,
};
use crate::js::uri::decode_uri_component_or_raw;
use crate::md5;
use crate::scan::{
    char_at, find_byte, has_quoted_key, is_line_terminator, redact_quoted_fields, skip_space,
};

/// What a redacted value becomes.
const REDACTED: &str = "***";

/// Request body keys whose string value is an upload credential.
const REQUEST_POST_DATA_SECRET_KEYS: [&str; 3] = ["ossaccesskeyid", "policy", "signature"];

/// Response body keys that name the account's own API key.
const RESPONSE_ACCOUNT_METADATA_KEYS: [&str; 1] = ["create_api_key_id"];

/// A string longer than this many UTF-16 code units may be inline media.
pub const LONG_BASE64_CHARS: usize = 1024;

/// Wrapped base64 has lines at least this wide.
const MIN_BASE64_WRAP: usize = 60;

/// The media type of bytes nobody labelled.
pub const OCTET_STREAM: &str = "application/octet-stream";

/// Explicit credential names only: generic `key`, `token` and `signature`
/// also describe model data, so their provider-specific rules stay.
const GENERIC_CREDENTIAL_KEYS: [&str; 8] = [
    "apikey",
    "accesstoken",
    "refreshtoken",
    "authtoken",
    "clientsecret",
    "secretaccesskey",
    "privatekey",
    "password",
];

/// The fireworks API key fields that identify the key's owner.
const FIREWORKS_KEY_IDENTITY_FIELDS: [&str; 4] = ["displayName", "email", "keyId", "prefix"];

/// True for the bytes base64 and base64url are written in: `[A-Za-z0-9+/_-]`.
fn is_base64ish_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'/' | b'_' | b'-')
}

/// True for a key that names a credential, whatever its `_`, `-` and case.
fn is_credential_key(key: &str) -> bool {
    let plain = lower(&key.replace(['_', '-'], ""));
    GENERIC_CREDENTIAL_KEYS.contains(&plain.as_str())
}

/// `/^application\/x-www-form-urlencoded\b/i.test(mime_type)`.
fn is_form_encoded(mime_type: Option<&str>) -> bool {
    const FORM: &str = "application/x-www-form-urlencoded";
    let mime_type = mime_type.unwrap_or("");
    starts_with_ignore_case(mime_type, FORM)
        && !mime_type
            .as_bytes()
            .get(FORM.len())
            .is_some_and(|byte| crate::js::text::is_word_byte(*byte))
}

/// Text a form could have written, whatever its content type says: a field
/// name first, and no white space, which a form encodes. JSON, SSE, URLs and
/// prose all fail this.
fn looks_like_form(text: &str) -> bool {
    let name = text
        .bytes()
        .take_while(|byte| {
            crate::js::text::is_word_byte(*byte) || matches!(byte, b'.' | b'%' | b'+' | b'-')
        })
        .count();
    name > 0 && text.as_bytes().get(name) == Some(&b'=') && !has_space(text)
}

/// One form field with the value under a credential name replaced. A nested
/// form spells a key `user[password]`.
fn redact_form_field(field: &str) -> String {
    let Some(equals) = field.find('=') else {
        return field.to_string();
    };
    let name = &field[..equals];
    let decoded = decode_uri_component_or_raw(name);
    if decoded.split(['[', ']']).any(is_credential_key) {
        format!("{name}={REDACTED}")
    } else {
        field.to_string()
    }
}

/// Only a value under a credential name changes, so a clean form stays byte
/// for byte.
fn redact_form_credentials(text: &str) -> String {
    text.split('&')
        .map(redact_form_field)
        .collect::<Vec<_>>()
        .join("&")
}

/// Writes the placeholder over the `value` of each HAR form parameter whose
/// name is a credential.
fn redact_form_params(params: Option<&mut Vec<Value>>) {
    for param in params.into_iter().flatten() {
        let Value::Object(fields) = param else {
            continue;
        };
        let is_credential = fields
            .get("name")
            .and_then(Value::as_str)
            .is_some_and(is_credential_key);
        if is_credential && fields.contains_key("value") {
            fields.insert("value".to_string(), Value::String(REDACTED.to_string()));
        }
    }
}

/// The index of the quote closing the string opened at `open`, or the text's
/// length. A quote with an odd run of backslashes before it is escaped.
fn closing_quote(bytes: &[u8], open: usize) -> usize {
    let mut quote = find_byte(bytes, b'"', open + 1);
    while let Some(at) = quote {
        let backslashes = bytes[..at]
            .iter()
            .rev()
            .take_while(|byte| **byte == b'\\')
            .count();
        if backslashes % 2 == 0 {
            return at;
        }
        quote = find_byte(bytes, b'"', at + 1);
    }
    bytes.len()
}

/// The offset after the JSON white space that starts at `from`.
fn after_json_space(bytes: &[u8], from: usize) -> usize {
    let run = bytes
        .get(from..)
        .unwrap_or(&[])
        .iter()
        .take_while(|byte| matches!(byte, b' ' | b'\n' | b'\r' | b'\t'))
        .count();
    from + run
}

/// How many keys a valid document's text holds: every string followed by a
/// colon. A parse keeps only a duplicate key's last value, so the count shows
/// when the text holds more than the parse does.
fn keys_in_json_text(text: &str) -> usize {
    let bytes = text.as_bytes();
    let mut keys = 0;
    let mut open = find_byte(bytes, b'"', 0);
    while let Some(at) = open {
        let close = closing_quote(bytes, at);
        if bytes.get(after_json_space(bytes, close + 1)) == Some(&b':') {
            keys += 1;
        }
        open = find_byte(bytes, b'"', close + 1);
    }
    keys
}

/// What one pass over a parsed document found.
#[derive(Default)]
struct CredentialPass {
    changed: bool,
    keys: usize,
}

/// Writes the placeholder over every value under a credential key, counting
/// the keys of each object it walks. A null stays null.
fn redact_credential_values(value: &mut Value, pass: &mut CredentialPass) {
    match value {
        Value::Array(items) => items
            .iter_mut()
            .for_each(|item| redact_credential_values(item, pass)),
        Value::Object(map) => {
            for (key, item) in map.iter_mut() {
                pass.keys += 1;
                redact_credential_member(key, item, pass);
            }
        }
        _ => {}
    }
}

/// One member of an object: replaced under a credential key, walked otherwise.
fn redact_credential_member(key: &str, item: &mut Value, pass: &mut CredentialPass) {
    if key.is_empty() || !is_credential_key(key) || item.is_null() {
        redact_credential_values(item, pass);
        return;
    }
    pass.changed |= item.as_str() != Some(REDACTED);
    *item = Value::String(REDACTED.to_string());
}

/// Where one `"key": "value` field of loose text sits.
struct LooseField {
    key_start: usize,
    key_end: usize,
    value_start: usize,
    end: usize,
    closed: bool,
}

/// The end of a quoted run that starts at `from`: the offset of its closing
/// quote. `None` when a backslash is followed by a line end or by nothing,
/// which the pattern's `\\.` refuses.
fn loose_string_end(text: &str, from: usize, open_ended: bool) -> Option<(usize, bool)> {
    let bytes = text.as_bytes();
    let mut at = from;
    loop {
        match bytes.get(at) {
            None => return open_ended.then_some((at, false)),
            Some(b'"') => return Some((at, true)),
            Some(b'\\') => {
                let escaped = char_at(text, at + 1).filter(|ch| !is_line_terminator(*ch))?;
                at += 1 + escaped.len_utf8();
            }
            Some(_) => at += 1,
        }
    }
}

/// The field the pattern
/// `(?<!\\)("([^"\\]*(?:\\.[^"\\]*)*)"\s*:\s*")((?:\\.|[^"\\])*)("|$)` matches
/// from the quote at `open`. Its value may run to the end of the text.
fn loose_field_at(text: &str, open: usize) -> Option<LooseField> {
    let bytes = text.as_bytes();
    if open > 0 && bytes[open - 1] == b'\\' {
        return None;
    }
    let (key_end, _) = loose_string_end(text, open + 1, false)?;
    let colon = skip_space(text, key_end + 1);
    if bytes.get(colon) != Some(&b':') {
        return None;
    }
    let quote = skip_space(text, colon + 1);
    if bytes.get(quote) != Some(&b'"') {
        return None;
    }
    let (value_end, closed) = loose_string_end(text, quote + 1, true)?;
    Some(LooseField {
        key_start: open + 1,
        key_end,
        value_start: quote + 1,
        end: if closed { value_end + 1 } else { value_end },
        closed,
    })
}

/// True when the raw text of a JSON key spells a credential name.
fn is_raw_credential_key(raw: &str) -> bool {
    match parse_json(&format!("\"{raw}\"")) {
        Ok(Value::String(key)) => is_credential_key(&key),
        _ => false,
    }
}

/// SSE and truncated JSON cannot be parsed as one document. This matches JSON
/// string fields (including escaped quotes) without rewriting other text.
fn redact_loose_credential_fields(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    let mut at = 0;
    while let Some(open) = find_byte(bytes, b'"', at) {
        let Some(field) = loose_field_at(text, open) else {
            at = open + 1;
            continue;
        };
        if is_raw_credential_key(&text[field.key_start..field.key_end]) {
            out.push_str(&text[copied..field.value_start]);
            out.push_str(REDACTED);
            if field.closed {
                out.push('"');
            }
            copied = field.end;
        }
        at = field.end;
    }
    out.push_str(&text[copied..]);
    out
}

/// A body with the value under every credential key replaced. A parsed
/// document with nothing to replace keeps its exact text, unless the text
/// holds a duplicate key the parse dropped.
fn redact_generic_credential_text(text: &str) -> String {
    let Ok(mut parsed) = parse_json(text) else {
        return redact_loose_credential_fields(text);
    };
    let mut pass = CredentialPass::default();
    redact_credential_values(&mut parsed, &mut pass);
    if pass.changed || pass.keys != keys_in_json_text(text) {
        return stringify(&parsed);
    }
    text.to_string()
}

/// A JSON response rule: redacts a parsed body in place and says whether a
/// value changed.
type JsonRule = fn(&mut Value) -> bool;

/// A response body text after one JSON rule, or `None` when the rule left it
/// alone: empty text, text that is not JSON, or nothing to redact.
fn json_rule_text(text: &str, rule: JsonRule) -> Option<String> {
    if text.is_empty() {
        return None;
    }
    let mut parsed = parse_json(text).ok()?;
    if !rule(&mut parsed) {
        return None;
    }
    let mut clean = stringify(&parsed);
    if text.ends_with('\n') {
        clean.push('\n');
    }
    Some(clean)
}

/// The response rules that read a whole JSON document, in harness order.
const RESPONSE_JSON_RULES: [JsonRule; 4] = [
    redact_fal_checkpoints_in_place,
    redact_guest_tokens,
    redact_fireworks_api_keys,
    redact_response_account_metadata,
];

/// One SSE line, with the document rules applied to its `data:` payload.
fn redact_stream_line(line: &str) -> String {
    let Some(rest) = line.strip_prefix("data:") else {
        return line.to_string();
    };
    let payload = trim(rest);
    if !payload.starts_with(['{', '[']) {
        return line.to_string();
    }
    let clean = RESPONSE_JSON_RULES
        .iter()
        .fold(redact_generic_credential_text(payload), |text, rule| {
            json_rule_text(&text, *rule).unwrap_or(text)
        });
    if clean == payload {
        return line.to_string();
    }
    let ending = if line.ends_with('\r') { "\r" } else { "" };
    format!("data: {clean}{ending}")
}

/// An SSE body never parses as one document, so the rules that read a whole
/// document run on each frame here.
fn redact_stream_frames(text: &str) -> String {
    if !text.contains("data:") {
        return text.to_string();
    }
    text.split('\n')
        .map(redact_stream_line)
        .collect::<Vec<_>>()
        .join("\n")
}

/// The form rule, for text that looks like a form.
fn redact_form_text(text: &str) -> String {
    if looks_like_form(text) {
        redact_form_credentials(text)
    } else {
        text.to_string()
    }
}

/// Every text rule a response body goes through.
fn redact_response_text_secrets(text: &str) -> String {
    let redacted = redact_url_secrets(&redact_generic_credential_text(&redact_stream_frames(
        &redact_form_text(text),
    )));
    if !has_quoted_key(&redacted, "upload_host") || !has_quoted_key(&redacted, "oss_access_key_id")
    {
        return redacted;
    }
    // An OSS upload policy: its key id and signature are credentials.
    let key_id = redact_quoted_fields(&redacted, &|key| key == "oss_access_key_id");
    redact_quoted_fields(&key_id, &|key| key == "signature")
}

/// Redacts a parsed request body in place; true when a value changed. A
/// string under an upload credential key is replaced, and every other string
/// goes through the form and URL rules.
fn redact_request_post_data_value(value: &mut Value, key: Option<&str>) -> bool {
    let is_secret = key.is_some_and(|key| {
        !key.is_empty() && REQUEST_POST_DATA_SECRET_KEYS.contains(&lower(key).as_str())
    });
    match value {
        Value::String(text) if is_secret => {
            let redacted = text != REDACTED;
            *text = REDACTED.to_string();
            redacted
        }
        Value::String(text) => {
            let clean = redact_url_secrets(&redact_form_text(text));
            let redacted = clean != *text;
            *text = clean;
            redacted
        }
        Value::Array(items) => items.iter_mut().fold(false, |redacted, item| {
            redact_request_post_data_value(item, None) | redacted
        }),
        Value::Object(map) => map.iter_mut().fold(false, |redacted, (key, item)| {
            redact_request_post_data_value(item, Some(key)) | redacted
        }),
        _ => false,
    }
}

/// The text rule for a request body that is not one JSON document.
fn redact_loose_request_text(text: &str) -> String {
    ["OSSAccessKeyId", "Signature", "policy"]
        .iter()
        .fold(redact_url_secrets(text), |text, field| {
            redact_quoted_fields(&text, &|key| key == *field)
        })
}

/// A request body text with its credentials redacted.
fn redact_request_text(raw: &str, mime_type: Option<&str>) -> String {
    let form = if is_form_encoded(mime_type) || looks_like_form(raw) {
        redact_form_credentials(raw)
    } else {
        raw.to_string()
    };
    let text = redact_generic_credential_text(&form);
    let Ok(mut parsed) = parse_json(&text) else {
        return redact_loose_request_text(&text);
    };
    if redact_request_post_data_value(&mut parsed, None) {
        stringify(&parsed)
    } else {
        text
    }
}

/// Redacts the request body: its form parameters and its text.
fn redact_request_post_data(recording: &mut Value) {
    let Some(post_data) = recording
        .get_mut("request")
        .and_then(|request| request.get_mut("postData"))
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    redact_form_params(post_data.get_mut("params").and_then(Value::as_array_mut));
    let Some(raw) = post_data.get("text").and_then(Value::as_str) else {
        return;
    };
    let text = redact_request_text(raw, post_data.get("mimeType").and_then(Value::as_str));
    post_data.insert("text".to_string(), Value::String(text));
}

/// `text.replace(/("user_spec"\s*:\s*)(?:\{[^}]*\}|"[^"]*"|[^,}]+)/g, '$1"***"')`.
fn redact_user_spec(text: &str) -> String {
    const FIELD: &str = "\"user_spec\"";
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    let mut at = 0;
    while let Some(found) = text.get(at..).and_then(|rest| rest.find(FIELD)) {
        let start = at + found;
        let colon = skip_space(text, start + FIELD.len());
        if bytes.get(colon) != Some(&b':') {
            at = start + 1;
            continue;
        }
        let Some((value_start, value_end)) = user_spec_value(text, colon + 1) else {
            at = start + 1;
            continue;
        };
        out.push_str(&text[copied..value_start]);
        out.push_str("\"***\"");
        copied = value_end;
        at = value_end;
    }
    out.push_str(&text[copied..]);
    out
}

/// The span of a `user_spec` value that starts after the white space at
/// `space_start`. When nothing but a `,`, a `}` or the end follows the white
/// space, the pattern backs up and takes the last white-space character.
fn user_spec_value(text: &str, space_start: usize) -> Option<(usize, usize)> {
    let space_end = skip_space(text, space_start);
    if let Some(end) = user_spec_value_end(text, space_end) {
        return Some((space_end, end));
    }
    let last_space = text[space_start..space_end].char_indices().last()?.0;
    Some((space_start + last_space, space_end))
}

/// The end of the object, the string or the bare run that starts at `at`.
fn user_spec_value_end(text: &str, at: usize) -> Option<usize> {
    let bytes = text.as_bytes();
    let closer = match bytes.get(at)? {
        b'{' => find_byte(bytes, b'}', at + 1),
        b'"' => find_byte(bytes, b'"', at + 1),
        _ => None,
    };
    if let Some(close) = closer {
        return Some(close + 1);
    }
    let bare = bytes[at..]
        .iter()
        .take_while(|byte| !matches!(byte, b',' | b'}'))
        .count();
    (bare > 0).then_some(at + bare)
}

/// The DashScope flow-control header value without the account's user id and
/// plan.
fn redact_dashscope_flow_control_meta(value: Option<&str>) -> String {
    let Some(value) = value.filter(|value| !value.is_empty()) else {
        return REDACTED.to_string();
    };
    if let Ok(Value::Object(mut meta)) = parse_json(value) {
        for key in ["user_id", "user_spec"] {
            if meta.contains_key(key) {
                meta.insert(key.to_string(), Value::String(REDACTED.to_string()));
            }
        }
        return stringify(&Value::Object(meta));
    }
    redact_user_spec(&redact_quoted_fields(value, &|key| key == "user_id"))
}

/// Redacts the account identifiers DashScope answers with in its headers.
fn redact_dashscope_response_header(header: &mut Value) {
    let Some(name) = header.get("name").and_then(Value::as_str).map(lower) else {
        return;
    };
    let value = header.get("value").and_then(Value::as_str);
    let clean = match name.as_str() {
        "x-dashscope-apikeyid" | "x-dashscope-uid" => REDACTED.to_string(),
        "x-dashscope-bwid" | "x-dashscope-workspace" => "ws-***".to_string(),
        "x-dashscope-inner-flow-control-meta" => redact_dashscope_flow_control_meta(value),
        _ => return,
    };
    if let Value::Object(fields) = header {
        fields.insert("value".to_string(), Value::String(clean));
    }
}

/// The array stored at `recording[side][field]`.
fn list_mut<'v>(recording: &'v mut Value, side: &str, field: &str) -> Option<&'v mut Vec<Value>> {
    recording.get_mut(side)?.get_mut(field)?.as_array_mut()
}

/// Runs the URL rule over the non-empty string stored at `holder[field]`.
fn redact_url_field(holder: Option<&mut Value>, field: &str) {
    let Some(Value::Object(fields)) = holder else {
        return;
    };
    let clean = fields
        .get(field)
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
        .map(redact_url_secrets);
    if let Some(clean) = clean {
        fields.insert(field.to_string(), Value::String(clean));
    }
}

/// One stored query parameter after the signed-URL rule: dropped, rewritten
/// or kept as it is.
fn redact_query_param(param: &Value) -> (Option<Value>, bool) {
    let name = param.get("name").and_then(Value::as_str);
    if name.is_some_and(is_signed_url_query_param) {
        return (None, true);
    }
    let value = param.get("value").and_then(Value::as_str);
    let clean = value.map(redact_url_secrets);
    if clean.as_deref() == value {
        return (Some(param.clone()), false);
    }
    let mut rewritten = param.clone();
    if let (Value::Object(fields), Some(clean)) = (&mut rewritten, clean) {
        fields.insert("value".to_string(), Value::String(clean));
    }
    (Some(rewritten), true)
}

/// Polly stores the parsed query beside the URL, so a signed parameter
/// removed from the URL leaves this list too.
fn redact_query_string(recording: &mut Value) {
    let Some(query) = list_mut(recording, "request", "queryString") else {
        return;
    };
    let results: Vec<(Option<Value>, bool)> = query.iter().map(redact_query_param).collect();
    if !results.iter().any(|(_, changed)| *changed) {
        return;
    }
    *query = results.into_iter().filter_map(|(param, _)| param).collect();
}

/// Drops request headers named `cookie`, in any letter case.
fn scrub_request_cookie_headers(headers: &mut Vec<Value>) {
    headers.retain(|header| {
        header
            .get("name")
            .and_then(Value::as_str)
            .map(lower)
            .as_deref()
            != Some("cookie")
    });
}

/// Runs the response text rules over the response body.
fn redact_response_text(recording: &mut Value) {
    let Some(content) = recording
        .get_mut("response")
        .and_then(|response| response.get_mut("content"))
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    let clean = content
        .get("text")
        .and_then(Value::as_str)
        .map(redact_response_text_secrets);
    if let Some(clean) = clean {
        content.insert("text".to_string(), Value::String(clean));
    }
}

/// Runs one JSON rule over the response body and, when it redacted
/// something, writes the new text and its sizes.
fn apply_response_json_rule(recording: &mut Value, rule: JsonRule) {
    let Some(response) = recording.get_mut("response").and_then(Value::as_object_mut) else {
        return;
    };
    let text = response
        .get("content")
        .and_then(|content| content.get("text"))
        .and_then(Value::as_str);
    let Some(clean) = text.and_then(|text| json_rule_text(text, rule)) else {
        return;
    };
    let size = clean.len();
    if let Some(content) = response.get_mut("content").and_then(Value::as_object_mut) {
        content.insert("text".to_string(), Value::String(clean));
        content.insert("size".to_string(), Value::from(size));
    }
    response.insert("bodySize".to_string(), Value::from(size));
}

/// Everything the harness redacts in one entry before it is written: signed
/// URL parameters, cookies, credential fields in either body, DashScope
/// account headers, provider-specific response fields, and the header and
/// provider rules of [`scrub_sensitive_recording`].
pub fn redact_persisted_har_secrets(recording: &mut Value) {
    redact_url_field(recording.get_mut("request"), "url");
    redact_query_string(recording);
    if let Some(headers) = list_mut(recording, "request", "headers") {
        scrub_request_cookie_headers(headers);
    }
    if let Some(cookies) = list_mut(recording, "request", "cookies") {
        cookies.clear();
    }
    redact_request_post_data(recording);
    if let Some(headers) = list_mut(recording, "response", "headers") {
        headers
            .iter_mut()
            .for_each(redact_dashscope_response_header);
    }
    for side in ["request", "response"] {
        for header in list_mut(recording, side, "headers").into_iter().flatten() {
            redact_url_field(Some(header), "value");
        }
    }
    redact_url_field(recording.get_mut("response"), "redirectURL");
    redact_response_text(recording);
    for rule in RESPONSE_JSON_RULES {
        apply_response_json_rule(recording, rule);
    }
    scrub_sensitive_recording(recording);
}

/// `value.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/")`.
fn normalized_base64(value: &str) -> String {
    value
        .chars()
        .filter(|ch| !is_space(*ch))
        .map(|ch| match ch {
            '-' => '+',
            '_' => '/',
            other => other,
        })
        .collect()
}

/// How many bytes a base64 or base64url string decodes to.
fn base64_byte_length(value: &str) -> usize {
    js_base64::decode(&normalized_base64(value)).len()
}

/// `<inline … data URL …>` for a `data:` URL that carries base64, which is
/// what `/^data:([^;,]+)?(?:;[^;,]*)*;base64,([\s\S]*)$/i` accepts: the
/// header before the first comma ends in `;base64`.
fn summarize_inline_data_url(value: &str) -> Option<String> {
    const FLAG: &str = ";base64";
    if !starts_with_ignore_case(value, "data:") {
        return None;
    }
    let header = &value[5..5 + value[5..].find(',')?];
    if header.len() < FLAG.len() || !header.is_char_boundary(header.len() - FLAG.len()) {
        return None;
    }
    let (parameters, flag) = header.split_at(header.len() - FLAG.len());
    if !flag.eq_ignore_ascii_case(FLAG) {
        return None;
    }
    let mime = parameters.split(';').next().filter(|mime| !mime.is_empty());
    Some(format!(
        "<inline {} data URL — replace with a real URL or upload>",
        mime.unwrap_or("binary")
    ))
}

/// `value.split(/\r?\n/)`: a carriage return goes with the line end after it.
fn split_lines(value: &str) -> Vec<&str> {
    let mut lines: Vec<&str> = value.split('\n').collect();
    let last = lines.len() - 1;
    for line in &mut lines[..last] {
        *line = line.strip_suffix('\r').unwrap_or(line);
    }
    lines
}

/// Base64 wraps on line ends, at one width. A string with spaces in it is
/// text, and so is a list of words, paths or ids with one to a line. Returns
/// the base64 without its line ends.
fn long_base64(value: &str) -> Option<String> {
    if utf16_len(value) <= LONG_BASE64_CHARS {
        return None;
    }
    let lines = split_lines(trim(value));
    let last = lines.len() - 1;
    let width = utf16_len(lines[0]);
    let ragged = last > 0
        && (width < MIN_BASE64_WRAP
            || utf16_len(lines[last]) > width
            || lines[..last].iter().any(|line| utf16_len(line) != width));
    if ragged {
        return None;
    }
    let compact = lines.concat();
    let length = utf16_len(&compact);
    if length <= LONG_BASE64_CHARS || length % 4 == 1 {
        return None;
    }
    is_base64ish(&compact).then_some(compact)
}

/// `/^[A-Za-z0-9+/_-]+={0,2}$/.test(text)`.
fn is_base64ish(text: &str) -> bool {
    let bytes = text.as_bytes();
    let body = bytes
        .iter()
        .take_while(|byte| is_base64ish_byte(**byte))
        .count();
    let padding = &bytes[body..];
    body > 0 && padding.len() <= 2 && padding.iter().all(|byte| *byte == b'=')
}

/// `<inline base64 data; N bytes>` for a long base64 string.
fn summarize_long_base64(value: &str) -> Option<String> {
    long_base64(value).map(|compact| {
        format!(
            "<inline base64 data; {} bytes>",
            base64_byte_length(&compact)
        )
    })
}

/// The placeholder a dropped body leaves: its hash, size and media type.
pub fn media_placeholder(bytes: &[u8], content_type: &str) -> Value {
    json!({
        "_apicity_placeholder": {
            "sha256": hex::encode(Sha256::digest(bytes)),
            "bytes": bytes.len(),
            "contentType": content_type,
        },
    })
}

/// The parts of a `data:` URL.
struct DataUrl<'t> {
    mime: &'t str,
    base64: bool,
    payload: &'t str,
}

/// `data:[<media type>][;<parameter>...][;base64],<payload>`. Only base64 or
/// a media type makes it a URL, since `data:note, some words` and
/// `data: a/b, more` are prose.
fn parse_data_url(value: &str) -> Option<DataUrl<'_>> {
    let comma = value.find(',')?;
    if !starts_with_ignore_case(value, "data:") {
        return None;
    }
    let header = &value[5..comma];
    let mime = header.split(';').next().unwrap_or("");
    let flag = header.rsplit(';').next().unwrap_or("");
    let base64 = lower(trim(flag)) == "base64";
    if !base64 && !mime.is_empty() && (!mime.contains('/') || has_space(mime)) {
        return None;
    }
    Some(DataUrl {
        mime: trim(mime),
        base64,
        payload: &value[comma + 1..],
    })
}

/// The placeholder for a long string that is a data URL or base64. A data
/// URL's bytes are what it decodes to; one that is not base64 stays as
/// written.
pub fn input_string_placeholder(value: &str) -> Option<Value> {
    if utf16_len(value) <= LONG_BASE64_CHARS {
        return None;
    }
    if let Some(url) = parse_data_url(trim_start(value)) {
        let bytes = if url.base64 {
            js_base64::decode(url.payload)
        } else {
            url.payload.as_bytes().to_vec()
        };
        let mime = if url.mime.is_empty() {
            OCTET_STREAM
        } else {
            url.mime
        };
        return Some(media_placeholder(&bytes, mime));
    }
    long_base64(value).map(|compact| media_placeholder(&js_base64::decode(&compact), OCTET_STREAM))
}

/// The byte one element of a serialized `Buffer`'s `data` stands for, as
/// `Buffer.from(array)` reads it: the number, truncated, modulo 256.
fn buffer_byte(item: &Value) -> u8 {
    let number = match item {
        Value::Number(number) => number.as_f64().unwrap_or(0.0),
        Value::Bool(true) => 1.0,
        Value::String(text) => trim(text).parse::<f64>().unwrap_or(0.0),
        _ => 0.0,
    };
    if !number.is_finite() {
        return 0;
    }
    number.trunc().rem_euclid(256.0) as u8
}

/// The bytes of `{ "type": "Buffer", "data": [...] }`, the JSON form of a
/// Node `Buffer`.
fn buffer_json_bytes(map: &Map<String, Value>) -> Option<Vec<u8>> {
    if map.get("type").and_then(Value::as_str) != Some("Buffer") {
        return None;
    }
    let data = map.get("data")?.as_array()?;
    Some(data.iter().map(buffer_byte).collect())
}

/// Call input as JSON, with each long data URL, base64 field and serialized
/// byte array replaced by the placeholder a dropped body leaves: cost
/// evidence needs the model, parameters and sizes, never the bytes. Short
/// strings and long prose stay.
pub fn summarize_input_media(input: &Value) -> Value {
    match input {
        Value::String(text) => input_string_placeholder(text).unwrap_or_else(|| input.clone()),
        Value::Array(items) => Value::Array(items.iter().map(summarize_input_media).collect()),
        Value::Object(map) => match buffer_json_bytes(map) {
            Some(bytes) => media_placeholder(&bytes, OCTET_STREAM),
            None => summarized_input_object(map),
        },
        other => other.clone(),
    }
}

/// An object with each member summarized, in JavaScript key order.
fn summarized_input_object(map: &Map<String, Value>) -> Value {
    let mut out = Map::new();
    for (key, item) in crate::js::json::js_entries(map) {
        js_set(&mut out, key.clone(), summarize_input_media(item));
    }
    Value::Object(out)
}

/// The bytes summarizing could remove from a JSON body, counted without
/// parsing it: every run of base64 characters longer than the limit.
pub fn long_base64_bytes(body: &[u8]) -> usize {
    body.split(|byte| !is_base64ish_byte(*byte))
        .map(<[u8]>::len)
        .filter(|run| *run > LONG_BASE64_CHARS)
        .sum()
}

/// Replaces every inline data URL and long base64 string of a parsed body
/// with a short summary, in place; true when one was replaced.
pub fn summarize_json_media_strings(value: &mut Value) -> bool {
    match value {
        Value::String(text) => {
            let summary = summarize_inline_data_url(text).or_else(|| summarize_long_base64(text));
            let summarized = summary.is_some();
            if let Some(summary) = summary {
                *text = summary;
            }
            summarized
        }
        Value::Array(items) => items.iter_mut().fold(false, |summarized, item| {
            summarize_json_media_strings(item) | summarized
        }),
        Value::Object(map) => map.values_mut().fold(false, |summarized, item| {
            summarize_json_media_strings(item) | summarized
        }),
        _ => false,
    }
}

/// True for a JSON media type, with or without a `+json` suffix.
fn is_json_mime_type(mime_type: Option<&str>) -> bool {
    let mime_type = lower(mime_type.unwrap_or(""));
    mime_type.contains("application/json") || mime_type.contains("+json")
}

/// A media type without its parameters, trimmed and in lower case.
fn base_mime_type(mime_type: Option<&str>) -> String {
    lower(trim(
        mime_type.unwrap_or("").split(';').next().unwrap_or(""),
    ))
}

/// True for the text media types whose request body the harness keeps.
fn is_persistable_text_mime_type(mime_type: Option<&str>) -> bool {
    let mime = base_mime_type(mime_type);
    mime.starts_with("text/") || mime == "application/xml" || mime.ends_with("+xml")
}

/// A request body as the code that sent it held it.
#[derive(Debug, Clone, Copy)]
pub enum SentBody<'a> {
    /// A string.
    Text(&'a str),
    /// An `ArrayBuffer` or a typed array.
    Bytes(&'a [u8]),
    /// Anything else: a form, a blob, a stream or nothing.
    Other,
}

/// The text of a sent body: a string as it is, bytes when they are UTF-8
/// (without a leading byte-order mark, which the decoder drops).
fn request_body_text(body: SentBody<'_>) -> Option<String> {
    match body {
        SentBody::Text(text) => Some(text.to_string()),
        SentBody::Bytes(bytes) => std::str::from_utf8(bytes)
            .ok()
            .map(|text| text.strip_prefix('\u{feff}').unwrap_or(text).to_string()),
        SentBody::Other => None,
    }
}

/// The value of the first header with this name, in any letter case.
fn find_header_value<'v>(headers: Option<&'v Value>, name: &str) -> Option<&'v str> {
    headers?
        .as_array()?
        .iter()
        .find(|header| {
            header
                .get("name")
                .and_then(Value::as_str)
                .map(lower)
                .as_deref()
                == Some(name)
        })?
        .get("value")?
        .as_str()
}

/// Polly leaves `postData.text` out for a body sent as bytes. When the
/// request's media type is text or XML and the bytes are UTF-8, this writes
/// the text and its size, so the recording shows what was sent.
pub fn persist_safe_text_request_body(recording: &mut Value, body: SentBody<'_>) {
    let Some(request) = recording.get_mut("request").and_then(Value::as_object_mut) else {
        return;
    };
    let post_data = request.get("postData");
    if post_data
        .and_then(|data| data.get("text"))
        .is_some_and(Value::is_string)
    {
        return;
    }
    let mime_type = post_data
        .and_then(|data| data.get("mimeType"))
        .filter(|mime| !mime.is_null())
        .and_then(Value::as_str)
        .or_else(|| find_header_value(request.get("headers"), "content-type"))
        .map(str::to_string);
    if !is_persistable_text_mime_type(mime_type.as_deref()) {
        return;
    }
    let Some(text) = request_body_text(body).filter(|text| !text.is_empty()) else {
        return;
    };
    let mime_value = mime_type.map_or(Value::Null, Value::String);
    if !request.get("postData").is_some_and(|data| !data.is_null()) {
        request.insert(
            "postData".to_string(),
            json!({ "mimeType": mime_value.clone(), "params": [] }),
        );
    }
    let size = text.len();
    if let Some(Value::Object(data)) = request.get_mut("postData") {
        if !data.get("mimeType").is_some_and(|mime| !mime.is_null()) {
            data.insert("mimeType".to_string(), mime_value);
        }
        data.insert("text".to_string(), Value::String(text));
    }
    request.insert("bodySize".to_string(), Value::from(size));
}

/// Replaces inline media in a JSON request body with short summaries, so a
/// recording does not carry megabytes of base64. Writes the new text and its
/// size; a body with no media keeps its exact text.
pub fn summarize_json_request_body_media(recording: &mut Value) {
    let Some(request) = recording.get_mut("request").and_then(Value::as_object_mut) else {
        return;
    };
    let Some(post_data) = request.get("postData").and_then(Value::as_object) else {
        return;
    };
    if !is_json_mime_type(post_data.get("mimeType").and_then(Value::as_str)) {
        return;
    }
    let Some(text) = post_data.get("text").and_then(Value::as_str) else {
        return;
    };
    let Ok(mut parsed) = parse_json(text) else {
        return;
    };
    if !summarize_json_media_strings(&mut parsed) {
        return;
    }
    let mut next = stringify(&parsed);
    if text.ends_with('\n') {
        next.push('\n');
    }
    let size = next.len();
    if let Some(Value::Object(data)) = request.get_mut("postData") {
        data.insert("text".to_string(), Value::String(next));
    }
    request.insert("bodySize".to_string(), Value::from(size));
}

/// Replaces every string `guestToken` in place; true when one changed.
fn redact_guest_tokens(value: &mut Value) -> bool {
    match value {
        Value::Array(items) => items
            .iter_mut()
            .fold(false, |redacted, item| redact_guest_tokens(item) | redacted),
        Value::Object(map) => map.iter_mut().fold(false, |redacted, (key, item)| {
            redact_keyed_string(item, key == "guestToken", redact_guest_tokens) | redacted
        }),
        _ => false,
    }
}

/// Writes the placeholder over a string when `is_secret`, and otherwise
/// walks the value with `walk`; true when a value changed.
fn redact_keyed_string(item: &mut Value, is_secret: bool, walk: JsonRule) -> bool {
    match item {
        Value::String(text) if is_secret => {
            let redacted = text != REDACTED;
            *text = REDACTED.to_string();
            redacted
        }
        other => walk(other),
    }
}

/// Replaces the account metadata a response names in place; true when one
/// changed.
fn redact_response_account_metadata(value: &mut Value) -> bool {
    match value {
        Value::Array(items) => items.iter_mut().fold(false, |redacted, item| {
            redact_response_account_metadata(item) | redacted
        }),
        Value::Object(map) => map.iter_mut().fold(false, |redacted, (key, item)| {
            let is_secret = RESPONSE_ACCOUNT_METADATA_KEYS.contains(&lower(key).as_str());
            redact_keyed_string(item, is_secret, redact_response_account_metadata) | redacted
        }),
        _ => false,
    }
}

/// Redacts one entry of a fireworks `apiKeys` list: who owns the key, and the
/// key itself when it is present. Nothing below the entry is walked.
fn redact_fireworks_api_key_entry(value: &mut Value) -> bool {
    let Value::Object(map) = value else {
        return false;
    };
    map.iter_mut().fold(false, |redacted, (key, item)| {
        let is_identity = FIREWORKS_KEY_IDENTITY_FIELDS.contains(&key.as_str());
        let is_key = key == "key" && item.as_str().is_some_and(|text| !text.is_empty());
        let Value::String(text) = item else {
            return redacted;
        };
        if !is_identity && !is_key {
            return redacted;
        }
        let changed = text != REDACTED;
        *text = REDACTED.to_string();
        changed | redacted
    })
}

/// Redacts every fireworks `apiKeys` list in place; true when a value
/// changed.
fn redact_fireworks_api_keys(value: &mut Value) -> bool {
    match value {
        Value::Array(items) => items.iter_mut().fold(false, |redacted, item| {
            redact_fireworks_api_keys(item) | redacted
        }),
        Value::Object(map) => map.iter_mut().fold(false, |redacted, (key, item)| {
            redact_fireworks_member(key, item) | redacted
        }),
        _ => false,
    }
}

/// One member of a fireworks object: an `apiKeys` array has each entry
/// redacted, and anything else is walked.
fn redact_fireworks_member(key: &str, item: &mut Value) -> bool {
    match item {
        Value::Array(entries) if key == "apiKeys" => {
            entries.iter_mut().fold(false, |redacted, entry| {
                redact_fireworks_api_key_entry(entry) | redacted
            })
        }
        other => redact_fireworks_api_keys(other),
    }
}

/// The package's `stableStringify`: compact JSON with every object's keys
/// sorted by UTF-16 code unit.
pub fn stable_stringify(value: &Value) -> String {
    js_stable_stringify(value)
}

/// Runs the URL rule over every string of a value in place; true when one
/// changed.
fn redact_identifier_secrets(value: &mut Value) -> bool {
    match value {
        Value::String(text) => {
            let clean = redact_url_secrets(text);
            let redacted = clean != *text;
            *text = clean;
            redacted
        }
        Value::Array(items) => items.iter_mut().fold(false, |redacted, item| {
            redact_identifier_secrets(item) | redacted
        }),
        Value::Object(map) => map.values_mut().fold(false, |redacted, item| {
            redact_identifier_secrets(item) | redacted
        }),
        _ => false,
    }
}

/// True for the values JavaScript treats as false.
fn is_falsy(value: &Value) -> bool {
    match value {
        Value::Null => true,
        Value::Bool(flag) => !flag,
        Value::Number(number) => number
            .as_f64()
            .is_some_and(|number| number == 0.0 || number.is_nan()),
        Value::String(text) => text.is_empty(),
        _ => false,
    }
}

/// The id Polly would have given a request had its identifiers never held a
/// secret: the MD5 of the identifiers with the URL rule applied. `None` when
/// the rule changes nothing, so the recorded id stands.
pub fn redacted_request_id(identifiers: &Value) -> Option<String> {
    if is_falsy(identifiers) {
        return None;
    }
    let mut clean = identifiers.clone();
    if !redact_identifier_secrets(&mut clean) {
        return None;
    }
    Some(md5::hex_digest(js_stable_stringify(&clean).as_bytes()))
}

/// One value of a multipart form.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MultipartValue {
    /// A text field.
    Text(String),
    /// A file or a blob.
    File {
        /// The file's name; a blob appended without one is named `blob`.
        filename: Option<String>,
        /// The file's media type as the `Blob` reports it, empty when none.
        content_type: String,
        /// The file's size in bytes.
        size: u64,
    },
}

/// One field of a multipart form, in the order the form holds them.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MultipartField {
    /// The field's name.
    pub name: String,
    /// Its value.
    pub value: MultipartValue,
}

/// What the summary stores for one value: the text, or the file's name, type
/// and size.
fn summarize_multipart_value(value: &MultipartValue) -> Value {
    match value {
        MultipartValue::Text(text) => Value::String(text.clone()),
        MultipartValue::File {
            filename,
            content_type,
            size,
        } => {
            let mut file = Map::new();
            file.insert("_file".to_string(), Value::Bool(true));
            if let Some(filename) = filename {
                file.insert("filename".to_string(), Value::String(filename.clone()));
            }
            let content_type = (!content_type.is_empty()).then(|| content_type.clone());
            file.insert(
                "contentType".to_string(),
                content_type.map_or(Value::Null, Value::String),
            );
            file.insert("size".to_string(), Value::from(*size));
            Value::Object(file)
        }
    }
}

/// Adds one value under its field name: a repeated name collects its values
/// in an array.
fn append_multipart_field(summary: &mut Map<String, Value>, name: &str, value: Value) {
    match summary.get_mut(name) {
        None => js_set(summary, name.to_string(), value),
        Some(Value::Array(values)) => values.push(value),
        Some(current) => *current = Value::Array(vec![current.take(), value]),
    }
}

/// The JSON a recording stores in place of a multipart body: `_multipart`,
/// then each field by name, with a file reduced to its name, type and size.
pub fn summarize_multipart_form_data(form: &[MultipartField]) -> Value {
    let mut summary = Map::new();
    summary.insert("_multipart".to_string(), Value::Bool(true));
    for field in form {
        append_multipart_field(
            &mut summary,
            &field.name,
            summarize_multipart_value(&field.value),
        );
    }
    Value::Object(summary)
}

/// [`summarize_multipart_form_data`] for a body that may not be a form.
pub fn summarize_multipart_request_body(body: Option<&[MultipartField]>) -> Option<Value> {
    body.map(summarize_multipart_form_data)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_form_keeps_everything_but_its_credentials() {
        assert!(looks_like_form("a=1&password=x"));
        assert!(!looks_like_form("a = 1"));
        assert!(!looks_like_form("{\"a\":1}"));
        assert_eq!(
            redact_form_credentials("a=1&password=x&user%5Bapi_key%5D=y&flag"),
            "a=1&password=***&user%5Bapi_key%5D=***&flag"
        );
        assert!(is_form_encoded(Some(
            "Application/X-WWW-Form-Urlencoded; charset=utf-8"
        )));
        assert!(!is_form_encoded(Some("application/x-www-form-urlencodedx")));
    }

    #[test]
    fn a_parsed_body_changes_only_when_it_must() {
        let clean = r#"{ "model": "x", "n": 1 }"#;
        assert_eq!(redact_generic_credential_text(clean), clean);
        assert_eq!(
            redact_generic_credential_text(r#"{ "api_key": "abc", "n": 1 }"#),
            r#"{"api_key":"***","n":1}"#
        );
        assert_eq!(
            redact_generic_credential_text(r#"{"a":1,"a":2}"#),
            r#"{"a":2}"#
        );
        assert_eq!(
            redact_generic_credential_text(r#"{"password":null}"#),
            r#"{"password":null}"#
        );
    }

    #[test]
    fn loose_text_keeps_what_is_not_a_credential() {
        assert_eq!(
            redact_generic_credential_text("data: {\"api_key\":\"a\\\"b\",\"x\":\"y\"}\n\n"),
            "data: {\"api_key\":\"***\",\"x\":\"y\"}\n\n"
        );
        assert_eq!(
            redact_generic_credential_text("{\"password\":\"cut off"),
            "{\"password\":\"***"
        );
        assert_eq!(
            redact_generic_credential_text("{\"pass\\u0077ord\":\"x\" trailing"),
            "{\"pass\\u0077ord\":\"***\" trailing"
        );
    }

    #[test]
    fn user_spec_takes_an_object_a_string_or_a_bare_value() {
        assert_eq!(
            redact_user_spec(r#"{"user_spec": {"a":1}, "b":2}"#),
            r#"{"user_spec": "***", "b":2}"#
        );
        assert_eq!(
            redact_user_spec(r#""user_spec":"x","b":2"#),
            r#""user_spec":"***","b":2"#
        );
        assert_eq!(
            redact_user_spec(r#""user_spec": 5,"b":2"#),
            r#""user_spec": "***","b":2"#
        );
        assert_eq!(
            redact_user_spec(r#""user_spec":  ,"b":2"#),
            r#""user_spec": "***","b":2"#
        );
        assert_eq!(
            redact_user_spec(r#""user_spec":,"b":2"#),
            r#""user_spec":,"b":2"#
        );
    }

    #[test]
    fn inline_media_is_summarized() {
        assert_eq!(
            summarize_inline_data_url("data:image/png;base64,AAAA").as_deref(),
            Some("<inline image/png data URL — replace with a real URL or upload>")
        );
        assert_eq!(
            summarize_inline_data_url("DATA:;charset=utf-8;BASE64,AAAA").as_deref(),
            Some("<inline binary data URL — replace with a real URL or upload>")
        );
        assert_eq!(summarize_inline_data_url("data:text/plain,hello"), None);
        let long = "QUJD".repeat(300);
        assert_eq!(
            summarize_long_base64(&long).as_deref(),
            Some("<inline base64 data; 900 bytes>")
        );
        assert_eq!(summarize_long_base64(&"word ".repeat(300)), None);
    }

    #[test]
    fn a_repeated_multipart_name_collects_its_values() {
        let form = [
            MultipartField {
                name: "a".into(),
                value: MultipartValue::Text("1".into()),
            },
            MultipartField {
                name: "a".into(),
                value: MultipartValue::Text("2".into()),
            },
            MultipartField {
                name: "file".into(),
                value: MultipartValue::File {
                    filename: Some("x.png".into()),
                    content_type: String::new(),
                    size: 3,
                },
            },
        ];
        assert_eq!(
            stringify(&summarize_multipart_form_data(&form)),
            r#"{"_multipart":true,"a":["1","2"],"file":{"_file":true,"filename":"x.png","contentType":null,"size":3}}"#
        );
    }
}
