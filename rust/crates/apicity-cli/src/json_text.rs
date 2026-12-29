//! JSON text exactly as the TypeScript CLI prints it.
//!
//! Everything the CLI writes goes through `JSON.stringify(value)` or
//! `JSON.stringify(value, undefined, 2)`. `serde_json` differs from both in
//! three ways that show on stdout: a number is a JavaScript double (an
//! integer beyond 2^53 is rounded, `1.50` prints as `1.5`), an object lists
//! its array-index keys first, and an empty container is `{}` or `[]` on one
//! line.

use apicity_core::json::{f64_to_js_string, js_ordered, write_string};
use serde_json::{Map, Number, Value};

/// The largest integer a JavaScript double holds exactly.
const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_992;

/// `String(number)` for a value that went through `JSON.parse`.
pub fn js_number(number: &Number) -> String {
    if let Some(int) = number.as_i64() {
        if int.unsigned_abs() <= MAX_SAFE_INTEGER {
            return int.to_string();
        }
    }
    f64_to_js_string(number.as_f64().unwrap_or(0.0))
}

fn push_indent(out: &mut String, depth: usize, indent: usize) {
    for _ in 0..depth * indent {
        out.push(' ');
    }
}

fn write_array(out: &mut String, items: &[Value], indent: usize, depth: usize) {
    if items.is_empty() {
        out.push_str("[]");
        return;
    }
    out.push('[');
    for (index, item) in items.iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        if indent > 0 {
            out.push('\n');
            push_indent(out, depth + 1, indent);
        }
        write_value(out, item, indent, depth + 1);
    }
    if indent > 0 {
        out.push('\n');
        push_indent(out, depth, indent);
    }
    out.push(']');
}

fn write_object(out: &mut String, map: &Map<String, Value>, indent: usize, depth: usize) {
    if map.is_empty() {
        out.push_str("{}");
        return;
    }
    out.push('{');
    for (index, (key, value)) in js_ordered(map).into_iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        if indent > 0 {
            out.push('\n');
            push_indent(out, depth + 1, indent);
        }
        write_string(out, key);
        out.push(':');
        if indent > 0 {
            out.push(' ');
        }
        write_value(out, value, indent, depth + 1);
    }
    if indent > 0 {
        out.push('\n');
        push_indent(out, depth, indent);
    }
    out.push('}');
}

fn write_value(out: &mut String, value: &Value, indent: usize, depth: usize) {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(true) => out.push_str("true"),
        Value::Bool(false) => out.push_str("false"),
        Value::Number(number) => out.push_str(&js_number(number)),
        Value::String(text) => write_string(out, text),
        Value::Array(items) => write_array(out, items, indent, depth),
        Value::Object(map) => write_object(out, map, indent, depth),
    }
}

/// `JSON.stringify(value)`.
pub fn compact(value: &Value) -> String {
    let mut out = String::new();
    write_value(&mut out, value, 0, 0);
    out
}

/// `JSON.stringify(value, undefined, 2)`.
pub fn pretty(value: &Value) -> String {
    let mut out = String::new();
    write_value(&mut out, value, 2, 0);
    out
}

/// `JSON.stringify(text)` for one string.
pub fn quote(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    write_string(&mut out, text);
    out
}

fn round_number(number: &Number) -> Number {
    let exact = number
        .as_i64()
        .is_some_and(|int| int.unsigned_abs() <= MAX_SAFE_INTEGER);
    if exact || number.is_f64() {
        return number.clone();
    }
    Number::from_f64(number.as_f64().unwrap_or(0.0)).unwrap_or_else(|| number.clone())
}

/// Give a parsed document the numbers `JSON.parse` would have given it: an
/// integer beyond 2^53 becomes the nearest double. The TypeScript CLI sends
/// and hashes that rounded value, so this side has to as well.
pub fn with_js_numbers(value: Value) -> Value {
    match value {
        Value::Number(number) => Value::Number(round_number(&number)),
        Value::Array(items) => Value::Array(items.into_iter().map(with_js_numbers).collect()),
        Value::Object(map) => Value::Object(
            map.into_iter()
                .map(|(key, item)| (key, with_js_numbers(item)))
                .collect(),
        ),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn pretty_matches_json_stringify_with_two_spaces() {
        let value = json!({"a": [1, {"b": []}], "c": {}, "d": "x"});
        assert_eq!(
            pretty(&value),
            "{\n  \"a\": [\n    1,\n    {\n      \"b\": []\n    }\n  ],\n  \"c\": {},\n  \"d\": \"x\"\n}"
        );
        assert_eq!(compact(&value), r#"{"a":[1,{"b":[]}],"c":{},"d":"x"}"#);
    }

    #[test]
    fn numbers_are_javascript_doubles() {
        let value: Value =
            serde_json::from_str("[1.50, 12345678901234567890, 9007199254740993, -0, 1e21]")
                .unwrap();
        assert_eq!(
            compact(&value),
            "[1.5,12345678901234567000,9007199254740992,0,1e+21]"
        );
    }

    #[test]
    fn index_keys_come_first() {
        let value: Value = serde_json::from_str(r#"{"b":1,"2":2,"1":3}"#).unwrap();
        assert_eq!(compact(&value), r#"{"1":3,"2":2,"b":1}"#);
    }

    #[test]
    fn rounding_a_document_matches_json_parse() {
        let value: Value =
            serde_json::from_str(r#"{"id":12345678901234567890,"n":[9007199254740993]}"#).unwrap();
        let rounded = with_js_numbers(value);
        assert_eq!(
            apicity_core::json::stringify(&rounded),
            r#"{"id":12345678901234567000,"n":[9007199254740992]}"#
        );
    }
}
