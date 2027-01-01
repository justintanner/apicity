//! JSON exactly as JavaScript reads and writes it.
//!
//! The TypeScript package rewrites request and response bodies with
//! `JSON.parse` and `JSON.stringify`, and a recording is compared byte for
//! byte with what those wrote. `serde_json` differs from V8 in four places,
//! all handled here:
//!
//! - numbers: every JSON number is a double in JavaScript, so `5.0` is written
//!   `5`, `1e21` is written `1e+21` and an integer beyond 2^53 is rounded;
//! - key order: an object lists its array-index keys (`"0"`, `"17"`) first, in
//!   ascending order, then the rest in insertion order;
//! - nesting: `serde_json` stops at 128 levels, this reader at
//!   [`MAX_DEPTH`];
//! - an unpaired surrogate escape (`"\ud83d"`) is a parse error to
//!   `serde_json`. JavaScript keeps the lone half. A Rust string cannot hold
//!   one, so it is read as U+FFFD here: the document still parses, and every
//!   rule that reads the parsed value still runs.

use std::cmp::Ordering;

use serde::Serialize;
use serde_json::{Map, Number, Value};

/// The deepest nesting [`parse`] accepts. V8 has no fixed limit; the rules
/// that walk a parsed body recurse, so this keeps them inside a thread's stack.
pub const MAX_DEPTH: usize = 512;

/// The largest integer a double holds exactly: 2^53.
const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_992;

/// Why a text is not JSON, and the byte offset where reading stopped.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JsonError {
    pub message: &'static str,
    pub offset: usize,
}

impl std::fmt::Display for JsonError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{} at byte {}", self.message, self.offset)
    }
}

impl std::error::Error for JsonError {}

/// `JSON.parse(text)`.
///
/// Objects come back in JavaScript key order, a repeated key keeps its first
/// position and its last value, and `-0` stays a float so it prints as `0`.
pub fn parse(text: &str) -> Result<Value, JsonError> {
    let mut reader = Reader {
        text,
        bytes: text.as_bytes(),
        at: 0,
    };
    reader.skip_space();
    let value = reader.value(0)?;
    reader.skip_space();
    if reader.at != reader.bytes.len() {
        return Err(reader.error("unexpected text after the JSON value"));
    }
    Ok(value)
}

struct Reader<'a> {
    text: &'a str,
    bytes: &'a [u8],
    at: usize,
}

impl Reader<'_> {
    fn error(&self, message: &'static str) -> JsonError {
        JsonError {
            message,
            offset: self.at,
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.at).copied()
    }

    fn skip_space(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\t' | b'\n' | b'\r')) {
            self.at += 1;
        }
    }

    fn value(&mut self, depth: usize) -> Result<Value, JsonError> {
        match self.peek() {
            Some(b'{') => self.object(depth),
            Some(b'[') => self.array(depth),
            Some(b'"') => {
                self.at += 1;
                self.string().map(Value::String)
            }
            Some(b'-' | b'0'..=b'9') => self.number(),
            Some(b't') => self.literal("true", Value::Bool(true)),
            Some(b'f') => self.literal("false", Value::Bool(false)),
            Some(b'n') => self.literal("null", Value::Null),
            Some(_) => Err(self.error("unexpected character")),
            None => Err(self.error("unexpected end of JSON input")),
        }
    }

    fn literal(&mut self, word: &str, value: Value) -> Result<Value, JsonError> {
        if !self.bytes[self.at..].starts_with(word.as_bytes()) {
            return Err(self.error("unexpected token"));
        }
        self.at += word.len();
        Ok(value)
    }

    fn array(&mut self, depth: usize) -> Result<Value, JsonError> {
        if depth >= MAX_DEPTH {
            return Err(self.error("JSON is nested too deeply"));
        }
        self.at += 1;
        let mut items: Vec<Value> = Vec::new();
        self.skip_space();
        if self.peek() == Some(b']') {
            self.at += 1;
            return Ok(Value::Array(items));
        }
        loop {
            self.skip_space();
            items.push(self.value(depth + 1)?);
            self.skip_space();
            match self.peek() {
                Some(b',') => self.at += 1,
                Some(b']') => {
                    self.at += 1;
                    return Ok(Value::Array(items));
                }
                _ => return Err(self.error("expected ',' or ']' in an array")),
            }
        }
    }

    fn object(&mut self, depth: usize) -> Result<Value, JsonError> {
        if depth >= MAX_DEPTH {
            return Err(self.error("JSON is nested too deeply"));
        }
        self.at += 1;
        let mut map: Map<String, Value> = Map::new();
        self.skip_space();
        if self.peek() == Some(b'}') {
            self.at += 1;
            return Ok(Value::Object(map));
        }
        loop {
            self.skip_space();
            if self.peek() != Some(b'"') {
                return Err(self.error("expected a string key in an object"));
            }
            self.at += 1;
            let key = self.string()?;
            self.skip_space();
            if self.peek() != Some(b':') {
                return Err(self.error("expected ':' after an object key"));
            }
            self.at += 1;
            self.skip_space();
            let value = self.value(depth + 1)?;
            set(&mut map, key, value);
            self.skip_space();
            match self.peek() {
                Some(b',') => self.at += 1,
                Some(b'}') => {
                    self.at += 1;
                    return Ok(Value::Object(map));
                }
                _ => return Err(self.error("expected ',' or '}' in an object")),
            }
        }
    }

    /// Reads a string whose opening quote is already consumed.
    fn string(&mut self) -> Result<String, JsonError> {
        let mut out = String::new();
        let mut start = self.at;
        loop {
            match self.peek() {
                None => return Err(self.error("unterminated string")),
                Some(b'"') => {
                    out.push_str(&self.text[start..self.at]);
                    self.at += 1;
                    return Ok(out);
                }
                Some(b'\\') => {
                    out.push_str(&self.text[start..self.at]);
                    self.at += 1;
                    self.escape(&mut out)?;
                    start = self.at;
                }
                Some(0..=0x1f) => return Err(self.error("control character in a string")),
                Some(_) => self.at += 1,
            }
        }
    }

    fn escape(&mut self, out: &mut String) -> Result<(), JsonError> {
        let Some(byte) = self.peek() else {
            return Err(self.error("unterminated string"));
        };
        self.at += 1;
        let plain = match byte {
            b'"' => '"',
            b'\\' => '\\',
            b'/' => '/',
            b'b' => '\u{8}',
            b'f' => '\u{c}',
            b'n' => '\n',
            b'r' => '\r',
            b't' => '\t',
            b'u' => return self.unicode_escape(out),
            _ => {
                self.at -= 1;
                return Err(self.error("bad escaped character in a string"));
            }
        };
        out.push(plain);
        Ok(())
    }

    /// Reads the four digits of `\uXXXX`, joining a surrogate pair. A half
    /// with no partner becomes U+FFFD (see the module note).
    fn unicode_escape(&mut self, out: &mut String) -> Result<(), JsonError> {
        let unit = self.hex4()?;
        if !(0xd800..0xe000).contains(&unit) {
            out.push(char::from_u32(unit).unwrap_or('\u{fffd}'));
            return Ok(());
        }
        let low = self.following_low_surrogate();
        match (unit < 0xdc00, low) {
            (true, Some(low)) => {
                self.at += 6;
                let scalar = 0x10000 + ((unit - 0xd800) << 10) + (low - 0xdc00);
                out.push(char::from_u32(scalar).unwrap_or('\u{fffd}'));
            }
            _ => out.push('\u{fffd}'),
        }
        Ok(())
    }

    fn hex4(&mut self) -> Result<u32, JsonError> {
        let Some(digits) = self.bytes.get(self.at..self.at + 4) else {
            return Err(self.error("bad Unicode escape in a string"));
        };
        let mut unit: u32 = 0;
        for digit in digits {
            let Some(value) = (*digit as char).to_digit(16) else {
                return Err(self.error("bad Unicode escape in a string"));
            };
            unit = unit * 16 + value;
        }
        self.at += 4;
        Ok(unit)
    }

    /// The low surrogate of a `\uXXXX` escape starting at the cursor, if one
    /// is there. The cursor does not move.
    fn following_low_surrogate(&self) -> Option<u32> {
        let rest = self.bytes.get(self.at..self.at + 6)?;
        if rest[0] != b'\\' || rest[1] != b'u' {
            return None;
        }
        let mut unit: u32 = 0;
        for digit in &rest[2..] {
            unit = unit * 16 + (*digit as char).to_digit(16)?;
        }
        (0xdc00..0xe000).contains(&unit).then_some(unit)
    }

    fn digits(&mut self) -> bool {
        let start = self.at;
        while matches!(self.peek(), Some(b'0'..=b'9')) {
            self.at += 1;
        }
        self.at > start
    }

    fn number(&mut self) -> Result<Value, JsonError> {
        let start = self.at;
        if self.peek() == Some(b'-') {
            self.at += 1;
        }
        match self.peek() {
            Some(b'0') => self.at += 1,
            Some(b'1'..=b'9') => {
                self.digits();
            }
            _ => return Err(self.error("no number after a minus sign")),
        }
        let mut integral = true;
        if self.peek() == Some(b'.') {
            integral = false;
            self.at += 1;
            if !self.digits() {
                return Err(self.error("unterminated fractional number"));
            }
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            integral = false;
            self.at += 1;
            if matches!(self.peek(), Some(b'+' | b'-')) {
                self.at += 1;
            }
            if !self.digits() {
                return Err(self.error("exponent part is missing a number"));
            }
        }
        Ok(number_value(&self.text[start..self.at], integral))
    }
}

/// The value of one number literal. An integer that fits 64 bits keeps its
/// digits in memory; [`stringify`] rounds it as JavaScript would. A literal
/// past the range of a double is `Infinity` in JavaScript, which
/// `JSON.stringify` writes as `null`, so it is null here.
fn number_value(literal: &str, integral: bool) -> Value {
    if integral && literal != "-0" {
        if let Ok(unsigned) = literal.parse::<u64>() {
            return Value::Number(unsigned.into());
        }
        if let Ok(signed) = literal.parse::<i64>() {
            return Value::Number(signed.into());
        }
    }
    literal
        .parse::<f64>()
        .ok()
        .and_then(Number::from_f64)
        .map_or(Value::Null, Value::Number)
}

/// The array index a key spells, if it is one: `"0"` and `"17"` are, `"017"`,
/// `"-1"` and `"4294967295"` are not. JavaScript lists such keys first.
pub fn array_index(key: &str) -> Option<u32> {
    let bytes = key.as_bytes();
    if bytes.is_empty() || bytes.len() > 10 {
        return None;
    }
    if bytes.len() > 1 && bytes[0] == b'0' {
        return None;
    }
    if !bytes.iter().all(u8::is_ascii_digit) {
        return None;
    }
    let value: u64 = key.parse().ok()?;
    (value < u64::from(u32::MAX)).then_some(value as u32)
}

/// `object[key] = value`: an existing key keeps its place, a new array-index
/// key goes among the leading index keys in ascending order, and any other new
/// key goes last.
pub fn set(map: &mut Map<String, Value>, key: String, value: Value) {
    if let Some(slot) = map.get_mut(&key) {
        *slot = value;
        return;
    }
    let Some(index) = array_index(&key) else {
        map.insert(key, value);
        return;
    };
    let position = map
        .keys()
        .take_while(|other| array_index(other).is_some_and(|other| other < index))
        .count();
    map.shift_insert(position, key, value);
}

/// Puts every object of `value` in JavaScript key order, at any depth. A value
/// from [`parse`] is already in that order; one from `serde_json` may not be.
pub fn js_order(value: &mut Value) {
    match value {
        Value::Array(items) => items.iter_mut().for_each(js_order),
        Value::Object(map) => {
            if needs_reordering(map) {
                let entries = std::mem::take(map);
                for (key, item) in entries {
                    set(map, key, item);
                }
            }
            map.values_mut().for_each(js_order);
        }
        _ => {}
    }
}

/// True when an array-index key sits after a named key or out of order.
fn needs_reordering(map: &Map<String, Value>) -> bool {
    let mut previous: Option<u32> = None;
    let mut named_seen = false;
    for key in map.keys() {
        match array_index(key) {
            None => named_seen = true,
            Some(index) => {
                if named_seen || previous.is_some_and(|previous| previous > index) {
                    return true;
                }
                previous = Some(index);
            }
        }
    }
    false
}

/// An object's entries as JavaScript enumerates them.
pub fn js_entries(map: &Map<String, Value>) -> Vec<(&String, &Value)> {
    if !needs_reordering(map) {
        return map.iter().collect();
    }
    let mut indexed: Vec<(u32, &String, &Value)> = Vec::new();
    let mut named: Vec<(&String, &Value)> = Vec::new();
    for (key, value) in map {
        match array_index(key) {
            Some(index) => indexed.push((index, key, value)),
            None => named.push((key, value)),
        }
    }
    indexed.sort_by_key(|entry| entry.0);
    indexed
        .into_iter()
        .map(|(_, key, value)| (key, value))
        .chain(named)
        .collect()
}

/// Orders two strings as JavaScript's default sort does: by UTF-16 code unit.
/// UTF-8 byte order differs for a character above U+FFFF against one in
/// U+E000..U+FFFF.
pub fn cmp_utf16(left: &str, right: &str) -> Ordering {
    if left.is_ascii() && right.is_ascii() {
        return left.cmp(right);
    }
    left.encode_utf16().cmp(right.encode_utf16())
}

/// An object's entries sorted by key, as `Object.keys(value).sort()` lists
/// them.
fn sorted_entries(map: &Map<String, Value>) -> Vec<(&String, &Value)> {
    let mut entries: Vec<(&String, &Value)> = map.iter().collect();
    entries.sort_by(|left, right| cmp_utf16(left.0, right.0));
    entries
}

/// An object's entries as they come out of `JSON.parse(stableStringify(x))`:
/// sorted by key, then array-index keys moved to the front in numeric order.
fn sorted_js_entries(map: &Map<String, Value>) -> Vec<(&String, &Value)> {
    let mut indexed: Vec<(u32, &String, &Value)> = Vec::new();
    let mut named: Vec<(&String, &Value)> = Vec::new();
    for (key, value) in map {
        match array_index(key) {
            Some(index) => indexed.push((index, key, value)),
            None => named.push((key, value)),
        }
    }
    indexed.sort_by_key(|entry| entry.0);
    named.sort_by(|left, right| cmp_utf16(left.0, right.0));
    indexed
        .into_iter()
        .map(|(_, key, value)| (key, value))
        .chain(named)
        .collect()
}

/// `Number.prototype.toString()` for a double, as `JSON.stringify` writes a
/// number: `null` when it is not finite.
pub fn number_to_string(value: f64) -> String {
    if value == 0.0 {
        return "0".to_string();
    }
    if !value.is_finite() {
        return "null".to_string();
    }
    let (digits, point) = shortest_digits(value.abs());
    let count = digits.len() as i32;
    let mut out = String::with_capacity(digits.len() + 8);
    if value < 0.0 {
        out.push('-');
    }
    if count <= point && point <= 21 {
        out.push_str(&digits);
        out.extend(std::iter::repeat_n('0', (point - count) as usize));
    } else if 0 < point && point <= 21 {
        out.push_str(&digits[..point as usize]);
        out.push('.');
        out.push_str(&digits[point as usize..]);
    } else if -6 < point && point <= 0 {
        out.push_str("0.");
        out.extend(std::iter::repeat_n('0', (-point) as usize));
        out.push_str(&digits);
    } else {
        let exponent = point - 1;
        out.push_str(&digits[..1]);
        if count > 1 {
            out.push('.');
            out.push_str(&digits[1..]);
        }
        out.push('e');
        out.push(if exponent < 0 { '-' } else { '+' });
        out.push_str(&exponent.abs().to_string());
    }
    out
}

/// The shortest digits that read back as `value`, and where the decimal point
/// sits: the value is `0.DIGITS × 10^point`. Rust's `{:e}` prints exactly the
/// digits ECMAScript's `Number::toString` asks for.
fn shortest_digits(value: f64) -> (String, i32) {
    let text = format!("{value:e}");
    let (mantissa, exponent) = text.split_once('e').unwrap_or((&text, "0"));
    let digits: String = mantissa.chars().filter(char::is_ascii_digit).collect();
    let exponent: i32 = exponent.parse().unwrap_or(0);
    (digits, exponent + 1)
}

fn write_number(out: &mut String, number: &Number) {
    if let Some(unsigned) = number.as_u64() {
        if unsigned <= MAX_SAFE_INTEGER {
            out.push_str(&unsigned.to_string());
        } else {
            out.push_str(&number_to_string(unsigned as f64));
        }
        return;
    }
    if let Some(signed) = number.as_i64() {
        if signed.unsigned_abs() <= MAX_SAFE_INTEGER {
            out.push_str(&signed.to_string());
        } else {
            out.push_str(&number_to_string(signed as f64));
        }
        return;
    }
    out.push_str(&number_to_string(number.as_f64().unwrap_or(0.0)));
}

/// Writes `text` as a JSON string literal the way `JSON.stringify` quotes it.
pub fn write_string(out: &mut String, text: &str) {
    out.push('"');
    let mut start = 0;
    for (index, byte) in text.bytes().enumerate() {
        let escape: &str = match byte {
            b'"' => "\\\"",
            b'\\' => "\\\\",
            0x08 => "\\b",
            0x0c => "\\f",
            b'\n' => "\\n",
            b'\r' => "\\r",
            b'\t' => "\\t",
            0x00..=0x1f => "",
            _ => continue,
        };
        out.push_str(&text[start..index]);
        if escape.is_empty() {
            out.push_str(&format!("\\u{byte:04x}"));
        } else {
            out.push_str(escape);
        }
        start = index + 1;
    }
    out.push_str(&text[start..]);
    out.push('"');
}

/// `JSON.stringify(text)` for one string.
pub fn quote(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    write_string(&mut out, text);
    out
}

/// How a writer orders an object's keys.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum KeyOrder {
    /// As JavaScript enumerates the object.
    Js,
    /// `Object.keys(value).sort()`.
    Sorted,
    /// Sorted, then read back by `JSON.parse`.
    SortedThenJs,
}

fn ordered_entries(map: &Map<String, Value>, order: KeyOrder) -> Vec<(&String, &Value)> {
    match order {
        KeyOrder::Js => js_entries(map),
        KeyOrder::Sorted => sorted_entries(map),
        KeyOrder::SortedThenJs => sorted_js_entries(map),
    }
}

fn write_compact(out: &mut String, value: &Value, order: KeyOrder) {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(true) => out.push_str("true"),
        Value::Bool(false) => out.push_str("false"),
        Value::Number(number) => write_number(out, number),
        Value::String(text) => write_string(out, text),
        Value::Array(items) => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_compact(out, item, order);
            }
            out.push(']');
        }
        Value::Object(map) => {
            out.push('{');
            for (index, (key, item)) in ordered_entries(map, order).into_iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_string(out, key);
                out.push(':');
                write_compact(out, item, order);
            }
            out.push('}');
        }
    }
}

fn write_indent(out: &mut String, depth: usize) {
    out.push('\n');
    out.extend(std::iter::repeat_n(' ', depth * 2));
}

fn write_pretty(out: &mut String, value: &Value, order: KeyOrder, depth: usize) {
    match value {
        Value::Array(items) if !items.is_empty() => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_indent(out, depth + 1);
                write_pretty(out, item, order, depth + 1);
            }
            write_indent(out, depth);
            out.push(']');
        }
        Value::Object(map) if !map.is_empty() => {
            out.push('{');
            for (index, (key, item)) in ordered_entries(map, order).into_iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_indent(out, depth + 1);
                write_string(out, key);
                out.push_str(": ");
                write_pretty(out, item, order, depth + 1);
            }
            write_indent(out, depth);
            out.push('}');
        }
        scalar_or_empty => write_compact(out, scalar_or_empty, order),
    }
}

/// `JSON.stringify(value)`.
pub fn stringify(value: &Value) -> String {
    let mut out = String::new();
    write_compact(&mut out, value, KeyOrder::Js);
    out
}

/// `JSON.stringify(value, null, 2)`.
pub fn stringify_pretty(value: &Value) -> String {
    let mut out = String::new();
    write_pretty(&mut out, value, KeyOrder::Js, 0);
    out
}

/// The package's `stableStringify`, which is also what Polly's
/// `fast-json-stable-stringify` writes for plain data: compact, with every
/// object's keys sorted by UTF-16 code unit.
pub fn stable_stringify(value: &Value) -> String {
    let mut out = String::new();
    write_compact(&mut out, value, KeyOrder::Sorted);
    out
}

/// `JSON.stringify(JSON.parse(stableStringify(value)), null, 2)`: the text
/// Polly's file persister writes, before its trailing newline.
pub fn stable_stringify_pretty(value: &Value) -> String {
    let mut out = String::new();
    write_pretty(&mut out, value, KeyOrder::SortedThenJs, 0);
    out
}

/// `JSON.stringify(value)` for a typed value.
pub fn to_string<T: Serialize>(value: &T) -> Result<String, serde_json::Error> {
    Ok(stringify(&serde_json::to_value(value)?))
}

/// `JSON.stringify(value, null, 2)` for a typed value.
pub fn to_string_pretty<T: Serialize>(value: &T) -> Result<String, serde_json::Error> {
    Ok(stringify_pretty(&serde_json::to_value(value)?))
}

/// True when two JSON values mean the same: object key order is ignored and
/// numbers compare by value, so `5` equals `5.0`.
pub fn same_json(left: &Value, right: &Value) -> bool {
    match (left, right) {
        (Value::Number(left), Value::Number(right)) => same_number(left, right),
        (Value::Array(left), Value::Array(right)) => {
            left.len() == right.len() && left.iter().zip(right).all(|(l, r)| same_json(l, r))
        }
        (Value::Object(left), Value::Object(right)) => {
            left.len() == right.len()
                && left
                    .iter()
                    .all(|(key, item)| right.get(key).is_some_and(|other| same_json(item, other)))
        }
        (left, right) => left == right,
    }
}

fn same_number(left: &Number, right: &Number) -> bool {
    if left == right {
        return true;
    }
    let mut left_text = String::new();
    let mut right_text = String::new();
    write_number(&mut left_text, left);
    write_number(&mut right_text, right);
    left_text == right_text
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn round_trip(text: &str) -> String {
        stringify(&parse(text).unwrap())
    }

    #[test]
    fn numbers_print_as_javascript_prints_them() {
        let cases = [
            ("5.0", "5"),
            ("0.1", "0.1"),
            ("-0.5", "-0.5"),
            ("-0", "0"),
            ("-0.0", "0"),
            ("1e21", "1e+21"),
            ("1e20", "100000000000000000000"),
            ("1.5e-7", "1.5e-7"),
            ("0.000001", "0.000001"),
            ("0.0000001", "1e-7"),
            ("1767323045678", "1767323045678"),
            ("1.0E2", "100"),
            ("9007199254740993", "9007199254740992"),
            ("12345678901234567890", "12345678901234567000"),
            ("-9223372036854775808", "-9223372036854776000"),
            ("123456789012345678901234567890", "1.2345678901234568e+29"),
            ("1.7976931348623157e308", "1.7976931348623157e+308"),
            ("5e-324", "5e-324"),
            ("0.30000000000000004", "0.30000000000000004"),
            ("123456.789", "123456.789"),
            ("1e999", "null"),
        ];
        for (input, expected) in cases {
            assert_eq!(round_trip(input), expected, "{input}");
        }
    }

    #[test]
    fn index_keys_lead_in_ascending_order() {
        assert_eq!(
            round_trip(r#"{"b":1,"10":2,"2":3,"a":4,"01":5,"4294967295":6,"4294967294":7}"#),
            r#"{"2":3,"10":2,"4294967294":7,"b":1,"a":4,"01":5,"4294967295":6}"#
        );
    }

    #[test]
    fn a_repeated_key_keeps_its_first_place_and_last_value() {
        assert_eq!(round_trip(r#"{"a":1,"b":2,"a":3}"#), r#"{"a":3,"b":2}"#);
        assert_eq!(
            round_trip(r#"{"__proto__":1,"x":2}"#),
            r#"{"__proto__":1,"x":2}"#
        );
    }

    #[test]
    fn strings_escape_like_json_stringify() {
        assert_eq!(
            stringify(&json!("a\"b\\c\n\u{1}\u{1f}\u{7f}é\u{2028}/")),
            "\"a\\\"b\\\\c\\n\\u0001\\u001f\u{7f}é\u{2028}/\""
        );
        assert_eq!(
            round_trip(r#""\u00e9\/\ud83d\ude00\b\f""#),
            "\"é/😀\\b\\f\""
        );
    }

    #[test]
    fn a_lone_surrogate_reads_as_the_replacement_character() {
        assert_eq!(round_trip(r#""a\ud83d""#), "\"a\u{fffd}\"");
        assert_eq!(round_trip(r#""\ude00b""#), "\"\u{fffd}b\"");
        assert_eq!(round_trip(r#""\ud83d\u0041""#), "\"\u{fffd}A\"");
    }

    #[test]
    fn what_javascript_rejects_is_rejected() {
        let bad = [
            "",
            " ",
            "{",
            "[1,]",
            "{\"a\":1,}",
            "01",
            "1.",
            ".5",
            "+1",
            "1e",
            "'a'",
            "nul",
            "\"\t\"",
            "\"\\x\"",
            "\"\\u12\"",
            "[1] 2",
            "{a:1}",
            "NaN",
            "\u{a0}1",
            "--1",
            "-",
        ];
        for text in bad {
            assert!(parse(text).is_err(), "{text:?}");
        }
        assert_eq!(
            parse(" \t\r\n[ 1 , { \"a\" : null } ] \n").unwrap(),
            json!([1, {"a": null}])
        );
    }

    #[test]
    fn nesting_stops_at_the_limit() {
        let fits = format!("{}{}", "[".repeat(MAX_DEPTH), "]".repeat(MAX_DEPTH));
        let deep = format!("{}{}", "[".repeat(MAX_DEPTH + 1), "]".repeat(MAX_DEPTH + 1));
        assert!(parse(&fits).is_ok());
        assert!(parse(&deep).is_err());
    }

    #[test]
    fn pretty_matches_two_space_json_stringify() {
        let value = parse(r#"{"a":[1,{"b":[]}],"c":{},"d":"x"}"#).unwrap();
        assert_eq!(
            stringify_pretty(&value),
            "{\n  \"a\": [\n    1,\n    {\n      \"b\": []\n    }\n  ],\n  \"c\": {},\n  \"d\": \"x\"\n}"
        );
        assert_eq!(stringify_pretty(&json!([])), "[]");
        assert_eq!(stringify_pretty(&json!("x")), "\"x\"");
    }

    #[test]
    fn stable_stringify_sorts_by_utf16_code_unit() {
        let value = parse(
            "{\"b\":1,\"a\":{\"z\":[{\"y\":1,\"x\":2}],\"10\":0,\"9\":0},\"\u{ff5e}\":2,\"😀\":3}",
        )
        .unwrap();
        assert_eq!(
            stable_stringify(&value),
            "{\"a\":{\"10\":0,\"9\":0,\"z\":[{\"x\":2,\"y\":1}]},\"b\":1,\"😀\":3,\"\u{ff5e}\":2}"
        );
        assert_eq!(
            stable_stringify_pretty(&parse(r#"{"b":1,"10":2,"9":3,"a":4}"#).unwrap()),
            "{\n  \"9\": 3,\n  \"10\": 2,\n  \"a\": 4,\n  \"b\": 1\n}"
        );
    }

    #[test]
    fn set_and_js_order_follow_object_semantics() {
        let mut map = Map::new();
        set(&mut map, "b".into(), json!(1));
        set(&mut map, "5".into(), json!(2));
        set(&mut map, "1".into(), json!(3));
        set(&mut map, "b".into(), json!(4));
        set(&mut map, "3".into(), json!(5));
        assert_eq!(
            stringify(&Value::Object(map)),
            r#"{"1":3,"3":5,"5":2,"b":4}"#
        );

        let mut loose: Value = serde_json::from_str(r#"{"b":{"2":0,"1":0},"0":1}"#).unwrap();
        assert_eq!(stringify(&loose), r#"{"0":1,"b":{"1":0,"2":0}}"#);
        js_order(&mut loose);
        let keys: Vec<&String> = loose.as_object().unwrap().keys().collect();
        assert_eq!(keys, ["0", "b"]);
    }

    #[test]
    fn same_json_ignores_key_order_and_number_spelling() {
        assert!(same_json(
            &json!({"a": 1, "b": [2.0]}),
            &json!({"b": [2], "a": 1.0})
        ));
        assert!(!same_json(&json!({"a": 1}), &json!({"a": 1, "b": null})));
        assert!(!same_json(&json!([1, 2]), &json!([2, 1])));
    }
}
