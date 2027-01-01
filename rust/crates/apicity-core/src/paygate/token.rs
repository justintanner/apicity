//! What both kinds of token are made of: base64url segments and an
//! HMAC-SHA256 signature.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use hmac::{Hmac, Mac};
use serde_json::Value;
use sha2::Sha256;

use crate::error::{Error, ErrorKind};
use crate::json::stringify;

/// The random bytes in the id of a token.
pub const ID_BYTES: usize = 16;

/// When a token is made, and the random bytes of its id.
#[derive(Debug, Clone, Copy)]
pub struct Minted {
    pub now_ms: i64,
    pub entropy: [u8; ID_BYTES],
}

impl Minted {
    pub(super) fn id(&self) -> String {
        hex::encode(self.entropy)
    }

    pub(super) fn seconds(&self) -> i64 {
        self.now_ms.div_euclid(1000)
    }
}

pub(super) fn refused(message: impl Into<String>) -> Error {
    Error::new(ErrorKind::Usage, message).with_name("Error")
}

pub(super) fn sign(secret: &str, message: &str) -> Vec<u8> {
    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes())
        .expect("HMAC-SHA256 takes a key of any length");
    mac.update(message.as_bytes());
    mac.finalize().into_bytes().to_vec()
}

/// Compare two byte strings without stopping at the first difference.
pub(crate) fn constant_time_equal(left: &[u8], right: &[u8]) -> bool {
    let differences = left
        .iter()
        .zip(right)
        .fold(0u8, |seen, (a, b)| seen | (a ^ b));
    left.len() == right.len() && differences == 0
}

/// `payload` and its signature as a token; the signature covers `prefix`,
/// which the token starts with.
pub(super) fn sealed(secret: &str, prefix: &str, payload: &Value) -> String {
    let segment = URL_SAFE_NO_PAD.encode(stringify(payload));
    let signature = URL_SAFE_NO_PAD.encode(sign(secret, &format!("{prefix}{segment}")));
    format!("{prefix}{segment}.{signature}")
}

/// `10m`, `1h`, `30s` or `1d` in seconds.
pub fn parse_ttl(ttl: &str) -> Option<f64> {
    let unit = ttl.chars().last()?;
    let amount = &ttl[..ttl.len() - unit.len_utf8()];
    let seconds = match unit.to_ascii_lowercase() {
        's' => 1.0,
        'm' => 60.0,
        'h' => 3_600.0,
        'd' => 86_400.0,
        _ => return None,
    };
    let is_whole = !amount.is_empty() && amount.bytes().all(|byte| byte.is_ascii_digit());
    let amount: f64 = is_whole.then(|| amount.parse().ok())??;
    Some(amount * seconds)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_time_to_live_is_a_number_and_a_unit() {
        assert_eq!(parse_ttl("10m"), Some(600.0));
        assert_eq!(parse_ttl("1D"), Some(86_400.0));
        for odd in ["", "m", "10", "-1m", "1.5h", "10 m", "10w"] {
            assert_eq!(parse_ttl(odd), None, "{odd:?}");
        }
    }

    #[test]
    fn only_equal_signatures_are_equal() {
        assert!(constant_time_equal(b"abc", b"abc"));
        assert!(!constant_time_equal(b"abc", b"abd"));
        assert!(!constant_time_equal(b"abc", b"ab"));
        assert!(!constant_time_equal(b"", b"a"));
    }
}
