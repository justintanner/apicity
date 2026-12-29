//! X: a code or a refresh token traded for an access token. The client that
//! does it has an id and a secret and no token.

use base64::engine::general_purpose::STANDARD;
use base64::Engine;

use super::field_of;
use crate::call::{CallState, Driver, Step};
use crate::error::{Error, Result};
use crate::json::js_coerce;
use crate::redact::key_of;
use crate::request::{Body, PreparedRequest};
use crate::response::{interpret, HttpResponse};
use crate::web::SearchParams;

const API: &str = "https://api.x.com";
const FOR_A_CODE: [&str; 3] = ["code", "redirect_uri", "code_verifier"];
const FOR_ANOTHER: [&str; 1] = ["refresh_token"];

/// oauth.ts `createXOAuth(…).post.v2.oauth2.token`.
pub(super) struct Token;

/// The field `name` of the request the way a form has it.
fn field_text(state: &CallState, name: &str) -> Result<String> {
    Ok(field_of(state, name)?.map_or("undefined".to_string(), js_coerce))
}

/// `btoa(text)`: one byte for each character, and none beyond them.
fn btoa(text: &str) -> Result<String> {
    let bytes: Option<Vec<u8>> = text
        .chars()
        .map(|c| u8::try_from(u32::from(c)).ok())
        .collect();
    bytes
        .map(|bytes| STANDARD.encode(bytes))
        .ok_or_else(|| Error::js("InvalidCharacterError", "Invalid character"))
}

/// The header that says which client asks.
fn authorization(state: &CallState) -> Result<String> {
    let option = |name: &str| {
        state
            .context
            .options
            .get(name)
            .map_or("undefined".to_string(), js_coerce)
    };
    Ok(format!(
        "Basic {}",
        btoa(&format!(
            "{}:{}",
            option("clientId"),
            option("clientSecret")
        ))?
    ))
}

impl Driver for Token {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let grant = field_of(state, "grant_type")?;
        let is_for_a_code = grant.and_then(|grant| grant.as_str()) == Some("authorization_code");
        let names: &[&str] = if is_for_a_code {
            &FOR_A_CODE
        } else {
            &FOR_ANOTHER
        };
        let mut form = SearchParams::new();
        for name in ["grant_type"].iter().chain(names) {
            form.set(name, field_text(state, name)?);
        }
        let base = state.context.base_url.as_deref().unwrap_or(API);
        Ok(PreparedRequest {
            method: "POST".to_string(),
            url: format!("{base}/2/oauth2/token"),
            headers: vec![
                ("authorization".to_string(), authorization(state)?),
                (
                    "content-type".to_string(),
                    "application/x-www-form-urlencoded".to_string(),
                ),
            ],
            body: Body::Text(form.to_text()),
            ..PreparedRequest::default()
        })
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let key = key_of(&state.context);
        interpret(state.provider, state.endpoint, &state.input, key, response).map(Step::Done)
    }
}
