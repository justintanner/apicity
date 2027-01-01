//! JavaScript's number rules, where the order arithmetic leans on them.
//!
//! An order's amounts come out of `Number.prototype.toString`, `toFixed`,
//! `Math.round` and plain double arithmetic. A digit of difference changes
//! the amount that is signed, so each rule is written out on the exact
//! binary value instead of trusting a formatter that merely looks alike.

use crate::json::f64_to_js_string;
pub use crate::number::{from_json, js_number as from_value, radix_literal};

/// `10 ** digits`, exact, for the digit counts the rounding table uses.
const POWERS_OF_TEN: [f64; 11] = [1.0, 10.0, 100.0, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10];

/// `10 ** digits`.
pub fn power_of_ten(digits: u32) -> f64 {
    POWERS_OF_TEN[digits as usize]
}

/// `Number.prototype.toString()`, `NaN` and the infinities included.
pub fn to_text(value: f64) -> String {
    if value.is_nan() {
        return "NaN".to_string();
    }
    if value.is_infinite() {
        let text = if value > 0.0 { "Infinity" } else { "-Infinity" };
        return text.to_string();
    }
    f64_to_js_string(value)
}

/// `Number.isInteger(value)`.
pub fn is_integer(value: f64) -> bool {
    value.is_finite() && value.fract() == 0.0
}

/// `Math.round(value)`: a half rounds up, toward positive infinity.
pub fn round(value: f64) -> f64 {
    let floor = value.floor();
    if value - floor >= 0.5 {
        floor + 1.0
    } else {
        floor
    }
}

/// A finite double as `mantissa × 2^exponent` with an integer mantissa.
fn decompose(value: f64) -> (u64, i32) {
    let bits = value.to_bits();
    let exponent_bits = ((bits >> 52) & 0x7ff) as i32;
    let fraction = bits & ((1u64 << 52) - 1);
    if exponent_bits == 0 {
        (fraction, -1074)
    } else {
        (fraction | (1u64 << 52), exponent_bits - 1075)
    }
}

/// `value × 10^digits` rounded to an integer, a half going up, computed on
/// the exact binary value. `value` is not negative and below 1e21, and
/// `digits` is at most nine, so every step fits 128 bits.
fn scaled_half_up(value: f64, digits: u32) -> u128 {
    let (mantissa, exponent) = decompose(value);
    let product = mantissa as u128 * 10u128.pow(digits);
    if exponent >= 0 {
        return product << exponent;
    }
    let shift = exponent.unsigned_abs();
    if shift >= 128 {
        return 0;
    }
    let quotient = product >> shift;
    let remainder = product & ((1u128 << shift) - 1);
    let half = 1u128 << (shift - 1);
    if remainder >= half {
        quotient + 1
    } else {
        quotient
    }
}

/// Put the decimal point `places` digits from the end of `digits`.
fn place_point(digits: &str, places: usize) -> String {
    if places == 0 {
        return digits.to_string();
    }
    let padded = format!("{digits:0>width$}", width = places + 1);
    let split = padded.len() - places;
    format!("{}.{}", &padded[..split], &padded[split..])
}

/// `value.toFixed(digits)` for `digits` up to nine.
pub fn to_fixed(value: f64, digits: u32) -> String {
    if value.is_nan() {
        return "NaN".to_string();
    }
    if value.abs() >= 1e21 {
        return to_text(value);
    }
    let scaled = scaled_half_up(value.abs(), digits);
    let body = place_point(&scaled.to_string(), digits as usize);
    // The specification tests `x < 0`, which is false for negative zero.
    if value < 0.0 {
        format!("-{body}")
    } else {
        body
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn to_text_prints_what_javascript_prints() {
        assert_eq!(to_text(f64::NAN), "NaN");
        assert_eq!(to_text(f64::INFINITY), "Infinity");
        assert_eq!(to_text(f64::NEG_INFINITY), "-Infinity");
        assert_eq!(to_text(-0.0), "0");
        assert_eq!(to_text(1e21), "1e+21");
        assert_eq!(to_text(1.5e-7), "1.5e-7");
        assert_eq!(to_text(0.1 + 0.2), "0.30000000000000004");
        assert_eq!(to_text(1.0 - 0.01), "0.99");
        assert_eq!(to_text(1.0 - 0.0001), "0.9999");
    }

    #[test]
    fn round_sends_a_half_up() {
        assert_eq!(round(2.5), 3.0);
        assert_eq!(round(-2.5), -2.0);
        assert_eq!(round(0.49999999999999994), 0.0);
        assert_eq!(round(0.5000000000000222), 1.0);
        assert_eq!(round(1.49), 1.0);
        assert_eq!(round(9007199254740993.0), 9007199254740993.0);
        assert!(round(f64::NAN).is_nan());
        assert_eq!(round(f64::INFINITY), f64::INFINITY);
    }

    /// Each expected string is what Node 22 prints for the same call.
    #[test]
    fn to_fixed_rounds_the_exact_binary_value() {
        assert_eq!(to_fixed(2.5, 0), "3");
        assert_eq!(to_fixed(0.125, 2), "0.13");
        assert_eq!(to_fixed(1.005, 2), "1.00");
        assert_eq!(to_fixed(1e21, 2), "1e+21");
        assert_eq!(to_fixed(-0.0, 2), "0.00");
        assert_eq!(to_fixed(-0.0001, 2), "-0.00");
        assert_eq!(to_fixed(f64::NAN, 4), "NaN");
        assert_eq!(to_fixed(f64::INFINITY, 4), "Infinity");
        assert_eq!(to_fixed(5.0, 4), "5.0000");
        assert_eq!(to_fixed(10.55, 2), "10.55");
        assert_eq!(to_fixed(5.275, 4), "5.2750");
        assert_eq!(to_fixed(1e20, 2), "100000000000000000000.00");
        assert_eq!(to_fixed(5e-324, 6), "0.000000");
        assert_eq!(to_fixed(0.000001, 6), "0.000001");
        assert_eq!(to_fixed(0.0000005, 6), "0.000000");
        assert_eq!(to_fixed(123.456, 5), "123.45600");
        assert_eq!(to_fixed(-5.0, 4), "-5.0000");
        assert_eq!(to_fixed(0.5, 0), "1");
        assert_eq!(to_fixed(-2.5, 0), "-3");
        assert_eq!(to_fixed(1.45, 1), "1.4");
        assert_eq!(to_fixed(8.345, 2), "8.35");
        assert_eq!(
            to_fixed(999999999999999900000.0, 2),
            "999999999999999868928.00"
        );
        assert_eq!(to_fixed(0.1, 9), "0.100000000");
        assert_eq!(to_fixed(1.255, 2), "1.25");
        assert_eq!(to_fixed(4.35, 1), "4.3");
        assert_eq!(to_fixed(0.000015, 5), "0.00002");
        assert_eq!(to_fixed(123456789.12345679, 6), "123456789.123457");
    }
}
