//! The JavaScript rules the S3 provider leans on, over `serde_json::Value`.
//!
//! The TypeScript provider never validates a request: it reads properties,
//! tests them for truthiness and drops them into template strings. The golden
//! vectors hold this driver to the bytes that produces, so the same rules are
//! written out here once and every other module asks them instead of guessing.

use std::cmp::Ordering;

pub use apicity_script::js::is_js_whitespace;
pub use apicity_script::js::trim;
use serde_json::Value;

use crate::error::Error;
use crate::json::{js_coerce, js_ordered};
pub use crate::number::number_value;
use crate::number::text_to_number;

/// A value as JavaScript sees it: `None` is `undefined`.
pub type Js<'a> = Option<&'a Value>;

/// `object[key]`: a property of an object, `undefined` on anything else.
pub fn get<'a>(object: Js<'a>, key: &str) -> Js<'a> {
    object?.as_object()?.get(key)
}

/// `Boolean(value)`.
pub fn truthy(value: Js) -> bool {
    match value {
        None | Some(Value::Null) => false,
        Some(Value::Bool(flag)) => *flag,
        Some(Value::Number(number)) => number.as_f64().is_some_and(|n| n != 0.0),
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Array(_)) | Some(Value::Object(_)) => true,
    }
}

/// `value === undefined || value === null`, what `??` tests.
pub fn nullish(value: Js) -> bool {
    matches!(value, None | Some(Value::Null))
}

/// `left ?? right`.
pub fn or_else<'a>(left: Js<'a>, right: Js<'a>) -> Js<'a> {
    if nullish(left) {
        right
    } else {
        left
    }
}

/// `String(value)`: what a template string or `encodeURIComponent` sees.
pub fn text(value: Js) -> String {
    match value {
        None => "undefined".to_string(),
        Some(value) => js_coerce(value),
    }
}

/// The string itself, when the value is one.
pub fn as_str<'a>(value: Js<'a>) -> Option<&'a str> {
    value.and_then(Value::as_str)
}

/// `array.join(separator)`: `null` items are empty.
pub fn join(items: &[Value], separator: &str) -> String {
    items
        .iter()
        .map(|item| match item {
            Value::Null => String::new(),
            other => js_coerce(other),
        })
        .collect::<Vec<_>>()
        .join(separator)
}

/// `Object.entries(value ?? {})`: an object's own properties in JavaScript
/// order, an array's items by index, a string's characters by index, and
/// nothing for any other value.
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
            .chars()
            .enumerate()
            .map(|(index, ch)| (index.to_string(), Value::String(ch.to_string())))
            .collect(),
        _ => Vec::new(),
    }
}

/// A `TypeError` the JavaScript throws before any request is built.
pub fn type_error(message: impl Into<String>) -> Error {
    Error::type_error(message)
}

/// V8's words for `undefined` or `null`, as its messages print them.
fn nullish_name(holder: Js) -> &'static str {
    match holder {
        None => "undefined",
        Some(_) => "null",
    }
}

/// V8's message for reading `property` off `undefined` or `null`.
pub fn cannot_read_message(holder: Js, property: &str) -> String {
    format!(
        "Cannot read properties of {} (reading '{}')",
        nullish_name(holder),
        property
    )
}

/// The `TypeError` for reading `property` off a nullish `holder`.
pub fn cannot_read(holder: Js, property: &str) -> Error {
    type_error(cannot_read_message(holder, property))
}

/// What calling `holder.method(…)` does when `holder` is not a string: the
/// `TypeError` message V8 gives. `expression` is how the source spells the
/// holder (`key`, `req.objects`).
pub fn not_callable_message(holder: Js, expression: &str, method: &str) -> String {
    if nullish(holder) {
        return cannot_read_message(holder, method);
    }
    format!("{expression}.{method} is not a function")
}

/// `text.trim().replace(/\s+/g, " ")`.
pub fn collapse_spaces(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut in_run = false;
    for ch in trim(text).chars() {
        if !is_js_whitespace(ch) {
            out.push(ch);
            in_run = false;
            continue;
        }
        if !in_run {
            out.push(' ');
        }
        in_run = true;
    }
    out
}

/// `a < b` on JavaScript strings: UTF-16 code unit order.
pub fn compare(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

/// `Number(text)`; `None` is `NaN`.
pub fn number(text: &str) -> Option<f64> {
    Some(text_to_number(text)).filter(|value| !value.is_nan())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn truthiness_follows_javascript() {
        let falsy = [json!(null), json!(false), json!(0), json!(0.0), json!("")];
        for value in &falsy {
            assert!(!truthy(Some(value)), "{value} is falsy");
        }
        assert!(!truthy(None));
        let truthy_values = [json!(true), json!(1), json!("0"), json!([]), json!({})];
        for value in &truthy_values {
            assert!(truthy(Some(value)), "{value} is truthy");
        }
    }

    #[test]
    fn string_coercion_follows_javascript() {
        assert_eq!(text(None), "undefined");
        assert_eq!(text(Some(&json!(null))), "null");
        assert_eq!(text(Some(&json!(1.0))), "1");
        assert_eq!(text(Some(&json!(true))), "true");
        assert_eq!(text(Some(&json!([1, null, "a"]))), "1,,a");
        assert_eq!(text(Some(&json!({"a": 1}))), "[object Object]");
        assert_eq!(join(&[json!("a"), json!(null), json!(2)], ","), "a,,2");
    }

    #[test]
    fn entries_follow_object_entries() {
        let object = json!({"b": 1, "2": 2, "a": 3});
        let keys: Vec<String> = entries(Some(&object)).into_iter().map(|e| e.0).collect();
        assert_eq!(keys, ["2", "b", "a"]);
        assert_eq!(
            entries(Some(&json!(["x"]))),
            vec![("0".to_string(), json!("x"))]
        );
        assert_eq!(
            entries(Some(&json!("ab"))),
            vec![("0".to_string(), json!("a")), ("1".to_string(), json!("b"))]
        );
        assert!(entries(Some(&json!(5))).is_empty());
        assert!(entries(None).is_empty());
    }

    #[test]
    fn number_parses_what_javascript_parses() {
        // Expectations printed by Node 22: `Number(text)`.
        let cases: [(&str, Option<f64>); 22] = [
            ("", Some(0.0)),
            ("  \n", Some(0.0)),
            ("12", Some(12.0)),
            (" 12 ", Some(12.0)),
            ("-0", Some(-0.0)),
            ("+5", Some(5.0)),
            (".5", Some(0.5)),
            ("5.", Some(5.0)),
            ("5.e3", Some(5000.0)),
            ("1e3", Some(1000.0)),
            ("1E-2", Some(0.01)),
            ("0x10", Some(16.0)),
            ("0b101", Some(5.0)),
            ("0o17", Some(15.0)),
            ("Infinity", Some(f64::INFINITY)),
            ("-Infinity", Some(f64::NEG_INFINITY)),
            ("12abc", None),
            ("1_000", None),
            ("-0x10", None),
            (".", None),
            ("e5", None),
            ("infinity", None),
        ];
        for (text, want) in cases {
            assert_eq!(number(text), want, "Number({text:?})");
        }
        assert!(number("-0").is_some_and(|n| n.is_sign_negative()));
        assert_eq!(number("1e"), None);
        assert_eq!(number("0x"), None);
        assert_eq!(number("nan"), None);
    }

    #[test]
    fn numbers_become_the_json_javascript_writes() {
        assert_eq!(number_value(5.0), json!(5));
        assert_eq!(number_value(-0.0), json!(0));
        assert_eq!(number_value(1.5), json!(1.5));
        assert_eq!(number_value(1e21), json!(1e21));
        assert_eq!(number_value(1024.0).to_string(), "1024");
    }

    #[test]
    fn whitespace_matches_the_regex_class() {
        assert_eq!(trim("\u{feff} a b\u{a0}\n"), "a b");
        assert_eq!(collapse_spaces("  a \t\n b\u{3000}c "), "a b c");
        assert_eq!(collapse_spaces("plain"), "plain");
    }

    #[test]
    fn strings_compare_by_utf16_code_unit() {
        // U+FF5E sorts after U+1F600 in JavaScript: its one code unit is
        // larger than the emoji's leading surrogate.
        assert_eq!(compare("\u{ff5e}", "\u{1f600}"), Ordering::Greater);
        assert_eq!("\u{ff5e}".cmp("\u{1f600}"), Ordering::Less);
        assert_eq!(compare("a", "b"), Ordering::Less);
        assert_eq!(compare("a", "a"), Ordering::Equal);
    }

    #[test]
    fn missing_holders_read_like_v8() {
        assert_eq!(
            cannot_read(None, "bucket").message,
            "Cannot read properties of undefined (reading 'bucket')"
        );
        assert_eq!(
            not_callable_message(Some(&json!(null)), "key", "split"),
            "Cannot read properties of null (reading 'split')"
        );
        assert_eq!(
            not_callable_message(Some(&json!(5)), "key", "split"),
            "key.split is not a function"
        );
    }
}
