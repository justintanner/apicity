//! The caller's secrets, kept out of what a server says back.

use crate::request::Context;
use crate::response::HttpResponse;
use crate::spec::{HidesKey, ProviderSpec};

/// What stands in the place of a secret.
const HIDDEN: &str = "[REDACTED]";

/// `text.replaceAll(secret, "[REDACTED]")`
pub(crate) fn hide(text: &str, secret: &str) -> String {
    text.replace(secret, HIDDEN)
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
    if text.contains(key) {
        response.body = hide(&text, key).into_bytes();
    }
    response
}
