//! KIE: a chat that a second model takes over when the first gives nothing.

use crate::call::{CallState, Driver, Step};
use crate::error::{Error, Result};
use crate::redact::key_of;
use crate::request::{build_request, PreparedRequest};
use crate::response::{interpret, HttpResponse};
use crate::spec::HttpBinding;

/// The model whose path the spec has, and the one that is asked next.
const FIRST: &str = "/gpt-5.5/";
const SECOND: &str = "/gpt-5-2/";

/// chat.ts `completions`: `withFallback` over the two paths.
pub(super) struct Completions;

/// The request the spec describes, sent to `model` instead.
fn request_to(state: &CallState, model: &str) -> Result<PreparedRequest> {
    let missing = || Error::unsupported("the chat has no request binding");
    let binding = state.endpoint.http.as_ref().ok_or_else(missing)?;
    let url = binding.url.replacen(FIRST, model, 1);
    let binding = HttpBinding {
        url,
        ..binding.clone()
    };
    build_request(&binding, &state.input, &state.context)
}

/// What the call does when the request that was out failed with `error`.
fn after(state: &CallState, error: Error) -> Result<Step> {
    if state.step > 0 {
        return Err(error);
    }
    request_to(state, SECOND).map(Step::Send)
}

impl Driver for Completions {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        request_to(state, FIRST).or_else(|_| request_to(state, SECOND))
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let key = key_of(&state.context);
        match interpret(state.provider, state.endpoint, &state.input, key, response) {
            Ok(output) => Ok(Step::Done(output)),
            Err(error) => after(state, error),
        }
    }

    fn unanswered(&self, state: &mut CallState, error: Error) -> Result<Step> {
        after(state, error)
    }
}
