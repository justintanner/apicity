//! An order as `placeOrder` builds it: who trades, what the order says, and
//! the body it is posted in.
//!
//! The provider copies several fields straight from the request and the
//! options into the order without looking at them. The body then shows them
//! as the caller wrote them, while signing reads them as numbers and
//! addresses, so such a field stays a JSON value here.

use serde_json::{json, Map, Value};

use crate::drivers::Entropy;
use crate::error::Result;
use crate::request::Context;

use super::amounts::{amounts, Amounts, Tick};
use super::errors::{missing_clock, missing_entropy, plain_error};
use super::js::{self, Js};
use super::number;
use super::options::option;
use super::signer::{account, Account};
use super::zod::{parse_bytes32, BYTES32_ZERO};

/// `DEFAULT_SIGNATURE_TYPE`: an email or Magic wallet's proxy.
const DEFAULT_SIGNATURE_TYPE: u8 = 1;

/// The random bytes one salt takes.
const SALT_BYTES: usize = 3;

/// Who trades. All of it is read, and checked, before anything is sent.
pub struct Trader {
    pub account: Account,
    /// The API key the order is posted under, as the option holds it.
    owner: Value,
    /// The builder attribution code, lower-cased; zero without one.
    builder: String,
}

/// The builder code of the request, else of the options. Only a missing one
/// falls through: `null` is parsed, and refused.
fn builder_code(request: Js, options: &Map<String, Value>) -> Result<String> {
    let code = js::read(request, "builder")?.or_else(|| option(options, "clobBuilderCode"));
    code.map_or_else(|| Ok(BYTES32_ZERO.to_string()), parse_bytes32)
}

/// `requirePrivateKey(opts)`, made into an account.
fn wallet(options: &Map<String, Value>) -> Result<Account> {
    let private_key = option(options, "clobPrivateKey");
    if !js::truthy(private_key) {
        return Err(plain_error(
            "Polymarket order signing requires clobPrivateKey",
        ));
    }
    account(private_key)
}

/// `requireApiKey(opts)`.
fn api_key(options: &Map<String, Value>) -> Result<Value> {
    let from_credentials = js::get(option(options, "clobApiCredentials"), "key");
    js::or_else(from_credentials, option(options, "clobApiKey"))
        .filter(|key| js::truthy(Some(key)))
        .cloned()
        .ok_or_else(|| plain_error("Polymarket order signing requires clobApiKey"))
}

/// The checks `placeOrder` makes before it sends anything, in its order.
pub fn trader(request: Js, options: &Map<String, Value>) -> Result<Trader> {
    Ok(Trader {
        builder: builder_code(request, options)?,
        account: wallet(options)?,
        owner: api_key(options)?,
    })
}

/// An order before it is signed.
pub struct Order<'a> {
    pub salt: i64,
    /// The address that pays: the funder, or the signing account.
    pub maker: Value,
    pub signer: Value,
    pub token_id: Js<'a>,
    pub amounts: Amounts,
    pub signature_type: Value,
    /// Milliseconds since the epoch.
    pub timestamp: i64,
    expiration: String,
    pub builder: String,
}

/// `signatureType === 3`: a deposit wallet, which signs for itself.
pub fn is_deposit_wallet(signature_type: &Value) -> bool {
    signature_type.as_f64() == Some(3.0)
}

/// `opts[name] ?? fallback`.
fn option_or(options: &Map<String, Value>, name: &str, fallback: &Value) -> Value {
    let chosen = js::or_else(option(options, name), Some(fallback));
    chosen.unwrap_or(fallback).clone()
}

/// Refuse to build an order without the caller's clock and random bytes:
/// it would be signed over a constant time or salt.
pub fn check_context(context: &Context) -> Result<()> {
    if context.now_ms.is_none() {
        return Err(missing_clock());
    }
    if context.entropy.len() < SALT_BYTES {
        return Err(missing_entropy());
    }
    Ok(())
}

/// `Math.round(Math.random() * Date.now())`.
fn salt(entropy: &[u8], now_ms: i64) -> i64 {
    number::round(Entropy::new(entropy).fraction() * now_ms as f64) as i64
}

/// `req.expiration?.toString() ?? "0"`.
fn expiration(request: Js) -> String {
    let given = js::get(request, "expiration");
    if js::nullish(given) {
        return "0".to_string();
    }
    js::text(given)
}

/// The order for `request` on a market with this tick size.
pub fn draft<'a>(
    request: Js<'a>,
    tick: &Tick,
    trader: &Trader,
    context: &Context,
) -> Result<Order<'a>> {
    let now_ms = context.now_ms.ok_or_else(missing_clock)?;
    let own_address = Value::from(trader.account.address.as_str());
    let default_type = Value::from(DEFAULT_SIGNATURE_TYPE);
    let signature_type = option_or(&context.options, "clobSignatureType", &default_type);
    let maker = option_or(&context.options, "clobFunderAddress", &own_address);
    let signer = if is_deposit_wallet(&signature_type) {
        maker.clone()
    } else {
        own_address
    };
    Ok(Order {
        salt: salt(&context.entropy, now_ms),
        maker,
        signer,
        token_id: js::get(request, "tokenID"),
        amounts: amounts(request, tick)?,
        signature_type,
        timestamp: now_ms,
        expiration: expiration(request),
        builder: trader.builder.clone(),
    })
}

/// The body of `POST /order`: the signed order, whose it is and how long it
/// may rest.
pub fn post_body(request: Js, trader: &Trader, order: &Order, signature: String) -> Value {
    let good_till_cancelled = Value::from("GTC");
    let order_type = js::or_else(js::get(request, "orderType"), Some(&good_till_cancelled));
    json!({
        "order": {
            "salt": order.salt,
            "maker": order.maker,
            "signer": order.signer,
            "tokenId": order.token_id,
            "side": order.amounts.side,
            "makerAmount": order.amounts.maker_amount,
            "takerAmount": order.amounts.taker_amount,
            "signatureType": order.signature_type,
            "timestamp": order.timestamp.to_string(),
            "expiration": order.expiration,
            "metadata": BYTES32_ZERO,
            "builder": order.builder,
            "signature": signature,
        },
        "owner": trader.owner,
        "orderType": order_type,
        "deferExec": false,
        "postOnly": false,
    })
}

#[cfg(test)]
mod tests {
    use super::super::amounts::tick;
    use super::super::testing::{
        context, probe_options, probe_options_with, probe_options_without, NOW_MS, PROBE_ADDRESS,
    };
    use super::*;

    const OTHER_WALLET: &str = "0x1111111111111111111111111111111111111111";

    fn buy() -> Value {
        json!({"tokenID": "1234567890", "side": "BUY", "price": 0.5, "size": 10})
    }

    fn buy_with(extra: Value) -> Value {
        let mut request = buy();
        let fields = extra.as_object().cloned().unwrap();
        request.as_object_mut().unwrap().extend(fields);
        request
    }

    /// The order and body for `request` under `options`, signed `0xsigned`.
    fn body_of(request: &Value, options: Map<String, Value>) -> Value {
        let context = context(options);
        let trader = trader(Some(request), &context.options).unwrap();
        let one_cent = tick(Some(&json!(0.01))).unwrap();
        let order = draft(Some(request), one_cent, &trader, &context).unwrap();
        post_body(Some(request), &trader, &order, "0xsigned".to_string())
    }

    fn refusal(request: Value, options: Map<String, Value>) -> String {
        let error = trader(Some(&request), &options).err().unwrap();
        format!("{}: {}", error.name.unwrap_or_default(), error.message)
    }

    /// The builder code is read first, then the private key, then the API
    /// key, whatever else is wrong.
    #[test]
    fn the_checks_run_in_the_providers_order() {
        let nothing = Map::new();
        let bad_builder = refusal(buy_with(json!({"builder": "0x12"})), nothing.clone());
        assert!(bad_builder.starts_with("ZodError: ["), "{bad_builder}");
        assert_eq!(
            refusal(buy(), nothing),
            "Error: Polymarket order signing requires clobPrivateKey"
        );
        let bad_key = probe_options_with(json!({"clobPrivateKey": "0x1234", "clobApiKey": ""}));
        assert_eq!(
            refusal(buy(), bad_key),
            "Error: invalid private key, expected hex or 32 bytes, got string"
        );
        let no_api_key = "Error: Polymarket order signing requires clobApiKey";
        assert_eq!(
            refusal(buy(), probe_options_without("clobApiKey")),
            no_api_key
        );
        assert_eq!(
            refusal(buy(), probe_options_with(json!({"clobApiKey": ""}))),
            no_api_key
        );
        // An empty key in the credentials is a key, so nothing replaces it.
        let empty =
            json!({"clobApiCredentials": {"key": "", "secret": "c2VjcmV0", "passphrase": "cp"}});
        assert_eq!(refusal(buy(), probe_options_with(empty)), no_api_key);
        let missing = trader(None, &probe_options()).err().unwrap();
        assert_eq!(
            missing.message,
            "Cannot read properties of undefined (reading 'builder')"
        );
    }

    #[test]
    fn the_owner_is_the_api_key() {
        let owner =
            |overrides: Value| body_of(&buy(), probe_options_with(overrides))["owner"].clone();
        assert_eq!(owner(json!({})), "00000000-0000-4000-8000-0000000000aa");
        assert_eq!(owner(json!({"clobApiKey": 12345})), 12345);
        assert_eq!(owner(json!({"clobApiCredentials": {"key": "ck"}})), "ck");
        assert_eq!(
            owner(json!({"clobApiCredentials": {"secret": "c2VjcmV0"}})),
            "00000000-0000-4000-8000-0000000000aa"
        );
    }

    /// The code of the request wins over the option; either is trimmed and
    /// lower-cased, and `null` is no way to say "none".
    #[test]
    fn a_builder_code_is_read_from_the_request_or_the_options() {
        let written = "0xABCDEFabcdef0123456789ABCDEFabcdef0123456789ABCDEFabcdef01234567";
        let lower = written.to_ascii_lowercase();
        let from_option = probe_options_with(json!({"clobBuilderCode": written}));
        assert_eq!(
            body_of(&buy(), from_option)["order"]["builder"],
            lower.as_str()
        );
        let given = buy_with(json!({"builder": format!("  {written}\n")}));
        let ignored = probe_options_with(json!({"clobBuilderCode": "nope"}));
        assert_eq!(
            body_of(&given, ignored.clone())["order"]["builder"],
            lower.as_str()
        );
        assert!(refusal(buy(), ignored).starts_with("ZodError: ["));
        let null = refusal(buy_with(json!({"builder": null})), probe_options());
        assert!(null.contains("expected string, received null"), "{null}");
        assert_eq!(
            body_of(&buy(), probe_options())["order"]["builder"],
            BYTES32_ZERO
        );
    }

    /// Who pays and who signs: a proxy pays for the account that signs, but
    /// a deposit wallet is named as the signer itself.
    #[test]
    fn the_signature_type_decides_who_is_named_as_signer() {
        let parties = |options: Map<String, Value>| {
            let order = body_of(&buy(), options)["order"].clone();
            (
                order["maker"].clone(),
                order["signer"].clone(),
                order["signatureType"].clone(),
            )
        };
        let funded = |kind: Value| {
            probe_options_with(
                json!({"clobSignatureType": kind, "clobFunderAddress": OTHER_WALLET}),
            )
        };
        let own = json!(PROBE_ADDRESS);
        let other = json!(OTHER_WALLET);
        assert_eq!(
            parties(funded(json!(1))),
            (other.clone(), own.clone(), json!(1))
        );
        assert_eq!(
            parties(funded(json!(3))),
            (other.clone(), other.clone(), json!(3))
        );
        // `=== 3` is false for the text and for the array.
        assert_eq!(
            parties(funded(json!("3"))),
            (other.clone(), own.clone(), json!("3"))
        );
        assert_eq!(
            parties(funded(json!([3]))),
            (other, own.clone(), json!([3]))
        );
        // Without a funder the account pays; without a type it is a proxy.
        let unfunded = probe_options_without("clobFunderAddress");
        assert_eq!(parties(unfunded), (own.clone(), own.clone(), json!(0)));
        let untyped = probe_options_without("clobSignatureType");
        assert_eq!(parties(untyped), (own.clone(), own.clone(), json!(1)));
        let null =
            probe_options_with(json!({"clobSignatureType": null, "clobFunderAddress": null}));
        assert_eq!(parties(null), (own.clone(), own, json!(1)));
    }

    #[test]
    fn the_salt_and_the_time_come_from_the_context() {
        let body = body_of(&buy(), probe_options());
        assert_eq!(body["order"]["salt"], 1_564_020_097_008_i64);
        assert_eq!(body["order"]["timestamp"], "1767323045678");
        assert_eq!(salt(&[0, 0, 0], NOW_MS), 0);
        // The highest fraction, 1 - 2^-24.
        assert_eq!(salt(&[255, 255, 255], NOW_MS), 1_767_322_940_337);
    }

    #[test]
    fn an_expiration_goes_out_as_text() {
        let rows = [
            (json!(1_700_000_000), "1700000000"),
            (json!("1700000000"), "1700000000"),
            (json!(0), "0"),
            (json!(null), "0"),
            (json!(1.5), "1.5"),
            (json!(1e21), "1e+21"),
            (json!(false), "false"),
            (json!({}), "[object Object]"),
            (json!([1, 2]), "1,2"),
            (json!(""), ""),
        ];
        for (given, expected) in rows {
            let request = buy_with(json!({"expiration": given}));
            assert_eq!(
                body_of(&request, probe_options())["order"]["expiration"],
                expected
            );
        }
    }

    /// Only a missing or `null` order type becomes `"GTC"`.
    #[test]
    fn an_order_type_goes_out_as_given() {
        let sent = |given: Value| {
            body_of(&buy_with(json!({"orderType": given})), probe_options())["orderType"].clone()
        };
        assert_eq!(body_of(&buy(), probe_options())["orderType"], "GTC");
        assert_eq!(sent(json!(null)), "GTC");
        for given in [json!("FOK"), json!(5), json!(""), json!(false)] {
            assert_eq!(sent(given.clone()), given);
        }
    }

    /// Without a clock an order would be stamped 1970, and without random
    /// bytes every order would carry the salt 0.
    #[test]
    fn an_order_needs_a_clock_and_random_bytes() {
        let ready = context(probe_options());
        assert!(check_context(&ready).is_ok());
        let timeless = Context {
            now_ms: None,
            ..ready.clone()
        };
        assert_eq!(
            check_context(&timeless).unwrap_err().message,
            missing_clock().message
        );
        for bytes in 0..SALT_BYTES {
            let predictable = Context {
                entropy: vec![7; bytes],
                ..ready.clone()
            };
            assert_eq!(
                check_context(&predictable).unwrap_err().message,
                missing_entropy().message
            );
        }
    }
}
