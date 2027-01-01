//! Call one endpoint: merge the request, make the call and turn its result
//! into what the TypeScript function returns.
//!
//! Port of `invoke.ts`, with the provider packages' part of the work done by
//! `apicity-core`, which builds each request and reads each answer, and
//! `apicity-transport`, which carries them over HTTP.

use std::cell::RefCell;

use apicity_core::spec::HandsOver;
use apicity_core::{drivers, Context, EndpointSpec, ErrorKind, Input, Output, ProviderSpec};
use apicity_transport::{Exchange, Hooks};
use indexmap::IndexMap;
use serde_json::{Map, Number, Value};

use crate::client;
use crate::envelope::Writer;
use crate::errors::{status_error, CliError, CliErrorCode, CliResult, NETWORK_HINT};
use crate::har::capture::CallCapture;
use crate::not_ported::endpoint_not_carried;
use crate::verbose::{CallOutcome, VerboseLog};

/// Merge the request-field flags over the parsed body, so `--bucket x` and
/// `--data '{"bucket":"x"}'` produce the same request object.
pub fn merge_request_fields(
    body: Option<Value>,
    fields: &IndexMap<String, String>,
) -> CliResult<Option<Value>> {
    if fields.is_empty() {
        return Ok(body);
    }
    let mut merged = match body {
        None => Map::new(),
        Some(Value::Object(map)) => map,
        Some(_) => {
            return Err(
                CliError::usage("request-field flags need a JSON object body")
                    .with_hint("pass the fields inside --data, or drop the object body"),
            );
        }
    };
    for (property, value) in fields {
        merged.insert(property.clone(), Value::String(value.clone()));
    }
    Ok(Some(Value::Object(merged)))
}

/// The input one call hands to the runtime.
///
/// An endpoint whose optional path argument shares its place with the
/// request object (`completions(reqOrId)`) reads a bare string there as the
/// path argument, whatever the caller meant it to be.
pub fn runtime_input(
    endpoint: &EndpointSpec,
    positional: &IndexMap<String, String>,
    body: Option<Value>,
) -> Input {
    let shared = endpoint
        .call_shape
        .iter()
        .flat_map(|shape| &shape.positional)
        .find(|entry| entry.optional && !positional.contains_key(&entry.param));
    let (Some(shared), Some(Value::String(text))) = (shared, &body) else {
        return Input::from_cli(endpoint, positional.clone(), body);
    };
    let mut bound = positional.clone();
    bound.insert(shared.param.clone(), text.clone());
    Input::from_cli(endpoint, bound, None)
}

/// What an endpoint returned, as the TypeScript endpoint function would
/// have: nothing, a JSON-shaped value, or bytes.
#[derive(Debug, Clone, PartialEq)]
pub enum CallResult {
    Undefined,
    Value(Value),
    Binary(Vec<u8>),
}

/// True when this build can call the endpoint: a driver does, or the spec
/// says both how to ask and how to read the answer. With only the first, a
/// request would go out, and be billed, for a result nobody can return.
pub fn is_carried(endpoint: &EndpointSpec) -> bool {
    let is_described = endpoint.http.is_some() && endpoint.response.is_some();
    is_described || drivers::lookup(endpoint).is_some()
}

/// Whether an error is `fetch`'s own word that the request did not get
/// through, by the class and the message it raises. `terminated` is a
/// connection that broke in the body.
fn is_network_error(error: &apicity_core::Error) -> bool {
    match error.name.as_deref() {
        Some("AbortError" | "TimeoutError") => true,
        Some("TypeError") => {
            error.message == "terminated" || error.message.to_lowercase().contains("fetch failed")
        }
        _ => false,
    }
}

/// The status an error carries. The core keeps one that is no HTTP status
/// with the properties only some errors have.
fn status_of(error: &apicity_core::Error) -> Option<Number> {
    let own = || error.extra.get("status")?.as_number().cloned();
    error.status.map(Number::from).or_else(own)
}

/// The envelope fields of an error the runtime raised: a provider error
/// with a status is classified by it, a failure of the network that the
/// package let through is `network`, anything else is `api`.
fn classify_runtime_error(endpoint: &EndpointSpec, error: &apicity_core::Error) -> CliError {
    if error.kind == ErrorKind::Unsupported {
        return endpoint_not_carried(endpoint);
    }
    let hint = error
        .hint
        .as_deref()
        .or_else(|| error.extra.get("hint").and_then(Value::as_str));
    match status_of(error) {
        Some(status) => status_error(error.message.clone(), status, hint),
        None if is_network_error(error) => {
            CliError::new(CliErrorCode::Network, error.message.clone()).with_hint(NETWORK_HINT)
        }
        None => CliError::new(CliErrorCode::Api, error.message.clone()),
    }
}

/// The markers of the core for what a package returns as an object of the
/// platform's: bytes, headers, a stream.
const MARKERS: [&str; 3] = ["$bytes", "$headers", "$stream"];

/// A field of a result as `JSON.stringify` writes it. An object of the
/// platform's has no properties of its own to list, so it is `{}`.
fn as_listed(value: Value) -> Value {
    let is_marker = |map: &Map<String, Value>| {
        map.len() == 1 && MARKERS.iter().any(|marker| map.contains_key(*marker))
    };
    match value {
        Value::Object(map) if is_marker(&map) => Value::Object(Map::new()),
        other => other,
    }
}

/// The result of an endpoint that hands something of the answer over in one
/// of its fields.
fn without_markers(value: Value) -> Value {
    let Value::Object(map) = value else {
        return value;
    };
    Value::Object(
        map.into_iter()
            .map(|(key, field)| (key, as_listed(field)))
            .collect(),
    )
}

/// The result the TypeScript endpoint function returns for this output.
fn result_of(endpoint: &EndpointSpec, output: Output) -> CallResult {
    match output {
        Output::Empty => CallResult::Undefined,
        Output::Json(value) if endpoint.hands_over.is_some() => {
            CallResult::Value(without_markers(value))
        }
        Output::Json(value) => CallResult::Value(value),
        Output::Text(text) => CallResult::Value(Value::String(text)),
        Output::Events(items) => CallResult::Value(Value::Array(items)),
        // The `fetch` Response itself, whatever its status: it lists as an
        // empty object too.
        Output::Bytes(_) if endpoint.hands_over == Some(HandsOver::Response) => {
            CallResult::Value(Value::Object(Map::new()))
        }
        Output::Bytes(payload) => CallResult::Binary(payload.bytes),
    }
}

/// Everything one call needs.
pub struct Invocation<'a> {
    pub provider: &'a ProviderSpec,
    pub endpoint: &'a EndpointSpec,
    pub input: Input,
    pub context: Context,
    /// Set by `--verbose`: log every HTTP call.
    pub verbose: Option<VerboseLog>,
    /// Set by `--capture-har`: record every HTTP call.
    pub capture: Option<&'a CallCapture>,
}

/// How a request ended, as far as its head tells.
fn outcome_of(exchange: &Exchange) -> CallOutcome {
    match &exchange.answer {
        Ok(answer) => CallOutcome::Status(answer.status),
        Err(failure) => CallOutcome::of_failure(failure),
    }
}

/// Call the endpoint and answer what it returned. Each request is logged
/// under `--verbose` once its head is in, and recorded under `--capture-har`
/// once it is over.
pub fn call_endpoint(invocation: Invocation, writer: &mut Writer) -> CliResult<CallResult> {
    let Invocation {
        provider,
        endpoint,
        input,
        context,
        verbose,
        capture,
    } = invocation;
    // Where the request that is out is recorded to have gone, if it is.
    let recorded_url: RefCell<Option<String>> = RefCell::default();
    let mut on_head = |exchange: &Exchange| {
        let request = exchange.request;
        let url = capture.and_then(|capture| capture.admit(request, writer));
        if let Some(log) = verbose {
            let shown_url = url.as_deref().unwrap_or(&request.url);
            let elapsed_ms = exchange.elapsed.as_millis();
            writer.err(&log.line(&request.method, shown_url, outcome_of(exchange), elapsed_ms));
        }
        recorded_url.replace(url);
    };
    let mut on_exchange = |exchange: &Exchange| {
        if let (Some(capture), Some(url)) = (capture, recorded_url.take()) {
            capture.record(exchange, &url);
        }
    };
    let mut hooks = Hooks {
        on_head: Some(&mut on_head),
        on_exchange: Some(&mut on_exchange),
        whole_bodies: capture.is_some(),
        // A stream lists as `{}`, whatever comes out of it.
        head_is_enough: endpoint.hands_over == Some(HandsOver::Stream),
        ..Hooks::default()
    };
    client::transport()
        .run_with(provider, endpoint, input, context, &mut hooks)
        .map(|output| result_of(endpoint, output))
        .map_err(|error| classify_runtime_error(endpoint, &error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn fields(pairs: &[(&str, &str)]) -> IndexMap<String, String> {
        pairs
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect()
    }

    fn listed(provider: &str, method: &str, dot_path: &str, output: Output) -> CallResult {
        let (_, endpoint) = apicity_spec::endpoint(provider, method, dot_path).expect("endpoint");
        result_of(endpoint, output)
    }

    #[test]
    fn an_object_of_the_platform_lists_as_an_empty_one() {
        let bytes = json!({"$bytes": {"base64": "aGk="}});
        let download = json!({
            "metadata": {"name": "a.txt"},
            "content": bytes,
            "contentType": "text/plain",
            "headers": {"$headers": [["content-type", "text/plain"]]},
        });
        assert_eq!(
            listed("dropbox", "POST", "files.download", Output::Json(download)),
            CallResult::Value(json!({
                "metadata": {"name": "a.txt"},
                "content": {},
                "contentType": "text/plain",
                "headers": {},
            }))
        );
        let streamed = json!({"contentLength": 2, "body": {"$stream": {"base64": "aGk="}}});
        assert_eq!(
            listed("s3", "GET", "objects.getStream", Output::Json(streamed)),
            CallResult::Value(json!({"contentLength": 2, "body": {}}))
        );
        // The same words from a provider are its own.
        let own = json!({"$bytes": 1});
        assert_eq!(
            listed("openai", "GET", "v1.models", Output::Json(own.clone())),
            CallResult::Value(own)
        );
    }

    #[test]
    fn flags_override_the_body_and_keep_its_order() {
        let merged = merge_request_fields(
            Some(json!({"a": 1, "bucket": "old", "z": 2})),
            &fields(&[("bucket", "new"), ("key", "k")]),
        )
        .unwrap();
        assert_eq!(
            serde_json::to_string(&merged).unwrap(),
            r#"{"a":1,"bucket":"new","z":2,"key":"k"}"#
        );
    }

    #[test]
    fn no_flags_leave_the_body_alone() {
        assert_eq!(merge_request_fields(None, &fields(&[])).unwrap(), None);
        assert_eq!(
            merge_request_fields(Some(json!("text")), &fields(&[])).unwrap(),
            Some(json!("text"))
        );
    }

    #[test]
    fn flags_need_an_object_body() {
        let error = merge_request_fields(Some(json!([1])), &fields(&[("a", "b")])).unwrap_err();
        assert_eq!(error.message, "request-field flags need a JSON object body");
        assert_eq!(
            merge_request_fields(None, &fields(&[("a", "b")])).unwrap(),
            Some(json!({"a": "b"}))
        );
    }
}
