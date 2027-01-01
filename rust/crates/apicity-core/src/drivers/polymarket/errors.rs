//! The errors the TypeScript provider raises, under their JavaScript names.
//!
//! A caller of the TypeScript provider can tell a `PolymarketError` (the API
//! answered, or a credential is missing) from the JavaScript errors the
//! provider lets escape: a `TypeError` for a request it cannot read, a
//! `ZodError` for a bad builder code, viem's own for a bad address or
//! integer. The golden vectors compare name, message, status, code and body,
//! so every error this driver raises is built here.

use serde_json::Value;

use crate::error::{Error, ErrorKind};

/// The version line viem ends its error messages with.
const VIEM_VERSION: &str = "viem@2.58.10";

/// A JavaScript error the provider did not wrap: no status, no body.
pub fn js_error(name: &str, message: impl Into<String>) -> Error {
    Error::js(name, message)
}

pub fn type_error(message: impl Into<String>) -> Error {
    js_error("TypeError", message)
}

/// `new Error(message)`.
pub fn plain_error(message: impl Into<String>) -> Error {
    js_error("Error", message)
}

pub fn range_error(message: impl Into<String>) -> Error {
    js_error("RangeError", message)
}

pub fn syntax_error(message: impl Into<String>) -> Error {
    js_error("SyntaxError", message)
}

/// V8's message for `holder.property` when `holder` is `undefined` or
/// `null`; `holder` is that word.
pub fn cannot_read(holder: &str, property: &str) -> Error {
    type_error(format!(
        "Cannot read properties of {holder} (reading '{property}')"
    ))
}

/// V8's message for calling something that is not a function.
pub fn not_a_function(callee: &str) -> Error {
    type_error(format!("{callee} is not a function"))
}

/// A viem `BaseError`: the short message, its detail lines, the version.
pub fn viem_error(name: &str, short_message: &str, details: &[&str]) -> Error {
    let version = format!("Version: {VIEM_VERSION}");
    let mut lines: Vec<&str> = vec![short_message, ""];
    if !details.is_empty() {
        lines.extend_from_slice(details);
        lines.push("");
    }
    lines.push(&version);
    js_error(name, lines.join("\n"))
}

/// `new PolymarketError(message, status, body)`: an absent body is `null`.
pub fn polymarket_error(message: impl Into<String>, status: u16, body: Value) -> Error {
    let kind = if status == 401 {
        ErrorKind::Auth
    } else {
        ErrorKind::Api
    };
    Error::new(kind, message)
        .with_name("PolymarketError")
        .with_status(status)
        .with_body(body)
}

/// What the provider turns any failure inside a request into: `cause` is
/// the caught error as JavaScript prints it (`TypeError: …`).
pub fn request_failed(cause: &str) -> Error {
    polymarket_error(
        format!("Polymarket request failed: {cause}"),
        500,
        Value::Null,
    )
}

/// A signed endpoint was called without the caller's clock.
pub fn missing_clock() -> Error {
    Error::new(
        ErrorKind::Usage,
        "Polymarket signing needs the time: the caller must set the clock (nowMs)",
    )
}

/// An order was placed without the caller's random bytes.
pub fn missing_entropy() -> Error {
    Error::new(
        ErrorKind::Usage,
        "a Polymarket order needs a random salt: the caller must supply random bytes (entropy)",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_viem_error_ends_with_its_version() {
        let error = viem_error(
            "InvalidAddressError",
            "Address \"0x12\" is invalid.",
            &[
                "- Address must be a hex value of 20 bytes (40 hex characters).",
                "- Address must match its checksum counterpart.",
            ],
        );
        assert_eq!(error.name.as_deref(), Some("InvalidAddressError"));
        assert_eq!(
            error.message,
            "Address \"0x12\" is invalid.\n\n- Address must be a hex value of 20 bytes (40 hex characters).\n- Address must match its checksum counterpart.\n\nVersion: viem@2.58.10"
        );
        let bare = viem_error("IntegerOutOfRangeError", "Number \"300\" is out.", &[]);
        assert_eq!(
            bare.message,
            "Number \"300\" is out.\n\nVersion: viem@2.58.10"
        );
    }

    #[test]
    fn a_polymarket_error_always_carries_a_body() {
        let error = polymarket_error("no", 401, Value::Null);
        assert_eq!(error.kind, ErrorKind::Auth);
        assert_eq!(error.status, Some(401));
        assert_eq!(error.body, Some(Value::Null));
        assert_eq!(
            request_failed("TypeError: x").message,
            "Polymarket request failed: TypeError: x"
        );
    }
}
