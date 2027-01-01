//! `encodeURIComponent` and `decodeURIComponent`.

/// The characters `encodeURIComponent` leaves alone besides letters and
/// digits.
const UNESCAPED_MARKS: &[u8] = b"-_.!~*'()";

const HEX_UPPER: &[u8; 16] = b"0123456789ABCDEF";

/// Appends `%XX` for one byte, in upper case as JavaScript writes it.
pub fn push_percent(out: &mut String, byte: u8) {
    out.push('%');
    out.push(HEX_UPPER[usize::from(byte >> 4)] as char);
    out.push(HEX_UPPER[usize::from(byte & 15)] as char);
}

/// `encodeURIComponent(text)`. A Rust string is always well formed, so the
/// `URIError` JavaScript raises for a lone surrogate cannot happen.
pub fn encode_uri_component(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || UNESCAPED_MARKS.contains(&byte) {
            out.push(byte as char);
        } else {
            push_percent(&mut out, byte);
        }
    }
    out
}

/// The `URIError` of `decodeURIComponent`: a `%` without two hex digits, or
/// escapes that are not one well-formed UTF-8 character.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UriError;

impl std::fmt::Display for UriError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("URI malformed")
    }
}

impl std::error::Error for UriError {}

fn hex_value(byte: u8) -> Option<u8> {
    (byte as char).to_digit(16).map(|digit| digit as u8)
}

/// The byte a `%XX` escape at `at` spells, if one is there.
fn escaped_byte(bytes: &[u8], at: usize) -> Option<u8> {
    if bytes.get(at) != Some(&b'%') {
        return None;
    }
    let high = hex_value(*bytes.get(at + 1)?)?;
    let low = hex_value(*bytes.get(at + 2)?)?;
    Some(high * 16 + low)
}

/// How many bytes a UTF-8 sequence starting with `lead` has, or none when
/// `lead` cannot start one.
fn sequence_length(lead: u8) -> Option<usize> {
    match lead {
        0xc0..=0xdf => Some(2),
        0xe0..=0xef => Some(3),
        0xf0..=0xf7 => Some(4),
        _ => None,
    }
}

/// `decodeURIComponent(text)`.
pub fn decode_uri_component(text: &str) -> Result<String, UriError> {
    let bytes = text.as_bytes();
    if !bytes.contains(&b'%') {
        return Ok(text.to_string());
    }
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    let mut start = 0;
    while at < bytes.len() {
        if bytes[at] != b'%' {
            at += 1;
            continue;
        }
        out.push_str(&text[start..at]);
        let lead = escaped_byte(bytes, at).ok_or(UriError)?;
        at += 3;
        if lead < 0x80 {
            out.push(lead as char);
            start = at;
            continue;
        }
        let length = sequence_length(lead).ok_or(UriError)?;
        let mut sequence = [lead, 0, 0, 0];
        for slot in sequence.iter_mut().take(length).skip(1) {
            let next = escaped_byte(bytes, at).ok_or(UriError)?;
            if next & 0xc0 != 0x80 {
                return Err(UriError);
            }
            *slot = next;
            at += 3;
        }
        // Overlong forms, surrogates and values past U+10FFFF are not UTF-8.
        let decoded = std::str::from_utf8(&sequence[..length]).map_err(|_| UriError)?;
        out.push_str(decoded);
        start = at;
    }
    out.push_str(&text[start..]);
    Ok(out)
}

/// `decodeURIComponent(text)`, or `text` as written when that throws.
pub fn decode_uri_component_or_raw(text: &str) -> String {
    decode_uri_component(text).unwrap_or_else(|_| text.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encode_keeps_the_unreserved_marks() {
        assert_eq!(encode_uri_component("a-_.!~*'()Z9"), "a-_.!~*'()Z9");
        assert_eq!(
            encode_uri_component(" /?#[]@$&+,;=%\"<>\\^`{|}"),
            "%20%2F%3F%23%5B%5D%40%24%26%2B%2C%3B%3D%25%22%3C%3E%5C%5E%60%7B%7C%7D"
        );
        assert_eq!(encode_uri_component("é😀\n"), "%C3%A9%F0%9F%98%80%0A");
    }

    #[test]
    fn decode_reads_utf8_escapes() {
        assert_eq!(decode_uri_component("a%20b%2Fc").unwrap(), "a b/c");
        assert_eq!(decode_uri_component("%c3%A9%F0%9F%98%80").unwrap(), "é😀");
        assert_eq!(decode_uri_component("100%25+x").unwrap(), "100%+x");
        assert_eq!(decode_uri_component("é%41").unwrap(), "éA");
    }

    #[test]
    fn decode_rejects_what_javascript_rejects() {
        let bad = [
            "%",
            "%1",
            "%zz",
            "%E9",
            "%C3",
            "%C3%41",
            "%C3A9",
            "%80",
            "%FF",
            "%C0%80",
            "%ED%A0%80",
            "%F8%88%80%80%80",
            "%F4%90%80%80",
            "a%",
        ];
        for text in bad {
            assert_eq!(decode_uri_component(text), Err(UriError), "{text}");
        }
        assert_eq!(decode_uri_component_or_raw("%E9x"), "%E9x");
    }
}
