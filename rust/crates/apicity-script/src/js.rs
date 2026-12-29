//! JavaScript's number and string rules.
//!
//! The TypeScript this crate ports puts numbers into warning texts, counts a
//! prompt by `String.length`, and reads a header with `Number(text)`. Each of
//! those has a rule Rust's own formatting and parsing do not share, so the
//! rules live here once and every module that needs one calls it.

use serde_json::{Map, Value};

/// A JSON object, in the order its keys were written.
pub type JsonObject = Map<String, Value>;

/// The largest integer a double holds exactly, `Number.MAX_SAFE_INTEGER`.
pub const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// The shortest decimal digits that read back as `x`, and where the decimal
/// point goes: `x = 0.DIGITS x 10^point`. `x` must be finite and positive.
fn shortest_digits(x: f64) -> (String, i32) {
    let text = format!("{x:e}");
    let (mantissa, exponent) = text.split_once('e').expect("an exponent in {:e} output");
    let digits: String = mantissa.chars().filter(|c| *c != '.').collect();
    let exponent: i32 = exponent.parse().expect("a decimal exponent");
    (digits, exponent + 1)
}

/// `String(x)` for a number: the shortest digits that read back as `x`, in
/// plain notation from 1e-6 up to 1e21 and exponent notation outside it.
pub fn number_to_string(x: f64) -> String {
    if x.is_nan() {
        return "NaN".to_string();
    }
    if x == 0.0 {
        return "0".to_string();
    }
    if x.is_infinite() {
        return if x > 0.0 { "Infinity" } else { "-Infinity" }.to_string();
    }
    if x < 0.0 {
        return format!("-{}", number_to_string(-x));
    }
    let (digits, point) = shortest_digits(x);
    let count = digits.len() as i32;
    if count <= point && point <= 21 {
        return format!("{digits}{}", "0".repeat((point - count) as usize));
    }
    if 0 < point && point <= 21 {
        let (whole, fraction) = digits.split_at(point as usize);
        return format!("{whole}.{fraction}");
    }
    if -6 < point && point <= 0 {
        return format!("0.{}{digits}", "0".repeat((-point) as usize));
    }
    let exponent = point - 1;
    let sign = if exponent < 0 { '-' } else { '+' };
    let (first, rest) = digits.split_at(1);
    if rest.is_empty() {
        return format!("{first}e{sign}{}", exponent.abs());
    }
    format!("{first}.{rest}e{sign}{}", exponent.abs())
}

/// How many digits after the point write a finite double out exactly.
fn exact_fraction_digits(magnitude: f64) -> usize {
    let biased = ((magnitude.to_bits() >> 52) & 0x7ff) as i64;
    let exponent = if biased == 0 { -1022 } else { biased - 1023 };
    (52 - exponent).clamp(0, 1074) as usize
}

/// Add one to a number written as ASCII decimal digits.
fn increment_decimal(digits: &mut Vec<u8>) {
    for digit in digits.iter_mut().rev() {
        if *digit == b'9' {
            *digit = b'0';
        } else {
            *digit += 1;
            return;
        }
    }
    digits.insert(0, b'1');
}

/// `x.toFixed(digits)`: the exact value of the double rounded to `digits`
/// places, a tie going away from zero. Rust's `{:.N}` sends a tie to the
/// even digit instead, so `(0.5).toFixed(0)` is "1" here and "0" there.
pub fn to_fixed(x: f64, digits: usize) -> String {
    if x.is_nan() {
        return "NaN".to_string();
    }
    if x.is_infinite() || x.abs() >= 1e21 {
        return number_to_string(x);
    }
    let magnitude = x.abs();
    let precision = exact_fraction_digits(magnitude).max(digits + 1);
    let exact = format!("{magnitude:.precision$}");
    let (whole, fraction) = exact.split_once('.').expect("a decimal point");
    let mut kept: Vec<u8> = whole.bytes().chain(fraction.bytes().take(digits)).collect();
    if fraction.as_bytes()[digits] >= b'5' {
        increment_decimal(&mut kept);
    }
    let mut text = String::from_utf8(kept).expect("ASCII digits");
    if digits > 0 {
        text.insert(text.len() - digits, '.');
    }
    if x < 0.0 {
        text.insert(0, '-');
    }
    text
}

/// What `trim()` removes: JavaScript's white space and line terminators.
pub fn is_js_whitespace(c: char) -> bool {
    matches!(
        c,
        '\u{9}' | '\u{a}' | '\u{b}' | '\u{c}' | '\u{d}' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202f}'
                | '\u{205f}'
                | '\u{3000}'
                | '\u{feff}'
    )
}

/// `text.trim()`.
pub fn trim(text: &str) -> &str {
    text.trim_matches(is_js_whitespace)
}

/// `text.trimStart()`.
pub fn trim_start(text: &str) -> &str {
    text.trim_start_matches(is_js_whitespace)
}

/// `text.trimEnd()`.
pub fn trim_end(text: &str) -> &str {
    text.trim_end_matches(is_js_whitespace)
}

/// `text.length`: UTF-16 code units, not bytes and not characters.
pub fn utf16_len(text: &str) -> usize {
    text.encode_utf16().count()
}

/// Whether `text` is a JavaScript decimal literal as `Number()` accepts it:
/// digits with an optional point and exponent, and no sign.
fn is_decimal_literal(text: &str) -> bool {
    let bytes = text.as_bytes();
    let mut index = 0;
    let digits_from = |start: usize| -> usize {
        bytes[start..]
            .iter()
            .take_while(|b| b.is_ascii_digit())
            .count()
    };
    let whole = digits_from(index);
    index += whole;
    let mut fraction = 0;
    if bytes.get(index) == Some(&b'.') {
        index += 1;
        fraction = digits_from(index);
        index += fraction;
    }
    if whole + fraction == 0 {
        return false;
    }
    if matches!(bytes.get(index), Some(b'e' | b'E')) {
        index += 1;
        if matches!(bytes.get(index), Some(b'+' | b'-')) {
            index += 1;
        }
        let exponent = digits_from(index);
        if exponent == 0 {
            return false;
        }
        index += exponent;
    }
    index == bytes.len()
}

/// The double nearest to the whole number these bits write, highest first,
/// a tie going to the even one. 63 bits are kept and the last one remembers
/// whether any bit after it was set, so the number is rounded only once.
fn double_from_bits(bits: impl Iterator<Item = u64>) -> f64 {
    let mut kept: u64 = 0;
    let mut dropped: i32 = 0;
    for bit in bits {
        if kept >> 62 == 0 {
            kept = kept << 1 | bit;
        } else {
            kept |= bit;
            dropped = dropped.saturating_add(1);
        }
    }
    if kept == 0 {
        return 0.0;
    }
    kept as f64 * 2.0_f64.powi(dropped)
}

/// A `0x`, `0o` or `0b` literal: its value, or NaN when a digit is wrong or
/// there is none. `None` when the text has no such prefix.
fn prefixed_integer(text: &str) -> Option<f64> {
    let (digit_bits, digits) = match text.get(..2)? {
        "0x" | "0X" => (4, &text[2..]),
        "0o" | "0O" => (3, &text[2..]),
        "0b" | "0B" => (1, &text[2..]),
        _ => return None,
    };
    let values: Option<Vec<u32>> = digits
        .chars()
        .map(|c| c.to_digit(1 << digit_bits))
        .collect();
    let Some(values) = values.filter(|values| !values.is_empty()) else {
        return Some(f64::NAN);
    };
    let bits = values.iter().flat_map(|value| {
        (0..digit_bits)
            .rev()
            .map(move |at| u64::from(value >> at & 1))
    });
    Some(double_from_bits(bits))
}

/// `Number(text)`: white space trimmed, an empty string 0, a decimal, hex,
/// octal or binary literal its value, and anything else NaN.
pub fn string_to_number(text: &str) -> f64 {
    let text = trim(text);
    if text.is_empty() {
        return 0.0;
    }
    if let Some(value) = prefixed_integer(text) {
        return value;
    }
    let (sign, unsigned) = match text.as_bytes()[0] {
        b'-' => (-1.0, &text[1..]),
        b'+' => (1.0, &text[1..]),
        _ => (1.0, text),
    };
    if unsigned == "Infinity" {
        return sign * f64::INFINITY;
    }
    if !is_decimal_literal(unsigned) {
        return f64::NAN;
    }
    sign * unsigned.parse::<f64>().unwrap_or(f64::NAN)
}

/// `Number.isInteger(x)`.
pub fn is_integer(x: f64) -> bool {
    x.is_finite() && x.trunc() == x
}

/// `Number.isSafeInteger(x)`.
pub fn is_safe_integer(x: f64) -> bool {
    is_integer(x) && x.abs() <= MAX_SAFE_INTEGER
}

/// `Math.round(x)`: the nearest integer, a tie going up. A negative number
/// that rounds to zero gives -0, as JavaScript's does.
pub fn round(x: f64) -> f64 {
    if !x.is_finite() || x == 0.0 {
        return x;
    }
    let floor = x.floor();
    let rounded = if x - floor >= 0.5 { floor + 1.0 } else { floor };
    if rounded == 0.0 {
        return 0.0_f64.copysign(x);
    }
    rounded
}

/// The names every plain JavaScript object answers to without having them.
const OBJECT_PROTOTYPE_KEYS: [&str; 12] = [
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
    "__proto__",
    "constructor",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toLocaleString",
    "toString",
    "valueOf",
];

/// The member a plain object lookup of `key` finds on `Object.prototype`, by
/// its name.
pub fn object_prototype_member(key: &str) -> Option<&'static str> {
    OBJECT_PROTOTYPE_KEYS
        .iter()
        .copied()
        .find(|member| *member == key)
}

/// `String(value)` of the member every JavaScript object inherits under
/// `key`: the `Object` function for `constructor`, `Object.prototype` for
/// `__proto__`, and a native method for the others.
pub fn inherited_member_text(key: &str) -> String {
    match key {
        "__proto__" => "[object Object]".to_string(),
        "constructor" => "function Object() { [native code] }".to_string(),
        method => format!("function {method}() {{ [native code] }}"),
    }
}

/// A JSON number as the double JavaScript reads it.
pub fn number_of(value: &Value) -> Option<f64> {
    match value {
        Value::Number(number) => number.as_f64(),
        _ => None,
    }
}

/// A double as a JSON number. A value JSON cannot carry (NaN, an infinity)
/// becomes null, as `JSON.stringify` writes it.
pub fn number_value(x: f64) -> Value {
    if is_safe_integer(x) && !(x == 0.0 && x.is_sign_negative()) {
        return Value::from(x as i64);
    }
    serde_json::Number::from_f64(x).map_or(Value::Null, Value::Number)
}

/// `typeof value`, for a value that came from JSON.
pub fn type_of(value: &Value) -> &'static str {
    match value {
        Value::Null | Value::Array(_) | Value::Object(_) => "object",
        Value::Bool(_) => "boolean",
        Value::Number(_) => "number",
        Value::String(_) => "string",
    }
}

/// Whether `if (value)` runs its branch.
pub fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(flag) => *flag,
        Value::Number(number) => number.as_f64().is_some_and(|x| x != 0.0 && !x.is_nan()),
        Value::String(text) => !text.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

/// `String(value)`, also what a template literal writes for it.
///
/// Not mirrored: an object with a key `toString` hides the function every
/// object inherits, and JavaScript then refuses the conversion. Here it reads
/// `[object Object]` like any other.
pub fn to_js_string(value: &Value) -> String {
    match value {
        Value::Null => "null".to_string(),
        Value::Bool(flag) => flag.to_string(),
        Value::Number(number) => number_to_string(number.as_f64().unwrap_or(f64::NAN)),
        Value::String(text) => text.clone(),
        Value::Array(items) => items
            .iter()
            .map(|item| match item {
                Value::Null => String::new(),
                other => to_js_string(other),
            })
            .collect::<Vec<String>>()
            .join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}

/// Whether a key is an array index, which JavaScript lists before the other
/// keys of an object and in numeric order.
fn array_index(key: &str) -> Option<u32> {
    if key.is_empty() || (key.len() > 1 && key.starts_with('0')) {
        return None;
    }
    if !key.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    key.parse::<u32>().ok().filter(|index| *index < u32::MAX)
}

/// The keys of an object in the order `Object.keys` gives them: array-index
/// keys first, ascending, then the others as they were written.
pub fn object_keys(object: &JsonObject) -> Vec<&String> {
    let mut indexed: Vec<(u32, &String)> = Vec::new();
    let mut named: Vec<&String> = Vec::new();
    for key in object.keys() {
        match array_index(key) {
            Some(index) => indexed.push((index, key)),
            None => named.push(key),
        }
    }
    if indexed.is_empty() {
        return named;
    }
    indexed.sort_by_key(|(index, _)| *index);
    indexed
        .into_iter()
        .map(|(_, key)| key)
        .chain(named)
        .collect()
}

/// `Object.entries(object)`, in `object_keys` order.
pub fn object_entries(object: &JsonObject) -> Vec<(&String, &Value)> {
    object_keys(object)
        .into_iter()
        .map(|key| (key, &object[key.as_str()]))
        .collect()
}

fn write_json_string(text: &str, out: &mut String) {
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{8}' => out.push_str("\\b"),
            '\u{9}' => out.push_str("\\t"),
            '\u{a}' => out.push_str("\\n"),
            '\u{c}' => out.push_str("\\f"),
            '\u{d}' => out.push_str("\\r"),
            c if c < ' ' => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
}

fn write_json_number(number: &serde_json::Number, out: &mut String) {
    match number.as_f64() {
        Some(x) if x.is_finite() => out.push_str(&number_to_string(x)),
        _ => out.push_str("null"),
    }
}

fn write_json_array(items: &[Value], out: &mut String) {
    out.push('[');
    for (index, item) in items.iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        write_json(item, out);
    }
    out.push(']');
}

fn write_json_object(object: &JsonObject, out: &mut String) {
    out.push('{');
    for (index, (key, item)) in object_entries(object).into_iter().enumerate() {
        if index > 0 {
            out.push(',');
        }
        write_json_string(key, out);
        out.push(':');
        write_json(item, out);
    }
    out.push('}');
}

fn write_json(value: &Value, out: &mut String) {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(flag) => out.push_str(if *flag { "true" } else { "false" }),
        Value::Number(number) => write_json_number(number, out),
        Value::String(text) => write_json_string(text, out),
        Value::Array(items) => write_json_array(items, out),
        Value::Object(object) => write_json_object(object, out),
    }
}

/// `JSON.stringify(value)`: numbers as JavaScript writes them (`5`, not
/// `5.0`; `1e+21`, not `1e21`) and keys in `Object.keys` order.
pub fn json_stringify(value: &Value) -> String {
    let mut out = String::new();
    write_json(value, &mut out);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_print_as_javascript_prints_them() {
        let cases: [(f64, &str); 12] = [
            (0.0, "0"),
            (-0.0, "0"),
            (5.0, "5"),
            (0.1, "0.1"),
            (0.30000000000000004, "0.30000000000000004"),
            (1e21, "1e+21"),
            (123456789012345680000.0, "123456789012345680000"),
            (1e-6, "0.000001"),
            (1e-7, "1e-7"),
            (1.5e-7, "1.5e-7"),
            (-2.5, "-2.5"),
            (f64::NAN, "NaN"),
        ];
        for (number, text) in cases {
            assert_eq!(number_to_string(number), text);
        }
    }

    #[test]
    fn to_fixed_sends_a_tie_away_from_zero() {
        assert_eq!(to_fixed(0.5, 0), "1");
        assert_eq!(to_fixed(2.5, 0), "3");
        assert_eq!(to_fixed(1.005, 2), "1.00");
        assert_eq!(to_fixed(0.25, 1), "0.3");
        assert_eq!(to_fixed(-0.001, 2), "-0.00");
        assert_eq!(to_fixed(0.0, 2), "0.00");
        assert_eq!(to_fixed(9.995, 2), "9.99");
        assert_eq!(to_fixed(99.5, 0), "100");
        assert_eq!(to_fixed(1e21, 2), "1e+21");
    }

    #[test]
    fn number_from_text_follows_javascript() {
        assert_eq!(string_to_number(" 12.5 "), 12.5);
        assert_eq!(string_to_number(""), 0.0);
        assert_eq!(string_to_number("0x10"), 16.0);
        assert_eq!(string_to_number("-Infinity"), f64::NEG_INFINITY);
        assert!(string_to_number("inf").is_nan());
        assert!(string_to_number("12px").is_nan());
        assert!(string_to_number("1_000").is_nan());
        assert_eq!(string_to_number(".5"), 0.5);
        assert_eq!(string_to_number("5."), 5.0);
    }

    #[test]
    fn json_text_matches_javascript() {
        let value: Value =
            serde_json::from_str(r#"{"b":5.0,"a":[1e21,"q\"\n"],"2":null,"1":true}"#).unwrap();
        assert_eq!(
            json_stringify(&value),
            r#"{"1":true,"2":null,"b":5,"a":[1e+21,"q\"\n"]}"#
        );
    }
}
