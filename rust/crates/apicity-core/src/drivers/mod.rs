//! Hand-written drivers: the providers and endpoints whose requests are
//! signed, multi-step, or otherwise beyond the declarative binding.

mod flows;
pub mod polymarket;
pub mod s3;

use crate::call::Driver;
use crate::spec::EndpointSpec;

/// The driver for `endpoint`, when it has one.
///
/// A provider's transport driver handles every endpoint the spec marks with
/// its name; with none, the declarative `http` binding is used.
pub fn lookup(endpoint: &EndpointSpec) -> Option<&'static dyn Driver> {
    match endpoint.transport.as_str() {
        "flow" => flows::driver(endpoint),
        "s3" => s3::driver(endpoint),
        "polymarket" => polymarket::driver(endpoint),
        _ => None,
    }
}

/// The caller's random bytes, read in order.
///
/// The JavaScript providers call `Math.random()`, `crypto.randomUUID()` and
/// `crypto.getRandomValues()`; a driver that mirrors one of them takes its
/// bytes here, so a pinned stream reproduces a pinned request.
#[derive(Debug, Clone)]
pub struct Entropy<'a> {
    bytes: &'a [u8],
    cursor: usize,
}

impl<'a> Entropy<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Self { bytes, cursor: 0 }
    }

    /// The next byte; zero once the caller's bytes run out.
    pub fn byte(&mut self) -> u8 {
        let value = self.bytes.get(self.cursor).copied().unwrap_or(0);
        self.cursor += 1;
        value
    }

    /// The next `count` bytes.
    pub fn bytes(&mut self, count: usize) -> Vec<u8> {
        (0..count).map(|_| self.byte()).collect()
    }

    /// `Math.random()`: three bytes as a fraction in `[0, 1)`.
    pub fn fraction(&mut self) -> f64 {
        let value = ((self.byte() as u32) << 16) | ((self.byte() as u32) << 8) | self.byte() as u32;
        value as f64 / 16_777_216.0
    }

    /// `crypto.randomUUID()`: a version-4 UUID from sixteen bytes.
    pub fn uuid(&mut self) -> String {
        let mut bytes = self.bytes(16);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        let hex = hex::encode(bytes);
        format!(
            "{}-{}-{}-{}-{}",
            &hex[0..8],
            &hex[8..12],
            &hex[12..16],
            &hex[16..20],
            &hex[20..32]
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_uuid_is_version_four() {
        let bytes: Vec<u8> = (0..16).collect();
        let mut entropy = Entropy::new(&bytes);
        assert_eq!(entropy.uuid(), "00010203-0405-4607-8809-0a0b0c0d0e0f");
        assert_eq!(entropy.byte(), 0);
    }
}
