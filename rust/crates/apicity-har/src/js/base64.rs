//! Base64 as Node's `Buffer` reads and writes it.

use base64::Engine;

/// `Buffer.from(bytes).toString("base64")`: the standard alphabet, padded.
pub fn encode(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

/// The six bits one base64 character stands for, in the standard or the
/// URL-safe alphabet.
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

/// `Buffer.from(text, "base64")`.
///
/// Node never rejects base64: it reads both alphabets, skips every character
/// outside them, stops at the first `=`, and drops a final lone character.
pub fn decode(text: &str) -> Vec<u8> {
    let mut out: Vec<u8> = Vec::with_capacity(text.len() / 4 * 3 + 3);
    let mut buffer: u32 = 0;
    let mut held: u32 = 0;
    for byte in text.bytes() {
        if byte == b'=' {
            break;
        }
        let Some(bits) = sextet(byte) else {
            continue;
        };
        buffer = (buffer << 6) | u32::from(bits);
        held += 1;
        if held == 4 {
            out.extend_from_slice(&[(buffer >> 16) as u8, (buffer >> 8) as u8, buffer as u8]);
            buffer = 0;
            held = 0;
        }
    }
    match held {
        2 => out.push((buffer >> 4) as u8),
        3 => out.extend_from_slice(&[(buffer >> 10) as u8, (buffer >> 2) as u8]),
        _ => {}
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(text: &str) -> String {
        decode(text)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect()
    }

    /// Each pair is what Node 22 printed for
    /// `Buffer.from(input, "base64").toString("hex")`.
    #[test]
    fn decode_matches_node() {
        let cases = [
            ("", ""),
            ("YQ==", "61"),
            ("YQ", "61"),
            ("YWJjZA", "61626364"),
            ("YQ==YQ==", "61"),
            ("Y Q = =", "61"),
            ("YW\nJj", "616263"),
            ("YW-_", "616fbf"),
            ("YW+/", "616fbf"),
            ("!!YQ!!==", "61"),
            ("Y", ""),
            ("YWJjZ", "616263"),
            ("=YQ==", ""),
            ("YWJj=YWJj", "616263"),
            ("éYWJj", "616263"),
            ("YWJj\u{e9}ZA==", "61626364"),
            ("AAAAA", "000000"),
            ("-w", "fb"),
            ("YWJ", "6162"),
            ("abc=d", "69b7"),
            ("ab==cdef", "69"),
        ];
        for (input, expected) in cases {
            assert_eq!(hex(input), expected, "{input:?}");
        }
    }

    #[test]
    fn encode_pads() {
        assert_eq!(encode(b"a"), "YQ==");
        assert_eq!(encode(b"\xff\xfb"), "//s=");
        assert_eq!(decode(&encode(b"hello world")), b"hello world");
    }
}
