//! Read the answer to a request: the generic half, driven by the spec.

use serde_json::{Map, Value};

use crate::error::{Error, ErrorKind, Result};
use crate::faults::Faults;
use crate::json::js_trim;
use crate::readers;
use crate::request::{get_path, holds, is_truthy, Input};
use crate::spec::{EndpointSpec, ErrorProfile, ProviderSpec, ResponseSpec, StreamSpec};
use crate::sse::StreamDecoder;
use crate::v8_json;

/// An HTTP answer, complete.
#[derive(Debug, Clone, Default)]
pub struct HttpResponse {
    pub status: u16,
    /// The words after the status in the answer's first line, if any.
    pub status_text: String,
    /// Lower-case names.
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl HttpResponse {
    pub fn new(status: u16, headers: Vec<(String, String)>, body: Vec<u8>) -> Self {
        let headers = headers
            .into_iter()
            .map(|(name, value)| (name.to_ascii_lowercase(), value))
            .collect();
        Self {
            status,
            status_text: String::new(),
            headers,
            body,
        }
    }

    pub fn with_status_text(mut self, text: impl Into<String>) -> Self {
        self.status_text = text.into();
        self
    }

    pub fn header(&self, name: &str) -> Option<&str> {
        let name = name.to_ascii_lowercase();
        self.headers
            .iter()
            .find(|(key, _)| *key == name)
            .map(|(_, value)| value.as_str())
    }

    pub fn is_success(&self) -> bool {
        (200..300).contains(&self.status)
    }

    /// The body as text, the way `Response.text()` decodes it.
    pub fn text(&self) -> String {
        let bytes = self
            .body
            .strip_prefix(b"\xef\xbb\xbf")
            .unwrap_or(&self.body);
        String::from_utf8_lossy(bytes).into_owned()
    }
}

/// Bytes an endpoint returned, with the media type the server gave them.
#[derive(Debug, Clone, PartialEq)]
pub struct Payload {
    pub bytes: Vec<u8>,
    pub content_type: Option<String>,
    /// The HTTP status they came with. It is a 2xx, except from an endpoint
    /// that hands back the answer whatever it is.
    pub status: u16,
}

/// What a call produced.
#[derive(Debug, Clone, PartialEq)]
pub enum Output {
    /// Nothing: JavaScript's `undefined`.
    Empty,
    Json(Value),
    Text(String),
    Bytes(Payload),
    /// A stream read to its end, one item per event.
    Events(Vec<Value>),
}

fn wants_stream(spec: &ResponseSpec, input: &Input, response: &HttpResponse) -> bool {
    let Some(stream) = &spec.stream else {
        return false;
    };
    if let Some(path) = &stream.when {
        let asked = get_path(input.body.as_ref(), path);
        return match stream.truthy {
            Some(true) => is_truthy(asked),
            _ => asked == Some(&Value::Bool(true)),
        };
    }
    if stream.sniff == Some(true) {
        return response
            .header("content-type")
            .is_some_and(|kind| kind.contains("text/event-stream"));
    }
    true
}

/// The stream rule of an endpoint whose whole answer is an event stream.
fn default_stream() -> StreamSpec {
    StreamSpec {
        data: "json".to_string(),
        done: Some("[DONE]".to_string()),
        ..StreamSpec::default()
    }
}

/// How this answer streams, if it does: decided from the status and headers
/// alone, so a transport can choose before it reads the body.
fn stream_rule(spec: &ResponseSpec, input: &Input, head: &HttpResponse) -> Option<StreamSpec> {
    if !head.is_success() {
        return None;
    }
    if wants_stream(spec, input, head) {
        return spec.stream.clone();
    }
    if spec.ok == "sse" {
        return Some(spec.stream.clone().unwrap_or_else(default_stream));
    }
    None
}

/// A decoder for the body of this answer when the endpoint yields it item by
/// item; `None` when the answer must be read whole and given to
/// [`interpret`]. `head` needs only the status and headers.
pub(crate) fn stream_decoder(
    provider: &ProviderSpec,
    endpoint: &EndpointSpec,
    input: &Input,
    head: &HttpResponse,
) -> Option<StreamDecoder> {
    let spec = endpoint.response.as_ref()?;
    let rule = stream_rule(spec, input, head)?;
    let decoder = StreamDecoder::new(rule);
    Some(decoder.of_request(provider.code, input))
}

fn unwrap_value(value: Value, spec: &ResponseSpec) -> Value {
    let Some(path) = spec.unwrap.as_deref() else {
        return value;
    };
    // `"data" in envelope`: a field that holds `null` is there.
    if spec.unwrap_fallback == Some(true) && get_path(Some(&value), path).is_none() {
        return value;
    }
    let mut current = value;
    for key in path {
        current = match current {
            Value::Object(mut map) => map.remove(key).unwrap_or(Value::Null),
            _ => return Value::Null,
        };
    }
    current
}

/// Put `value` at `path`, in the object that is already there.
fn set_path(root: &mut Value, path: &[String], value: Value) {
    let Some((last, parents)) = path.split_last() else {
        return;
    };
    let mut holder = root;
    for key in parents {
        let Some(inner) = holder.get_mut(key) else {
            return;
        };
        holder = inner;
    }
    if let Value::Object(map) = holder {
        map.insert(last.clone(), value);
    }
}

/// The answer with each missing one of the fields `twins` lists filled in
/// from the first that is given.
fn with_twins(mut value: Value, twins: &[Vec<String>]) -> Value {
    let held = |value: &Value, path: &[String]| {
        get_path(Some(value), path)
            .filter(|held| !held.is_null())
            .cloned()
    };
    let first = twins.iter().find_map(|path| held(&value, path));
    let Some(shared) = first.filter(|value| is_truthy(Some(value))) else {
        return value;
    };
    for path in twins {
        if held(&value, path).is_none() {
            set_path(&mut value, path, shared.clone());
        }
    }
    value
}

/// Read a JSON answer: the result, or the failure it reports.
fn read_json(
    spec: &ResponseSpec,
    faults: Faults,
    response: &HttpResponse,
    text: String,
) -> Result<Output> {
    if let (true, Some(output)) = (text.is_empty(), empty_output(spec, response.status)) {
        return Ok(output);
    }
    let Ok(value) = v8_json::parse(&text) else {
        return match spec.invalid.as_deref() {
            Some("text") => Ok(Output::Text(text)),
            _ => Err(faults.invalid(response, &text)),
        };
    };
    if spec.object == Some(true) && !value.is_object() {
        return Err(faults.not_object(response, &text, &value));
    }
    if let Some(error) = faults.failure(spec.fails, response, &text, &value) {
        return Err(error);
    }
    // The twins are looked for with `response.data`.
    if let (Value::Null, Some([property, ..])) = (&value, spec.twins.first().map(Vec::as_slice)) {
        return Err(Error::cannot_read(Some(&value), property));
    }
    Ok(Output::Json(unwrap_value(
        with_twins(value, &spec.twins),
        spec,
    )))
}

/// Read the answer of an endpoint that returns nothing.
fn read_void(spec: &ResponseSpec, faults: Faults, response: &HttpResponse) -> Result<Output> {
    let text = response.text();
    if spec.parse == Some(true) && v8_json::parse(&text).is_err() {
        return Err(faults.invalid(response, &text));
    }
    Ok(Output::Empty)
}

/// The answer as it is.
pub(crate) fn payload_of(response: HttpResponse) -> Output {
    let content_type = response.header("content-type").map(str::to_string);
    Output::Bytes(Payload {
        bytes: response.body,
        content_type,
        status: response.status,
    })
}

/// The result of an answer without a body, where that is not an error.
fn empty_output(spec: &ResponseSpec, status: u16) -> Option<Output> {
    let no_content = spec.no_content.as_deref().filter(|_| status == 204);
    match no_content.or(spec.empty.as_deref()) {
        Some("undefined") => Some(Output::Empty),
        Some("null") => Some(Output::Json(Value::Null)),
        Some("object") => Some(Output::Json(Value::Object(Map::new()))),
        Some("array") => Some(Output::Json(Value::Array(Vec::new()))),
        Some("string") => Some(Output::Text(String::new())),
        _ => None,
    }
}

/// Read `response` as the spec says `endpoint` answers.
pub(crate) fn interpret(
    provider: &ProviderSpec,
    endpoint: &EndpointSpec,
    input: &Input,
    key: Option<&str>,
    response: HttpResponse,
) -> Result<Output> {
    let Some(spec) = &endpoint.response else {
        return Err(Error::unsupported(format!(
            "{} has no response rule",
            endpoint.key()
        )));
    };
    let default_profile = ErrorProfile {
        name: "Error".to_string(),
        ..ErrorProfile::default()
    };
    let profile = spec
        .errors
        .and_then(|index| provider.error_profiles.get(index));
    let faults = Faults {
        profile: profile.unwrap_or(&default_profile),
        code: provider.code,
        input,
    };
    if let Some(decoder) = stream_decoder(provider, endpoint, input, &response) {
        return decoder.read(&response.body).map(Output::Events);
    }
    if let Some(name) = &spec.reader {
        let missing = || Error::new(ErrorKind::Spec, format!("no answer reader called {name}"));
        let read = readers::lookup(name).ok_or_else(missing)?;
        return read(&readers::Answer {
            spec,
            faults,
            key,
            response,
        });
    }
    read_as_told(spec, faults, response)
}

/// The answer of an endpoint without a reader of its own.
pub(crate) fn read_as_told(
    spec: &ResponseSpec,
    faults: Faults,
    response: HttpResponse,
) -> Result<Output> {
    if !response.is_success() {
        return Err(faults.refused(&response));
    }
    let kind = spec
        .cases
        .iter()
        .find(|case| holds(Some(&case.when), faults.input.body.as_ref()))
        .map_or(spec.ok.as_str(), |case| case.ok.as_str());
    match kind {
        "void" => read_void(spec, faults, &response),
        "bytes" => Ok(payload_of(response)),
        "text" if spec.trim == Some(true) => {
            Ok(Output::Text(js_trim(&response.text()).to_string()))
        }
        "text" => Ok(Output::Text(response.text())),
        _ => read_json(spec, faults, &response, response.text()),
    }
}
