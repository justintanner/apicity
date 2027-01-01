//! Base64 as Node's `Buffer.from(text, "base64")` reads it.
//!
//! Node is lenient where a strict decoder fails: it takes the standard and
//! the URL-safe alphabet together, skips every character outside them, and
//! stops at the first `=`. The pay gate's tokens and the inline media a
//! provider returns are both read this way, so a strict decoder would refuse
//! input the TypeScript CLI accepts.

/// The six bits a character stands for, in either alphabet.
fn sextet(byte: u8) -> Option<u8> {
    match byte {
        b'A'..=b'Z' => Some(byte - b'A'),
        b'a'..=b'z' => Some(byte - b'a' + 26),
        b'0'..=b'9' => Some(byte - b'0' + 52),
        b'+' | b'-' => Some(62),
        b'/' | b'_' => Some(63),
        _ => None,
    }
}

/// Decode `text` the way Node does: never an error, only fewer bytes.
pub fn decode_lenient(text: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len() / 4 * 3 + 3);
    let mut group: [u8; 4] = [0; 4];
    let mut filled = 0;
    for byte in text.bytes() {
        if byte == b'=' {
            break;
        }
        let Some(value) = sextet(byte) else {
            continue;
        };
        group[filled] = value;
        filled += 1;
        if filled == 4 {
            out.push((group[0] << 2) | (group[1] >> 4));
            out.push((group[1] << 4) | (group[2] >> 2));
            out.push((group[2] << 6) | group[3]);
            filled = 0;
        }
    }
    if filled >= 2 {
        out.push((group[0] << 2) | (group[1] >> 4));
    }
    if filled == 3 {
        out.push((group[1] << 4) | (group[2] >> 2));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_alphabets_decode() {
        assert_eq!(decode_lenient("aGVsbG8="), b"hello");
        assert_eq!(decode_lenient("aGVsbG8"), b"hello");
        assert_eq!(decode_lenient("-_-_"), decode_lenient("+/+/"));
    }

    #[test]
    fn noise_is_skipped_and_padding_ends_the_text() {
        assert_eq!(decode_lenient("aGVs\nbG8 ="), b"hello");
        assert_eq!(decode_lenient("aGVs*bG8"), b"hello");
        assert_eq!(decode_lenient("aGVs=bG8"), b"hel");
        assert_eq!(decode_lenient("a"), b"");
        assert_eq!(decode_lenient(""), b"");
    }
}
