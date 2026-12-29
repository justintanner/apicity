//! L1 headers: the wallet signature the caller made, passed through.
//!
//! Creating an API key is authenticated by an EIP-712 signature the caller
//! computes. The provider does not sign here: it copies four fields of the
//! caller's object, or of the `clobL1Headers` option, into headers.

use serde_json::{Map, Value};

use crate::error::Result;

use super::errors::polymarket_error;
use super::headers::Entry;
use super::js::{self, Js};

/// `normalizeL1Headers(headers ?? opts.clobL1Headers)`.
///
/// The option stands in only for a missing or `null` argument, so a falsy
/// argument such as `0` is refused even when the option is set.
pub fn headers(argument: Js, options: &Map<String, Value>) -> Result<Vec<Entry>> {
    let source = js::or_else(argument, options.get("clobL1Headers"));
    if !js::truthy(source) {
        return Err(polymarket_error(
            "Polymarket CLOB L1 headers are required for this endpoint",
            401,
            Value::Null,
        ));
    }
    let zero = Value::from(0);
    let nonce = js::or_else(js::get(source, "nonce"), Some(&zero));
    Ok(vec![
        ("POLY_ADDRESS", js::text(js::get(source, "address"))),
        ("POLY_SIGNATURE", js::text(js::get(source, "signature"))),
        ("POLY_TIMESTAMP", js::text(js::get(source, "timestamp"))),
        ("POLY_NONCE", js::text(nonce)),
    ])
}

#[cfg(test)]
mod tests {
    use super::super::testing::options;
    use super::*;
    use serde_json::json;

    fn values(argument: Value, option: Value) -> Vec<String> {
        headers(Some(&argument), &options(option))
            .unwrap()
            .into_iter()
            .map(|(_, value)| value)
            .collect()
    }

    /// Each row is what the oracle sent for the same argument.
    #[test]
    fn fields_are_copied_as_javascript_prints_them() {
        assert_eq!(
            values(
                json!({"address": 5, "signature": true, "timestamp": 12345, "nonce": 7}),
                json!({})
            ),
            ["5", "true", "12345", "7"]
        );
        assert_eq!(
            values(
                json!({"address": null, "signature": [1, 2], "timestamp": {"a": 1}, "nonce": null}),
                json!({})
            ),
            ["null", "1,2", "[object Object]", "0"]
        );
        assert_eq!(
            values(json!({"address": "a"}), json!({})),
            ["a", "undefined", "undefined", "0"]
        );
        assert_eq!(
            values(json!("abc"), json!({})),
            ["undefined", "undefined", "undefined", "0"]
        );
        assert_eq!(
            values(
                json!({"address": "a", "signature": "s", "timestamp": "t", "nonce": false}),
                json!({})
            ),
            ["a", "s", "t", "false"]
        );
        assert_eq!(
            values(
                json!({"address": "a", "signature": "s", "timestamp": 1.5, "nonce": ""}),
                json!({})
            ),
            ["a", "s", "1.5", ""]
        );
    }

    #[test]
    fn the_option_stands_in_for_a_missing_argument_only() {
        let option = json!({"clobL1Headers": {"address": "oa", "signature": "os", "timestamp": 99, "nonce": 3}});
        let from_option = headers(None, &options(option.clone())).unwrap();
        assert_eq!(from_option[0], ("POLY_ADDRESS", "oa".to_string()));
        assert_eq!(from_option[3], ("POLY_NONCE", "3".to_string()));
        assert_eq!(values(json!(null), option.clone()), ["oa", "os", "99", "3"]);
        assert_eq!(
            values(
                json!({"address": "a", "signature": "s", "timestamp": "t"}),
                option.clone()
            ),
            ["a", "s", "t", "0"]
        );
        for falsy in [json!(0), json!(""), json!(false)] {
            let error = headers(Some(&falsy), &options(option.clone())).unwrap_err();
            assert_eq!(
                error.message,
                "Polymarket CLOB L1 headers are required for this endpoint"
            );
            assert_eq!(error.status, Some(401));
            assert_eq!(error.body, Some(Value::Null));
        }
        assert!(headers(None, &options(json!({}))).is_err());
    }
}
