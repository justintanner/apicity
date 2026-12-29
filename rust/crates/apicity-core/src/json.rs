//! JSON text exactly as JavaScript's `JSON.stringify` writes it.
//!
//! A request body is compared byte for byte with what the TypeScript
//! providers sent, so three places where `serde_json` and V8 differ are
//! handled here: number formatting (`5.0` is `5`, `1e21` stays exponential),
//! object key order (array-index keys first, ascending) and `String(value)`.

use serde_json::{Map, Number, Value};

pub use apicity_script::js::{trim as js_trim, trim_start as js_trim_start};

/// `JSON.stringify(value)` with no indentation.
pub fn stringify(value: &Value) -> String {
    let mut out = String::new();
    write_value(&mut out, value);
    out
}

/// `JSON.stringify(value, null, 2)`.
pub fn stringify_indented(value: &Value) -> String {
    let mut out = String::new();
    write_indented(&mut out, value, 0);
    out
}

/// `String(value)` for a JSON scalar; objects and arrays stringify as JSON.
pub fn js_string(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Null => "null".to_string(),
        Value::Bool(flag) => flag.to_string(),
        Value::Number(number) => number_to_string(number),
        Value::Array(_) | Value::Object(_) => stringify(value),
    }
}

/// `String(value)` exactly: an object is `[object Object]` and an array is
/// its items joined by commas, as JavaScript coerces them.
pub fn js_coerce(value: &Value) -> String {
    match value {
        Value::Object(map) if is_file(map) => match map["$blob"].get("filename") {
            Some(Value::String(_)) => "[object File]".to_string(),
            _ => "[object Blob]".to_string(),
        },
        Value::Object(_) => "[object Object]".to_string(),
        Value::Array(items) => js_join(items, ","),
        other => js_string(other),
    }
}

/// The longest text Node shows of a value of the wrong type, and how much it
/// keeps of a longer one.
const SHOWN: (usize, usize) = (28, 25);

/// A text in quotes, cut short as Node does it.
fn quoted(text: &str) -> String {
    let text = match text.chars().count() > SHOWN.0 {
        true => text.chars().take(SHOWN.1).chain("...".chars()).collect(),
        false => text.to_string(),
    };
    match text.contains('\'') {
        true => stringify(&Value::from(text)),
        false => format!("'{text}'"),
    }
}

/// How Node names a value of the wrong type in `ERR_INVALID_ARG_TYPE`;
/// `None` is `undefined`.
pub fn js_received(value: Option<&Value>) -> String {
    match value {
        None => "undefined".to_string(),
        Some(Value::Null) => "null".to_string(),
        Some(Value::Bool(flag)) => format!("type boolean ({flag})"),
        Some(Value::Number(number)) => format!("type number ({})", number_to_string(number)),
        Some(Value::String(text)) => format!("type string ({})", quoted(text)),
        Some(Value::Array(_)) => "an instance of Array".to_string(),
        Some(Value::Object(_)) => "an instance of Object".to_string(),
    }
}

/// `list.join(separator)`: nothing for a `null`.
pub fn js_join(items: &[Value], separator: &str) -> String {
    let texts = items.iter().map(|item| match item {
        Value::Null => String::new(),
        other => js_coerce(other),
    });
    texts.collect::<Vec<_>>().join(separator)
}

/// ECMAScript `Number::toString(10)` for a JSON number.
///
/// One deliberate difference from JavaScript: an integer beyond 2^53 keeps
/// every digit. JavaScript would round it to the nearest double, which turns
/// a 64-bit order or chat id into a different id.
pub fn number_to_string(number: &Number) -> String {
    if let Some(int) = number.as_i64() {
        return int.to_string();
    }
    if let Some(uint) = number.as_u64() {
        return uint.to_string();
    }
    f64_to_js_string(number.as_f64().unwrap_or(0.0))
}

/// `Number.prototype.toString` for a finite double.
pub fn f64_to_js_string(value: f64) -> String {
    if value == 0.0 {
        return "0".to_string();
    }
    if !value.is_finite() {
        return "null".to_string();
    }
    let negative = value < 0.0;
    let (digits, exponent) = shortest_digits(value.abs());
    let count = digits.len() as i32;
    // `point` is the position of the decimal point relative to the digits:
    // the value is 0.d1d2… × 10^point.
    let point = exponent;
    let mut out = String::new();
    if negative {
        out.push('-');
    }
    if count <= point && point <= 21 {
        out.push_str(&digits);
        for _ in 0..(point - count) {
            out.push('0');
        }
    } else if 0 < point && point <= 21 {
        out.push_str(&digits[..point as usize]);
        out.push('.');
        out.push_str(&digits[point as usize..]);
    } else if -6 < point && point <= 0 {
        out.push_str("0.");
        for _ in 0..(-point) {
            out.push('0');
        }
        out.push_str(&digits);
    } else {
        let exp = point - 1;
        out.push_str(&digits[..1]);
        if count > 1 {
            out.push('.');
            out.push_str(&digits[1..]);
        }
        out.push('e');
        out.push(if exp < 0 { '-' } else { '+' });
        out.push_str(&exp.abs().to_string());
    }
    out
}

/// The shortest decimal digits that round-trip, and the decimal exponent
/// such that the value is `0.DIGITS × 10^exponent`.
fn shortest_digits(value: f64) -> (String, i32) {
    // Rust's `{:e}` prints the shortest round-trip digits.
    let text = format!("{value:e}");
    let (mantissa, exponent) = text.split_once('e').unwrap_or((&text, "0"));
    let digits: String = mantissa.chars().filter(|c| c.is_ascii_digit()).collect();
    let exponent: i32 = exponent.parse().unwrap_or(0);
    (digits, exponent + 1)
}

fn write_value(out: &mut String, value: &Value) {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(true) => out.push_str("true"),
        Value::Bool(false) => out.push_str("false"),
        Value::Number(number) => out.push_str(&number_to_string(number)),
        Value::String(text) => write_string(out, text),
        Value::Array(items) => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_value(out, item);
            }
            out.push(']');
        }
        Value::Object(map) => write_object(out, map),
    }
}

fn new_line(out: &mut String, depth: usize) {
    out.push('\n');
    out.push_str(&"  ".repeat(depth));
}

fn write_indented(out: &mut String, value: &Value, depth: usize) {
    match value {
        Value::Array(items) if !items.is_empty() => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                out.push_str(if index > 0 { "," } else { "" });
                new_line(out, depth + 1);
                write_indented(out, item, depth + 1);
            }
            new_line(out, depth);
            out.push(']');
        }
        Value::Object(map) if !map.is_empty() => {
            out.push('{');
            for (index, (key, item)) in js_ordered(map).into_iter().enumerate() {
                out.push_str(if index > 0 { "," } else { "" });
                new_line(out, depth + 1);
                write_string(out, key);
                out.push_str(": ");
                write_indented(out, item, depth + 1);
            }
            new_line(out, depth);
            out.push('}');
        }
        other => write_value(out, other),
    }
}

/// Whether an object stands for a file. JavaScript's has no fields of its
/// own for `JSON.stringify` to show.
fn is_file(map: &Map<String, Value>) -> bool {
    map.len() == 1 && map.get("$blob").is_some_and(Value::is_object)
}

fn write_object(out: &mut String, map: &Map<String, Value>) {
    if is_file(map) {
        out.push_str("{}");
        return;
    }
    out.push('{');
    let mut first = true;
    for (key, value) in js_ordered(map) {
        if !first {
            out.push(',');
        }
        first = false;
        write_string(out, key);
        out.push(':');
        write_value(out, value);
    }
    out.push('}');
}

/// `{ ...value }`: the fields of an object, the items of a list or the
/// characters of a text by their index, and nothing for the rest.
pub fn js_spread(value: &Value) -> Map<String, Value> {
    let by_index = |items: Vec<Value>| {
        let numbered = items.into_iter().enumerate();
        numbered
            .map(|(index, item)| (index.to_string(), item))
            .collect()
    };
    match value {
        Value::Object(fields) => fields.clone(),
        Value::Array(items) => by_index(items.clone()),
        Value::String(text) => {
            let units = text
                .encode_utf16()
                .map(|unit| String::from_utf16_lossy(&[unit]));
            by_index(units.map(Value::String).collect())
        }
        _ => Map::new(),
    }
}

/// A JavaScript object's own-key order: array-index keys ascending, then the
/// rest in insertion order.
pub fn js_ordered(map: &Map<String, Value>) -> Vec<(&String, &Value)> {
    let mut indexed: Vec<(u32, &String, &Value)> = Vec::new();
    let mut named: Vec<(&String, &Value)> = Vec::new();
    for (key, value) in map {
        match array_index(key) {
            Some(index) => indexed.push((index, key, value)),
            None => named.push((key, value)),
        }
    }
    if indexed.is_empty() {
        return named;
    }
    indexed.sort_by_key(|entry| entry.0);
    let mut out: Vec<(&String, &Value)> = indexed
        .into_iter()
        .map(|(_, key, value)| (key, value))
        .collect();
    out.extend(named);
    out
}

/// A canonical array index: `"0"`, `"17"`, never `"017"` or `"4294967295"`.
fn array_index(key: &str) -> Option<u32> {
    if key.is_empty() || key.len() > 10 {
        return None;
    }
    if key.len() > 1 && key.starts_with('0') {
        return None;
    }
    if !key.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let parsed: u64 = key.parse().ok()?;
    if parsed >= u32::MAX as u64 {
        return None;
    }
    Some(parsed as u32)
}

/// Append `text` as a JSON string literal, escaped as `JSON.stringify` does.
/// What needs no escape is copied in one piece: a request can hold an image
/// of several megabytes as base64.
pub fn write_string(out: &mut String, text: &str) {
    out.push('"');
    let mut start = 0;
    for (index, byte) in text.bytes().enumerate() {
        if byte >= 0x20 && byte != b'"' && byte != b'\\' {
            continue;
        }
        out.push_str(&text[start..index]);
        write_escape(out, byte);
        start = index + 1;
    }
    out.push_str(&text[start..]);
    out.push('"');
}

fn write_escape(out: &mut String, byte: u8) {
    match byte {
        b'"' => out.push_str("\\\""),
        b'\\' => out.push_str("\\\\"),
        0x08 => out.push_str("\\b"),
        0x0c => out.push_str("\\f"),
        b'\n' => out.push_str("\\n"),
        b'\r' => out.push_str("\\r"),
        b'\t' => out.push_str("\\t"),
        byte => out.push_str(&format!("\\u{byte:04x}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn num(text: &str) -> String {
        let value: Value = serde_json::from_str(text).unwrap();
        stringify(&value)
    }

    #[test]
    fn numbers_print_as_javascript_prints_them() {
        assert_eq!(num("5.0"), "5");
        assert_eq!(num("0.1"), "0.1");
        assert_eq!(num("-0.5"), "-0.5");
        assert_eq!(num("1e21"), "1e+21");
        assert_eq!(num("1e20"), "100000000000000000000");
        assert_eq!(num("1.5e-7"), "1.5e-7");
        assert_eq!(num("0.000001"), "0.000001");
        assert_eq!(num("123456789012"), "123456789012");
        assert_eq!(num("1767323045678"), "1767323045678");
        assert_eq!(num("3.14159"), "3.14159");
        assert_eq!(num("100"), "100");
        assert_eq!(num("1.0e2"), "100");
        assert_eq!(num("9007199254740993"), "9007199254740993");
        assert_eq!(num("1.7976931348623157e308"), "1.7976931348623157e+308");
        assert_eq!(num("5e-324"), "5e-324");
        assert_eq!(num("0.30000000000000004"), "0.30000000000000004");
        assert_eq!(num("-1e-7"), "-1e-7");
        assert_eq!(num("123456.789"), "123456.789");
    }

    #[test]
    fn index_keys_lead_in_ascending_order() {
        let value: Value = serde_json::from_str(r#"{"b":1,"10":2,"2":3,"a":4,"01":5}"#).unwrap();
        assert_eq!(stringify(&value), r#"{"2":3,"10":2,"b":1,"a":4,"01":5}"#);
    }

    #[test]
    fn strings_escape_like_json_stringify() {
        assert_eq!(
            stringify(&json!("a\"b\\c\n\u{1}é")),
            "\"a\\\"b\\\\c\\n\\u0001é\""
        );
        assert_eq!(stringify(&json!("")), "\"\"");
        assert_eq!(stringify(&json!("\"é\"\"𝄞\n")), "\"\\\"é\\\"\\\"𝄞\\n\"");
        assert_eq!(stringify(&json!("\u{7f}\u{2028}")), "\"\u{7f}\u{2028}\"");
    }

    #[test]
    fn every_control_character_reads_back() {
        for code in 0..0x20_u8 {
            let text = format!("é{}é", code as char);
            let written = stringify(&json!(text));
            assert!(written.contains('\\'), "{code} is escaped");
            assert_eq!(serde_json::from_str::<String>(&written).unwrap(), text);
        }
    }

    #[test]
    fn js_string_matches_string_coercion() {
        assert_eq!(js_string(&json!(true)), "true");
        assert_eq!(js_string(&json!(12)), "12");
        assert_eq!(js_string(&json!("x")), "x");
        assert_eq!(js_string(&json!(null)), "null");
    }

    #[test]
    fn a_list_is_its_items_and_nothing_for_a_null() {
        let texts = [
            (json!(["a", null, 1e-7]), "a,,1e-7"),
            (json!([[null], 1]), ",1"),
            (json!([null]), ""),
            (json!(["a", { "b": 1 }]), "a,[object Object]"),
        ];
        for (value, text) in texts {
            assert_eq!(js_coerce(&value), text, "{value}");
        }
    }
}
