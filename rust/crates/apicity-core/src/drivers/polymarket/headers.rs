//! Request headers, as `new Headers(...)` accepts and stores them.
//!
//! The provider hands `fetch` a plain object of headers, and every `fetch`
//! turns it into a `Headers`: each value is converted to a byte string,
//! trimmed, checked, and stored under its lower-cased name. A value the
//! conversion or the check refuses makes `fetch` throw, which the provider
//! reports as a failed request. The oracle records headers after all of
//! that, so this module does the same steps in the same order.

use crate::error::Result;

use super::errors::request_failed;

/// One header as the provider wrote it: its name and `String(value)`.
pub type Entry = (&'static str, String);

/// The first UTF-16 code unit above 255, and where it is: what stops WebIDL
/// from reading a string as a `ByteString`.
fn first_wide_unit(text: &str) -> Option<(usize, u16)> {
    text.encode_utf16()
        .enumerate()
        .find(|(_, unit)| *unit > 255)
}

/// Refuse the first value, in the order written, that is no byte string.
fn check_byte_strings(entries: &[Entry]) -> Result<()> {
    let wide = entries.iter().find_map(|(_, value)| first_wide_unit(value));
    let Some((index, unit)) = wide else {
        return Ok(());
    };
    Err(request_failed(&format!(
        "TypeError: Cannot convert argument to a ByteString because the character at index \
         {index} has a value of {unit} which is greater than 255."
    )))
}

/// What `Headers` strips from both ends of a value.
fn is_http_whitespace(ch: char) -> bool {
    matches!(ch, '\t' | '\n' | '\r' | ' ')
}

/// Refuse the first value whose trimmed text holds a line break or NUL
/// character, without quoting the value (matching `guardHeaders`).
fn guard_headers(entries: &[Entry]) -> Result<()> {
    let refused = entries.iter().find(|(_, value)| {
        value
            .trim_matches(is_http_whitespace)
            .contains(['\0', '\n', '\r'])
    });
    let Some((name, _)) = refused else {
        return Ok(());
    };
    Err(request_failed(&format!(
        "TypeError: The {name} header was not sent: its value has a line break or \
         NUL character inside, which HTTP does not allow"
    )))
}

/// The value `Headers` stores.
fn stored_value(value: &str) -> String {
    value.trim_matches(is_http_whitespace).to_string()
}

/// The header list of a request: lower-case names, sorted by name.
pub fn finish(entries: &[Entry]) -> Result<Vec<(String, String)>> {
    guard_headers(entries)?;
    check_byte_strings(entries)?;
    let mut stored: Vec<(String, String)> = Vec::with_capacity(entries.len());
    for (name, value) in entries {
        stored.push((name.to_ascii_lowercase(), stored_value(value)));
    }
    stored.sort_by(|left, right| left.0.cmp(&right.0));
    Ok(stored)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs(entries: &[Entry]) -> Vec<(String, String)> {
        finish(entries).unwrap()
    }

    fn message(entries: &[Entry]) -> String {
        finish(entries).unwrap_err().message
    }

    #[test]
    fn names_are_lower_cased_and_sorted() {
        let entries = [
            ("POLY_TIMESTAMP", "1".to_string()),
            ("POLY_ADDRESS", "a".to_string()),
            ("Content-Type", "application/json".to_string()),
        ];
        assert_eq!(
            pairs(&entries),
            [
                ("content-type".to_string(), "application/json".to_string()),
                ("poly_address".to_string(), "a".to_string()),
                ("poly_timestamp".to_string(), "1".to_string()),
            ]
        );
    }

    /// The stored values and the messages are the oracle's for the same
    /// header values.
    #[test]
    fn a_value_is_trimmed_then_checked() {
        let trimmed = pairs(&[("POLY_ADDRESS", "  a b \t".to_string())]);
        assert_eq!(trimmed[0].1, "a b");
        let inner = pairs(&[("POLY_ADDRESS", "\ts\n".to_string())]);
        assert_eq!(inner[0].1, "s");
        let latin = pairs(&[("POLY_ADDRESS", "a\u{e9}b".to_string())]);
        assert_eq!(latin[0].1, "a\u{e9}b");
        let control = pairs(&[("POLY_ADDRESS", "a\u{1}b".to_string())]);
        assert_eq!(control[0].1, "a\u{1}b");
        assert_eq!(
            message(&[("POLY_ADDRESS", "a\nb".to_string())]),
            "Polymarket request failed: TypeError: The POLY_ADDRESS header was not sent: its value has a line break or NUL character inside, which HTTP does not allow"
        );
        assert_eq!(
            message(&[("POLY_ADDRESS", "a\0b".to_string())]),
            "Polymarket request failed: TypeError: The POLY_ADDRESS header was not sent: its value has a line break or NUL character inside, which HTTP does not allow"
        );
    }

    #[test]
    fn a_line_break_is_refused_before_byte_string_conversion() {
        let entries = [
            ("POLY_ADDRESS", "a\nb".to_string()),
            ("POLY_PASSPHRASE", "p\u{20ac}".to_string()),
        ];
        let error = finish(&entries).unwrap_err();
        assert_eq!(
            error.message,
            "Polymarket request failed: TypeError: The POLY_ADDRESS header was not sent: its value has a line break or NUL character inside, which HTTP does not allow"
        );
        assert_eq!(error.status, Some(500));
        assert_eq!(error.name.as_deref(), Some("PolymarketError"));
    }

    #[test]
    fn a_wide_character_is_refused_as_a_byte_string() {
        let entries = [
            ("POLY_ADDRESS", "ok".to_string()),
            ("POLY_PASSPHRASE", "p\u{20ac}".to_string()),
        ];
        let error = finish(&entries).unwrap_err();
        assert_eq!(
            error.message,
            "Polymarket request failed: TypeError: Cannot convert argument to a ByteString because the character at index 1 has a value of 8364 which is greater than 255."
        );
        assert_eq!(error.status, Some(500));
        assert_eq!(error.name.as_deref(), Some("PolymarketError"));
        // An astral character is two units; the first is the one reported.
        assert_eq!(
            message(&[("POLY_ADDRESS", "ab\u{1f600}".to_string())]),
            "Polymarket request failed: TypeError: Cannot convert argument to a ByteString because the character at index 2 has a value of 55357 which is greater than 255."
        );
    }
}
