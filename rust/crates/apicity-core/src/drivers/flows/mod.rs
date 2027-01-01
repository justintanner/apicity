//! Calls that are more than one request, or whose one request no binding
//! describes: a generation asked after until it is done, a transcript read
//! off a web page, an upload that writes its own envelope, a question asked
//! twice.
//!
//! Each driver leans on the declared endpoints of its provider where it can:
//! [`request_like`] builds a request as one of them does, and [`read_like`]
//! reads an answer as one of them does.

mod fal_upload;
mod kie_chat;
mod openligadb;
mod x_oauth;
mod xai_video;
mod youtube;

use serde_json::Value;

use crate::call::{CallState, Driver};
use crate::error::{Error, Result};
use crate::redact::key_of;
use crate::request::{build_request, Input, PreparedRequest};
use crate::response::{interpret, HttpResponse, Output};
use crate::silence::{raw, worded, Raised, Silence};
use crate::spec::EndpointSpec;

/// The driver of an endpoint the spec marks with the transport `flow`.
pub fn driver(endpoint: &EndpointSpec) -> Option<&'static dyn Driver> {
    let key = (endpoint.provider.as_str(), endpoint.dot_path.as_str());
    Some(match key {
        ("fal", "storage.upload.completeMultipart") => &fal_upload::CompleteMultipart,
        ("kie", "chat.completions") => &kie_chat::Completions,
        ("openligadb", "createOpenLigaDBRequest") => &openligadb::AnyRequest,
        ("x", "createXOAuth.post.v2.oauth2.token") => &x_oauth::Token,
        ("xai", "v1.videos.generations.imageToVideo") => &xai_video::ImageToVideo,
        ("youtube", "transcripts") => &youtube::Transcript,
        ("youtube", "videoMetadata") => &youtube::Metadata,
        ("youtube", "videos.insert") => &youtube::VideoInsert,
        _ => return None,
    })
}

/// The declared endpoint of the same provider a flow leans on.
fn sibling<'a>(state: &CallState<'a>, method: &str, dot_path: &str) -> Result<&'a EndpointSpec> {
    state
        .provider
        .endpoints
        .iter()
        .find(|endpoint| endpoint.method == method && endpoint.dot_path == dot_path)
        .ok_or_else(|| Error::unsupported(format!("no endpoint {method} {dot_path} to lean on")))
}

/// The request `method dot_path` would send for `input`.
fn request_like(
    state: &CallState,
    method: &str,
    dot_path: &str,
    input: &Input,
) -> Result<PreparedRequest> {
    let endpoint = sibling(state, method, dot_path)?;
    let missing = || Error::unsupported(format!("{} has no request binding", endpoint.key()));
    let binding = endpoint.http.as_ref().ok_or_else(missing)?;
    build_request(binding, input, &state.context)
}

/// The JSON `method dot_path` would return for `response`, or its error.
fn read_like(
    state: &CallState,
    method: &str,
    dot_path: &str,
    response: HttpResponse,
) -> Result<Value> {
    let endpoint = sibling(state, method, dot_path)?;
    let nothing = Input::default();
    let key = key_of(&state.context);
    match interpret(state.provider, endpoint, &nothing, key, response)? {
        Output::Json(value) => Ok(value),
        Output::Text(text) => Ok(Value::String(text)),
        _ => Ok(Value::Null),
    }
}

/// The package's words for a request that `fetch` refuses to send.
fn refused_by_fetch(state: &CallState, url: &str, complaint: &str) -> Error {
    let raised = Raised::type_error(complaint);
    let place = state.endpoint.silence.first().copied().unwrap_or(0);
    match state.provider.silences.get(place) {
        Some(rule) => worded(rule, Silence::Lost, raised, url),
        None => raw(Silence::Lost, raised),
    }
}

/// `request[name]`, or the `TypeError` of reading it off no request.
fn field_of<'a>(state: &'a CallState, name: &str) -> Result<Option<&'a Value>> {
    match state.input.body.as_ref() {
        None => Err(Error::cannot_read(None, name)),
        Some(Value::Null) => Err(Error::cannot_read(Some(&Value::Null), name)),
        Some(body) => Ok(body.get(name)),
    }
}
