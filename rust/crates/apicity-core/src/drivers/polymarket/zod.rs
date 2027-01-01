//! The one schema the provider runs before sending: the builder code.
//!
//! `placeOrder` parses the builder attribution code with
//! `PolymarketBytes32HexSchema` (trim, match, lower-case) and lets the
//! `ZodError` escape. Its message is the JSON of the issue list, so the two
//! issues that schema can raise are written out as zod 4 prints them.

use serde_json::Value;

use crate::error::Result;
use crate::json::js_trim;

use super::errors::js_error;

/// The zero builder code an order carries when the caller names none.
pub const BYTES32_ZERO: &str = "0x0000000000000000000000000000000000000000000000000000000000000000";

/// What zod calls the type of a value that is not a string.
fn received(value: &Value) -> &'static str {
    match value {
        Value::Null => "null",
        Value::Bool(_) => "boolean",
        Value::Number(_) => "number",
        Value::String(_) => "string",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
    }
}

/// The issue for a value that is not a string at all.
fn not_a_string(value: &Value) -> String {
    format!(
        "[\n  {{\n    \"expected\": \"string\",\n    \"code\": \"invalid_type\",\n    \"path\": [],\n    \"message\": \"Invalid input: expected string, received {}\"\n  }}\n]",
        received(value)
    )
}

/// The issue for a string that is not `0x` and 64 hex digits.
const NOT_BYTES32: &str = "[\n  {\n    \"origin\": \"string\",\n    \"code\": \"invalid_format\",\n    \"format\": \"regex\",\n    \"pattern\": \"/^0x[0-9a-fA-F]{64}$/\",\n    \"path\": [],\n    \"message\": \"Expected a 0x-prefixed 32-byte (64 hex chars) bytes32 value\"\n  }\n]";

/// `/^0x[0-9a-fA-F]{64}$/`.
fn is_bytes32(text: &str) -> bool {
    let Some(digits) = text.strip_prefix("0x") else {
        return false;
    };
    digits.len() == 64 && digits.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// `PolymarketBytes32HexSchema.parse(value)`: the trimmed, lower-cased
/// code, or the `ZodError` zod raises.
pub fn parse_bytes32(value: &Value) -> Result<String> {
    let Value::String(text) = value else {
        return Err(js_error("ZodError", not_a_string(value)));
    };
    let trimmed = js_trim(text);
    if !is_bytes32(trimmed) {
        return Err(js_error("ZodError", NOT_BYTES32));
    }
    Ok(trimmed.to_ascii_lowercase())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_code_is_trimmed_and_lower_cased() {
        let code = json!("  0xABCDEFabcdef0123456789ABCDEFabcdef0123456789ABCDEFabcdef01234567\n");
        assert_eq!(
            parse_bytes32(&code).unwrap(),
            "0xabcdefabcdef0123456789abcdefabcdef0123456789abcdefabcdef01234567"
        );
        assert_eq!(parse_bytes32(&json!(BYTES32_ZERO)).unwrap(), BYTES32_ZERO);
    }

    /// The messages are the oracle's, character for character.
    #[test]
    fn a_bad_code_raises_the_zod_issue() {
        let error = parse_bytes32(&json!("0x12")).unwrap_err();
        assert_eq!(error.name.as_deref(), Some("ZodError"));
        assert_eq!(
            error.message,
            "[\n  {\n    \"origin\": \"string\",\n    \"code\": \"invalid_format\",\n    \"format\": \"regex\",\n    \"pattern\": \"/^0x[0-9a-fA-F]{64}$/\",\n    \"path\": [],\n    \"message\": \"Expected a 0x-prefixed 32-byte (64 hex chars) bytes32 value\"\n  }\n]"
        );
        assert_eq!(
            parse_bytes32(&json!("zz_builder")).unwrap_err().message,
            error.message
        );
        let kinds = [
            (json!(5), "number"),
            (json!(1.5), "number"),
            (json!(null), "null"),
            (json!(true), "boolean"),
            (json!({}), "object"),
            (json!([]), "array"),
        ];
        for (value, kind) in kinds {
            assert_eq!(
                parse_bytes32(&value).unwrap_err().message,
                format!("[\n  {{\n    \"expected\": \"string\",\n    \"code\": \"invalid_type\",\n    \"path\": [],\n    \"message\": \"Invalid input: expected string, received {kind}\"\n  }}\n]")
            );
        }
    }
}
