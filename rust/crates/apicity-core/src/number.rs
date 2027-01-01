//! `Number(…)` and back: how JavaScript reads a number from text or from
//! another value, and how one is written into JSON.

use serde_json::{Number, Value};

use crate::json::{f64_to_js_string, js_coerce, js_trim};

/// The digits of a `0x`, `0o` or `0b` literal and its radix.
pub fn radix_literal(text: &str) -> Option<(u32, &str)> {
    let prefix = text.get(..2)?;
    let radix = match prefix {
        "0x" | "0X" => 16,
        "0o" | "0O" => 8,
        "0b" | "0B" => 2,
        _ => return None,
    };
    Some((radix, &text[2..]))
}

/// The value of radix digits as a double, or `NaN` when there are none or
/// one is not a digit. Up to 2^128 the rounding is exact.
fn radix_value(radix: u32, digits: &str) -> f64 {
    if digits.is_empty() || !digits.chars().all(|ch| ch.is_digit(radix)) {
        return f64::NAN;
    }
    match u128::from_str_radix(digits, radix) {
        Ok(value) => value as f64,
        Err(_) => digits.chars().fold(0.0, |total, ch| {
            total * radix as f64 + ch.to_digit(radix).unwrap_or(0) as f64
        }),
    }
}

/// The length of the leading run of ASCII digits.
fn digit_run(text: &str) -> usize {
    text.bytes().take_while(u8::is_ascii_digit).count()
}

/// Whether `text` is a decimal literal as `Number(text)` reads one: an
/// optional sign, digits with at most one point, an optional exponent.
fn is_decimal_literal(text: &str) -> bool {
    let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
    let whole = digit_run(unsigned);
    let after_whole = &unsigned[whole..];
    let (fraction, after_fraction) = match after_whole.strip_prefix('.') {
        Some(rest) => (digit_run(rest), &rest[digit_run(rest)..]),
        None => (0, after_whole),
    };
    if whole == 0 && fraction == 0 {
        return false;
    }
    let Some(exponent) = after_fraction.strip_prefix(['e', 'E']) else {
        return after_fraction.is_empty();
    };
    let exponent = exponent.strip_prefix(['+', '-']).unwrap_or(exponent);
    !exponent.is_empty() && digit_run(exponent) == exponent.len()
}

/// `Number(text)`.
pub fn text_to_number(text: &str) -> f64 {
    let trimmed = js_trim(text);
    if trimmed.is_empty() {
        return 0.0;
    }
    if let Some((radix, digits)) = radix_literal(trimmed) {
        return radix_value(radix, digits);
    }
    match trimmed {
        "Infinity" | "+Infinity" => return f64::INFINITY,
        "-Infinity" => return f64::NEG_INFINITY,
        _ => {}
    }
    if !is_decimal_literal(trimmed) {
        return f64::NAN;
    }
    trimmed.parse().unwrap_or(f64::NAN)
}

/// A JSON number as the double JavaScript holds.
pub fn from_json(number: &Number) -> f64 {
    number.as_f64().unwrap_or(f64::NAN)
}

/// `Number(value)`: what arithmetic and comparison make of a value; an
/// absent one is `undefined`.
pub fn js_number(value: Option<&Value>) -> f64 {
    match value {
        None | Some(Value::Object(_)) => f64::NAN,
        Some(Value::Null) => 0.0,
        Some(Value::Bool(flag)) => f64::from(u8::from(*flag)),
        Some(Value::Number(number)) => from_json(number),
        Some(Value::String(text)) => text_to_number(text),
        Some(array @ Value::Array(_)) => text_to_number(&js_coerce(array)),
    }
}

/// A number as `JSON.stringify` then `JSON.parse` leave it: `5.0` is the
/// integer `5`, `-0` is `0`, and what is not finite is `null`.
pub fn number_value(number: f64) -> Value {
    serde_json::from_str(&f64_to_js_string(number)).unwrap_or(Value::Null)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn text_to_number_reads_what_number_reads() {
        assert_eq!(text_to_number(" 0.5 "), 0.5);
        assert_eq!(text_to_number(""), 0.0);
        assert_eq!(text_to_number("0x10"), 16.0);
        assert_eq!(text_to_number("0b11"), 3.0);
        assert_eq!(text_to_number("5e-1"), 0.5);
        assert_eq!(text_to_number(".5"), 0.5);
        assert_eq!(text_to_number("5."), 5.0);
        assert_eq!(text_to_number("+5"), 5.0);
        assert_eq!(text_to_number("Infinity"), f64::INFINITY);
        assert_eq!(text_to_number("-Infinity"), f64::NEG_INFINITY);
        assert_eq!(text_to_number("Infinity "), f64::INFINITY);
        assert_eq!(text_to_number("\u{a0}12\u{feff}"), 12.0);
        assert_eq!(text_to_number("0o17"), 15.0);
        assert_eq!(text_to_number("0X1F"), 31.0);
        assert_eq!(text_to_number("0x1fffffffffffff1"), 144115188075855860.0);
        for junk in [
            "abc", "0.5.1", "inf", "nan", "infinity", "1e", "-0x10", "0x", "1_0", ".", "+", "e5",
        ] {
            assert!(text_to_number(junk).is_nan(), "{junk}");
        }
    }

    #[test]
    fn js_number_follows_number_coercion() {
        assert_eq!(js_number(Some(&json!(true))), 1.0);
        assert_eq!(js_number(Some(&json!(null))), 0.0);
        assert_eq!(js_number(Some(&json!([0.5]))), 0.5);
        assert_eq!(js_number(Some(&json!([]))), 0.0);
        assert!(js_number(Some(&json!([1, 2]))).is_nan());
        assert!(js_number(Some(&json!({}))).is_nan());
        assert!(js_number(None).is_nan());
    }

    #[test]
    fn number_value_is_what_json_keeps() {
        assert_eq!(number_value(5.0), json!(5));
        assert_eq!(number_value(-0.0), json!(0));
        assert_eq!(number_value(1.5), json!(1.5));
        assert_eq!(number_value(1e21), json!(1e21));
        assert_eq!(number_value(1024.0).to_string(), "1024");
        assert_eq!(number_value(f64::NAN), Value::Null);
        assert_eq!(number_value(f64::INFINITY), Value::Null);
    }

    /// `93.1 + 0.1` in JavaScript: read with one bit off, an order's amount
    /// is signed as another amount.
    #[test]
    fn a_number_is_read_to_its_last_bit() {
        let read: f64 = serde_json::from_str("93.19999999999999").unwrap();
        assert_eq!(read.to_bits(), (93.1_f64 + 0.1).to_bits());
    }
}
