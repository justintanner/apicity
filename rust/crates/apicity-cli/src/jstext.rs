//! Small pieces of JavaScript string and path behaviour.
//!
//! The TypeScript CLI's output is defined by what `String.prototype.trim`,
//! `padEnd`, `path.join` and friends do, and Rust's own equivalents differ at
//! the edges (which characters count as whitespace, what a length counts).
//! Everything here mirrors the JavaScript rule exactly.

pub use apicity_cost::js::{is_js_whitespace, trim as js_trim, trim_end as js_trim_end, utf16_len};
pub use apicity_node::path::{
    basename as node_basename, dirname as node_dirname, extname as node_extname, join as node_join,
    resolve as node_resolve,
};

/// `text.padEnd(width)`.
pub fn pad_end(text: &str, width: usize) -> String {
    let length = utf16_len(text);
    let mut out = String::with_capacity(text.len() + width.saturating_sub(length));
    out.push_str(text);
    for _ in length..width {
        out.push(' ');
    }
    out
}

/// `text.slice(0, count)` in UTF-16 code units. A cut through a surrogate
/// pair keeps the lone half as U+FFFD, the closest a Rust string comes.
pub fn utf16_prefix(text: &str, count: usize) -> String {
    let units: Vec<u16> = text.encode_utf16().take(count).collect();
    String::from_utf16_lossy(&units)
}

/// A canonical array index: `"0"`, `"17"`, never `"017"` or `"4294967295"`.
fn array_index(key: &str) -> Option<u32> {
    if key.is_empty() || key.len() > 10 || (key.len() > 1 && key.starts_with('0')) {
        return None;
    }
    if !key.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    key.parse::<u64>()
        .ok()
        .filter(|parsed| *parsed < u32::MAX as u64)
        .map(|parsed| parsed as u32)
}

/// `Object.keys(object)` for keys given in insertion order: array-index keys
/// first, ascending, then the rest as inserted.
pub fn js_key_order<'a>(keys: impl IntoIterator<Item = &'a str>) -> Vec<&'a str> {
    let mut indexed: Vec<(u32, &str)> = Vec::new();
    let mut named: Vec<&str> = Vec::new();
    for key in keys {
        match array_index(key) {
            Some(index) => indexed.push((index, key)),
            None => named.push(key),
        }
    }
    indexed.sort_by_key(|(index, _)| *index);
    indexed
        .into_iter()
        .map(|(_, key)| key)
        .chain(named)
        .collect()
}

/// True when `text` is a decimal literal `Number()` reads: digits with an
/// optional fraction and exponent, and an optional sign.
fn is_decimal_literal(text: &str) -> bool {
    let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
    let (mantissa, exponent) = match unsigned.find(['e', 'E']) {
        Some(at) => (&unsigned[..at], Some(&unsigned[at + 1..])),
        None => (unsigned, None),
    };
    let (whole, fraction) = match mantissa.find('.') {
        Some(at) => (&mantissa[..at], &mantissa[at + 1..]),
        None => (mantissa, ""),
    };
    let digits = |part: &str| part.bytes().all(|byte| byte.is_ascii_digit());
    if !digits(whole) || !digits(fraction) || (whole.is_empty() && fraction.is_empty()) {
        return false;
    }
    match exponent {
        None => true,
        Some(exponent) => {
            let unsigned = exponent.strip_prefix(['+', '-']).unwrap_or(exponent);
            !unsigned.is_empty() && digits(unsigned)
        }
    }
}

fn radix_literal(text: &str) -> Option<f64> {
    let (radix, digits) = match text.get(..2)? {
        "0x" | "0X" => (16, &text[2..]),
        "0o" | "0O" => (8, &text[2..]),
        "0b" | "0B" => (2, &text[2..]),
        _ => return None,
    };
    if digits.is_empty() {
        return Some(f64::NAN);
    }
    let mut value = 0f64;
    for ch in digits.chars() {
        match ch.to_digit(radix) {
            Some(digit) => value = value * f64::from(radix) + f64::from(digit),
            None => return Some(f64::NAN),
        }
    }
    Some(value)
}

/// `Number(text)`: the empty string is 0, `Infinity` and radix literals are
/// read, and anything else that is not a decimal literal is `NaN`.
pub fn js_number_from_str(text: &str) -> f64 {
    let trimmed = js_trim(text);
    if trimmed.is_empty() {
        return 0.0;
    }
    match trimmed {
        "Infinity" | "+Infinity" => return f64::INFINITY,
        "-Infinity" => return f64::NEG_INFINITY,
        _ => {}
    }
    if let Some(value) = radix_literal(trimmed) {
        return value;
    }
    if !is_decimal_literal(trimmed) {
        return f64::NAN;
    }
    trimmed.parse::<f64>().unwrap_or(f64::NAN)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trim_follows_the_javascript_whitespace_set() {
        assert_eq!(js_trim("\u{FEFF} a\u{00A0}\n"), "a");
        // U+0085 is whitespace to Rust and not to JavaScript.
        assert_eq!(js_trim("\u{0085}a"), "\u{0085}a");
    }

    #[test]
    fn pad_end_counts_code_units() {
        assert_eq!(pad_end("ab", 4), "ab  ");
        assert_eq!(pad_end("abcd", 2), "abcd");
        assert_eq!(pad_end("😀", 3), "😀 ");
    }

    #[test]
    fn number_reads_what_javascript_reads() {
        assert_eq!(js_number_from_str("30000"), 30000.0);
        assert_eq!(js_number_from_str(" 3e4 "), 30000.0);
        assert_eq!(js_number_from_str("0x10"), 16.0);
        assert_eq!(js_number_from_str(""), 0.0);
        assert_eq!(js_number_from_str(".5"), 0.5);
        assert_eq!(js_number_from_str("5."), 5.0);
        assert_eq!(js_number_from_str("-2"), -2.0);
        assert!(js_number_from_str("abc").is_nan());
        assert!(js_number_from_str("1_000").is_nan());
        assert!(js_number_from_str("inf").is_nan());
        assert!(js_number_from_str("nan").is_nan());
        assert!(js_number_from_str("-0x10").is_nan());
        assert!(js_number_from_str("1e").is_nan());
        assert!(js_number_from_str(".").is_nan());
        assert!(js_number_from_str("Infinity").is_infinite());
    }

    #[test]
    fn object_keys_list_indexes_first() {
        assert_eq!(
            js_key_order(["b", "10", "2", "a", "01"]),
            vec!["2", "10", "b", "a", "01"]
        );
    }
}
