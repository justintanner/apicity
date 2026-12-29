//! The wallet key: its address, and the signature over an order digest.
//!
//! viem signs with noble's secp256k1: a deterministic nonce (RFC 6979), the
//! low half of `s`, and a final byte of 27 or 28 for the parity that
//! recovers the key. The same digest and key therefore give the same 65
//! bytes here, which is what lets a vector hold the signature itself.

use k256::ecdsa::SigningKey;
use serde_json::Value;

use crate::error::{Error, ErrorKind, Result};

use super::address::{checksummed, from_public_key};
use super::bigint::{word_to_decimal, Word};
use super::errors::{not_a_function, plain_error};
use super::js::Js;

/// The order of the secp256k1 group: a private key is between 1 and this.
const GROUP_ORDER: Word = [
    0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xfe,
    0xba, 0xae, 0xdc, 0xe6, 0xaf, 0x48, 0xa0, 0x3b, 0xbf, 0xd2, 0x5e, 0x8c, 0xd0, 0x36, 0x41, 0x41,
];

/// A wallet: the key and the checksummed address it signs as.
pub struct Account {
    key: SigningKey,
    pub address: String,
}

/// noble's message for a key that is not 64 hex digits; `kind` is the
/// JavaScript `typeof` of what it was given.
fn malformed_key(kind: &str) -> Error {
    plain_error(format!(
        "invalid private key, expected hex or 32 bytes, got {kind}"
    ))
}

/// The key's 32 bytes. viem drops the first two characters, whatever they
/// are, and noble wants 64 hex digits after them.
fn key_bytes(text: &str) -> Result<Word> {
    let units: Vec<u16> = text.encode_utf16().skip(2).collect();
    let digits = String::from_utf16(&units).map_err(|_| malformed_key("string"))?;
    if digits.len() != 64 {
        return Err(malformed_key("string"));
    }
    let bytes = hex::decode(&digits).map_err(|_| malformed_key("string"))?;
    bytes.try_into().map_err(|_| malformed_key("string"))
}

/// noble's range check: zero and anything from the group order up are not
/// keys, and the message quotes the number.
fn check_range(bytes: &Word) -> Result<()> {
    let is_zero = bytes.iter().all(|byte| *byte == 0);
    if !is_zero && *bytes < GROUP_ORDER {
        return Ok(());
    }
    Err(plain_error(format!(
        "expected valid private key: 1 <= n < {}, got {}",
        word_to_decimal(&GROUP_ORDER),
        word_to_decimal(bytes)
    )))
}

/// The key bytes of the `clobPrivateKey` option, which the caller has
/// already found truthy. A string is read as above; an array reaches noble
/// (arrays have `slice`) and is refused there; anything else has no `slice`.
fn option_bytes(private_key: Js) -> Result<Word> {
    match private_key {
        Some(Value::String(text)) => key_bytes(text),
        Some(Value::Array(_)) => Err(malformed_key("object")),
        _ => Err(not_a_function("privateKey.slice")),
    }
}

/// `privateKeyToAccount(key)`: the signing key and its address.
pub fn account(private_key: Js) -> Result<Account> {
    let bytes = option_bytes(private_key)?;
    check_range(&bytes)?;
    let key = SigningKey::from_slice(&bytes).map_err(|_| malformed_key("string"))?;
    let point = key.verifying_key().to_encoded_point(false);
    // The uncompressed point is 0x04 and the two coordinates.
    let address = from_public_key(&point.as_bytes()[1..]);
    Ok(Account {
        key,
        address: checksummed(&address),
    })
}

/// Sign a 32-byte digest: `r`, `s` and the recovery byte, 65 bytes in all.
pub fn sign(account: &Account, digest: &Word) -> Result<[u8; 65]> {
    let (signature, recovery) = account
        .key
        .sign_prehash_recoverable(digest)
        .map_err(|_| Error::new(ErrorKind::Usage, "the order digest could not be signed"))?;
    let mut out = [0u8; 65];
    out[..64].copy_from_slice(&signature.to_bytes());
    // viem writes 27 for an even `y` and 28 for anything else.
    out[64] = if recovery.to_byte() == 0 { 0x1b } else { 0x1c };
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::super::testing::recover;
    use super::*;
    use k256::ecdsa::Signature;
    use serde_json::json;

    const PROBE_KEY: &str = "0x1111111111111111111111111111111111111111111111111111111111111111";

    fn word(text: &str) -> Word {
        hex::decode(text).unwrap().try_into().unwrap()
    }

    fn error_of(key: Value) -> String {
        let error = account(Some(&key)).err().unwrap();
        format!("{}: {}", error.name.unwrap_or_default(), error.message)
    }

    /// viem's `privateKeyToAccount(key).address` for each key.
    #[test]
    fn a_key_has_the_address_viem_gives_it() {
        let rows = [
            (PROBE_KEY, "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A"),
            (
                "0x0000000000000000000000000000000000000000000000000000000000000001",
                "0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf",
            ),
            (
                "0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140",
                "0x80C0dbf239224071c59dD8970ab9d542E3414aB2",
            ),
            (
                "0xABCDEF1111111111111111111111111111111111111111111111111111111111",
                "0x6f3b5C49bDb69998D6e78E0323552F5759e90a8B",
            ),
            (
                "0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318",
                "0x2c7536E3605D9C16a7a3D7b1898e529396a65c23",
            ),
        ];
        for (key, address) in rows {
            assert_eq!(account(Some(&json!(key))).ok().unwrap().address, address);
        }
        // The first two characters are dropped unread.
        let unprefixed = format!("zz{}", "11".repeat(32));
        assert_eq!(
            account(Some(&json!(unprefixed))).ok().unwrap().address,
            "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A"
        );
    }

    #[test]
    fn a_bad_key_raises_what_viem_and_noble_raise() {
        let malformed = "Error: invalid private key, expected hex or 32 bytes, got string";
        assert_eq!(error_of(json!("0x1234")), malformed);
        assert_eq!(error_of(json!(format!("0x{}", "zz".repeat(32)))), malformed);
        assert_eq!(error_of(json!("11".repeat(32))), malformed);
        assert_eq!(error_of(json!("😀1111")), malformed);
        assert_eq!(
            error_of(json!(["a"])),
            "Error: invalid private key, expected hex or 32 bytes, got object"
        );
        assert_eq!(
            error_of(json!(5)),
            "TypeError: privateKey.slice is not a function"
        );
        assert_eq!(
            error_of(json!({})),
            "TypeError: privateKey.slice is not a function"
        );
        assert_eq!(
            error_of(json!(true)),
            "TypeError: privateKey.slice is not a function"
        );
        assert_eq!(
            error_of(json!(format!("0x{}", "00".repeat(32)))),
            "Error: expected valid private key: 1 <= n < 115792089237316195423570985008687907852837564279074904382605163141518161494337, got 0"
        );
        assert_eq!(
            error_of(json!("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141")),
            "Error: expected valid private key: 1 <= n < 115792089237316195423570985008687907852837564279074904382605163141518161494337, got 115792089237316195423570985008687907852837564279074904382605163141518161494337"
        );
    }

    /// viem's `signTypedData` over the probe order: the digest it hashes to
    /// and the signature it returns.
    #[test]
    fn a_digest_is_signed_as_viem_signs_it() {
        let probe = account(Some(&json!(PROBE_KEY))).ok().unwrap();
        let digest = word("dc798a74cc1f2308a7697ea596ce53fc6481ad1c8a48bdc748a5f2aa023b106c");
        assert_eq!(
            hex::encode(sign(&probe, &digest).unwrap()),
            "c6fe93eec34c67b50df2d0b88d7b3c84cc0fac23feeddc86ba93127af1ab6df74c9624e117493d170374d859dc795d71d43a5cc22bccb4d3d394ff563143a32c1c"
        );
        let neg_risk = word("2b07196f4f5f582d95d5469a59a0d1155d14631077c2ea4cf8428a4865775edd");
        assert_eq!(
            hex::encode(sign(&probe, &neg_risk).unwrap()),
            "c03ae2c4274c3972b4f1b6957eda0d4cd8f29d246c8d9cea5005be142423ec1d0a231e5601f43fca46e5112d777651523e8a8cf7e68d1a261ba230a107c7b9371b"
        );
        let wrapped = word("3198b84efe7e5f7cf403c442081dd56424d40aa711e20de79e777f8f92115b32");
        assert_eq!(
            hex::encode(sign(&probe, &wrapped).unwrap()),
            "36741c7f6962972231165e148df2fd433c06a1ece4bc1ae2710e630ee682f3303a88532c8e21794852809ae295f3f985107dd46aac3f5e9f0205d901a0647cc41c"
        );
    }

    /// The signature recovers to the key's own address, with the parity the
    /// last byte states and with no other.
    #[test]
    fn a_signature_recovers_to_the_signer() {
        let probe = account(Some(&json!(PROBE_KEY))).ok().unwrap();
        for seed in 0u8..8 {
            let digest = [seed.wrapping_mul(37).wrapping_add(1); 32];
            let signature = sign(&probe, &digest).unwrap();
            assert_eq!(recover(&digest, &signature), probe.address);
            let mut flipped = signature;
            flipped[64] = 0x1b + 0x1c - signature[64];
            assert_ne!(recover(&digest, &flipped), probe.address);
            // The low half of s: a value its own negation would not undercut.
            let halves = Signature::from_slice(&signature[..64]).unwrap();
            assert!(halves.normalize_s().is_none());
        }
    }
}
