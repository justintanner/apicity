//! How the cost report rounds.

use apicity_cost::js::{string_to_number, to_fixed};

/// `Number(usd.toFixed(10))`: binary noise dropped.
pub fn rounded(usd: f64) -> f64 {
    string_to_number(&to_fixed(usd, 10))
}

/// The digits of a finite positive number, exactly, and the power of ten the
/// first of them stands for.
fn exact_digits(value: f64) -> (Vec<u8>, i32) {
    // 1074 digits after the point write any double out in full.
    let text = format!("{value:.1100e}");
    let (mantissa, exponent) = text.split_once('e').expect("an exponent in {:e} output");
    let digits = mantissa.bytes().filter(|byte| *byte != b'.').collect();
    (digits, exponent.parse().expect("a decimal exponent"))
}

/// `Number(value.toPrecision(6))`: six digits, a tie going up.
pub fn significant(value: f64) -> f64 {
    const DIGITS: usize = 6;
    if value == 0.0 || !value.is_finite() {
        return value;
    }
    let (digits, exponent) = exact_digits(value.abs());
    let kept = std::str::from_utf8(&digits[..DIGITS]).expect("ASCII digits");
    let kept: u64 = kept.parse().expect("six digits");
    let kept = kept + u64::from(digits[DIGITS] >= b'5');
    let magnitude: f64 = format!("{kept}e{}", exponent - (DIGITS as i32 - 1))
        .parse()
        .expect("a number");
    magnitude.copysign(value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn six_digits_are_kept_and_a_tie_goes_up() {
        assert_eq!(significant(1.0 / 3.0), 0.333333);
        assert_eq!(significant(1_000_005.0), 1_000_010.0);
        assert_eq!(significant(999_999.5), 1_000_000.0);
        assert_eq!(significant(-0.000012345678), -0.0000123457);
        assert_eq!(significant(2.5), 2.5);
        assert_eq!(significant(0.0), 0.0);
        assert_eq!(significant(f64::MIN_POSITIVE), 2.22507e-308);
    }

    #[test]
    fn ten_places_are_kept() {
        assert_eq!(rounded(0.1 + 0.2), 0.3);
        assert_eq!(rounded(1e-11), 0.0);
    }
}
