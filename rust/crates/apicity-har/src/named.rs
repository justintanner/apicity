//! The crate's functions by the names `@apicity/har` gives them, each taking
//! its arguments as one JSON object. The WebAssembly module and the tests
//! that replay the package's own answers call them this way.
//!
//! A function that changes its argument in place answers with the changed
//! value.

use serde::Deserialize;
use serde_json::{json, Value};

use crate::body::KeptBody;
use crate::capture::{capture_files, Captured};
use crate::exchange::{entry_of, fingerprint, Answered, Exchange, Sent};
use crate::har_scrub::{
    is_sensitive_request_header_name, is_sensitive_response_header_name,
    scrub_polymarket_auth_artifacts, scrub_sensitive_recording, scrub_sensitive_request_headers,
    scrub_sensitive_response, scrub_sensitive_response_headers,
};
use crate::har_secrets::{
    find_live_fal_checkpoints, find_unredacted_request_secrets,
    persisted_request_header_placeholder, redact_fal_checkpoints,
};
use crate::matching::{find_matching_row, matches, url_pattern, Closeness, EndpointPattern};
use crate::outcome::{exchange_succeeded, response_object};
use crate::persist::{
    input_string_placeholder, persist_safe_text_request_body, redact_persisted_har_secrets,
    redacted_request_id, summarize_json_request_body_media, summarize_multipart_form_data,
    MultipartField, MultipartValue, SentBody,
};
use crate::polly::{polly_entry_id, polly_recording_dir, PollyIdentityOptions};
use crate::provider_exchange::provider_exchange;
use crate::provider_hosts::is_provider_url;
use crate::scrub::{scrub_entry, scrub_har};
use crate::types::{HarNameValue, HarPostData, HarRequest};

/// What a function throws.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Thrown {
    /// The class of the JavaScript error.
    pub name: &'static str,
    pub message: String,
}

impl Thrown {
    pub fn type_error(message: impl Into<String>) -> Self {
        Self {
            name: "TypeError",
            message: message.into(),
        }
    }
}

/// An answer; `None` is JavaScript's `undefined`.
pub type Answer = Result<Option<Value>, Thrown>;

fn field<'a>(input: &'a Value, name: &str) -> &'a Value {
    input.get(name).unwrap_or(&Value::Null)
}

fn text<'a>(input: &'a Value, name: &str) -> &'a str {
    field(input, name).as_str().unwrap_or_default()
}

fn optional_text<'a>(input: &'a Value, name: &str) -> Option<&'a str> {
    field(input, name).as_str()
}

fn texts<'a>(input: &'a Value, name: &str) -> Vec<&'a str> {
    let items = field(input, name).as_array().map_or(&[][..], Vec::as_slice);
    items.iter().filter_map(Value::as_str).collect()
}

fn value(value: impl Into<Value>) -> Answer {
    Ok(Some(value.into()))
}

/// The argument `name`, changed in place.
fn changed(input: &Value, name: &str, change: fn(&mut Value)) -> Answer {
    let mut target = field(input, name).clone();
    change(&mut target);
    Ok(Some(target))
}

fn scrubbed(input: &Value, name: &str, scrub: fn(&mut Value) -> Result<(), String>) -> Answer {
    let mut target = field(input, name).clone();
    scrub(&mut target).map_err(Thrown::type_error)?;
    Ok(Some(target))
}

fn changed_list(input: &Value, change: fn(&mut Vec<Value>)) -> Answer {
    changed(input, "headers", |_| ()).map(|answer| {
        answer.map(|mut headers| {
            if let Value::Array(items) = &mut headers {
                change(items);
            }
            headers
        })
    })
}

fn row_of(row: &Value) -> EndpointPattern {
    EndpointPattern::new(
        text(row, "provider"),
        text(row, "method"),
        text(row, "fullUrl"),
    )
}

fn matching_row(input: &Value) -> Answer {
    let rows = field(input, "rows")
        .as_array()
        .map_or(&[][..], Vec::as_slice);
    let rows: Vec<(usize, EndpointPattern)> = rows.iter().map(row_of).enumerate().collect();
    let provider = optional_text(input, "provider").filter(|name| !name.is_empty());
    let found = find_matching_row(field(input, "entry"), &rows, provider);
    Ok(found.map(|(index, _)| json!(index)))
}

impl AsRef<EndpointPattern> for (usize, EndpointPattern) {
    fn as_ref(&self) -> &EndpointPattern {
        &self.1
    }
}

fn is_match(input: &Value, closeness: Closeness) -> Answer {
    value(matches(
        field(input, "entry"),
        &row_of(field(input, "row")),
        closeness,
    ))
}

fn identity_options(options: &Value) -> PollyIdentityOptions {
    let is_on = |name: &str| field(options, name) != &Value::Bool(false);
    let names = field(options, "excludeHeaders").as_array();
    let excluded = names.map(|_| texts(options, "excludeHeaders"));
    let defaults = PollyIdentityOptions::default();
    PollyIdentityOptions {
        exclude_headers: excluded.map_or(defaults.exclude_headers, |names| {
            names.into_iter().map(str::to_string).collect()
        }),
        headers: is_on("headers"),
        body: is_on("body"),
    }
}

fn named_value(header: &Value) -> HarNameValue {
    HarNameValue {
        name: text(header, "name").to_string(),
        value: text(header, "value").to_string(),
        ..HarNameValue::default()
    }
}

/// The parts of a request its identity is made of.
fn request_of(request: &Value) -> HarRequest {
    let headers = field(request, "headers")
        .as_array()
        .map_or(&[][..], Vec::as_slice);
    let post_data = HarPostData {
        text: optional_text(field(request, "postData"), "text").map(str::to_string),
        ..HarPostData::default()
    };
    HarRequest {
        method: text(request, "method").to_string(),
        url: text(request, "url").to_string(),
        headers: headers.iter().map(named_value).collect(),
        post_data: Some(post_data),
        ..HarRequest::default()
    }
}

fn entry_id(input: &Value) -> Answer {
    let request = request_of(field(field(input, "entry"), "request"));
    polly_entry_id(&request, &identity_options(field(input, "options")))
        .map(|id| Some(json!(id)))
        .map_err(|_| Thrown::type_error("Invalid URL"))
}

fn exchange_of_entry(input: &Value) -> Answer {
    let (provider, dot_path) = (
        optional_text(input, "provider"),
        optional_text(input, "dotPath"),
    );
    provider_exchange(field(input, "entry"), provider, dot_path)
        .map(Some)
        .map_err(|_| Thrown::type_error("the entry is no HAR entry"))
}

fn persisted_text(input: &Value) -> Answer {
    let mut recording = field(input, "recording").clone();
    let body = optional_text(input, "text").map_or(SentBody::Other, SentBody::Text);
    persist_safe_text_request_body(&mut recording, body);
    Ok(Some(recording))
}

/// A field of a form as the host describes it: `{name, text}`, or
/// `{name, filename?, type, size}` for a file.
fn form_field(described: &Value) -> MultipartField {
    let value = match optional_text(described, "text") {
        Some(text) => MultipartValue::Text(text.to_string()),
        None => MultipartValue::File {
            filename: optional_text(described, "filename").map(str::to_string),
            content_type: text(described, "type").to_string(),
            size: field(described, "size").as_u64().unwrap_or_default(),
        },
    };
    MultipartField {
        name: text(described, "name").to_string(),
        value,
    }
}

/// The form in `input.fields`.
pub fn form_of(input: &Value) -> Vec<MultipartField> {
    let fields = field(input, "fields")
        .as_array()
        .map_or(&[][..], Vec::as_slice);
    fields.iter().map(form_field).collect()
}

fn unredacted_secrets(input: &Value) -> Answer {
    let found = find_unredacted_request_secrets(field(input, "har"));
    let list = found.iter().map(|secret| {
        json!({
            "entryIndex": secret.entry_index,
            "headerIndex": secret.header_index,
            "name": secret.name,
            "placeholder": secret.placeholder,
        })
    });
    value(list.collect::<Vec<Value>>())
}

fn live_checkpoints(input: &Value) -> Answer {
    let found = find_live_fal_checkpoints(field(input, "har"));
    let list = found.iter().map(|live| {
        json!({"entryIndex": live.entry_index, "path": live.path, "field": live.field.as_str()})
    });
    value(list.collect::<Vec<Value>>())
}

/// `[[name, value], …]`.
fn headers_of(side: &Value) -> Vec<(String, String)> {
    let pairs = field(side, "headers")
        .as_array()
        .map_or(&[][..], Vec::as_slice);
    let part = |pair: &Value, at: usize| {
        pair.get(at)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    pairs
        .iter()
        .map(|pair| (part(pair, 0), part(pair, 1)))
        .collect()
}

fn body_of(side: &Value) -> Option<KeptBody> {
    side.get("body")
        .and_then(|body| KeptBody::deserialize(body).ok())
}

/// The entry of an exchange whose bodies the host read through a
/// `BodyKeeper`, and what a capture needs to know of it.
fn recorded(input: &Value) -> Answer {
    let request = field(input, "request");
    let sent = Sent {
        method: text(request, "method").to_string(),
        url: text(request, "url").to_string(),
        headers: headers_of(request),
        body: body_of(request),
    };
    let response = input.get("response").filter(|response| !response.is_null());
    let answered = response.map(|response| Answered {
        status: field(response, "status").as_u64().unwrap_or_default() as u16,
        status_text: text(response, "statusText").to_string(),
        headers: headers_of(response),
        body: body_of(response).unwrap_or_default(),
    });
    let exchange = Exchange {
        sent: &sent,
        answered: answered.as_ref(),
        is_streamed: field(input, "streamed") == &Value::Bool(true),
        role: optional_text(input, "role"),
        started_at: text(input, "startedAt"),
        duration: field(input, "durationMs").clone(),
    };
    let is_cut = |body: Option<&KeptBody>| body.is_some_and(|body| body.has_failed);
    let is_failed = is_cut(sent.body.as_ref()) || is_cut(answered.as_ref().map(|side| &side.body));
    let entry = entry_of(&exchange).map_err(Thrown::type_error)?;
    value(json!({
        "entry": entry,
        "fingerprint": fingerprint(&exchange),
        "bodyFailed": is_failed,
    }))
}

/// The files of a captured call: `{version, meta, exchanges: [{entry,
/// fingerprint?}]}`.
fn captured_files(input: &Value) -> Answer {
    let exchanges = field(input, "exchanges")
        .as_array()
        .map_or(&[][..], Vec::as_slice);
    let exchanges = exchanges.iter().map(|exchange| Captured {
        entry: field(exchange, "entry").clone(),
        fingerprint: optional_text(exchange, "fingerprint").map(str::to_string),
    });
    let meta = field(input, "meta").clone();
    let files = capture_files(text(input, "version"), meta, exchanges.collect())
        .map_err(Thrown::type_error)?;
    value(json!({"file": files.file, "text": files.text, "row": files.row}))
}

fn provider_url(input: &Value) -> Answer {
    is_provider_url(text(input, "url"), &texts(input, "providers"))
        .map(|is_theirs| Some(json!(is_theirs)))
        .ok_or_else(|| Thrown::type_error("Invalid URL"))
}

fn without_checkpoints(input: &Value) -> Answer {
    let (clean, is_redacted) = redact_fal_checkpoints(field(input, "value"));
    value(json!({"value": clean, "redacted": is_redacted}))
}

/// Call the function `name`.
pub fn call(name: &str, input: &Value) -> Answer {
    match name {
        "captureFiles" => captured_files(input),
        "compileTsvUrlPattern" => value(url_pattern(
            text(input, "fullUrl"),
            &texts(input, "spanning"),
        )),
        "entryToProviderExchange" => exchange_of_entry(input),
        "exchangeSucceeded" => value(exchange_succeeded(
            text(input, "provider"),
            field(input, "entry"),
        )),
        "exchangeToEntry" => recorded(input),
        "findLiveFalCheckpoints" => live_checkpoints(input),
        "findMatchingRow" => matching_row(input),
        "findUnredactedRequestSecrets" => unredacted_secrets(input),
        "inputStringPlaceholder" => Ok(input_string_placeholder(text(input, "value"))),
        "isProviderUrl" => provider_url(input),
        "isSensitiveRequestHeaderName" => {
            value(is_sensitive_request_header_name(text(input, "name")))
        }
        "isSensitiveResponseHeaderName" => {
            value(is_sensitive_response_header_name(text(input, "name")))
        }
        "matchHarEntryLenient" => is_match(input, Closeness::Lenient),
        "matchHarEntrySpanning" => is_match(input, Closeness::Spanning),
        "matchHarEntryStrict" => is_match(input, Closeness::Strict),
        "persistSafeTextRequestBody" => persisted_text(input),
        "persistedRequestHeaderPlaceholder" => {
            Ok(persisted_request_header_placeholder(text(input, "name")).map(Value::from))
        }
        "pollyEntryId" => entry_id(input),
        "pollyRecordingDir" => value(polly_recording_dir(text(input, "name"))),
        "redactFalCheckpoints" => without_checkpoints(input),
        "redactPersistedHarSecrets" => changed(input, "recording", redact_persisted_har_secrets),
        "redactedRequestId" => {
            Ok(redacted_request_id(field(input, "identifiers")).map(Value::from))
        }
        "responseObject" => value(response_object(field(input, "entry"))),
        "scrubEntry" => scrubbed(input, "entry", scrub_entry),
        "scrubHar" => scrubbed(input, "har", scrub_har),
        "scrubPolymarketAuthArtifacts" => {
            changed(input, "recording", scrub_polymarket_auth_artifacts)
        }
        "scrubSensitiveRecording" => changed(input, "recording", scrub_sensitive_recording),
        "scrubSensitiveRequestHeaders" => changed_list(input, scrub_sensitive_request_headers),
        "scrubSensitiveResponse" => changed(input, "recording", scrub_sensitive_response),
        "scrubSensitiveResponseHeaders" => changed_list(input, scrub_sensitive_response_headers),
        "summarizeJsonRequestBodyMedia" => {
            changed(input, "recording", summarize_json_request_body_media)
        }
        "summarizeMultipartFormData" => value(summarize_multipart_form_data(&form_of(input))),
        _ => Err(Thrown::type_error(format!("no function is called {name}"))),
    }
}
