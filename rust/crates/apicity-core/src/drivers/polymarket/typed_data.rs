//! The signature over an order, with the checks viem makes on the way.
//!
//! viem looks at an order twice. It first validates the typed data field by
//! field, but only a field that holds the JavaScript type it expects: a
//! funder address given as a number is passed over. Then it encodes the same
//! fields, which refuses what the first pass let through. An order with two
//! bad fields fails on the one viem meets first, so both passes are kept.

use serde_json::Value;

use crate::error::{Error, Result};

use super::address::{decode, has_shape, invalid_address, is_address, Address};
use super::bigint::{self, word_of, BigInt, Word};
use super::eip712::{
    address_word, digest, domain_separator, order_hash, typed_data_sign_hash, OrderWords,
    ORDER_TYPE,
};
use super::errors::{not_a_function, viem_error};
use super::js;
use super::order::{is_deposit_wallet, Order};
use super::signer::{sign as sign_digest, Account};

/// `2n ** 256n - 1n`.
const MAX_UINT256: &str =
    "115792089237316195423570985008687907853269984665640564039457584007913129639935";

/// viem's `IntegerOutOfRangeError`.
fn out_of_range(shown: &str, bits: u32, range: &str) -> Error {
    viem_error(
        "IntegerOutOfRangeError",
        &format!("Number \"{shown}\" is not in safe {bits}-bit unsigned integer range ({range})"),
        &[],
    )
}

/// A `uint256` field. viem prints a `BigInt` with its `n`.
fn uint256(value: &BigInt) -> Result<Word> {
    value.to_word().ok_or_else(|| {
        out_of_range(
            &format!("{}n", value.to_decimal()),
            256,
            &format!("0n to {MAX_UINT256}n"),
        )
    })
}

/// A `uint8` field, for any value the caller configured.
fn uint8(value: &Value) -> Result<Word> {
    let byte = bigint::from_js(Some(value))?.as_byte();
    byte.map(|byte| word_of(u64::from(byte)))
        .ok_or_else(|| out_of_range(&js::text(Some(value)), 8, "0 to 255"))
}

/// The first pass over an address: only text is looked at.
fn check_address_text(value: &Value) -> Result<()> {
    match value {
        Value::String(text) if !is_address(text) => Err(invalid_address(text)),
        _ => Ok(()),
    }
}

/// The first pass over the signature type: only a number is looked at.
fn check_type_number(value: &Value) -> Result<()> {
    match value {
        Value::Number(_) => uint8(value).map(|_| ()),
        _ => Ok(()),
    }
}

/// The bytes of an address the first pass accepted or passed over.
///
/// What is no string is tested as the text it prints as, so an array around
/// an address looks like one until viem asks it for `toLowerCase`.
fn address(value: &Value) -> Result<Address> {
    let text = js::text(Some(value));
    if !value.is_string() && has_shape(&text) {
        return Err(not_a_function("address.toLowerCase"));
    }
    decode(&text).ok_or_else(|| invalid_address(&text))
}

/// The bytes of a builder code, which the schema has already checked.
fn bytes32(text: &str) -> Result<Word> {
    let digits = text.strip_prefix("0x").unwrap_or(text);
    let bytes = hex::decode(digits).ok();
    bytes
        .and_then(|bytes| bytes.try_into().ok())
        .ok_or_else(|| Error::usage("the Polymarket builder code is not 32 bytes"))
}

/// The order's fields as ABI words, or the error the provider or viem
/// raises for the first field it cannot use.
fn words(order: &Order) -> Result<OrderWords> {
    // The provider's own `BigInt(...)` calls come before viem.
    let token_id = bigint::from_js(order.token_id)?;
    let maker_amount = bigint::from_js(Some(&order.amounts.maker_amount.as_str().into()))?;
    let taker_amount = bigint::from_js(Some(&order.amounts.taker_amount.as_str().into()))?;
    // viem's first pass, in struct order.
    let salt = uint256(&BigInt::from_i64(order.salt))?;
    check_address_text(&order.maker)?;
    check_address_text(&order.signer)?;
    let token_id = uint256(&token_id)?;
    let maker_amount = uint256(&maker_amount)?;
    let taker_amount = uint256(&taker_amount)?;
    check_type_number(&order.signature_type)?;
    let timestamp = uint256(&BigInt::from_i64(order.timestamp))?;
    // Its second pass meets only what the first passed over.
    Ok(OrderWords {
        salt,
        maker: address_word(&address(&order.maker)?),
        signer: address_word(&address(&order.signer)?),
        token_id,
        maker_amount,
        taker_amount,
        side: word_of(u64::from(order.amounts.side != "BUY")),
        signature_type: uint8(&order.signature_type)?,
        timestamp,
        metadata: [0u8; 32],
        builder: bytes32(&order.builder)?,
    })
}

/// `signOrder(account, order, negRisk)`: the signature as `0x` and hex.
///
/// A deposit wallet's contract checks the signature by rebuilding what was
/// signed, so behind the 65 bytes come the pieces it needs for that: the
/// exchange's domain separator, the order's hash, the order's type and the
/// length of that type.
pub fn sign(account: &Account, order: &Order, neg_risk: bool) -> Result<String> {
    let words = words(order)?;
    let domain = domain_separator(neg_risk);
    let contents = order_hash(&words);
    if !is_deposit_wallet(&order.signature_type) {
        let signature = sign_digest(account, &digest(&domain, &contents))?;
        return Ok(format!("0x{}", hex::encode(signature)));
    }
    let wrapped = typed_data_sign_hash(&contents, &words.signer);
    let signature = sign_digest(account, &digest(&domain, &wrapped))?;
    Ok(format!(
        "0x{}{}{}{}{:04x}",
        hex::encode(signature),
        hex::encode(domain),
        hex::encode(contents),
        hex::encode(ORDER_TYPE),
        ORDER_TYPE.len()
    ))
}

#[cfg(test)]
mod tests {
    use super::super::amounts::tick;
    use super::super::order::{draft, trader};
    use super::super::testing::{
        context, probe_options, probe_options_with, probe_options_without, recover, PROBE_ADDRESS,
    };
    use super::*;
    use serde_json::{json, Map};

    const OTHER_WALLET: &str = "0x1111111111111111111111111111111111111111";

    fn buy() -> Value {
        json!({"tokenID": "1234567890", "side": "BUY", "price": 0.5, "size": 10})
    }

    fn for_token(token_id: Value) -> Value {
        json!({"tokenID": token_id, "side": "BUY", "price": 0.5, "size": 10})
    }

    /// The signature over `request` on a one-cent market.
    fn signature(request: &Value, options: Map<String, Value>, neg_risk: bool) -> Result<String> {
        let context = context(options);
        let trader = trader(Some(request), &context.options)?;
        let one_cent = tick(Some(&json!(0.01)))?;
        let order = draft(Some(request), one_cent, &trader, &context)?;
        sign(&trader.account, &order, neg_risk)
    }

    fn error_text(request: Value, overrides: Value) -> String {
        let error = signature(&request, probe_options_with(overrides), false).unwrap_err();
        format!("{}: {}", error.name.unwrap_or_default(), error.message)
    }

    fn bad_address(shown: &str) -> String {
        format!("InvalidAddressError: Address \"{shown}\" is invalid.\n\n- Address must be a hex value of 20 bytes (40 hex characters).\n- Address must match its checksum counterpart.\n\nVersion: viem@2.58.10")
    }

    fn beyond_uint256(shown: &str) -> String {
        format!("IntegerOutOfRangeError: Number \"{shown}n\" is not in safe 256-bit unsigned integer range (0n to {MAX_UINT256}n)\n\nVersion: viem@2.58.10")
    }

    fn beyond_uint8(shown: &str) -> String {
        format!("IntegerOutOfRangeError: Number \"{shown}\" is not in safe 8-bit unsigned integer range (0 to 255)\n\nVersion: viem@2.58.10")
    }

    /// The probe order as each kind of wallet signs it, and on a
    /// negative-risk market: viem's own signatures.
    #[test]
    fn a_plain_order_is_signed_as_viem_signs_it() {
        let typed = |kind: Value| probe_options_with(json!({"clobSignatureType": kind}));
        let funded =
            probe_options_with(json!({"clobSignatureType": 1, "clobFunderAddress": OTHER_WALLET}));
        let own = "0xc6fe93eec34c67b50df2d0b88d7b3c84cc0fac23feeddc86ba93127af1ab6df74c9624e117493d170374d859dc795d71d43a5cc22bccb4d3d394ff563143a32c1c";
        let proxy = "0x7568dc2b97e7cbe3aae0d8d37b89e1fd60b0495e068b46a16d575564e9bea64d581d1b1fdab992d769cdec936a39d82df04af19140f87c640dc4e62eaddf91e51c";
        let safe = "0xaab8a3e10c76ab11ffb03fe92b757514eec9fc7e318f0a41facfd524ee15e98b31f24648315cefefe07c51fb472896745a53b87cf758a9e2decc80d6dcd8954e1c";
        let rows = [
            (probe_options(), false, own),
            (typed(json!(1)), false, proxy),
            (probe_options_without("clobSignatureType"), false, proxy),
            (typed(json!(2)), false, safe),
            // viem reads the text as the number it spells.
            (typed(json!("0x2")), false, safe),
            (funded, false, "0x39b5ad1381aecee0f3099a750a10ddb846357446b2c40366c8b837d1854af1573ec84390b55f7e963653b620d698536ffe4219b756be6c450f22f66508c1cf861c"),
            (probe_options(), true, "0xc03ae2c4274c3972b4f1b6957eda0d4cd8f29d246c8d9cea5005be142423ec1d0a231e5601f43fca46e5112d777651523e8a8cf7e68d1a261ba230a107c7b9371b"),
            // The same address in lower case is the same twenty bytes.
            (probe_options_with(json!({"clobFunderAddress": PROBE_ADDRESS.to_ascii_lowercase()})), false, own),
            (probe_options_with(json!({"clobBuilderCode": "0xABCDEFabcdef0123456789ABCDEFabcdef0123456789ABCDEFabcdef01234567"})), false, "0x268066d5c8ae1a7bf2801ed761961aaf03d639728e8b8a138f387f5453ee53ef0a2745c5b639075998ba7fc02ef9a6b03334d3da6b27983c71b273585e40154d1c"),
        ];
        for (options, neg_risk, expected) in rows {
            assert_eq!(signature(&buy(), options, neg_risk).unwrap(), expected);
        }
        let sell = json!({"tokenID": "1", "price": 0.5, "size": 10});
        assert_eq!(
            signature(&sell, probe_options(), false).unwrap(),
            "0xf10c691ca443ef285d6d1a02d8669e2ecb301e0422e2eba1495338dd5dab5b81543dc587f776a3ff5830e2fb3738a63acd2426eaeefcf4385932f087c2a066b41b"
        );
    }

    /// Signature type 3: the 65 bytes over the wrapped order, then the
    /// exchange's domain, the order's hash, its type and the type's length.
    #[test]
    fn a_deposit_wallet_appends_what_its_contract_rebuilds() {
        let order_type = hex::encode("Order(uint256 salt,address maker,address signer,uint256 tokenId,uint256 makerAmount,uint256 takerAmount,uint8 side,uint8 signatureType,uint256 timestamp,bytes32 metadata,bytes32 builder)");
        let exchange = "3264e159346253e26a64e00b69032db0e7d32f94628de3e6eecb50304d7af3d2";
        let neg_risk_exchange = "9b858f53327b0bd13af8ec14cfb35234fb9eb7b0504d1a4e61f433840d30e81a";
        let own_contents = "501da2d24c79fbc8038ad595acea216256dad63e9f7388bfa1db44a876c07377";
        let rows = [
            (PROBE_ADDRESS, false, "36741c7f6962972231165e148df2fd433c06a1ece4bc1ae2710e630ee682f3303a88532c8e21794852809ae295f3f985107dd46aac3f5e9f0205d901a0647cc41c", exchange, own_contents),
            (PROBE_ADDRESS, true, "4b1b993f9311a60f4e359f0f9b2f95066e39250ff9a5efa4574abf8d2ea4c9db31ebb3e2811f556a80d73b26c7c36c6f896b74cb3b03de6a898265d4ec96e2b71c", neg_risk_exchange, own_contents),
            (OTHER_WALLET, false, "f3278d6fdb35ec43e637f87d87e4b83de7713ed26544a95b56999e8a850905986ddf756e961053d03a371e81b5571bfcd61050747c38c8920d4d4cec74f523211b", exchange, "287deb59effdfc24d693a2b0b22b0ae5e8d364f7b511c336434000a5962d63e0"),
        ];
        for (wallet, neg_risk, inner, domain, contents) in rows {
            let options =
                probe_options_with(json!({"clobSignatureType": 3, "clobFunderAddress": wallet}));
            assert_eq!(
                signature(&buy(), options, neg_risk).unwrap(),
                format!("0x{inner}{domain}{contents}{order_type}00ba")
            );
        }
    }

    /// Anyone can check an order's signature: it recovers, over the digest
    /// built from the order's own fields, to the account named as signer.
    #[test]
    fn an_order_recovers_to_the_account_that_signed_it() {
        let own_key =
            json!({"clobPrivateKey": format!("0x{}", "22".repeat(32)), "clobFunderAddress": null});
        for options in [probe_options(), probe_options_with(own_key)] {
            let context = context(options);
            let request = buy();
            let trader = trader(Some(&request), &context.options).unwrap();
            let one_cent = tick(Some(&json!(0.01))).unwrap();
            let order = draft(Some(&request), one_cent, &trader, &context).unwrap();
            let fields = words(&order).unwrap();
            for neg_risk in [false, true] {
                let signature = sign(&trader.account, &order, neg_risk).unwrap();
                let signature = hex::decode(&signature[2..]).unwrap();
                let signed = digest(&domain_separator(neg_risk), &order_hash(&fields));
                let elsewhere = digest(&domain_separator(!neg_risk), &order_hash(&fields));
                assert_eq!(recover(&signed, &signature), trader.account.address);
                assert_ne!(recover(&elsewhere, &signature), trader.account.address);
            }
        }
    }

    /// The oracle's error for each token id `BigInt` or viem refuses.
    #[test]
    fn a_token_id_is_an_unsigned_256_bit_integer() {
        let above =
            "115792089237316195423570985008687907853269984665640564039457584007913129639936";
        let refused = [
            (json!(null), "TypeError: Cannot convert null to a BigInt".to_string()),
            (json!("abc"), "SyntaxError: Cannot convert abc to a BigInt".to_string()),
            (json!("1.0"), "SyntaxError: Cannot convert 1.0 to a BigInt".to_string()),
            (json!("-0x10"), "SyntaxError: Cannot convert -0x10 to a BigInt".to_string()),
            (json!({}), "SyntaxError: Cannot convert [object Object] to a BigInt".to_string()),
            (json!(1.5), "RangeError: The number 1.5 cannot be converted to a BigInt because it is not an integer".to_string()),
            (json!("-5"), beyond_uint256("-5")),
            (json!(-5), beyond_uint256("-5")),
            (json!(above), beyond_uint256(above)),
        ];
        for (token_id, message) in refused {
            assert_eq!(error_text(for_token(token_id), json!({})), message);
        }
        let missing = json!({"side": "BUY", "price": 0.5, "size": 10});
        assert_eq!(
            error_text(missing, json!({})),
            "TypeError: Cannot convert undefined to a BigInt"
        );
        // Each of these is read as the number it stands for.
        let twelve = signature(&for_token(json!("12")), probe_options(), false).unwrap();
        for same in [
            json!(12),
            json!(" 12 "),
            json!("12\n"),
            json!("+12"),
            json!("0xc"),
            json!("0b1100"),
            json!([[12]]),
        ] {
            assert_eq!(
                signature(&for_token(same), probe_options(), false).unwrap(),
                twelve
            );
        }
        assert!(signature(&for_token(json!(MAX_UINT256)), probe_options(), false).is_ok());
    }

    /// The oracle's error for each funder viem refuses.
    #[test]
    fn a_funder_is_an_address() {
        let no_checksum = PROBE_ADDRESS.to_ascii_uppercase().replacen("0X", "0x", 1);
        let refused = [
            (json!("0x1234"), "0x1234"),
            (json!(""), ""),
            (json!(no_checksum), no_checksum.as_str()),
            (
                json!("0X19e7e376e7c213b7e7e7e46cc70a5dd086daff2a"),
                "0X19e7e376e7c213b7e7e7e46cc70a5dd086daff2a",
            ),
            (json!(5), "5"),
            (json!(true), "true"),
            (json!({}), "[object Object]"),
            (json!(["0x12"]), "0x12"),
        ];
        for (funder, shown) in refused {
            let found = error_text(buy(), json!({"clobFunderAddress": funder}));
            assert_eq!(found, bad_address(shown));
        }
        assert_eq!(
            error_text(
                buy(),
                json!({"clobFunderAddress": [PROBE_ADDRESS.to_ascii_lowercase()]})
            ),
            "TypeError: address.toLowerCase is not a function"
        );
        assert_eq!(
            error_text(
                buy(),
                json!({"clobFunderAddress": 5, "clobSignatureType": 3})
            ),
            bad_address("5")
        );
    }

    /// The oracle's error for each signature type `BigInt` or viem refuses.
    #[test]
    fn a_signature_type_is_one_byte() {
        let refused = [
            (json!(300), beyond_uint8("300")),
            (json!(256), beyond_uint8("256")),
            (json!(-1), beyond_uint8("-1")),
            (json!("300"), beyond_uint8("300")),
            (json!(" 300 "), beyond_uint8(" 300 ")),
            (json!([300]), beyond_uint8("300")),
            (json!(1e21), beyond_uint8("1e+21")),
            (json!("abc"), "SyntaxError: Cannot convert abc to a BigInt".to_string()),
            (json!(1.5), "RangeError: The number 1.5 cannot be converted to a BigInt because it is not an integer".to_string()),
        ];
        for (kind, message) in refused {
            assert_eq!(
                error_text(buy(), json!({"clobSignatureType": kind})),
                message
            );
        }
        assert!(signature(
            &buy(),
            probe_options_with(json!({"clobSignatureType": 255})),
            false
        )
        .is_ok());
    }

    /// With two bad fields, the one viem meets first is named. Its first
    /// pass skips a field that is not of the type it expects, so a funder
    /// that is no text is found only after every number.
    #[test]
    fn the_first_field_viem_meets_is_the_one_refused() {
        let minus_five = for_token(json!("-5"));
        let negative = json!({"tokenID": "1234567890", "side": "BUY", "price": 0.5, "size": -10});
        let rows = [
            (
                minus_five.clone(),
                json!({"clobFunderAddress": "0x12"}),
                bad_address("0x12"),
            ),
            (
                minus_five.clone(),
                json!({"clobFunderAddress": 5}),
                beyond_uint256("-5"),
            ),
            (
                minus_five,
                json!({"clobSignatureType": 300}),
                beyond_uint256("-5"),
            ),
            (
                negative,
                json!({"clobSignatureType": 300}),
                beyond_uint256("-5000000"),
            ),
            (
                buy(),
                json!({"clobFunderAddress": "0x12", "clobSignatureType": 300}),
                bad_address("0x12"),
            ),
            (
                buy(),
                json!({"clobFunderAddress": 5, "clobSignatureType": 300}),
                beyond_uint8("300"),
            ),
            (
                buy(),
                json!({"clobFunderAddress": 5, "clobSignatureType": "300"}),
                bad_address("5"),
            ),
        ];
        for (request, overrides, message) in rows {
            assert_eq!(error_text(request, overrides), message);
        }
    }
}
