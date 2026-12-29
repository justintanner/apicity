//! The canonical text of a request, and the hash a one-time password is
//! bound to.

use serde_json::{Map, Number, Value};
use sha2::{Digest, Sha256};

use crate::json::stringify;

/// The largest integer up to which a JavaScript number holds every one.
const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_992;

/// Order two keys as JavaScript's default sort does: by UTF-16 code unit.
pub(super) fn utf16_order(left: &str, right: &str) -> std::cmp::Ordering {
    left.encode_utf16().cmp(right.encode_utf16())
}

/// A number as JavaScript holds it. An integer beyond 2^53 is rounded: the
/// password was made where numbers are doubles.
fn as_double(number: &Number) -> Number {
    let is_exact = number
        .as_i64()
        .is_some_and(|int| int.unsigned_abs() <= MAX_SAFE_INTEGER);
    match number.as_f64().and_then(Number::from_f64) {
        Some(double) if !is_exact => double,
        _ => number.clone(),
    }
}

/// The value with every object's keys sorted, all the way down.
fn sorted(value: &Value) -> Value {
    match value {
        Value::Array(items) => Value::Array(items.iter().map(sorted).collect()),
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort_by(|left, right| utf16_order(left, right));
            let fields = keys.into_iter().map(|key| (key.clone(), sorted(&map[key])));
            Value::Object(fields.collect::<Map<_, _>>())
        }
        Value::Number(number) => Value::Number(as_double(number)),
        other => other.clone(),
    }
}

/// The canonical JSON text of a request: its keys sorted, all the way down.
pub fn canonicalize_json(value: &Value) -> String {
    stringify(&sorted(value))
}

/// `sha256:` and the hex SHA-256 of a request's canonical text, for a host
/// that writes that text itself: JavaScript has values JSON has not.
pub fn canonical_text_hash(text: &str) -> String {
    format!("sha256:{}", hex::encode(Sha256::digest(text.as_bytes())))
}

/// `sha256:` and the hex SHA-256 of the canonical JSON.
pub fn canonical_hash(value: &Value) -> String {
    canonical_text_hash(&canonicalize_json(value))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_order_of_keys_does_not_matter() {
        let left = json!({ "b": 1, "a": { "d": [1, 2], "c": "x" } });
        let right = json!({ "a": { "c": "x", "d": [1, 2] }, "b": 1 });
        assert_eq!(
            canonicalize_json(&left),
            r#"{"a":{"c":"x","d":[1,2]},"b":1}"#
        );
        assert_eq!(canonical_hash(&left), canonical_hash(&right));
    }

    #[test]
    fn numbers_are_written_as_javascript_holds_them() {
        let text = canonicalize_json(&json!([5.0, 9_007_199_254_740_993_u64, -0.0, 1e21]));
        assert_eq!(text, "[5,9007199254740992,0,1e+21]");
    }
}
