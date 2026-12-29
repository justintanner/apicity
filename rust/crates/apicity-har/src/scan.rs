//! Text scans that stand in for the package's regular expressions.
//!
//! Each function here is one JavaScript pattern written out by hand, so its
//! matches, its backtracking and its `\s` are the ones the TypeScript rule
//! has. Offsets are bytes: every delimiter the patterns look for is ASCII, and
//! no byte of a multi-byte UTF-8 character equals an ASCII one.

use crate::js::text::is_space;

/// The offset of the first `byte` at or after `from`.
pub(crate) fn find_byte(bytes: &[u8], byte: u8, from: usize) -> Option<usize> {
    bytes
        .get(from..)?
        .iter()
        .position(|other| *other == byte)
        .map(|offset| from + offset)
}

/// The offset after the run of `\s` characters that starts at `at`.
pub(crate) fn skip_space(text: &str, at: usize) -> usize {
    let Some(rest) = text.get(at..) else {
        return at;
    };
    rest.char_indices()
        .find(|(_, ch)| !is_space(*ch))
        .map_or(text.len(), |(offset, _)| at + offset)
}

/// True for the characters a pattern's `.` refuses: JavaScript's line
/// terminators.
pub(crate) fn is_line_terminator(ch: char) -> bool {
    matches!(ch, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// The character that starts at byte `at`, if `at` is inside the text.
pub(crate) fn char_at(text: &str, at: usize) -> Option<char> {
    text.get(at..)?.chars().next()
}

/// Where the value of a `"key": "value"` field sits: the bytes between its
/// quotes.
struct QuotedField {
    value_start: usize,
    value_end: usize,
}

/// The field that starts at the quote at `open`, when its key passes
/// `is_key`: `"KEY"\s*:\s*"[^"]*"`. The key is the text up to the next quote,
/// which is what a pattern of literal names between two quotes matches.
fn quoted_field_at(text: &str, open: usize, is_key: &dyn Fn(&str) -> bool) -> Option<QuotedField> {
    let bytes = text.as_bytes();
    let close = find_byte(bytes, b'"', open + 1)?;
    if !is_key(&text[open + 1..close]) {
        return None;
    }
    let colon = skip_space(text, close + 1);
    if bytes.get(colon) != Some(&b':') {
        return None;
    }
    let quote = skip_space(text, colon + 1);
    if bytes.get(quote) != Some(&b'"') {
        return None;
    }
    let value_end = find_byte(bytes, b'"', quote + 1)?;
    Some(QuotedField {
        value_start: quote + 1,
        value_end,
    })
}

/// `text.replace(/("KEY"\s*:\s*")[^"]*(")/g, "$1***$2")` for every KEY that
/// passes `is_key`. The value ends at the next quote, escaped or not, as the
/// pattern's `[^"]*` does.
pub(crate) fn redact_quoted_fields(text: &str, is_key: &dyn Fn(&str) -> bool) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    let mut at = 0;
    while let Some(open) = find_byte(bytes, b'"', at) {
        let Some(field) = quoted_field_at(text, open, is_key) else {
            at = open + 1;
            continue;
        };
        out.push_str(&text[copied..field.value_start]);
        out.push_str("***");
        copied = field.value_end;
        at = field.value_end + 1;
    }
    out.push_str(&text[copied..]);
    out
}

/// `/"KEY"\s*:/.test(text)` for one literal key.
pub(crate) fn has_quoted_key(text: &str, key: &str) -> bool {
    let needle = format!("\"{key}\"");
    let bytes = text.as_bytes();
    let mut from = 0;
    while let Some(found) = text.get(from..).and_then(|rest| rest.find(&needle)) {
        let at = from + found;
        if bytes.get(skip_space(text, at + needle.len())) == Some(&b':') {
            return true;
        }
        from = at + 1;
    }
    false
}

/// True when `key` is one of `names`, comparing ASCII letters without case:
/// what an `/i` pattern of ASCII alternatives accepts.
pub(crate) fn is_one_of_ignore_case(key: &str, names: &[&str]) -> bool {
    names.iter().any(|name| key.eq_ignore_ascii_case(name))
}

/// `text.replace(/NEEDLE/gi, replacement)` for an ASCII needle.
pub(crate) fn replace_ignore_case(text: &str, needle: &str, replacement: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    while let Some(at) = crate::js::text::find_ignore_case(text, needle, copied) {
        out.push_str(&text[copied..at]);
        out.push_str(replacement);
        copied = at + needle.len();
    }
    out.push_str(&text[copied..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_quoted_field_keeps_its_spacing() {
        let is_key = |key: &str| key == "signature";
        assert_eq!(
            redact_quoted_fields(r#"{"signature" : "abc","other":"x"}"#, &is_key),
            r#"{"signature" : "***","other":"x"}"#
        );
        assert_eq!(
            redact_quoted_fields(r#""signature":"unterminated"#, &is_key),
            r#""signature":"unterminated"#
        );
        assert_eq!(
            redact_quoted_fields(r#""signature":5"#, &is_key),
            r#""signature":5"#
        );
    }

    #[test]
    fn a_key_test_needs_the_colon() {
        assert!(has_quoted_key(r#"{"upload_host" :"x"}"#, "upload_host"));
        assert!(!has_quoted_key(r#"["upload_host"]"#, "upload_host"));
    }

    #[test]
    fn case_blind_replacement_keeps_other_text() {
        assert_eq!(
            replace_ignore_case("a\\U0026b\\u0026c", "\\u0026", "&"),
            "a&b&c"
        );
    }
}
