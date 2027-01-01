//! The three URL encodings the TypeScript providers use, and one digest.

use sha2::{Digest, Sha256};

const HEX: &[u8; 16] = b"0123456789ABCDEF";

fn push_percent(out: &mut String, byte: u8) {
    out.push('%');
    out.push(HEX[(byte >> 4) as usize] as char);
    out.push(HEX[(byte & 0x0f) as usize] as char);
}

/// JavaScript's `encodeURIComponent`.
pub fn encode_uri_component(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for &byte in text.as_bytes() {
        let keep = byte.is_ascii_alphanumeric()
            || matches!(
                byte,
                b'-' | b'_' | b'.' | b'!' | b'~' | b'*' | b'\'' | b'(' | b')'
            );
        if keep {
            out.push(byte as char);
        } else {
            push_percent(&mut out, byte);
        }
    }
    out
}

/// `encodeURIComponent` per `/`-separated segment: the slashes stay.
pub fn encode_path_keeping_slashes(text: &str) -> String {
    text.split('/')
        .map(encode_uri_component)
        .collect::<Vec<_>>()
        .join("/")
}

/// One key or value as `URLSearchParams.toString()` writes it
/// (`application/x-www-form-urlencoded`: space is `+`).
pub fn form_encode(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for &byte in text.as_bytes() {
        let keep = byte.is_ascii_alphanumeric() || matches!(byte, b'*' | b'-' | b'.' | b'_');
        if keep {
            out.push(byte as char);
        } else if byte == b' ' {
            out.push('+');
        } else {
            push_percent(&mut out, byte);
        }
    }
    out
}

/// Decode `%XX` escapes; a malformed escape is kept as written.
pub fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let high = (bytes[index + 1] as char).to_digit(16);
            let low = (bytes[index + 2] as char).to_digit(16);
            if let (Some(high), Some(low)) = (high, low) {
                out.push((high * 16 + low) as u8);
                index += 3;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Decode a form-encoded key or value: `+` is a space.
pub fn form_decode(text: &str) -> String {
    percent_decode(&text.replace('+', " "))
}

/// The hex SHA-256 of `data`.
pub fn sha256_hex(data: &[u8]) -> String {
    hex::encode(Sha256::digest(data))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn component_encoding_matches_javascript() {
        assert_eq!(
            encode_uri_component("pp_id q&r=s/t"),
            "pp_id%20q%26r%3Ds%2Ft"
        );
        assert_eq!(
            encode_uri_component("a-b_c.d!e~f*g'h(i)"),
            "a-b_c.d!e~f*g'h(i)"
        );
        assert_eq!(encode_uri_component("é"), "%C3%A9");
    }

    #[test]
    fn path_encoding_keeps_slashes() {
        assert_eq!(
            encode_path_keeping_slashes("fal-ai/flux dev/x?y"),
            "fal-ai/flux%20dev/x%3Fy"
        );
    }

    #[test]
    fn form_encoding_matches_url_search_params() {
        assert_eq!(
            form_encode("a b&c=d/é~!'()*"),
            "a+b%26c%3Dd%2F%C3%A9%7E%21%27%28%29*"
        );
    }

    #[test]
    fn decoding_round_trips() {
        assert_eq!(form_decode("a+b%26c%3Dd"), "a b&c=d");
        assert_eq!(percent_decode("100%"), "100%");
        assert_eq!(percent_decode("%41%zz"), "A%zz");
    }
}
