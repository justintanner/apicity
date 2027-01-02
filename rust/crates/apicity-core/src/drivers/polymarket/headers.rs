//! Request headers, as `new Headers(...)` accepts and stores them.
//!
//! The provider looks for line breaks in a plain object of headers before it
//! hands it to `fetch`, and every `fetch` turns that into a `Headers`: each
//! value is converted to a byte string, trimmed, and stored under its
//! lower-cased name. A value `guardHeaders` refuses fails here; one `fetch`
//! cannot convert to a byte string is kept as written so transport and HAR
//! capture refuse it in the same order and words as Node.

use crate::error::Result;
use crate::guard_headers::refusal;

use super::errors::request_failed;

/// One header as the provider wrote it: its name and `String(value)`.
pub type Entry = (&'static str, String);

/// Whether every character of `text` fits in a WebIDL `ByteString`.
fn is_byte_string(text: &str) -> bool {
    text.chars().all(|ch| (ch as u32) <= 255)
}

/// Refuse the first value, in the order written, with a line break inside.
fn check_line_breaks(entries: &[Entry]) -> Result<()> {
    let written = entries.iter().map(|(name, value)| (*name, value.as_str()));
    match refusal(written) {
        Some(message) => Err(request_failed(&format!("TypeError: {message}"))),
        None => Ok(()),
    }
}

/// What `Headers` strips from both ends of a value.
fn is_http_whitespace(ch: char) -> bool {
    matches!(ch, '\t' | '\n' | '\r' | ' ')
}

/// A header as `Headers` stores it.
fn stored((name, value): &Entry) -> (String, String) {
    let trimmed = value.trim_matches(is_http_whitespace);
    (name.to_ascii_lowercase(), trimmed.to_string())
}

/// The header list of a request: lower-case names, sorted by name. When any
/// value holds a wide character that `fetch` would refuse, the raw entries
/// are kept in insertion order so `fetch` and HAR capture refuse them alike.
pub fn finish(entries: &[Entry]) -> Result<Vec<(String, String)>> {
    check_line_breaks(entries)?;
    if entries.iter().any(|(_, value)| !is_byte_string(value)) {
        return Ok(entries
            .iter()
            .map(|(name, value)| ((*name).to_string(), value.clone()))
            .collect());
    }
    let mut list: Vec<(String, String)> = entries.iter().map(stored).collect();
    list.sort_by(|left, right| left.0.cmp(&right.0));
    Ok(list)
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
        for value in ["a\nb", "a\0b"] {
            assert_eq!(
                message(&[("POLY_ADDRESS", value.to_string())]),
                "Polymarket request failed: TypeError: The POLY_ADDRESS header was not sent: its \
                 value has a line break or NUL character inside, which HTTP does not allow"
            );
        }
    }

    #[test]
    fn a_line_break_is_noticed_before_a_wide_character() {
        let entries = [
            ("POLY_PASSPHRASE", " p\u{20ac}".to_string()),
            ("POLY_ADDRESS", "a\nb".to_string()),
        ];
        assert!(message(&entries).contains("The POLY_ADDRESS header was not sent"));
        // Without a line break, a wide value stays untrimmed and in insertion
        // order so `fetch` and HAR capture refuse it at the right index.
        let kept = pairs(&[
            ("POLY_PASSPHRASE", " p\u{20ac}".to_string()),
            ("POLY_ADDRESS", "ab\u{1f600}".to_string()),
        ]);
        assert_eq!(
            kept,
            [
                ("POLY_PASSPHRASE".to_string(), " p\u{20ac}".to_string()),
                ("POLY_ADDRESS".to_string(), "ab\u{1f600}".to_string()),
            ]
        );
    }
}
