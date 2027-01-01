//! Build the HTTP request a declarative binding describes.
//!
//! This is the generic half of the runtime: one function, no I/O. It mirrors
//! `rust/migrate/lib/build.mjs` rule for rule, and the golden vectors hold
//! both to what the TypeScript providers send.

use indexmap::IndexMap;
use serde_json::{Map, Value};

use crate::body::build_body;
use crate::error::Error;
use crate::headers::build_headers;
use crate::number::js_number;
use crate::query::build_query;
use crate::rewrite::{rewrite, trimmed};
use crate::spec::{EndpointSpec, HttpBinding, Presence, When};
use crate::url_path::build_url;

/// One call, as the CLI binds it: positional values by parameter name and
/// the request body.
#[derive(Debug, Clone, Default)]
pub struct Input {
    pub positional: IndexMap<String, String>,
    pub body: Option<Value>,
}

impl Input {
    pub fn new(positional: IndexMap<String, String>, body: Option<Value>) -> Self {
        Self { positional, body }
    }

    /// The body as the endpoint receives it from the CLI: an empty object is
    /// no request at all, and an SDK-gated row always gets an object.
    pub fn from_cli(
        endpoint: &EndpointSpec,
        positional: IndexMap<String, String>,
        body: Option<Value>,
    ) -> Self {
        if endpoint.has_declared_arguments() {
            let body = declared_body(endpoint, body);
            return Self { positional, body };
        }
        let dropped = match body {
            Some(Value::Object(ref map)) if map.is_empty() => None,
            other => other,
        };
        let body = if endpoint.gate == "sdk" {
            // `body ?? {}`
            let given = dropped.filter(|body| !body.is_null());
            Some(given.unwrap_or_else(|| Value::Object(Map::new())))
        } else {
            dropped
        };
        Self { positional, body }
    }
}

/// The request of an endpoint with declared arguments, as the CLI's
/// `normalizeRequest` leaves it: a value that is not an object stands for
/// the first argument, and each argument is under its name even when it was
/// given under its snake_case alias. The usage errors that function raises
/// are the CLI's to raise.
fn declared_body(endpoint: &EndpointSpec, body: Option<Value>) -> Option<Value> {
    let arguments = endpoint
        .call_shape
        .as_ref()
        .and_then(|shape| shape.arguments.as_deref())
        .unwrap_or(&[]);
    let mut out = match body? {
        Value::Object(map) => map,
        other => {
            let mut map = Map::new();
            if let Some(first) = arguments.first() {
                map.insert(first.param.clone(), other);
            }
            map
        }
    };
    for argument in arguments {
        let Some(alias) = &argument.alias else {
            continue;
        };
        if let Some(value) = out.shift_remove(alias) {
            out.insert(argument.param.clone(), value);
        }
    }
    Some(Value::Object(out))
}

/// What a client carries between calls: the credential and overrides.
#[derive(Debug, Clone, Default)]
pub struct Context {
    /// The provider's primary credential.
    pub credential: Option<String>,
    /// Replaces the provider's default base URL (`--base-url`).
    pub base_url: Option<String>,
    /// Every other factory option, by its JavaScript name.
    pub options: Map<String, Value>,
    /// The clock, in milliseconds since the epoch; signing drivers read it.
    pub now_ms: Option<i64>,
    /// Random bytes for the call, supplied by the caller so the core stays
    /// deterministic: a driver that needs a salt or a UUID reads them in
    /// order (see `drivers::Entropy`).
    pub entropy: Vec<u8>,
}

impl Context {
    pub fn with_credential(credential: impl Into<String>) -> Self {
        Self {
            credential: Some(credential.into()),
            ..Self::default()
        }
    }

    pub fn option_str(&self, name: &str) -> Option<&str> {
        self.options.get(name).and_then(Value::as_str)
    }
}

/// A file value inside a request: `{"$blob": {...}}`.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Blob {
    pub filename: Option<String>,
    pub content_type: Option<String>,
    /// The bytes, base64-encoded, when the caller inlined them.
    pub base64: Option<String>,
    /// A local file to read when the request is sent.
    pub path: Option<String>,
    /// The caller's own name for bytes it kept on its side of a boundary:
    /// the JavaScript bindings hold the `Blob` and pass only this number.
    pub handle: Option<u64>,
    pub sha256: Option<String>,
    pub size: Option<u64>,
}

impl Blob {
    /// Read a `{"$blob": {...}}` value.
    pub fn from_value(value: &Value) -> Option<Blob> {
        let inner = value.as_object()?.get("$blob")?.as_object()?;
        let text = |key: &str| inner.get(key).and_then(Value::as_str).map(str::to_string);
        Some(Blob {
            filename: text("filename"),
            content_type: text("type"),
            base64: text("base64"),
            path: text("path"),
            handle: inner.get("handle").and_then(Value::as_u64),
            sha256: text("sha256"),
            size: inner.get("size").and_then(Value::as_u64),
        })
    }
}

/// One multipart part.
#[derive(Debug, Clone, PartialEq)]
pub enum Part {
    Text { name: String, value: String },
    File { name: String, blob: Blob },
}

/// One stretch of a body made of several.
#[derive(Debug, Clone, PartialEq)]
pub enum Piece {
    Text(String),
    File(Blob),
}

/// A request body, before a transport serializes it.
#[derive(Debug, Clone, PartialEq, Default)]
pub enum Body {
    #[default]
    None,
    Text(String),
    Bytes(Blob),
    Multipart(Vec<Part>),
    /// Text and files one after the other, with nothing between them: a
    /// `multipart/related` upload writes its own boundaries.
    Joined(Vec<Piece>),
}

impl Body {
    pub fn is_none(&self) -> bool {
        matches!(self, Body::None)
    }
}

/// What a request still lacks that a function of the caller's signs.
#[derive(Debug, Clone, PartialEq)]
pub struct Unsigned {
    /// What the function is asked to sign, as the package puts it.
    pub asked: Value,
    /// The headers it makes, each with the field of its answer that goes
    /// into it.
    pub headers: Vec<(&'static str, &'static str)>,
}

/// A request ready for a transport: nothing here has touched the network.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct PreparedRequest {
    pub method: String,
    pub url: String,
    /// Lower-case names, sorted by name.
    pub headers: Vec<(String, String)>,
    pub body: Body,
    /// How long to wait before sending it: a call that asks again until the
    /// work is done.
    pub wait_ms: u64,
    /// True when a redirect is itself the answer and must not be followed.
    pub stops_at_redirect: bool,
    /// Set when the caller signs the request before it goes out.
    pub unsigned: Option<Unsigned>,
}

/// Walk `path` through nested objects.
pub fn get_path<'a>(root: Option<&'a Value>, path: &[String]) -> Option<&'a Value> {
    let mut current = root?;
    for key in path {
        current = match current {
            Value::Object(map) => map.get(key)?,
            Value::Array(items) => items.get(key.parse::<usize>().ok()?)?,
            _ => return None,
        };
    }
    Some(current)
}

/// JavaScript truthiness of a JSON value; an absent value is `undefined`.
pub(crate) fn is_truthy(value: Option<&Value>) -> bool {
    match value {
        None | Some(Value::Null) => false,
        Some(Value::Bool(flag)) => *flag,
        Some(Value::Number(number)) => number.as_f64().is_some_and(|n| n != 0.0 && !n.is_nan()),
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Array(_)) | Some(Value::Object(_)) => true,
    }
}

/// `value?.length > 0`: a text or a list with something in it, or an object
/// that says so of itself.
fn is_filled(value: Option<&Value>) -> bool {
    match value {
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Array(items)) => !items.is_empty(),
        Some(Value::Object(fields)) => js_number(fields.get("length")) > 0.0,
        _ => false,
    }
}

/// Whether a slot's condition holds; a slot without one always does.
pub(crate) fn holds(when: Option<&When>, body: Option<&Value>) -> bool {
    let Some(when) = when else {
        return true;
    };
    is_met(when, body) || (when.or.is_some() && holds(when.or.as_deref(), body))
}

/// Whether a condition holds by itself, without the one it has beside it.
fn is_met(when: &When, body: Option<&Value>) -> bool {
    let value = get_path(body, &when.path);
    if when.not.is_some() && value == when.not.as_ref() {
        return false;
    }
    match when.is {
        Some(Presence::Given) => return value.is_some(),
        Some(Presence::Absent) => return value.is_none(),
        Some(Presence::Filled) => return is_filled(value),
        None => {}
    }
    match (&when.equals, &when.prefix) {
        (Some(expected), _) => value == Some(expected),
        (None, Some(prefix)) => value
            .and_then(Value::as_str)
            .is_some_and(|text| text.starts_with(prefix.as_str())),
        (None, None) => is_truthy(value),
    }
}

/// The credential as the package writes it. JavaScript writes one that is
/// missing as `undefined`, unless the package has a text for that case.
pub(crate) fn credential_text<'a>(binding: &'a HttpBinding, context: &'a Context) -> &'a str {
    let stand_in = || binding.keyless.as_ref()?.text.as_deref();
    context
        .credential
        .as_deref()
        .or_else(stand_in)
        .unwrap_or("undefined")
}

/// `template` with the caller's credential in it.
pub(crate) fn fill_template(template: &str, binding: &HttpBinding, context: &Context) -> String {
    template.replace("{credential}", credential_text(binding, context))
}

/// The request object at `from` without the keys in `omit`.
pub(crate) fn without_keys(
    body: Option<&Value>,
    from: &[String],
    omit: &[String],
) -> Option<Value> {
    let source = get_path(body, from)?;
    let Value::Object(source) = source else {
        return Some(source.clone());
    };
    let mut out = Map::new();
    for (key, value) in crate::json::js_ordered(source) {
        if !omit.iter().any(|name| name == key) {
            out.insert(key.clone(), value.clone());
        }
    }
    Some(Value::Object(out))
}

/// What a slot was given, or its `default` when that is missing. A null is
/// missing too, unless the slot sends it.
pub(crate) fn or_default<'a>(
    given: Option<&'a Value>,
    default: Option<&'a Value>,
    sends_null: Option<bool>,
) -> Option<&'a Value> {
    let is_missing = given.is_none_or(|value| value.is_null() && sends_null != Some(true));
    match default {
        Some(default) if is_missing => Some(default),
        _ => given,
    }
}

/// Build the request `binding` describes for `input`.
pub fn build_request(
    binding: &HttpBinding,
    input: &Input,
    context: &Context,
) -> Result<PreparedRequest, Error> {
    let trimmed = trimmed(binding, input);
    let input = trimmed.as_ref();
    let rewritten = rewrite(binding, input.body.as_ref());
    let body = rewritten.as_deref();
    // The request fields the URL and the headers take do not go in the body.
    let mut consumed: Vec<String> = Vec::new();
    let mut url = build_url(binding, input, body, context, &mut consumed)?;
    if let Some(query) = build_query(binding, input, body, context, &mut consumed) {
        if binding.query_slash == Some(true) {
            url.push('/');
        }
        // What a path value or a base URL holds does not count.
        url.push(if binding.url.contains('?') { '&' } else { '?' });
        url.push_str(&query);
    }
    consumed.extend(
        binding
            .headers
            .iter()
            .filter_map(|slot| match slot.path.as_deref() {
                Some([name]) => Some(name.clone()),
                _ => None,
            }),
    );
    let built = build_body(binding.body.as_ref(), body, context, &consumed)?;
    let headers = build_headers(binding, body, context, &built);
    Ok(PreparedRequest {
        method: binding.method.clone(),
        url,
        headers,
        body: built.body,
        wait_ms: 0,
        stops_at_redirect: binding.redirect.as_deref() == Some("manual"),
        unsigned: None,
    })
}
