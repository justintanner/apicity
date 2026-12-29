//! The EIP-712 hashes of a Polymarket order.
//!
//! An order is signed as typed data under the CTF Exchange domain. A deposit
//! wallet (signature type 3) signs the same order wrapped in a
//! `TypedDataSign` struct, and appends the pieces its contract needs to
//! rebuild that hash. The type strings are the ones the TypeScript provider
//! hands viem; every hash here was checked against viem's.

use sha3::{Digest, Keccak256};

use super::address::Address;
use super::bigint::{word_of, Word};

/// Polygon mainnet, the chain every order is signed for.
const CHAIN_ID: u64 = 137;

/// The CTF Exchange an ordinary market's orders are verified by:
/// `0xE111180000d2663C0091e4f400237545B87B996B`.
const EXCHANGE: Address = [
    0xe1, 0x11, 0x18, 0x00, 0x00, 0xd2, 0x66, 0x3c, 0x00, 0x91, 0xe4, 0xf4, 0x00, 0x23, 0x75, 0x45,
    0xb8, 0x7b, 0x99, 0x6b,
];

/// The exchange for a negative-risk market:
/// `0xe2222d279d744050d28e00520010520000310F59`.
const NEG_RISK_EXCHANGE: Address = [
    0xe2, 0x22, 0x2d, 0x27, 0x9d, 0x74, 0x40, 0x50, 0xd2, 0x8e, 0x00, 0x52, 0x00, 0x10, 0x52, 0x00,
    0x00, 0x31, 0x0f, 0x59,
];

const DOMAIN_TYPE: &str =
    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)";

const DOMAIN_NAME: &str = "Polymarket CTF Exchange";

const DOMAIN_VERSION: &str = "2";

/// The order struct, as the deposit wallet's signature spells it out.
pub const ORDER_TYPE: &str = "Order(uint256 salt,address maker,address signer,uint256 tokenId,uint256 makerAmount,uint256 takerAmount,uint8 side,uint8 signatureType,uint256 timestamp,bytes32 metadata,bytes32 builder)";

/// The wrapper a deposit wallet signs; `encodeType` puts the struct it
/// refers to after it.
const TYPED_DATA_SIGN_TYPE: &str = "TypedDataSign(Order contents,string name,string version,uint256 chainId,address verifyingContract,bytes32 salt)";

const DEPOSIT_WALLET_NAME: &str = "DepositWallet";

const DEPOSIT_WALLET_VERSION: &str = "1";

/// The fields of an order, each already one ABI word, in struct order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrderWords {
    pub salt: Word,
    pub maker: Word,
    pub signer: Word,
    pub token_id: Word,
    pub maker_amount: Word,
    pub taker_amount: Word,
    pub side: Word,
    pub signature_type: Word,
    pub timestamp: Word,
    pub metadata: Word,
    pub builder: Word,
}

fn keccak256(bytes: &[u8]) -> Word {
    Keccak256::digest(bytes).into()
}

/// The Keccak-256 of words laid end to end: `keccak256(abi.encode(...))`
/// for static types.
fn hash_words(words: &[Word]) -> Word {
    let mut hasher = Keccak256::new();
    for word in words {
        hasher.update(word);
    }
    hasher.finalize().into()
}

/// An address as an ABI word: left-padded with zeros.
pub fn address_word(address: &Address) -> Word {
    let mut word = [0u8; 32];
    word[12..].copy_from_slice(address);
    word
}

/// The domain separator of the exchange that settles the market's orders.
pub fn domain_separator(neg_risk: bool) -> Word {
    let exchange = if neg_risk {
        NEG_RISK_EXCHANGE
    } else {
        EXCHANGE
    };
    hash_words(&[
        keccak256(DOMAIN_TYPE.as_bytes()),
        keccak256(DOMAIN_NAME.as_bytes()),
        keccak256(DOMAIN_VERSION.as_bytes()),
        word_of(CHAIN_ID),
        address_word(&exchange),
    ])
}

/// `hashStruct(Order)`: the type hash, then the fields.
pub fn order_hash(order: &OrderWords) -> Word {
    hash_words(&[
        keccak256(ORDER_TYPE.as_bytes()),
        order.salt,
        order.maker,
        order.signer,
        order.token_id,
        order.maker_amount,
        order.taker_amount,
        order.side,
        order.signature_type,
        order.timestamp,
        order.metadata,
        order.builder,
    ])
}

/// `hashStruct(TypedDataSign)` for an order whose hash is `contents`: the
/// deposit wallet's own domain fields follow the order, and its verifying
/// contract is the order's signer.
pub fn typed_data_sign_hash(contents: &Word, wallet: &Word) -> Word {
    let type_text = format!("{TYPED_DATA_SIGN_TYPE}{ORDER_TYPE}");
    hash_words(&[
        keccak256(type_text.as_bytes()),
        *contents,
        keccak256(DEPOSIT_WALLET_NAME.as_bytes()),
        keccak256(DEPOSIT_WALLET_VERSION.as_bytes()),
        word_of(CHAIN_ID),
        *wallet,
        [0u8; 32],
    ])
}

/// The digest that is signed: `keccak256(0x1901 ‖ domain ‖ struct)`.
pub fn digest(domain: &Word, structure: &Word) -> Word {
    let mut hasher = Keccak256::new();
    hasher.update([0x19, 0x01]);
    hasher.update(domain);
    hasher.update(structure);
    hasher.finalize().into()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drivers::polymarket::address::{checksummed, decode};

    fn hex_word(word: &Word) -> String {
        hex::encode(word)
    }

    fn word(text: &str) -> Word {
        hex::decode(text).unwrap().try_into().unwrap()
    }

    /// The order the oracle signs for the pinned clock and random stream:
    /// token 1234567890, BUY 10 at 0.5.
    fn probe_order(signature_type: u64) -> OrderWords {
        let account = address_word(&decode("0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a").unwrap());
        OrderWords {
            salt: word_of(1_564_020_097_008),
            maker: account,
            signer: account,
            token_id: word_of(1_234_567_890),
            maker_amount: word_of(5_000_000),
            taker_amount: word_of(10_000_000),
            side: word_of(0),
            signature_type: word_of(signature_type),
            timestamp: word_of(1_767_323_045_678),
            metadata: [0u8; 32],
            builder: [0u8; 32],
        }
    }

    /// viem's `keccak256(toHex(text))` for each type string.
    #[test]
    fn the_type_hashes_match_viem() {
        assert_eq!(ORDER_TYPE.len(), 186);
        assert_eq!(
            hex_word(&keccak256(ORDER_TYPE.as_bytes())),
            "bb86318a2138f5fa8ae32fbe8e659f8fcf13cc6ae4014a707893055433818589"
        );
        assert_eq!(
            hex_word(&keccak256(DOMAIN_TYPE.as_bytes())),
            "8b73c3c69bb8fe3d512ecc4cf759cc79239f7b179b0ffacaa9a75d522b39400f"
        );
        assert_eq!(
            hex_word(&keccak256(DOMAIN_NAME.as_bytes())),
            "f30041e9aac4c4d3a1481d2941dfb0a844a72040e9bbc79a810d1ec5b5d6c7af"
        );
        assert_eq!(
            hex_word(&keccak256(DOMAIN_VERSION.as_bytes())),
            "ad7c5bef027816a800da1736444fb58a807ef4c9603b7848673f7e3a68eb14a5"
        );
        let wrapper = format!("{TYPED_DATA_SIGN_TYPE}{ORDER_TYPE}");
        assert_eq!(
            hex_word(&keccak256(wrapper.as_bytes())),
            "6ba028565cb324c2aa02bb714b9816d0bddd557a2f33bb36cf13272a4256bd42"
        );
        assert_eq!(
            hex_word(&keccak256(b"")),
            "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
        );
    }

    /// The addresses as the TypeScript provider writes them.
    #[test]
    fn the_exchanges_are_the_providers() {
        assert_eq!(
            checksummed(&EXCHANGE),
            "0xE111180000d2663C0091e4f400237545B87B996B"
        );
        assert_eq!(
            checksummed(&NEG_RISK_EXCHANGE),
            "0xe2222d279d744050d28e00520010520000310F59"
        );
    }

    /// viem's `domainSeparator` for the two exchanges.
    #[test]
    fn the_domain_separators_match_viem() {
        assert_eq!(
            hex_word(&domain_separator(false)),
            "3264e159346253e26a64e00b69032db0e7d32f94628de3e6eecb50304d7af3d2"
        );
        assert_eq!(
            hex_word(&domain_separator(true)),
            "9b858f53327b0bd13af8ec14cfb35234fb9eb7b0504d1a4e61f433840d30e81a"
        );
    }

    /// viem's `hashStruct` and `hashTypedData` for the probe order.
    #[test]
    fn the_order_hash_and_digest_match_viem() {
        let order = probe_order(0);
        let structure = order_hash(&order);
        assert_eq!(
            hex_word(&structure),
            "14e1c57ad1505fed3819d6df92902853a7146d72f6983faacedd7450aa25cb1a"
        );
        assert_eq!(
            hex_word(&digest(&domain_separator(false), &structure)),
            "dc798a74cc1f2308a7697ea596ce53fc6481ad1c8a48bdc748a5f2aa023b106c"
        );
        assert_eq!(
            hex_word(&digest(&domain_separator(true), &structure)),
            "2b07196f4f5f582d95d5469a59a0d1155d14631077c2ea4cf8428a4865775edd"
        );
    }

    /// viem's hashes for the same order under a deposit wallet.
    #[test]
    fn the_wrapped_hash_and_digest_match_viem() {
        let order = probe_order(3);
        let contents = order_hash(&order);
        assert_eq!(
            hex_word(&contents),
            "501da2d24c79fbc8038ad595acea216256dad63e9f7388bfa1db44a876c07377"
        );
        let wrapped = typed_data_sign_hash(&contents, &order.signer);
        assert_eq!(
            hex_word(&wrapped),
            "3aa21adbe4adfbb1d22b34f0e0b6de4fb180c3d04f5c0590e1cb35f6d34c424e"
        );
        assert_eq!(
            digest(&domain_separator(false), &wrapped),
            word("3198b84efe7e5f7cf403c442081dd56424d40aa711e20de79e777f8f92115b32")
        );
    }
}
