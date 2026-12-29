//! The caller's secrets, kept out of what a server says back.

use crate::encode::encode_uri_component;
use crate::request::Context;
use crate::response::HttpResponse;
use crate::spec::{HidesKey, ProviderSpec};

/// What stands in the place of a secret.
const HIDDEN: &str = "[REDACTED]";

/// Extra credential option names for providers that accept more than one.
const EXTRA_SECRET_OPTIONS: [&str; 6] = [
    "oauthToken",
    "accessToken",
    "clobApiKey",
    "clobApiPassphrase",
    "accessKeyId",
    "sessionToken",
];

fn is_http_whitespace(ch: char) -> bool {
    matches!(ch, '\t' | '\n' | '\r' | ' ')
}

/// `text.replaceAll(secret, "[REDACTED]")`
pub(crate) fn hide(text: &str, secret: &str) -> String {
    text.replace(secret, HIDDEN)
}

/// `text.replaceAll(secret, "[REDACTED]")` for a secret and its URL-encoded /
/// outer-whitespace-trimmed spellings (what URLs and `fetch` errors may quote).
pub(crate) fn hide_secret(text: &str, secret: &str) -> String {
    if secret.is_empty() {
        return text.to_string();
    }
    let encoded = encode_uri_component(secret);
    let telegram_token = encoded.replace("%3A", ":");
    let trimmed = secret.trim_matches(is_http_whitespace);
    let mut out = text.to_string();
    for needle in [encoded.as_str(), telegram_token.as_str(), secret, trimmed] {
        if !needle.is_empty() && out.contains(needle) {
            out = out.replace(needle, HIDDEN);
        }
    }
    out
}

/// Replace every configured secret in `text`.
pub(crate) fn hide_secrets(text: &str, secrets: &[&str]) -> String {
    let mut out = text.to_string();
    for secret in secrets {
        out = hide_secret(&out, secret);
    }
    out
}

/// The caller's key, unless it is empty.
pub(crate) fn key_of(context: &Context) -> Option<&str> {
    context.credential.as_deref().filter(|key| !key.is_empty())
}

/// Every non-empty credential present in `context`.
pub(crate) fn secrets_of(context: &Context) -> Vec<&str> {
    let mut secrets = Vec::new();
    if let Some(key) = key_of(context) {
        secrets.push(key);
    }
    for name in EXTRA_SECRET_OPTIONS {
        if let Some(value) = context
            .options
            .get(name)
            .and_then(serde_json::Value::as_str)
            .filter(|value| !value.is_empty())
        {
            if !secrets.contains(&value) {
                secrets.push(value);
            }
        }
    }
    secrets
}

/// The key the provider's package takes out of an answer with this status.
pub(crate) fn hidden_key<'a>(
    provider: &ProviderSpec,
    context: &'a Context,
    status: u16,
) -> Option<&'a str> {
    let hides = match provider.hides_key? {
        HidesKey::Every => true,
        HidesKey::Failures => !(200..300).contains(&status),
    };
    key_of(context).filter(|_| hides)
}

/// `response` as the package reads it, without `key`.
pub(crate) fn redacted(mut response: HttpResponse, key: Option<&str>) -> HttpResponse {
    let Some(key) = key else {
        return response;
    };
    let text = String::from_utf8_lossy(&response.body);
    let cleaned = hide_secret(&text, key);
    if cleaned != text {
        response.body = cleaned.into_bytes();
    }
    response
}
