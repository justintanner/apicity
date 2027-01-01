//! The errors the provider raises, and the JavaScript errors it wraps.
//!
//! Three kinds reach a caller of the TypeScript provider, and each keeps its
//! shape here:
//!
//! - an `S3Error` read from an error answer (status, the body text, and the
//!   `Code`, `RequestId` and `HostId` of S3's XML error document);
//! - an `S3Error` the provider raises itself, with status 400 or 500 and a
//!   `null` body. Status 500 is its wrapper around anything thrown while a
//!   request was being signed and sent: `S3 request failed: <error>`;
//! - a bare `TypeError`, thrown while an endpoint function was still building
//!   its path, headers or XML body (see `js::type_error`).

use serde_json::Value;

use super::xml_read::text_of;
use crate::error::{Error, ErrorKind};

/// The class name of every provider error: `S3Error`, for b2 as well.
pub const ERROR_NAME: &str = "S3Error";

/// Why a request could not be signed and handed to `fetch`.
#[derive(Debug, Clone)]
pub enum Failure {
    /// What the JavaScript threw, as `String(error)` prints it. The provider
    /// catches it and raises an `S3Error` with status 500.
    Thrown(String),
    /// Something this driver was not given or cannot do, raised as it is.
    Local(Box<Error>),
}

impl Failure {
    /// A thrown `TypeError` with this message.
    pub fn type_error(message: impl AsRef<str>) -> Self {
        Failure::Thrown(format!("TypeError: {}", message.as_ref()))
    }

    /// A thrown `RangeError` with this message.
    pub fn range_error(message: impl AsRef<str>) -> Self {
        Failure::Thrown(format!("RangeError: {}", message.as_ref()))
    }

    /// An error of this driver's own.
    pub fn local(error: Error) -> Self {
        Failure::Local(Box::new(error))
    }

    /// The error the caller sees where nothing catches it: what the
    /// JavaScript threw, with the fields Node gives it. `url` is what a URL
    /// was made of.
    pub fn into_bare(self, url: &str) -> Error {
        let text = match self {
            Failure::Thrown(text) => text,
            Failure::Local(error) => return *error,
        };
        let (title, message) = text.split_once(": ").unwrap_or(("Error", &text));
        if message == "Invalid URL" {
            return Error::js(title, message)
                .with_code(Value::from("ERR_INVALID_URL"))
                .with_extra("input", Value::from(url));
        }
        // `String(error)` writes the code of Node's own errors in brackets.
        match title.split_once(" [") {
            Some((name, code)) => {
                Error::js(name, message).with_code(Value::from(code.trim_end_matches(']')))
            }
            None => Error::js(title, message),
        }
    }

    /// The error the caller sees: the catch block of `makeSignedRequest`.
    pub fn into_error(self) -> Error {
        match self {
            Failure::Thrown(text) => local_error(format!("S3 request failed: {text}"), 500),
            Failure::Local(error) => *error,
        }
    }
}

/// The kind an HTTP status maps to, as for every other provider error.
fn kind_for(status: u16) -> ErrorKind {
    match status {
        401 => ErrorKind::Auth,
        _ => ErrorKind::Api,
    }
}

/// `new S3Error(message, status)`: raised before any answer was read, so its
/// `body` is `null`.
pub fn local_error(message: impl Into<String>, status: u16) -> Error {
    Error::api(ERROR_NAME, message, status).with_body(Value::Null)
}

/// `formatErrorMessage(status, parsed)`: an empty code or message counts as
/// missing, as JavaScript's truthiness test has it.
fn format_message(status: u16, code: Option<&str>, message: Option<&str>) -> String {
    let message = message.filter(|text| !text.is_empty());
    let code = code.filter(|text| !text.is_empty());
    match (message, code) {
        (Some(message), Some(code)) => format!("S3 API error {status} {code}: {message}"),
        (Some(message), None) => format!("S3 API error {status}: {message}"),
        (None, _) => format!("S3 API error: {status}"),
    }
}

/// `readErrorFromBody(res, body)`: the `S3Error` for an error answer.
pub fn from_answer(status: u16, body: &str) -> Error {
    let code = text_of(body, "Code");
    let message = text_of(body, "Message");
    let request_id = text_of(body, "RequestId").or_else(|| text_of(body, "RequestID"));
    let host_id = text_of(body, "HostId");
    let mut error = Error::new(
        kind_for(status),
        format_message(status, code.as_deref(), message.as_deref()),
    );
    error.name = Some(ERROR_NAME.to_string());
    error.status = Some(status);
    error.body = Some(Value::String(body.to_string()));
    error.code = code.map(Value::String);
    if let Some(request_id) = request_id {
        error
            .extra
            .insert("requestId".to_string(), Value::String(request_id));
    }
    if let Some(host_id) = host_id {
        error
            .extra
            .insert("hostId".to_string(), Value::String(host_id));
    }
    error
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_xml_error_document_fills_every_field() {
        let body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<Error><Code>NoSuchKey</Code>\
            <Message>The specified key does not exist.</Message><Key>a&amp;b</Key>\
            <RequestId>4442587FB7D0A2F9</RequestId><HostId>host/id=</HostId></Error>";
        let error = from_answer(404, body);
        assert_eq!(error.name.as_deref(), Some("S3Error"));
        assert_eq!(
            error.message,
            "S3 API error 404 NoSuchKey: The specified key does not exist."
        );
        assert_eq!(error.status, Some(404));
        assert_eq!(error.code, Some(json!("NoSuchKey")));
        assert_eq!(error.body, Some(json!(body)));
        assert_eq!(
            error.extra.get("requestId"),
            Some(&json!("4442587FB7D0A2F9"))
        );
        assert_eq!(error.extra.get("hostId"), Some(&json!("host/id=")));
        assert_eq!(error.kind, ErrorKind::Api);
    }

    #[test]
    fn the_message_degrades_with_what_the_body_holds() {
        let only_message = from_answer(400, "<Error><Message>Bad &lt;thing&gt;</Message></Error>");
        assert_eq!(only_message.message, "S3 API error 400: Bad <thing>");
        assert_eq!(only_message.code, None);

        let only_code = from_answer(403, "<Error><Code>AccessDenied</Code></Error>");
        assert_eq!(only_code.message, "S3 API error: 403");
        assert_eq!(only_code.code, Some(json!("AccessDenied")));

        let empty_message = from_answer(
            409,
            "<Error><Code>Conflict</Code><Message></Message><RequestID>r1</RequestID></Error>",
        );
        assert_eq!(empty_message.message, "S3 API error: 409");
        assert_eq!(empty_message.extra.get("requestId"), Some(&json!("r1")));

        let not_xml = from_answer(503, "");
        assert_eq!(not_xml.message, "S3 API error: 503");
        assert_eq!(not_xml.body, Some(json!("")));
        assert!(not_xml.extra.is_empty());
    }

    #[test]
    fn a_rejected_credential_is_an_auth_error() {
        assert_eq!(from_answer(401, "").kind, ErrorKind::Auth);
        assert_eq!(from_answer(403, "").kind, ErrorKind::Api);
    }

    #[test]
    fn a_thrown_error_is_wrapped_as_the_provider_wraps_it() {
        let error = Failure::type_error("Invalid URL").into_error();
        assert_eq!(error.name.as_deref(), Some("S3Error"));
        assert_eq!(error.message, "S3 request failed: TypeError: Invalid URL");
        assert_eq!(error.status, Some(500));
        assert_eq!(error.body, Some(Value::Null));
        assert_eq!(error.code, None);

        let ranged = Failure::range_error("Invalid time value").into_error();
        assert_eq!(
            ranged.message,
            "S3 request failed: RangeError: Invalid time value"
        );

        let local = Failure::local(Error::usage("no clock")).into_error();
        assert_eq!(local.message, "no clock");
        assert_eq!(local.name, None);
    }
}
