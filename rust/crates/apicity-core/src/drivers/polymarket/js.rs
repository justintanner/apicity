//! The JavaScript rules the Polymarket provider leans on, over JSON values.
//!
//! The TypeScript provider validates almost nothing: it reads properties,
//! tests them for truthiness and drops them into template strings, so what
//! it sends for an odd input is whatever JavaScript makes of it. The oracle
//! runs pinned those results; these functions are the rules behind them,
//! written once so no other module guesses.

use serde_json::Value;

use crate::error::Result;
use crate::json::{js_coerce, js_ordered};

use super::errors::cannot_read;

/// A value as JavaScript sees it: `None` is `undefined`.
pub type Js<'a> = Option<&'a Value>;

/// `holder[key]` on a value that is not `undefined` or `null`: a property of
/// an object, `undefined` on anything else. None of the names this driver
/// reads exists on a string, array, number or boolean.
pub fn get<'a>(holder: Js<'a>, key: &str) -> Js<'a> {
    holder?.as_object()?.get(key)
}

/// `undefined` or `null` by name, which is how V8 words a failed read.
pub fn nullish_name(value: Js) -> Option<&'static str> {
    match value {
        None => Some("undefined"),
        Some(Value::Null) => Some("null"),
        Some(_) => None,
    }
}

/// `value === undefined || value === null`, what `??` and `?.` test.
pub fn nullish(value: Js) -> bool {
    nullish_name(value).is_some()
}

/// `holder.key`, raising V8's `TypeError` when `holder` is nullish.
pub fn read<'a>(holder: Js<'a>, key: &str) -> Result<Js<'a>> {
    match nullish_name(holder) {
        Some(name) => Err(cannot_read(name, key)),
        None => Ok(get(holder, key)),
    }
}

/// `left ?? right`.
pub fn or_else<'a>(left: Js<'a>, right: Js<'a>) -> Js<'a> {
    if nullish(left) {
        right
    } else {
        left
    }
}

/// `Boolean(value)`.
pub fn truthy(value: Js) -> bool {
    match value {
        None | Some(Value::Null) => false,
        Some(Value::Bool(flag)) => *flag,
        Some(Value::Number(number)) => number.as_f64().is_some_and(|float| float != 0.0),
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Array(_)) | Some(Value::Object(_)) => true,
    }
}

/// `String(value)`: what a template string, a header or a query value holds.
pub fn text(value: Js) -> String {
    match value {
        None => "undefined".to_string(),
        Some(value) => js_coerce(value),
    }
}

/// One UTF-16 code unit as the string a `URLSearchParams` would keep: half
/// of a surrogate pair cannot stand alone and becomes U+FFFD.
fn unit_text(unit: u16) -> String {
    char::from_u32(unit as u32)
        .unwrap_or(char::REPLACEMENT_CHARACTER)
        .to_string()
}

/// `Object.entries(value)`: an object's own properties in JavaScript order,
/// an array's items and a string's code units by index, nothing otherwise.
pub fn entries(value: Js) -> Vec<(String, Value)> {
    match value {
        Some(Value::Object(map)) => js_ordered(map)
            .into_iter()
            .map(|(key, item)| (key.clone(), item.clone()))
            .collect(),
        Some(Value::Array(items)) => items
            .iter()
            .enumerate()
            .map(|(index, item)| (index.to_string(), item.clone()))
            .collect(),
        Some(Value::String(text)) => text
            .encode_utf16()
            .enumerate()
            .map(|(index, unit)| (index.to_string(), Value::String(unit_text(unit))))
            .collect(),
        _ => Vec::new(),
    }
}

/// `text.length`: UTF-16 code units.
pub fn length(text: &str) -> usize {
    text.encode_utf16().count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_property_read_follows_javascript() {
        let object = json!({"a": 1, "b": null});
        assert_eq!(get(Some(&object), "a"), Some(&json!(1)));
        assert_eq!(get(Some(&object), "c"), None);
        assert_eq!(get(Some(&json!("text")), "a"), None);
        assert_eq!(get(Some(&json!([1])), "a"), None);
        assert_eq!(
            read(None, "ids").unwrap_err().message,
            "Cannot read properties of undefined (reading 'ids')"
        );
        assert_eq!(
            read(Some(&Value::Null), "ids").unwrap_err().message,
            "Cannot read properties of null (reading 'ids')"
        );
        assert_eq!(read(Some(&json!(5)), "ids").unwrap(), None);
    }

    #[test]
    fn truthiness_and_coalescing_follow_javascript() {
        for falsy in [json!(null), json!(false), json!(0), json!(0.0), json!("")] {
            assert!(!truthy(Some(&falsy)), "{falsy}");
        }
        for truthy_value in [json!(true), json!(1), json!("false"), json!([]), json!({})] {
            assert!(truthy(Some(&truthy_value)), "{truthy_value}");
        }
        assert!(!truthy(None));
        let fallback = json!(1);
        assert_eq!(or_else(None, Some(&fallback)), Some(&fallback));
        assert_eq!(
            or_else(Some(&Value::Null), Some(&fallback)),
            Some(&fallback)
        );
        let zero = json!(0);
        assert_eq!(or_else(Some(&zero), Some(&fallback)), Some(&zero));
    }

    #[test]
    fn text_is_string_coercion() {
        assert_eq!(text(None), "undefined");
        assert_eq!(text(Some(&json!(null))), "null");
        assert_eq!(text(Some(&json!(1.5))), "1.5");
        assert_eq!(text(Some(&json!([1, [2, null], "x"]))), "1,2,,x");
        assert_eq!(text(Some(&json!({"a": 1}))), "[object Object]");
    }

    #[test]
    fn entries_list_what_object_entries_lists() {
        let object = json!({"b": 1, "2": 2, "a": 3});
        let keys: Vec<String> = entries(Some(&object))
            .into_iter()
            .map(|(key, _)| key)
            .collect();
        assert_eq!(keys, ["2", "b", "a"]);
        assert_eq!(
            entries(Some(&json!("ab"))),
            [("0".to_string(), json!("a")), ("1".to_string(), json!("b"))]
        );
        assert_eq!(entries(Some(&json!([7]))), [("0".to_string(), json!(7))]);
        assert!(entries(Some(&json!(5))).is_empty());
        assert!(entries(None).is_empty());
        // Each half of a surrogate pair is its own entry, and neither survives.
        assert_eq!(entries(Some(&json!("😀"))).len(), 2);
    }

    #[test]
    fn a_length_counts_utf16_units() {
        assert_eq!(length("a😀"), 3);
    }
}
