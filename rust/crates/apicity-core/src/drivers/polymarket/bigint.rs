//! JavaScript's `BigInt`, as far as an order needs it.
//!
//! The provider turns the token id, the amounts and the timestamp into
//! `BigInt`s before signing. A token id is a 77-digit string, a caller may
//! write it in hex, and when it does not fit 256 bits viem's error quotes
//! the whole number, so the integer here is as long as the caller made it.

use serde_json::Value;

use crate::error::Result;
use crate::json::{js_coerce, js_trim};

use super::errors::{range_error, syntax_error, type_error};
use super::js::Js;
use super::number;

/// One EVM word: a 256-bit unsigned integer, big-endian.
pub type Word = [u8; 32];

/// A signed integer of any size: its sign and its magnitude in 32-bit
/// limbs, least significant first, with no leading zero limb.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BigInt {
    negative: bool,
    limbs: Vec<u32>,
}

/// `limbs × factor + addend`, in place.
fn multiply_add(limbs: &mut Vec<u32>, factor: u32, addend: u32) {
    let mut carry = addend as u64;
    for limb in limbs.iter_mut() {
        let value = *limb as u64 * factor as u64 + carry;
        *limb = value as u32;
        carry = value >> 32;
    }
    if carry > 0 {
        limbs.push(carry as u32);
    }
}

/// Divide `limbs` by `divisor` in place and return the remainder.
fn divide(limbs: &mut Vec<u32>, divisor: u32) -> u32 {
    let mut remainder = 0u64;
    for limb in limbs.iter_mut().rev() {
        let value = (remainder << 32) | *limb as u64;
        *limb = (value / divisor as u64) as u32;
        remainder = value % divisor as u64;
    }
    while limbs.last() == Some(&0) {
        limbs.pop();
    }
    remainder as u32
}

/// The limbs of a 64-bit magnitude.
fn limbs_of(value: u64) -> Vec<u32> {
    vec![value as u32, (value >> 32) as u32]
}

/// `limbs × 2^bits`.
fn shift_left(limbs: &[u32], bits: u32) -> Vec<u32> {
    let whole = (bits / 32) as usize;
    let part = bits % 32;
    let mut out = vec![0u32; whole];
    let mut carry = 0u64;
    for limb in limbs {
        let value = ((*limb as u64) << part) | carry;
        out.push(value as u32);
        carry = value >> 32;
    }
    out.push(carry as u32);
    out
}

impl BigInt {
    /// Build a value, dropping leading zero limbs; zero has no sign.
    fn new(negative: bool, mut limbs: Vec<u32>) -> Self {
        while limbs.last() == Some(&0) {
            limbs.pop();
        }
        Self {
            negative: negative && !limbs.is_empty(),
            limbs,
        }
    }

    pub fn from_u64(value: u64) -> Self {
        Self::new(false, limbs_of(value))
    }

    pub fn from_i64(value: i64) -> Self {
        Self::new(value < 0, limbs_of(value.unsigned_abs()))
    }

    /// The exact value of a double that has no fraction.
    fn from_whole_f64(value: f64) -> Self {
        let bits = value.abs().to_bits();
        let exponent_bits = ((bits >> 52) & 0x7ff) as i32;
        let fraction = bits & ((1u64 << 52) - 1);
        let (mantissa, exponent) = if exponent_bits == 0 {
            (fraction, -1074)
        } else {
            (fraction | (1u64 << 52), exponent_bits - 1075)
        };
        let limbs = if exponent >= 0 {
            shift_left(&limbs_of(mantissa), exponent as u32)
        } else if exponent > -64 {
            limbs_of(mantissa >> exponent.unsigned_abs())
        } else {
            Vec::new()
        };
        Self::new(value < 0.0, limbs)
    }

    /// Unsigned digits in `radix`; `None` when there are none or one is not
    /// a digit of that radix.
    fn from_digits(digits: &str, radix: u32) -> Option<Self> {
        if digits.is_empty() {
            return None;
        }
        let mut limbs: Vec<u32> = Vec::new();
        for ch in digits.chars() {
            multiply_add(&mut limbs, radix, ch.to_digit(radix)?);
        }
        Some(Self::new(false, limbs))
    }

    /// `StringToBigInt`: what `BigInt(text)` accepts. Space around the
    /// literal is skipped, an empty string is zero, a decimal literal may
    /// carry a sign, and a `0x`, `0o` or `0b` literal may not.
    pub fn parse(text: &str) -> Option<Self> {
        let trimmed = js_trim(text);
        if trimmed.is_empty() {
            return Some(Self::from_u64(0));
        }
        if let Some((radix, digits)) = number::radix_literal(trimmed) {
            return Self::from_digits(digits, radix);
        }
        let negative = trimmed.starts_with('-');
        let digits = trimmed.strip_prefix(['+', '-']).unwrap_or(trimmed);
        let magnitude = Self::from_digits(digits, 10)?;
        Some(Self::new(negative, magnitude.limbs))
    }

    /// The value when it is between 0 and 255.
    pub fn as_byte(&self) -> Option<u8> {
        if self.negative || self.limbs.len() > 1 {
            return None;
        }
        u8::try_from(self.limbs.first().copied().unwrap_or(0)).ok()
    }

    /// The value as one EVM word; `None` when it is negative or needs more
    /// than 256 bits.
    pub fn to_word(&self) -> Option<Word> {
        if self.negative || self.limbs.len() > 8 {
            return None;
        }
        let mut word = [0u8; 32];
        for (index, limb) in self.limbs.iter().enumerate() {
            let end = 32 - index * 4;
            word[end - 4..end].copy_from_slice(&limb.to_be_bytes());
        }
        Some(word)
    }

    /// `value.toString()`: decimal digits, with a minus sign when negative.
    pub fn to_decimal(&self) -> String {
        let mut limbs = self.limbs.clone();
        let mut chunks: Vec<u32> = Vec::new();
        while !limbs.is_empty() {
            chunks.push(divide(&mut limbs, 1_000_000_000));
        }
        let Some(first) = chunks.pop() else {
            return "0".to_string();
        };
        let mut out = String::new();
        if self.negative {
            out.push('-');
        }
        out.push_str(&first.to_string());
        for chunk in chunks.iter().rev() {
            out.push_str(&format!("{chunk:09}"));
        }
        out
    }
}

/// The integer in a word, for an error message that quotes it.
pub fn word_to_decimal(word: &Word) -> String {
    let limbs: Vec<u32> = word
        .rchunks(4)
        .map(|chunk| u32::from_be_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .collect();
    BigInt::new(false, limbs).to_decimal()
}

/// A small unsigned integer as one EVM word.
pub fn word_of(value: u64) -> Word {
    let mut word = [0u8; 32];
    word[24..].copy_from_slice(&value.to_be_bytes());
    word
}

/// `BigInt(number)`: a JSON integer keeps every digit, and a double must
/// have no fraction.
fn from_number(number: &serde_json::Number) -> Result<BigInt> {
    if let Some(unsigned) = number.as_u64() {
        return Ok(BigInt::from_u64(unsigned));
    }
    if let Some(signed) = number.as_i64() {
        return Ok(BigInt::from_i64(signed));
    }
    let float = number::from_json(number);
    if !number::is_integer(float) {
        return Err(range_error(format!(
            "The number {} cannot be converted to a BigInt because it is not an integer",
            number::to_text(float)
        )));
    }
    Ok(BigInt::from_whole_f64(float))
}

/// `BigInt(text)`, with V8's message when the text is no integer literal.
fn from_string(text: &str) -> Result<BigInt> {
    BigInt::parse(text).ok_or_else(|| syntax_error(format!("Cannot convert {text} to a BigInt")))
}

/// `BigInt(value)` for any value a caller can write in JSON.
pub fn from_js(value: Js) -> Result<BigInt> {
    match value {
        None => Err(type_error("Cannot convert undefined to a BigInt")),
        Some(Value::Null) => Err(type_error("Cannot convert null to a BigInt")),
        Some(Value::Bool(flag)) => Ok(BigInt::from_u64(u64::from(*flag))),
        Some(Value::Number(number)) => from_number(number),
        Some(Value::String(text)) => from_string(text),
        Some(other) => from_string(&js_coerce(other)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const MAX_UINT256: &str =
        "115792089237316195423570985008687907853269984665640564039457584007913129639935";
    const TWO_POW_256: &str =
        "115792089237316195423570985008687907853269984665640564039457584007913129639936";

    fn decimal(value: Value) -> String {
        from_js(Some(&value)).unwrap().to_decimal()
    }

    fn message(value: Value) -> String {
        let error = from_js(Some(&value)).unwrap_err();
        format!("{}: {}", error.name.unwrap_or_default(), error.message)
    }

    /// Each row is what `BigInt(value).toString()` gives in Node 22.
    #[test]
    fn values_convert_as_bigint_converts_them() {
        assert_eq!(decimal(json!("1234567890")), "1234567890");
        assert_eq!(decimal(json!(" 12 ")), "12");
        assert_eq!(decimal(json!("12\n")), "12");
        assert_eq!(decimal(json!("\u{a0}12\u{feff}")), "12");
        assert_eq!(decimal(json!("")), "0");
        assert_eq!(decimal(json!("+5")), "5");
        assert_eq!(decimal(json!("-5")), "-5");
        assert_eq!(decimal(json!("-0")), "0");
        assert_eq!(decimal(json!("007")), "7");
        assert_eq!(decimal(json!("0x10")), "16");
        assert_eq!(decimal(json!("0XfF")), "255");
        assert_eq!(decimal(json!("0b101")), "5");
        assert_eq!(decimal(json!("0B11")), "3");
        assert_eq!(decimal(json!("0o17")), "15");
        assert_eq!(decimal(json!(true)), "1");
        assert_eq!(decimal(json!(false)), "0");
        assert_eq!(decimal(json!([])), "0");
        assert_eq!(decimal(json!([5])), "5");
        assert_eq!(decimal(json!([[7]])), "7");
        assert_eq!(decimal(json!(1e21)), "1000000000000000000000");
        assert_eq!(decimal(json!(-5)), "-5");
        assert_eq!(decimal(json!(MAX_UINT256)), MAX_UINT256);
        assert_eq!(decimal(json!(TWO_POW_256)), TWO_POW_256);
        assert_eq!(decimal(json!(format!("0x{}", "f".repeat(64)))), MAX_UINT256);
    }

    #[test]
    fn what_is_no_integer_raises_what_v8_raises() {
        assert_eq!(
            from_js(None).unwrap_err().message,
            "Cannot convert undefined to a BigInt"
        );
        assert_eq!(
            message(json!(null)),
            "TypeError: Cannot convert null to a BigInt"
        );
        assert_eq!(
            message(json!(1.5)),
            "RangeError: The number 1.5 cannot be converted to a BigInt because it is not an integer"
        );
        assert_eq!(
            message(json!(1e-7)),
            "RangeError: The number 1e-7 cannot be converted to a BigInt because it is not an integer"
        );
        for text in [
            "abc def", "1_000", "0x", "-0x10", "+", "1.0", "1e3", "0xzz", "١٢٣",
        ] {
            assert_eq!(
                message(json!(text)),
                format!("SyntaxError: Cannot convert {text} to a BigInt")
            );
        }
        assert_eq!(
            message(json!({})),
            "SyntaxError: Cannot convert [object Object] to a BigInt"
        );
    }

    #[test]
    fn a_word_holds_256_bits_and_no_more() {
        let max = BigInt::parse(MAX_UINT256).unwrap();
        assert_eq!(max.to_word(), Some([0xff; 32]));
        assert_eq!(BigInt::parse(TWO_POW_256).unwrap().to_word(), None);
        assert_eq!(BigInt::parse("-1").unwrap().to_word(), None);
        assert_eq!(BigInt::from_u64(137).to_word(), Some(word_of(137)));
        assert_eq!(word_to_decimal(&[0xff; 32]), MAX_UINT256);
        assert_eq!(word_to_decimal(&word_of(0)), "0");
        let salt = BigInt::from_u64(1_564_020_097_008);
        assert_eq!(
            hex::encode(salt.to_word().unwrap()),
            format!("{:064x}", 1_564_020_097_008u64)
        );
        assert_eq!(BigInt::from_u64(255).as_byte(), Some(255));
        assert_eq!(BigInt::from_u64(256).as_byte(), None);
        assert_eq!(BigInt::from_i64(-1).as_byte(), None);
    }
}
