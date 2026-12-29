//! Credential placeholders, signed-URL redaction and the fal checkpoint rule:
//! the port of `har-secrets.mjs`.

use serde_json::{Map, Value};
use url::Url;

use crate::js::json::{parse as parse_json, quote};
use crate::js::text::{find_ignore_case, is_space, is_word_byte, lower};
use crate::js::uri::{decode_uri_component, encode_uri_component};
use crate::scan::replace_ignore_case;

/// The request headers the harness redacts, each with the only value a
/// committed recording may hold for it.
pub const PERSISTED_REQUEST_HEADER_PLACEHOLDERS: [(&str, &str); 13] = [
    ("authorization", "Bearer ***"),
    ("x-api-key", "***"),
    ("xi-api-key", "***"),
    ("x-goog-api-key", "***"),
    ("x-amz-security-token", "***"),
    ("api-key", "***"),
    ("x-telegram-bot-api-secret-token", "***"),
    ("poly-api-key", "***"),
    ("poly-passphrase", "***"),
    ("poly-signature", "***"),
    ("poly-address", "***"),
    ("poly-timestamp", "***"),
    ("poly-nonce", "***"),
];

/// Signed-URL query parameters that carry a credential, by storage family,
/// lower-cased.
pub const SIGNED_URL_QUERY_PARAMS: [(&str, &[&str]); 5] = [
    (
        "aws",
        &[
            "x-amz-credential",
            "x-amz-signature",
            "x-amz-security-token",
        ],
    ),
    ("ossV1", &["ossaccesskeyid", "signature", "security-token"]),
    (
        "ossV4",
        &[
            "x-oss-credential",
            "x-oss-signature",
            "x-oss-security-token",
        ],
    ),
    (
        "tos",
        &[
            "x-tos-credential",
            "x-tos-signature",
            "x-tos-security-token",
        ],
    ),
    ("gcs", &["x-goog-credential", "x-goog-signature"]),
];

/// The value `redact_fal_checkpoints` writes in place of a checkpoint's
/// `signature`.
pub const FAL_CHECKPOINT_SIGNATURE_PLACEHOLDER: &str = "***";

/// Values a committed file may hold for a signed-URL parameter.
const SIGNED_URL_PLACEHOLDERS: [&str; 2] = ["", "***"];

/// The escape JSON text may use for `&` inside a URL.
const ESCAPED_AMPERSAND: &str = "\\u0026";

/// The characters that end a credential written as a URL path segment.
fn ends_path_secret(ch: char) -> bool {
    matches!(ch, '/' | '?' | '#' | '"' | '\\') || is_space(ch)
}

/// One `(prefix)[^/?#"\\\s]+` rule: the URL text before a path credential.
struct PathSecretRule {
    prefixes: &'static [&'static str],
    ignore_case: bool,
}

/// `http(s)://api.telegram.org/(file/)?bot<token>`, in any letter case.
const TELEGRAM_PATH_SECRET: PathSecretRule = PathSecretRule {
    prefixes: &[
        "https://api.telegram.org/bot",
        "https://api.telegram.org/file/bot",
        "http://api.telegram.org/bot",
        "http://api.telegram.org/file/bot",
    ],
    ignore_case: true,
};

/// Per-provider URL path credentials: thesportsdb puts its key in the path.
const PROVIDER_PATH_SECRET_RULES: [PathSecretRule; 1] = [PathSecretRule {
    prefixes: &[
        "https://www.thesportsdb.com/api/v1/json/",
        "https://thesportsdb.com/api/v1/json/",
        "http://www.thesportsdb.com/api/v1/json/",
        "http://thesportsdb.com/api/v1/json/",
    ],
    ignore_case: true,
}];

/// The placeholder the harness writes for one request header, matched without
/// regard to case, or `None` when the harness keeps the header's value.
pub fn persisted_request_header_placeholder(name: &str) -> Option<&'static str> {
    let key = lower(name);
    PERSISTED_REQUEST_HEADER_PLACEHOLDERS
        .iter()
        .find(|(header, _)| *header == key)
        .map(|(_, placeholder)| *placeholder)
}

/// True when a query parameter carries signed-URL credentials, in any letter
/// case. The name is compared decoded.
pub fn is_signed_url_query_param(name: &str) -> bool {
    let key = lower(name);
    SIGNED_URL_QUERY_PARAMS
        .iter()
        .any(|(_, names)| names.contains(&key.as_str()))
}

/// The length of the rule prefix that starts at byte `at`, if one does.
fn path_prefix_at(text: &str, at: usize, rule: &PathSecretRule) -> Option<usize> {
    let rest = text.as_bytes().get(at..)?;
    rule.prefixes
        .iter()
        .find(|prefix| {
            let pin = prefix.as_bytes();
            rest.len() >= pin.len()
                && if rule.ignore_case {
                    rest[..pin.len()].eq_ignore_ascii_case(pin)
                } else {
                    &rest[..pin.len()] == pin
                }
        })
        .map(|prefix| prefix.len())
}

/// `text.replace(/(PREFIX)[^/?#"\\\s]+/g, "$1***")` for one rule.
fn redact_path_secret(text: &str, rule: &PathSecretRule) -> String {
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    let mut at = 0;
    while let Some(start) = find_ignore_case(text, "http", at) {
        let Some(prefix) = path_prefix_at(text, start, rule) else {
            at = start + 1;
            continue;
        };
        let secret_start = start + prefix;
        let secret_len: usize = text[secret_start..]
            .chars()
            .take_while(|ch| !ends_path_secret(*ch))
            .map(char::len_utf8)
            .sum();
        if secret_len == 0 {
            at = start + 1;
            continue;
        }
        out.push_str(&text[copied..secret_start]);
        out.push_str("***");
        copied = secret_start + secret_len;
        at = copied;
    }
    out.push_str(&text[copied..]);
    out
}

/// The byte after `http` or `https` when the text at `at` spells one of them,
/// in any letter case.
fn after_http_scheme(text: &str, at: usize) -> Option<usize> {
    let bytes = text.as_bytes();
    let scheme = bytes.get(at..at + 4)?;
    if !scheme.eq_ignore_ascii_case(b"http") {
        return None;
    }
    let after = at + 4;
    Some(match bytes.get(after) {
        Some(b's' | b'S') => after + 1,
        _ => after,
    })
}

/// True for the bytes a percent-encoded URL is made of: `[\w.~!*'()%-]`.
fn is_encoded_url_byte(byte: u8) -> bool {
    is_word_byte(byte)
        || matches!(
            byte,
            b'.' | b'~' | b'!' | b'*' | b'\'' | b'(' | b')' | b'%' | b'-'
        )
}

/// The end of the `/https?%3A%2F%2F[\w.~!*'()%-]*/i` match that starts at
/// `at`.
fn encoded_url_end(text: &str, at: usize) -> Option<usize> {
    const MARK: &[u8] = b"%3A%2F%2F";
    let bytes = text.as_bytes();
    let after_scheme = after_http_scheme(text, at)?;
    // `s?` is greedy, and the mark cannot start with `s`, so one reading fits.
    let mark = bytes.get(after_scheme..after_scheme + MARK.len())?;
    if !mark.eq_ignore_ascii_case(MARK) {
        return None;
    }
    let body = after_scheme + MARK.len();
    let run = bytes[body..]
        .iter()
        .take_while(|byte| is_encoded_url_byte(**byte))
        .count();
    Some(body + run)
}

/// The end of the `/https?:\/\/(?:[^"\\\s]|\\u0026)+/i` match that starts at
/// `at`.
fn raw_url_end(text: &str, at: usize) -> Option<usize> {
    let after_scheme = after_http_scheme(text, at)?;
    if !text[after_scheme..].starts_with("://") {
        return None;
    }
    let body = after_scheme + 3;
    let mut end = body;
    while let Some(ch) = text[end..].chars().next() {
        if ch == '\\' {
            let escape = text.as_bytes().get(end..end + ESCAPED_AMPERSAND.len());
            if !escape
                .is_some_and(|escape| escape.eq_ignore_ascii_case(ESCAPED_AMPERSAND.as_bytes()))
            {
                break;
            }
            end += ESCAPED_AMPERSAND.len();
            continue;
        }
        if ch == '"' || is_space(ch) {
            break;
        }
        end += ch.len_utf8();
    }
    (end > body).then_some(end)
}

/// `text.replace(PATTERN, callback)`: every match that `end_at` finds from an
/// `http` is handed to `rewrite`, which returns the text to write for it.
fn replace_urls(
    text: &str,
    end_at: fn(&str, usize) -> Option<usize>,
    rewrite: fn(&str) -> Option<String>,
) -> String {
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    let mut at = 0;
    while let Some(start) = find_ignore_case(text, "http", at) {
        let Some(end) = end_at(text, start) else {
            at = start + 1;
            continue;
        };
        if let Some(clean) = rewrite(&text[start..end]) {
            out.push_str(&text[copied..start]);
            out.push_str(&clean);
            copied = end;
        }
        at = end;
    }
    out.push_str(&text[copied..]);
    out
}

/// A percent-encoded URL with its signed parameters removed, or `None` when
/// it holds none or does not decode.
fn clean_encoded_url(value: &str) -> Option<String> {
    let decoded = decode_uri_component(value).ok()?;
    let clean = redact_url_secrets(&decoded);
    (clean != decoded).then(|| encode_uri_component(&clean))
}

/// The URL a raw match spells, once `\u0026` is read as `&`.
fn parse_raw_url(value: &str) -> Option<(Url, bool)> {
    let escaped = find_ignore_case(value, ESCAPED_AMPERSAND, 0).is_some();
    let parsed = if escaped {
        Url::parse(&replace_ignore_case(value, ESCAPED_AMPERSAND, "&"))
    } else {
        Url::parse(value)
    };
    parsed.ok().map(|url| (url, escaped))
}

/// Writes a URL's query from the pairs that stay, as `URLSearchParams` does
/// after a `delete`: no pairs leave no `?`.
fn set_query_pairs(url: &mut Url, pairs: &[(String, String)]) {
    if pairs.is_empty() {
        url.set_query(None);
        return;
    }
    url.query_pairs_mut().clear().extend_pairs(pairs);
}

/// A raw URL with its signed parameters removed, or `None` when it holds none
/// or does not parse.
fn clean_raw_url(value: &str) -> Option<String> {
    let (mut url, escaped) = parse_raw_url(value)?;
    let pairs: Vec<(String, String)> = url.query_pairs().into_owned().collect();
    let kept: Vec<(String, String)> = pairs
        .iter()
        .filter(|(name, _)| !is_signed_url_query_param(name))
        .cloned()
        .collect();
    if kept.len() == pairs.len() {
        return None;
    }
    set_query_pairs(&mut url, &kept);
    let clean = url.as_str();
    Some(if escaped {
        clean.replace('&', ESCAPED_AMPERSAND)
    } else {
        clean.to_string()
    })
}

/// Scrubs signed query credentials and path credentials out of any text. Also
/// reaches a percent-encoded URL, such as one nested in another URL's query,
/// and a URL inside JSON text whose `&` is escaped as `\u0026`. A URL with
/// nothing to remove keeps its exact text.
pub fn redact_url_secrets(text: &str) -> String {
    // Every rule starts at `http`, so most strings leave here untouched.
    if find_ignore_case(text, "http", 0).is_none() {
        return text.to_string();
    }
    let telegram = redact_path_secret(text, &TELEGRAM_PATH_SECRET);
    let paths = PROVIDER_PATH_SECRET_RULES
        .iter()
        .fold(telegram, |text, rule| redact_path_secret(&text, rule));
    let encoded = replace_urls(&paths, encoded_url_end, clean_encoded_url);
    replace_urls(&encoded, raw_url_end, clean_raw_url)
}

/// Appends the names of the signed parameters of one raw URL that hold a
/// value other than a placeholder.
fn live_params_of_raw_url(value: &str, names: &mut Vec<String>) {
    let Some((url, _)) = parse_raw_url(value) else {
        return;
    };
    for (name, value) in url.query_pairs() {
        if is_signed_url_query_param(&name) && !SIGNED_URL_PLACEHOLDERS.contains(&value.as_ref()) {
            names.push(name.into_owned());
        }
    }
}

/// Every match of one URL pattern in `text`, in order.
fn url_matches(text: &str, end_at: fn(&str, usize) -> Option<usize>) -> Vec<&str> {
    let mut matches = Vec::new();
    let mut at = 0;
    while let Some(start) = find_ignore_case(text, "http", at) {
        match end_at(text, start) {
            Some(end) => {
                matches.push(&text[start..end]);
                at = end;
            }
            None => at = start + 1,
        }
    }
    matches
}

/// Appends the live signed parameters of every URL in one string, raw ones
/// first and then those percent-encoded inside it.
fn signed_url_params_in_text(text: &str, names: &mut Vec<String>) {
    for raw in url_matches(text, raw_url_end) {
        live_params_of_raw_url(raw, names);
    }
    for encoded in url_matches(text, encoded_url_end) {
        if let Ok(decoded) = decode_uri_component(encoded) {
            signed_url_params_in_text(&decoded, names);
        }
    }
}

/// One signed-URL query parameter in a committed file that holds a value
/// other than a placeholder. The value is deliberately left out.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LiveSignedUrlParam {
    /// Where the string sits, as a JSONPath such as
    /// `$.log.entries[0].response.content.text`.
    pub path: String,
    /// The parameter name, decoded.
    pub name: String,
}

/// `.key` for a name JavaScript can write bare, `["key"]` otherwise.
fn json_path_member(key: &str) -> String {
    let bytes = key.as_bytes();
    let starts_bare = bytes
        .first()
        .is_some_and(|byte| byte.is_ascii_alphabetic() || matches!(byte, b'_' | b'$'));
    let bare = starts_bare
        && bytes
            .iter()
            .all(|byte| is_word_byte(*byte) || *byte == b'$');
    if bare {
        format!(".{key}")
    } else {
        format!("[{}]", quote(key))
    }
}

/// True when an object is a `{ name, value }` pair, as a HAR `queryString`
/// entry stores a parameter, and the pair is a live signed parameter.
fn is_live_signed_pair(item: &Map<String, Value>) -> Option<&str> {
    let name = item.get("name")?.as_str()?;
    let value = item.get("value")?.as_str()?;
    (is_signed_url_query_param(name) && !SIGNED_URL_PLACEHOLDERS.contains(&value)).then_some(name)
}

/// Collects the live signed parameters under one value.
fn visit_signed_url_params(item: &Value, path: &str, findings: &mut Vec<LiveSignedUrlParam>) {
    match item {
        Value::String(text) => {
            let mut names = Vec::new();
            signed_url_params_in_text(text, &mut names);
            findings.extend(names.into_iter().map(|name| LiveSignedUrlParam {
                path: path.to_string(),
                name,
            }));
        }
        Value::Array(items) => {
            for (index, entry) in items.iter().enumerate() {
                visit_signed_url_params(entry, &format!("{path}[{index}]"), findings);
            }
        }
        Value::Object(map) => {
            if let Some(name) = is_live_signed_pair(map) {
                findings.push(LiveSignedUrlParam {
                    path: path.to_string(),
                    name: name.to_string(),
                });
            }
            for (key, entry) in map {
                visit_signed_url_params(
                    entry,
                    &format!("{path}{}", json_path_member(key)),
                    findings,
                );
            }
        }
        _ => {}
    }
}

/// Every signed-URL query parameter that `redact_url_secrets` would remove
/// and that holds a value other than `""` or `***`, in any string of a parsed
/// JSON value (or in one string).
pub fn find_live_signed_url_params(value: &Value) -> Vec<LiveSignedUrlParam> {
    let mut findings = Vec::new();
    visit_signed_url_params(value, "$", &mut findings);
    findings
}

/// One request header that should hold a placeholder and does not. The
/// recorded value is deliberately left out, so no report can copy a live key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnredactedRequestSecret {
    /// Index into the HAR's `log.entries`.
    pub entry_index: usize,
    /// Index into that entry's `request.headers`.
    pub header_index: usize,
    /// The header name as recorded.
    pub name: String,
    /// The only value a committed recording may hold.
    pub placeholder: &'static str,
}

/// The entries of a parsed HAR document, when it has the shape of one.
fn har_entries(har: &Value) -> Option<&Vec<Value>> {
    har.get("log")?.get("entries")?.as_array()
}

/// The finding for one header, when it is a redacted name with a live value.
fn unredacted_header(
    header: &Value,
    entry_index: usize,
    header_index: usize,
) -> Option<UnredactedRequestSecret> {
    let name = header.get("name")?.as_str()?;
    let placeholder = persisted_request_header_placeholder(name)?;
    let value = header.get("value").and_then(Value::as_str);
    let fal_key = lower(name) == "authorization" && value == Some("Key ***");
    if value == Some(placeholder) || fal_key {
        return None;
    }
    Some(UnredactedRequestSecret {
        entry_index,
        header_index,
        name: name.to_string(),
        placeholder,
    })
}

/// Every request header in one parsed HAR that is named in the placeholder
/// table, in any letter case, and does not hold exactly that placeholder.
pub fn find_unredacted_request_secrets(har: &Value) -> Vec<UnredactedRequestSecret> {
    let Some(entries) = har_entries(har) else {
        return Vec::new();
    };
    let mut findings = Vec::new();
    for (entry_index, entry) in entries.iter().enumerate() {
        let headers = entry
            .get("request")
            .and_then(|request| request.get("headers"))
            .and_then(Value::as_array);
        for (header_index, header) in headers.into_iter().flatten().enumerate() {
            findings.extend(unredacted_header(header, entry_index, header_index));
        }
    }
    findings
}

/// `url` without its query string, keeping any fragment. A `?` that first
/// appears inside the fragment starts no query.
fn without_query(url: &str) -> String {
    let query = url.find('?');
    let fragment = url.find('#');
    match (query, fragment) {
        (None, _) => url.to_string(),
        (Some(query), Some(fragment)) if fragment < query => url.to_string(),
        (Some(query), Some(fragment)) => format!("{}{}", &url[..query], &url[fragment..]),
        (Some(query), None) => url[..query].to_string(),
    }
}

/// A field of a fal checkpoint that can carry signed material.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CheckpointField {
    /// A `signature` other than the placeholder.
    Signature,
    /// A `url` that carries a query.
    Url,
}

impl CheckpointField {
    /// The field's name in the checkpoint object.
    pub fn as_str(self) -> &'static str {
        match self {
            CheckpointField::Signature => "signature",
            CheckpointField::Url => "url",
        }
    }
}

/// The fields of one checkpoint that still carry signed material: a string
/// `signature` other than the placeholder, and a string `url` with a query.
fn live_checkpoint_fields(checkpoint: &Map<String, Value>) -> Vec<CheckpointField> {
    let mut fields = Vec::new();
    let signature = checkpoint.get("signature").and_then(Value::as_str);
    if signature.is_some_and(|signature| signature != FAL_CHECKPOINT_SIGNATURE_PLACEHOLDER) {
        fields.push(CheckpointField::Signature);
    }
    let url = checkpoint.get("url").and_then(Value::as_str);
    if url.is_some_and(|url| without_query(url) != url) {
        fields.push(CheckpointField::Url);
    }
    fields
}

/// Redacts one checkpoint object in place; true when a value changed.
fn redact_checkpoint(checkpoint: &mut Map<String, Value>) -> bool {
    let live = live_checkpoint_fields(checkpoint);
    if live.contains(&CheckpointField::Signature) {
        checkpoint.insert(
            "signature".to_string(),
            Value::String(FAL_CHECKPOINT_SIGNATURE_PLACEHOLDER.to_string()),
        );
    }
    if live.contains(&CheckpointField::Url) {
        let clean = checkpoint
            .get("url")
            .and_then(Value::as_str)
            .map(without_query);
        if let Some(clean) = clean {
            checkpoint.insert("url".to_string(), Value::String(clean));
        }
    }
    !live.is_empty()
}

/// Redacts the checkpoint stored under one key, after the value below it.
fn redact_checkpoint_member(key: &str, item: &mut Value) -> bool {
    let nested = redact_fal_checkpoints_in_place(item);
    match item {
        Value::Object(checkpoint) if key == "checkpoint" => redact_checkpoint(checkpoint) | nested,
        _ => nested,
    }
}

/// [`redact_fal_checkpoints`] on the value itself; true when a value changed.
pub fn redact_fal_checkpoints_in_place(value: &mut Value) -> bool {
    match value {
        Value::Array(items) => items.iter_mut().fold(false, |changed, item| {
            redact_fal_checkpoints_in_place(item) | changed
        }),
        Value::Object(map) => map.iter_mut().fold(false, |changed, (key, item)| {
            redact_checkpoint_member(key, item) | changed
        }),
        _ => false,
    }
}

/// A parsed JSON response body with every fal checkpoint's signed material
/// redacted. A checkpoint is an object stored under a key named exactly
/// `checkpoint`, at any depth. Its `signature` becomes the placeholder and its
/// `url` loses its query; its other fields, and the order of every key, stay
/// as recorded. The flag is true only when a value changed.
pub fn redact_fal_checkpoints(value: &Value) -> (Value, bool) {
    let mut clean = value.clone();
    let redacted = redact_fal_checkpoints_in_place(&mut clean);
    (clean, redacted)
}

/// One fal checkpoint field in a recorded response body that still carries
/// signed material. The stored value is left out.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LiveFalCheckpoint {
    /// Index into the HAR's `log.entries`.
    pub entry_index: usize,
    /// Where the checkpoint sits in that entry's response body, as a JSONPath
    /// such as `$.checkpoint`.
    pub path: String,
    /// `signature` when it is not the placeholder, `url` when it carries a
    /// query.
    pub field: CheckpointField,
}

/// Collects the live fields of every checkpoint under one value.
fn visit_fal_checkpoints(
    value: &Value,
    path: &str,
    entry_index: usize,
    findings: &mut Vec<LiveFalCheckpoint>,
) {
    match value {
        Value::Array(items) => {
            for (index, item) in items.iter().enumerate() {
                visit_fal_checkpoints(item, &format!("{path}[{index}]"), entry_index, findings);
            }
        }
        Value::Object(map) => {
            for (key, item) in map {
                let item_path = format!("{path}{}", json_path_member(key));
                if let (true, Value::Object(checkpoint)) = (key == "checkpoint", item) {
                    findings.extend(live_checkpoint_fields(checkpoint).into_iter().map(|field| {
                        LiveFalCheckpoint {
                            entry_index,
                            path: item_path.clone(),
                            field,
                        }
                    }));
                }
                visit_fal_checkpoints(item, &item_path, entry_index, findings);
            }
        }
        _ => {}
    }
}

/// Every fal checkpoint field that `redact_fal_checkpoints` would still
/// change in one parsed HAR's response bodies. A body that does not parse as
/// JSON holds nothing this rule reads.
pub fn find_live_fal_checkpoints(har: &Value) -> Vec<LiveFalCheckpoint> {
    let Some(entries) = har_entries(har) else {
        return Vec::new();
    };
    let mut findings = Vec::new();
    for (entry_index, entry) in entries.iter().enumerate() {
        let text = entry
            .get("response")
            .and_then(|response| response.get("content"))
            .and_then(|content| content.get("text"))
            .and_then(Value::as_str);
        let Some(body) = text.and_then(|text| parse_json(text).ok()) else {
            continue;
        };
        visit_fal_checkpoints(&body, "$", entry_index, &mut findings);
    }
    findings
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_signed_parameter_leaves_the_url() {
        assert_eq!(
            redact_url_secrets("https://b.s3.amazonaws.com/k?X-Amz-Signature=abc&part=1"),
            "https://b.s3.amazonaws.com/k?part=1"
        );
        assert_eq!(
            redact_url_secrets("see https://b.s3.amazonaws.com/k?X-Amz-Signature=abc now"),
            "see https://b.s3.amazonaws.com/k now"
        );
        let untouched = "https://example.com/a?b=c d";
        assert_eq!(redact_url_secrets(untouched), untouched);
    }

    #[test]
    fn path_credentials_become_placeholders() {
        assert_eq!(
            redact_url_secrets("https://api.telegram.org/bot123:abc/sendMessage"),
            "https://api.telegram.org/bot***/sendMessage"
        );
        assert_eq!(
            redact_url_secrets("https://api.telegram.org/file/bot123:abc/photos/file_0.jpg"),
            "https://api.telegram.org/file/bot***/photos/file_0.jpg"
        );
        assert_eq!(
            redact_url_secrets("HTTP://API.TELEGRAM.ORG/FILE/BOT123:abc/photos/file_0.jpg"),
            "HTTP://API.TELEGRAM.ORG/FILE/BOT***/photos/file_0.jpg"
        );
        assert_eq!(
            redact_url_secrets("HTTPS://WWW.TheSportsDB.com/api/v1/json/3/search.php"),
            "HTTPS://WWW.TheSportsDB.com/api/v1/json/***/search.php"
        );
    }

    #[test]
    fn nested_and_escaped_urls_are_reached() {
        assert_eq!(
            redact_url_secrets(
                "https://a.example/x?u=https%3A%2F%2Fb.example%2Fk%3FSignature%3Dzz%26n%3D1"
            ),
            "https://a.example/x?u=https%3A%2F%2Fb.example%2Fk%3Fn%3D1"
        );
        assert_eq!(
            redact_url_secrets("https://b.example/k?n=1\\u0026Signature=zz\\u0026m=2"),
            "https://b.example/k?n=1\\u0026m=2"
        );
    }

    #[test]
    fn a_checkpoint_loses_its_signature_and_query() {
        let body = parse_json(r#"{"checkpoint":{"url":"https://v3.fal.media/a.safetensors?x=1#f","signature":"abc"},"signature":"kept"}"#).unwrap();
        let (clean, redacted) = redact_fal_checkpoints(&body);
        assert!(redacted);
        assert_eq!(
            crate::js::json::stringify(&clean),
            r#"{"checkpoint":{"url":"https://v3.fal.media/a.safetensors#f","signature":"***"},"signature":"kept"}"#
        );
        assert!(!redact_fal_checkpoints(&clean).1);
    }

    #[test]
    fn json_paths_quote_what_is_not_a_name() {
        assert_eq!(json_path_member("a_b$1"), ".a_b$1");
        assert_eq!(json_path_member("1a"), "[\"1a\"]");
        assert_eq!(json_path_member(""), "[\"\"]");
    }
}
