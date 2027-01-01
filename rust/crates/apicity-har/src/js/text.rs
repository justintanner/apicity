//! JavaScript string behaviour the TypeScript rules lean on.
//!
//! A regular expression's `\s` and `\w`, `String.prototype.trim` and
//! `text.length` do not mean what Rust's nearest method means: JavaScript
//! counts U+FEFF as white space and U+0085 as text, `\w` is ASCII only, and a
//! length counts UTF-16 code units.

/// True for the characters `\s` matches and `trim()` removes: ECMAScript's
/// WhiteSpace and LineTerminator.
pub fn is_space(ch: char) -> bool {
    matches!(
        ch,
        '\u{9}'..='\u{d}'
            | ' '
            | '\u{a0}'
            | '\u{1680}'
            | '\u{2000}'..='\u{200a}'
            | '\u{2028}'
            | '\u{2029}'
            | '\u{202f}'
            | '\u{205f}'
            | '\u{3000}'
            | '\u{feff}'
    )
}

/// True for the bytes `\w` matches: `[A-Za-z0-9_]`.
pub fn is_word_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

/// `text.trim()`.
pub fn trim(text: &str) -> &str {
    text.trim_matches(is_space)
}

/// `text.trimStart()`.
pub fn trim_start(text: &str) -> &str {
    text.trim_start_matches(is_space)
}

/// `/\s/.test(text)`.
pub fn has_space(text: &str) -> bool {
    text.chars().any(is_space)
}

/// `text.replace(/\s/g, "")`.
pub fn without_space(text: &str) -> String {
    text.chars().filter(|ch| !is_space(*ch)).collect()
}

/// `text.length`: the count of UTF-16 code units.
pub fn utf16_len(text: &str) -> usize {
    if text.is_ascii() {
        return text.len();
    }
    text.chars().map(char::len_utf16).sum()
}

/// `text.toLowerCase()`.
pub fn lower(text: &str) -> String {
    if text.is_ascii() {
        return text.to_ascii_lowercase();
    }
    text.to_lowercase()
}

/// `text.toUpperCase()`.
pub fn upper(text: &str) -> String {
    if text.is_ascii() {
        return text.to_ascii_uppercase();
    }
    text.to_uppercase()
}

/// True when `text` starts with `prefix`, comparing ASCII letters without
/// case: what a `/^prefix/i` test of an ASCII pattern does.
pub fn starts_with_ignore_case(text: &str, prefix: &str) -> bool {
    text.len() >= prefix.len()
        && text.as_bytes()[..prefix.len()].eq_ignore_ascii_case(prefix.as_bytes())
}

/// The byte offset of the first `needle` in `haystack` at or after `from`,
/// comparing ASCII letters without case.
pub fn find_ignore_case(haystack: &str, needle: &str, from: usize) -> Option<usize> {
    let hay = haystack.as_bytes();
    let pin = needle.as_bytes();
    if pin.is_empty() || hay.len() < pin.len() {
        return None;
    }
    (from..=hay.len() - pin.len()).find(|at| hay[*at..*at + pin.len()].eq_ignore_ascii_case(pin))
}

/// `text.slice(0, units)` in UTF-16 code units. A cut through a surrogate pair
/// drops the pair: a Rust string cannot hold the lone half JavaScript keeps.
pub fn utf16_prefix(text: &str, units: usize) -> &str {
    let mut taken = 0;
    for (offset, ch) in text.char_indices() {
        if taken + ch.len_utf16() > units {
            return &text[..offset];
        }
        taken += ch.len_utf16();
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn space_is_the_javascript_set() {
        assert!(is_space('\u{feff}'));
        assert!(is_space('\u{b}'));
        assert!(is_space('\u{2028}'));
        assert!(!is_space('\u{85}'));
        assert!(!is_space('\u{200b}'));
        assert_eq!(trim("\u{feff} a\u{a0}\n"), "a");
        assert_eq!(trim("\u{85}a"), "\u{85}a");
        assert_eq!(without_space("a b\tc\u{3000}d"), "abcd");
    }

    #[test]
    fn length_counts_code_units() {
        assert_eq!(utf16_len("abc"), 3);
        assert_eq!(utf16_len("é"), 1);
        assert_eq!(utf16_len("😀"), 2);
        assert_eq!(utf16_prefix("a😀b", 1), "a");
        assert_eq!(utf16_prefix("a😀b", 2), "a");
        assert_eq!(utf16_prefix("a😀b", 3), "a😀");
        assert_eq!(utf16_prefix("ab", 9), "ab");
    }

    #[test]
    fn case_blind_search_is_ascii_only() {
        assert!(starts_with_ignore_case("HTTPS://x", "https://"));
        assert!(!starts_with_ignore_case("ht", "https://"));
        assert_eq!(find_ignore_case("a HtTp://x", "http://", 0), Some(2));
        assert_eq!(find_ignore_case("a http://x", "http://", 3), None);
    }
}
