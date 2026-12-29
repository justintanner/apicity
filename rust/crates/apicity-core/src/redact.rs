//! The caller's secrets, kept out of what a server says back.

use serde_json::{Map, Value};

use crate::encode::encode_uri_component;
use crate::error::Error;
use crate::guard_headers::trimmed;
use crate::request::Context;
use crate::response::HttpResponse;
use crate::spec::{HidesKey, ProviderSpec};

/// What stands in the place of a secret.
const HIDDEN: &str = "[REDACTED]";

/// `text.replaceAll(secret, "[REDACTED]")`
pub(crate) fn hide(text: &str, secret: &str) -> String {
    text.replace(secret, HIDDEN)
}

/// A key shorter than this is no secret, and its text may be anywhere:
/// TheSportsDB gives everybody `3`.
const SHORTEST_SECRET: usize = 4;

/// `key` as a URL has it, and as it is.
fn spelled(key: &str) -> [String; 3] {
    let encoded = encode_uri_component(key);
    // telegram.ts leaves the colon of its key alone.
    [encoded.replace("%3A", ":"), encoded, key.to_string()]
}

/// `text` without `key`, however it is spelled there. A key read from a file
/// ends with a line break, which is not sent with it.
pub(crate) fn hide_key(text: &str, key: &str) -> String {
    let sent = trimmed(key);
    let is_other = sent != key && sent.len() >= SHORTEST_SECRET;
    [Some(key), is_other.then_some(sent)]
        .into_iter()
        .flatten()
        .flat_map(spelled)
        .fold(text.to_string(), |text, spelled| hide(&text, &spelled))
}

/// A response can repeat a credential in the message or in a nested field
/// of the error body, which is also visible through `Debug`.
fn hide_in_value(value: &mut Value, secret: &str) {
    match value {
        Value::String(text) => *text = hide_key(text, secret),
        Value::Array(values) => values.iter_mut().for_each(|v| hide_in_value(v, secret)),
        Value::Object(fields) => hide_in_fields(fields, secret),
        _ => {}
    }
}

fn hide_in_fields(fields: &mut Map<String, Value>, secret: &str) {
    for (name, mut value) in std::mem::take(fields) {
        hide_in_value(&mut value, secret);
        fields.insert(hide_key(&name, secret), value);
    }
}

impl Error {
    /// Remove a per-request secret before handing an error to the caller.
    pub fn hide_secret(&mut self, secret: &str) {
        let secret = trimmed(secret);
        if secret.is_empty() {
            return;
        }
        self.message = hide_key(&self.message, secret);
        if let Some(hint) = &mut self.hint {
            *hint = hide_key(hint, secret);
        }
        if let Some((_, message)) = &mut self.raised {
            *message = hide_key(message, secret);
        }
        for value in self.body.iter_mut().chain(&mut self.code) {
            hide_in_value(value, secret);
        }
        hide_in_fields(&mut self.extra, secret);
    }
}

/// What a transport says of a request to `provider`, without `key`.
pub(crate) fn discreet(text: &str, key: &str, provider: &ProviderSpec) -> String {
    if trimmed(key).len() < SHORTEST_SECRET && provider.hides_key.is_none() {
        return text.replace(&format!("/{key}/"), &format!("/{HIDDEN}/"));
    }
    hide_key(text, key)
}

/// The caller's key, unless it is empty.
pub(crate) fn key_of(context: &Context) -> Option<&str> {
    context.credential.as_deref().filter(|key| !key.is_empty())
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
    let hidden = hide_key(&text, key);
    if hidden != text {
        response.body = hidden.into_bytes();
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_callback_secret_is_hidden_everywhere_an_error_can_quote_it() {
        let mut error = Error::usage("bad secret:123")
            .with_body(json!({"secret:123": [{"echo": "secret%3A123"}]}))
            .with_code(json!("secret:123"))
            .with_raised("Error", "raised secret:123")
            .with_extra("details", json!({"echo":"secret:123"}))
            .with_hint("replace secret:123");
        error.hide_secret(" secret:123\n");
        assert_eq!(error.message, "bad [REDACTED]");
        assert!(!format!("{error:?}").contains("secret"));
    }

    fn provider(hides: Option<&str>) -> ProviderSpec {
        serde_json::from_value(json!({
            "provider": "p", "package": "@apicity/p", "factory": "createP",
            "envVar": "P_KEY", "optionKey": "apiKey", "driver": "http",
            "hidesKey": hides, "endpoints": [], "errorProfiles": [],
        }))
        .expect("provider")
    }

    #[test]
    fn a_key_is_hidden_however_a_url_spells_it() {
        let hidden = "x/[REDACTED]/y";
        assert_eq!(hide_key("x/1:a b/y", "1:a b"), hidden);
        assert_eq!(hide_key("x/1:a%20b/y", "1:a b"), hidden);
        assert_eq!(hide_key("x/1%3Aa%20b/y", "1:a b"), hidden);
    }

    #[test]
    fn a_key_with_white_space_around_it_is_hidden_as_it_was_sent() {
        let said = "\"Bearer one\ntwo\" is an invalid header value";
        let hidden = "\"Bearer [REDACTED]\" is an invalid header value";
        for key in ["one\ntwo", "one\ntwo\n", " one\ntwo\r\n"] {
            assert_eq!(hide_key(said, key), hidden, "{key:?}");
        }
        // White space alone, or next to nothing, is in every text.
        for key in [" ", "\n", " e\n"] {
            assert_eq!(
                hide_key("one e", key),
                "one e".replace(key, HIDDEN),
                "{key:?}"
            );
        }
    }

    #[test]
    fn a_key_everybody_has_is_hidden_only_where_it_is_the_key() {
        let said = "no URL: host/json/3/table.php?l=4328";
        assert_eq!(
            discreet(said, "3", &provider(None)),
            "no URL: host/json/[REDACTED]/table.php?l=4328"
        );
        assert_eq!(
            discreet("a 3", "3", &provider(Some("every"))),
            "a [REDACTED]"
        );
        assert_eq!(discreet("a key1", "key1", &provider(None)), "a [REDACTED]");
    }
}
