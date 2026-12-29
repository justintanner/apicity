//! The one error type the runtime raises.

use serde_json::Value;
use std::fmt;

/// What went wrong, coarsely: the CLI maps these onto its exit codes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorKind {
    /// The caller's input cannot be bound to the endpoint.
    Usage,
    /// The spec itself is inconsistent.
    Spec,
    /// The endpoint needs a transport or driver this build does not have.
    Unsupported,
    /// A credential is missing.
    Auth,
    /// The provider answered with an error.
    Api,
    /// The request never completed.
    Network,
    /// The request ran out of time.
    Timeout,
    /// The pay gate refused the call.
    PayGate,
}

/// An error from building a request, sending it, or reading its answer.
#[derive(Debug, Clone)]
pub struct Error {
    pub kind: ErrorKind,
    /// The JavaScript error class name this corresponds to, e.g. `BachError`.
    pub name: Option<String>,
    pub message: String,
    /// The HTTP status, when the provider answered.
    pub status: Option<u16>,
    /// The provider's own error code, when its body carried one.
    pub code: Option<Value>,
    /// The parsed error body, or its text.
    pub body: Option<Value>,
    /// One line telling the caller what to do next.
    pub hint: Option<String>,
    /// Other properties the JavaScript error carries, by their own names
    /// (`type`, `request_id`, `statusCode`).
    pub extra: serde_json::Map<String, Value>,
    /// The provider has taken the job: to call again would start, and pay
    /// for, another one.
    pub no_retry: bool,
    /// The class and message of the error that is the JavaScript error's
    /// `body`, of which `body` here holds the JSON.
    pub raised: Option<(String, String)>,
}

impl Error {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            name: None,
            message: message.into(),
            status: None,
            code: None,
            body: None,
            hint: None,
            extra: serde_json::Map::new(),
            no_retry: false,
            raised: None,
        }
    }

    pub fn usage(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Usage, message)
    }

    pub fn unsupported(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Unsupported, message)
    }

    /// An error of JavaScript's own (`TypeError`, `RangeError`) that the
    /// package lets through. Its kind is `Api` like any error a package
    /// raises: the command line files one without a status under `api`.
    pub fn js(name: &str, message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Api, message).with_name(name)
    }

    pub fn type_error(message: impl Into<String>) -> Self {
        Self::js("TypeError", message)
    }

    /// V8's words for reading `property` off `undefined` or `null`.
    pub fn cannot_read(holder: Option<&Value>, property: &str) -> Self {
        let holder = holder.map_or("undefined", |_| "null");
        Self::type_error(format!(
            "Cannot read properties of {holder} (reading '{property}')"
        ))
    }

    pub fn api(name: &str, message: impl Into<String>, status: u16) -> Self {
        let mut error = Self::new(ErrorKind::Api, message);
        error.name = Some(name.to_string());
        error.status = Some(status);
        error
    }

    pub fn with_status(mut self, status: u16) -> Self {
        self.status = Some(status);
        self
    }

    pub fn with_name(mut self, name: impl Into<String>) -> Self {
        self.name = Some(name.into());
        self
    }

    pub fn with_code(mut self, code: Value) -> Self {
        self.code = Some(code);
        self
    }

    pub fn with_body(mut self, body: Value) -> Self {
        self.body = Some(body);
        self
    }

    pub fn with_raised(mut self, name: &str, message: &str) -> Self {
        self.raised = Some((name.to_string(), message.to_string()));
        self
    }

    pub fn with_hint(mut self, hint: impl Into<String>) -> Self {
        self.hint = Some(hint.into());
        self
    }

    /// Set a property only some error classes have.
    pub fn with_extra(mut self, name: &str, value: Value) -> Self {
        self.extra.insert(name.to_string(), value);
        self
    }

    /// Say that nobody is to call again.
    pub fn without_retry(mut self) -> Self {
        self.no_retry = true;
        self
    }

    /// The status the failure tells: that of the answer, or a number the
    /// provider gives in its place.
    fn told_status(&self) -> Option<f64> {
        let told = [
            self.status.map(f64::from),
            self.extra.get("status").and_then(Value::as_f64),
            self.extra.get("statusCode").and_then(Value::as_f64),
            self.code.as_ref().and_then(Value::as_f64),
        ];
        told.into_iter().flatten().find(|status| *status != 0.0)
    }

    /// `isTransientError(error)`: whether another try may end otherwise. The
    /// provider was too slow, too busy or broken, or there was no answer.
    pub fn may_pass(&self) -> bool {
        let passes = |status| [408.0, 418.0, 429.0].contains(&status) || status >= 500.0;
        !self.no_retry && self.told_status().is_none_or(passes)
    }
}

impl fmt::Display for Error {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl std::error::Error for Error {}

pub type Result<T> = std::result::Result<T, Error>;
