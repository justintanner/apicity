//! Ethereum addresses as viem reads them.
//!
//! viem refuses an address that is not `0x` and forty hex digits, and one
//! written in mixed case whose capitals are not its EIP-55 checksum. The
//! provider hands the caller's funder address to viem unchecked, so those
//! are the rules that decide whether an order is signed.

use sha3::{Digest, Keccak256};

use crate::error::Error;

use super::errors::viem_error;

/// An address: twenty bytes.
pub type Address = [u8; 20];

/// `/^0x[a-fA-F0-9]{40}$/`.
pub fn has_shape(text: &str) -> bool {
    let Some(digits) = text.strip_prefix("0x") else {
        return false;
    };
    digits.len() == 40 && digits.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// The EIP-55 spelling of forty lower-case hex digits: a letter is a
/// capital when the matching nibble of the digits' Keccak-256 is 8 or more.
fn checksum_digits(lower: &str) -> String {
    let hash = Keccak256::digest(lower.as_bytes());
    lower
        .chars()
        .enumerate()
        .map(|(index, ch)| {
            let byte = hash[index / 2];
            let nibble = if index % 2 == 0 {
                byte >> 4
            } else {
                byte & 0x0f
            };
            if nibble >= 8 {
                ch.to_ascii_uppercase()
            } else {
                ch
            }
        })
        .collect()
}

/// The checksummed text of an address, as viem prints one.
pub fn checksummed(address: &Address) -> String {
    format!("0x{}", checksum_digits(&hex::encode(address)))
}

/// viem's strict `isAddress`: the shape, and for a mixed-case address its
/// checksum.
pub fn is_address(text: &str) -> bool {
    if !has_shape(text) {
        return false;
    }
    let lower = text.to_ascii_lowercase();
    if lower == text {
        return true;
    }
    format!("0x{}", checksum_digits(&lower[2..])) == text
}

/// The bytes of text that has the address shape.
pub fn decode(text: &str) -> Option<Address> {
    let digits = text.strip_prefix("0x")?;
    let bytes = hex::decode(digits).ok()?;
    bytes.try_into().ok()
}

/// viem's `InvalidAddressError`, quoting the value as JavaScript prints it.
pub fn invalid_address(shown: &str) -> Error {
    viem_error(
        "InvalidAddressError",
        &format!("Address \"{shown}\" is invalid."),
        &[
            "- Address must be a hex value of 20 bytes (40 hex characters).",
            "- Address must match its checksum counterpart.",
        ],
    )
}

/// The address of an uncompressed public key: the last twenty bytes of the
/// Keccak-256 of its two coordinates.
pub fn from_public_key(coordinates: &[u8]) -> Address {
    let hash = Keccak256::digest(coordinates);
    let mut address = [0u8; 20];
    address.copy_from_slice(&hash[12..]);
    address
}

#[cfg(test)]
mod tests {
    use super::*;

    /// viem's `getAddress` of each lower-case address.
    #[test]
    fn the_checksum_matches_viem() {
        let rows = [
            "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
            "0xE111180000d2663C0091e4f400237545B87B996B",
            "0xe2222d279d744050d28e00520010520000310F59",
            "0x0000000000000000000000000000000000000000",
            "0xFFfFfFffFFfffFFfFFfFFFFFffFFFffffFfFFFfF",
            "0x52908400098527886E0F7030069857D2E4169EE7",
            "0xde709f2102306220921060314715629080e2fb77",
        ];
        for row in rows {
            let address = decode(&row.to_ascii_lowercase()).unwrap();
            assert_eq!(checksummed(&address), row);
        }
    }

    #[test]
    fn strict_validation_accepts_lower_case_and_the_checksum_only() {
        assert!(is_address("0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A"));
        assert!(is_address("0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a"));
        assert!(!is_address("0x19E7E376E7C213B7E7E7E46CC70A5DD086DAFF2A"));
        assert!(!is_address("0x19e7E376E7C213B7E7e7e46cc70A5dD086DAff2A"));
        assert!(!is_address("0X19e7e376e7c213b7e7e7e46cc70a5dd086daff2a"));
        assert!(!is_address("0x1234"));
        assert!(!is_address(""));
        // All digits: no letter to check.
        assert!(is_address("0x1111111111111111111111111111111111111111"));
    }

    #[test]
    fn the_error_reads_as_viem_writes_it() {
        assert_eq!(
            invalid_address("0x12").message,
            "Address \"0x12\" is invalid.\n\n- Address must be a hex value of 20 bytes (40 hex characters).\n- Address must match its checksum counterpart.\n\nVersion: viem@2.58.10"
        );
    }
}
