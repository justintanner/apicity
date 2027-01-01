//! Turn an answer into the error the TypeScript package raises for it.
//!
//! Which fields of an answer a package reads, and what it makes of them, is
//! code of its own: `rust/migrate/error-makers.mjs` carries it over, the spec
//! holds it, and it runs here. Only an answer that should have been JSON, or
//! an object, and is not is worded by the endpoint's error profile.

use apicity_script::{
    from_json, from_request, ordered_entries, strict_eq, to_json, Code, FunctionId, LibrarySource,
    ObjectMap, Res, Value as Script,
};
use serde_json::Value;

use crate::error::{Error, ErrorKind};
use crate::request::Input;
use crate::response::HttpResponse;
use crate::spec::{ErrorProfile, ErrorRecord};
use crate::v8_json;

// ---------------------------------------------------------------------------
// The package's own functions
// ---------------------------------------------------------------------------

/// An answer, or one event of a stream, as a package's functions get it.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Told<'a> {
    pub status: u16,
    pub status_text: &'a str,
    pub content_type: &'a str,
    pub text: &'a str,
    /// What `text` holds, when it is JSON.
    pub body: Option<&'a Value>,
}

impl<'a> Told<'a> {
    fn of(response: &'a HttpResponse, text: &'a str, body: Option<&'a Value>) -> Self {
        Self {
            status: response.status,
            status_text: &response.status_text,
            content_type: response.header("content-type").unwrap_or(""),
            text,
            body,
        }
    }
}

/// A function of the package that makes an error of an answer.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Maker {
    pub code: LibrarySource,
    pub call: FunctionId,
}

fn object<const N: usize>(properties: [(&str, Script); N]) -> Script {
    let named = properties.map(|(name, value)| (name.into(), value));
    Script::object(ObjectMap::from_iter(named))
}

/// The request, as the functions get it that quote it.
fn asked(input: &Input) -> Script {
    let positional = input.positional.iter();
    let named = positional.map(|(name, text)| (name.as_str().into(), Script::str(text)));
    let body = input.body.as_ref().map_or(Script::Undefined, from_request);
    object([
        ("positional", Script::object(named.collect())),
        ("body", body),
    ])
}

fn kind_of(status: Option<u16>) -> ErrorKind {
    match status {
        Some(401) => ErrorKind::Auth,
        _ => ErrorKind::Api,
    }
}

/// Give `error` the property `name`. A status that is no HTTP status is one
/// of the properties only some errors have.
fn set(error: &mut Error, name: &str, value: Value) {
    let text = |value: &Value| value.as_str().map(str::to_string);
    match name {
        "name" => error.name = text(&value),
        "message" => error.message = text(&value).unwrap_or_default(),
        "body" => error.body = Some(value),
        "code" => error.code = Some(value),
        "hint" => error.hint = text(&value),
        "status" => match value.as_u64().and_then(|status| u16::try_from(status).ok()) {
            Some(status) => error.status = Some(status),
            None => error.extra.extend([(name.to_string(), value)]),
        },
        _ => error.extra.extend([(name.to_string(), value)]),
    }
}

/// The error of code that failed with `message`.
pub(crate) fn failed(message: String) -> Error {
    match message.starts_with("unsupported") {
        true => Error::new(ErrorKind::Spec, message),
        false => Error::type_error(message),
    }
}

/// The error that `made`, an object with an error's properties, stands for.
/// `held` gives the JSON of a property's value.
fn error_with(made: &Script, held: impl Fn(&Script) -> Res<Option<Value>>) -> Res<Option<Error>> {
    let Script::Object(properties) = made else {
        return Ok(None);
    };
    let mut error = Error::new(ErrorKind::Api, "");
    for (name, value) in ordered_entries(&properties.borrow()) {
        if let Some(held) = held(&value)? {
            set(&mut error, &name, held);
        }
    }
    error.kind = kind_of(error.status);
    Ok(Some(error))
}

/// The error a function of the package throws.
pub(crate) fn thrown(made: &Script) -> Res<Error> {
    let nothing = || "unsupported: something thrown that is no error".to_string();
    error_with(made, to_json)?.ok_or_else(nothing)
}

impl Maker {
    /// What the package makes of `told`: an error, or nothing when it finds
    /// no fault with it. Its code may also fail, which is an error too.
    pub fn error_of(self, told: Told, input: &Input) -> Option<Error> {
        self.run(told, input)
            .unwrap_or_else(|message| Some(failed(message)))
    }

    fn run(self, told: Told, input: &Input) -> Res<Option<Error>> {
        let body = told.body.map_or(Script::Undefined, from_json);
        let answer = object([
            ("status", Script::Number(f64::from(told.status))),
            ("statusText", Script::str(told.status_text)),
            ("type", Script::str(told.content_type)),
            ("text", Script::str(told.text)),
            ("isJson", Script::Bool(told.body.is_some())),
            ("body", body.clone()),
            ("input", asked(input)),
        ]);
        let made = Code::of(self.code.library()?).call(self.call, &[answer])?;
        // The body itself, whose numbers may hold more than a double.
        error_with(&made, |value| match strict_eq(value, &body) {
            true => Ok(told.body.cloned()),
            false => to_json(value),
        })
    }
}

// ---------------------------------------------------------------------------
// The errors of one endpoint
// ---------------------------------------------------------------------------

/// How the answers to one request become errors.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Faults<'a> {
    pub profile: &'a ErrorProfile,
    /// The package's functions, when it has any.
    pub code: Option<LibrarySource>,
    pub input: &'a Input,
}

fn record(message: String, status: Option<u16>, body: &str) -> ErrorRecord {
    ErrorRecord {
        message,
        status,
        body: Some(body.to_string()),
        ..ErrorRecord::default()
    }
}

impl Faults<'_> {
    /// The function at `call`, if the endpoint has one there.
    pub fn maker(&self, call: Option<FunctionId>) -> Option<Maker> {
        Some(Maker {
            code: self.code?,
            call: call?,
        })
    }

    /// The error a non-2xx answer becomes.
    pub fn refused(&self, response: &HttpResponse) -> Error {
        let text = response.text();
        let body = v8_json::parse(&text).ok();
        let told = Told::of(response, &text, body.as_ref());
        let made = self
            .maker(self.profile.failure)
            .and_then(|maker| maker.error_of(told, self.input));
        made.unwrap_or_else(|| {
            let name = &self.profile.name;
            let message = format!("{name} API error: {}", response.status);
            Error::api(name, message, response.status)
                .with_body(body.unwrap_or(Value::String(text)))
        })
    }

    /// The error a 2xx answer in JSON becomes, when the function at `call`
    /// says that the call failed.
    pub fn failure(
        &self,
        call: Option<FunctionId>,
        response: &HttpResponse,
        text: &str,
        body: &Value,
    ) -> Option<Error> {
        self.maker(call)?
            .error_of(Told::of(response, text, Some(body)), self.input)
    }

    /// The error a 2xx answer that should have been JSON becomes.
    pub fn invalid(&self, response: &HttpResponse, text: &str) -> Error {
        let ErrorProfile {
            name,
            invalid,
            invalid_empty,
            ..
        } = self.profile;
        let own = invalid_empty
            .as_ref()
            .filter(|_| text.is_empty())
            .or(invalid.as_ref());
        let message = format!("{name} request failed: SyntaxError: {{parse}}");
        let usual = record(message, Some(500), "null");
        self.worded(own.unwrap_or(&usual), response, text, None)
    }

    /// The error a 2xx answer in JSON that is no object becomes.
    pub fn not_object(&self, response: &HttpResponse, text: &str, value: &Value) -> Error {
        let message = format!("{} API returned invalid JSON", self.profile.name);
        let usual = record(message, None, "json");
        let own = self.profile.not_object.as_ref();
        self.worded(own.unwrap_or(&usual), response, text, Some(value))
    }

    fn worded(
        &self,
        record: &ErrorRecord,
        response: &HttpResponse,
        text: &str,
        body: Option<&Value>,
    ) -> Error {
        let status = record.status.unwrap_or(response.status);
        let parse = match body {
            None => v8_json::parse_error(text).unwrap_or_default(),
            Some(_) => String::new(),
        };
        // The answer goes in last: it may itself hold a `{placeholder}`.
        let message = record
            .message
            .replace("{status}", &response.status.to_string())
            .replace("{parse}", &parse)
            .replace("{text}", text);
        let mut error = Error::new(kind_of(Some(status)), message);
        error.extra = record.set.clone().unwrap_or_default();
        error.name = Some(record.name.as_ref().unwrap_or(&self.profile.name).clone());
        error.status = (record.bare != Some(true)).then_some(status);
        error.body = match record.body.as_deref() {
            Some("json") => body.cloned(),
            Some("text") => Some(Value::String(text.to_string())),
            Some("null") => Some(Value::Null),
            _ => None,
        };
        error
    }
}
