//! L2 headers: the HMAC every account and trading request carries.
//!
//! The exchange checks an HMAC-SHA256 over the time, the method, the path
//! and the body, keyed by the API secret. The provider builds it with Web
//! Crypto; the steps here are the same ones in the same order, so the same
//! options fail the same way and a good secret gives the same signature.

use base64::Engine;
use hmac::{Hmac, Mac};
use serde_json::{json, Map, Value};
use sha2::Sha256;

use crate::error::{Error, Result};
use crate::guard_headers::address_refusal;
use crate::request::Unsigned;

use super::errors::{cannot_read, js_error, missing_clock, not_a_function, polymarket_error};
use super::headers::Entry;
use super::js::{self, Js};
use crate::web::url;

/// What is signed: one request.
#[derive(Debug, Clone, Copy)]
pub struct Signed<'a> {
    pub method: &'a str,
    pub url: &'a str,
    /// The body text, when the request has one.
    pub body: Option<&'a str>,
}

/// The API credentials: `clobApiCredentials`, or the three plain options.
struct Credentials<'a> {
    key: Js<'a>,
    secret: Js<'a>,
    passphrase: Js<'a>,
}

/// `credentialsFromOptions()`: the object wins when it is truthy, whatever
/// it holds; the plain options count only when all three are truthy.
fn credentials(options: &Map<String, Value>) -> Option<Credentials<'_>> {
    let object = options.get("clobApiCredentials");
    if js::truthy(object) {
        return Some(Credentials {
            key: js::get(object, "key"),
            secret: js::get(object, "secret"),
            passphrase: js::get(object, "passphrase"),
        });
    }
    let plain = Credentials {
        key: options.get("clobApiKey"),
        secret: options.get("clobApiSecret"),
        passphrase: options.get("clobApiPassphrase"),
    };
    let complete =
        js::truthy(plain.key) && js::truthy(plain.secret) && js::truthy(plain.passphrase);
    complete.then_some(plain)
}

/// The secret as text. `base64ToArrayBuffer` calls `secret.replace(...)`
/// first, so anything that is not a string fails there.
fn secret_text<'a>(secret: Js<'a>) -> Result<&'a str> {
    match secret {
        Some(Value::String(text)) => Ok(text),
        Some(Value::Null) => Err(cannot_read("null", "replace")),
        None => Err(cannot_read("undefined", "replace")),
        Some(_) => Err(not_a_function("base64.replace")),
    }
}

/// The secret in the standard alphabet: `-` and `_` become `+` and `/`,
/// and every other character outside the alphabet and `=` is dropped.
fn standard_alphabet(secret: &str) -> String {
    secret
        .chars()
        .filter_map(|ch| match ch {
            '-' => Some('+'),
            '_' => Some('/'),
            'A'..='Z' | 'a'..='z' | '0'..='9' | '+' | '/' | '=' => Some(ch),
            _ => None,
        })
        .collect()
}

/// The six bits of one alphabet character.
fn sextet(ch: u8) -> Option<u32> {
    match ch {
        b'A'..=b'Z' => Some((ch - b'A') as u32),
        b'a'..=b'z' => Some((ch - b'a') as u32 + 26),
        b'0'..=b'9' => Some((ch - b'0') as u32 + 52),
        b'+' => Some(62),
        b'/' => Some(63),
        _ => None,
    }
}

/// The DOMException `atob` throws.
fn invalid_character() -> Error {
    js_error("InvalidCharacterError", "Invalid character").with_code(Value::from(5))
}

/// Up to two `=` taken off the end, as the forgiving decoder does when the
/// length is a multiple of four.
fn without_padding(data: &str) -> &str {
    let once = data.strip_suffix('=').unwrap_or(data);
    once.strip_suffix('=').unwrap_or(once)
}

/// `atob(data)` for a string whose length is a multiple of four: the
/// forgiving base64 decoder of the HTML standard. Bits left over after the
/// last whole byte are dropped.
fn forgiving_decode(data: &str) -> Result<Vec<u8>> {
    let data = without_padding(data);
    if data.len() % 4 == 1 {
        return Err(invalid_character());
    }
    let mut out: Vec<u8> = Vec::with_capacity(data.len() * 3 / 4);
    let mut buffer: u32 = 0;
    let mut bits = 0;
    for &ch in data.as_bytes() {
        buffer = (buffer << 6) | sextet(ch).ok_or_else(invalid_character)?;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buffer >> bits) as u8);
            buffer &= (1 << bits) - 1;
        }
    }
    Ok(out)
}

/// `base64ToArrayBuffer(secret)`: the key bytes.
fn key_bytes(secret: &str) -> Result<Vec<u8>> {
    let clean = standard_alphabet(secret);
    let padding = "=".repeat((4 - clean.len() % 4) % 4);
    forgiving_decode(&format!("{clean}{padding}"))
}

/// The HMAC key, or the DOMException Web Crypto throws for an empty one.
fn mac(secret: Js) -> Result<Hmac<Sha256>> {
    let key = key_bytes(secret_text(secret)?)?;
    if key.is_empty() {
        return Err(
            js_error("DataError", "Zero-length key is not supported").with_code(Value::from(0))
        );
    }
    Hmac::<Sha256>::new_from_slice(&key)
        .map_err(|_| Error::usage("the Polymarket API secret cannot key an HMAC"))
}

/// `buildPolyHmacSignature`: base64 of the HMAC, with `-` and `_` for `+`
/// and `/` and the padding kept.
fn signature(secret: Js, timestamp: i64, request: &Signed, path: &str) -> Result<String> {
    let mut mac = mac(secret)?;
    let message = format!(
        "{timestamp}{}{path}{}",
        request.method,
        request.body.unwrap_or("")
    );
    mac.update(message.as_bytes());
    let encoded = base64::engine::general_purpose::STANDARD.encode(mac.finalize().into_bytes());
    Ok(encoded.replace('+', "-").replace('/', "_"))
}

/// The five headers, or what the caller's own signer needs to make them.
#[derive(Debug)]
pub enum Headers {
    Signed(Vec<Entry>),
    Unsigned(Unsigned),
}

/// What a host gives for an option that is a function of its caller.
const FUNCTION: &str = "function";

/// What `opts.clobL2HeaderSigner` is asked, and the headers its answer goes
/// into.
fn for_signer(timestamp: i64, request: &Signed, path: &str) -> Unsigned {
    let mut asked = json!({
        "method": request.method,
        "requestPath": path,
        "timestamp": timestamp,
    });
    if let Some(body) = request.body {
        asked["body"] = Value::from(body);
    }
    Unsigned {
        asked,
        headers: vec![
            ("poly_address", "address"),
            ("poly_signature", "signature"),
            ("poly_timestamp", "timestamp"),
            ("poly_api_key", "apiKey"),
            ("poly_passphrase", "passphrase"),
        ],
    }
}

/// `requestPath(url)`: the path of a request, which is what gets signed. It
/// must be the one that is asked, so a step in it is refused.
fn path_of(address: &str) -> Result<String> {
    if let Some(refusal) = address_refusal(address) {
        return Err(Error::type_error(refusal));
    }
    Ok(url::special(address)?.pathname())
}

/// `l2HeadersFor(method, url, body)`: the five headers of a signed request.
///
/// The checks run in the provider's order: the clock, the URL (its path is
/// what gets signed), the signer the caller has, the credentials, and only
/// then the secret.
pub fn headers(
    options: &Map<String, Value>,
    now_ms: Option<i64>,
    request: &Signed,
) -> Result<Headers> {
    let timestamp = now_ms.ok_or_else(missing_clock)?.div_euclid(1000);
    let path = path_of(request.url)?;
    let signer = options.get("clobL2HeaderSigner");
    if signer.is_some_and(|signer| signer == FUNCTION) {
        return Ok(Headers::Unsigned(for_signer(timestamp, request, &path)));
    }
    if js::truthy(signer) {
        return Err(not_a_function("opts.clobL2HeaderSigner"));
    }
    let address = options.get("clobAddress");
    let credentials = credentials(options).filter(|_| js::truthy(address));
    let Some(credentials) = credentials else {
        return Err(polymarket_error(
            "Polymarket CLOB L2 credentials and clobAddress are required",
            401,
            Value::Null,
        ));
    };
    let signature = signature(credentials.secret, timestamp, request, &path)?;
    Ok(Headers::Signed(vec![
        ("POLY_ADDRESS", js::text(address)),
        ("POLY_SIGNATURE", signature),
        ("POLY_TIMESTAMP", timestamp.to_string()),
        ("POLY_API_KEY", js::text(credentials.key)),
        ("POLY_PASSPHRASE", js::text(credentials.passphrase)),
    ]))
}

#[cfg(test)]
mod tests {
    use super::super::testing::{
        probe_options, probe_options_with as with, probe_options_without as without, NOW_MS,
    };
    use super::*;
    use serde_json::json;

    const CLOSED_ONLY: &str = "https://clob.polymarket.com/auth/ban-status/closed-only";

    fn get(url: &str) -> Signed<'_> {
        Signed {
            method: "GET",
            url,
            body: None,
        }
    }

    fn signed(options: &Map<String, Value>, request: &Signed) -> Vec<Entry> {
        match headers(options, Some(NOW_MS), request).unwrap() {
            Headers::Signed(entries) => entries,
            Headers::Unsigned(asked) => panic!("a signer is asked {asked:?}"),
        }
    }

    fn signature_of(options: &Map<String, Value>, request: &Signed) -> String {
        let entries = signed(options, request);
        assert_eq!(entries[1].0, "POLY_SIGNATURE");
        entries[1].1.clone()
    }

    fn failure(options: &Map<String, Value>) -> Error {
        headers(options, Some(NOW_MS), &get(CLOSED_ONLY)).unwrap_err()
    }

    /// The headers the oracle sent for `GET /auth/ban-status/closed-only`.
    #[test]
    fn the_headers_match_the_oracle() {
        assert_eq!(
            signed(&probe_options(), &get(CLOSED_ONLY)),
            [
                (
                    "POLY_ADDRESS",
                    "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A".to_string()
                ),
                (
                    "POLY_SIGNATURE",
                    "ra1DsmLjYjaZ3QpLQwwmaw3szeXYR6uxeI8ZkQLzb04=".to_string()
                ),
                ("POLY_TIMESTAMP", "1767323045".to_string()),
                (
                    "POLY_API_KEY",
                    "00000000-0000-4000-8000-0000000000aa".to_string()
                ),
                ("POLY_PASSPHRASE", "probe-passphrase".to_string()),
            ]
        );
    }

    /// Method, path and body all enter the signature; the query does not.
    /// Every signature is the oracle's for the same request.
    #[test]
    fn the_signature_covers_method_path_and_body() {
        let options = probe_options();
        let delete = Signed {
            method: "DELETE",
            url: "https://clob.polymarket.com/auth/api-key",
            body: None,
        };
        assert_eq!(
            signature_of(&options, &delete),
            "N93DXz45jnuRZ_KlCAHoPbj0ki9ZSoH0z62ZSTlDtbw="
        );
        let with_query = Signed {
            method: "DELETE",
            url: "https://clob.polymarket.com/notifications?ids=a%20b%2Cc%2Fd",
            body: None,
        };
        let bare_query = Signed {
            method: "DELETE",
            url: "https://clob.polymarket.com/notifications?ids=",
            body: None,
        };
        assert_eq!(
            signature_of(&options, &with_query),
            "UZnch5G70YTnyMMdqp8aqdLMcpkQmo-EJetUiNtXMlA="
        );
        assert_eq!(
            signature_of(&options, &bare_query),
            "UZnch5G70YTnyMMdqp8aqdLMcpkQmo-EJetUiNtXMlA="
        );
        let cancel = |body: &'static str| Signed {
            method: "DELETE",
            url: "https://clob.polymarket.com/order",
            body: Some(body),
        };
        assert_eq!(
            signature_of(&options, &cancel("null")),
            "cjH5nqIqB9Bk3VAACqBVNrr7m1zbeo-FhVMW_xXkHgE="
        );
        assert_eq!(
            signature_of(&options, &cancel("\"abc\"")),
            "ZfuQb6-R88TGeqy-JUyNo-jcvV54GdlQMT1Q1vE5Gek="
        );
        assert_eq!(
            signature_of(&options, &cancel("{}")),
            "Snyc8w25u00tP_-QtKSSYX_2KgbtbG5R3-Ne2muFJPM="
        );
        let no_body = Signed {
            method: "DELETE",
            url: "https://clob.polymarket.com/order",
            body: None,
        };
        assert_eq!(
            signature_of(&options, &no_body),
            "8oTBAenS5ipT05QqjTb3ewRw_mXBd6N1mHOfs-Aqg90="
        );
    }

    /// The path signed is `new URL(url).pathname`, not the text of the URL.
    #[test]
    fn the_path_is_the_one_the_url_parser_gives() {
        let options = probe_options();
        let rows = [
            (
                "http://localhost:8080/proxy/auth/ban-status/closed-only",
                "D7fxQdEVt8JsZXs-JV3xJOWnYjvydn23P3xRiEiADFc=",
            ),
            (
                "http://localhost:8080//auth/ban-status/closed-only",
                "dbOEjNIXQPNcgbXwquywOai0qY1YEFxXSg2bYVdUWaE=",
            ),
            (
                "HTTP://LocalHost:80/b/c d/auth/ban-status/closed-only",
                "qyiHQlmxggFY4bvfbjn8VlTqNrUfBofRY8zP-1dO46s=",
            ),
            (
                "http://h/p?x=1/auth/ban-status/closed-only",
                "m8nLkZZPBWD376KML0ucIiBQS33ymv1SJuT2083Sex4=",
            ),
            (
                "https://clob.polymarket.com/data/order/undefined",
                "QxH-CLF52vDanjjE8MKmeQhI16OtqTHnN0wGbWqx1H0=",
            ),
            (
                "https://clob.polymarket.com/data/order/a!~*'()b%20c%2Fd%3Fe%23f%25g",
                "OIQ37Cj-IFosnX99UKyrrsQAAHvszl48xMDR-0-_pmg=",
            ),
            (
                "https://clob.polymarket.com/data/order/%C3%A9%E2%82%AC%F0%9F%98%80",
                "PjH3LccfQf7ZiDOqI4HuAQZdjbz0zF-Wus-Px8O75lc=",
            ),
            (
                "http://localhost:8080/proxy//data/order/x%20y",
                "WBe8_e49UTVO42yr8OSV5zYA2rNeL0MN0jNOQLjpeFo=",
            ),
        ];
        for (url, expected) in rows {
            assert_eq!(signature_of(&options, &get(url)), expected, "{url}");
        }
        let error = headers(&options, Some(NOW_MS), &get("not a url/auth/api-key")).unwrap_err();
        assert_eq!(error.message, "Invalid URL");
        assert_eq!(error.code, Some(json!("ERR_INVALID_URL")));
        // The path that is asked would be another one than was given.
        for stepped in [
            "https://clob.polymarket.com/data/order/.",
            "https://clob.polymarket.com/data/order/..",
            "not a url/../auth/api-key",
        ] {
            let error = headers(&options, Some(NOW_MS), &get(stepped)).unwrap_err();
            assert_eq!(error.name.as_deref(), Some("TypeError"), "{stepped}");
            assert!(error.message.contains("path segment"), "{}", error.message);
        }
    }

    /// The secret is cleaned and decoded as `atob` decodes it; each
    /// signature is the oracle's for that secret.
    #[test]
    fn a_secret_decodes_as_the_provider_decodes_it() {
        let rows = [
            (
                "-_-_c2VjcmV0-_8",
                "z7TGy6rLvR2dEclPt8fMQrSUF-FkPpNtxzO00jUpVuo=",
            ),
            (
                "+/+/c2VjcmV0+/8",
                "z7TGy6rLvR2dEclPt8fMQrSUF-FkPpNtxzO00jUpVuo=",
            ),
            (
                "c2 Vj\ncmV0!!",
                "cHXXJMlZvSpUPuHrrgIP0AO0fPPxjayabDJKwY9pbQY=",
            ),
            ("c2VjcmV", "FRr-1lJzequBV1e4PiVff9S-5V14KBmsTyvJeicNG0w="),
            ("c2VjcmU=", "FRr-1lJzequBV1e4PiVff9S-5V14KBmsTyvJeicNG0w="),
            ("c2", "b3WxoAboUuxJ8OHWhna4ekaJT2x4GX8_0KSRox066QM="),
            ("c3", "b3WxoAboUuxJ8OHWhna4ekaJT2x4GX8_0KSRox066QM="),
            ("c2X", "27jG5eDHU3LE6DdeWo_0DLDeN8oguiFR-G-1sBfRbnI="),
            ("c2VjcQ==", "vsoeDmp-HhmbVM2Mga_NgqfDyKISQVr6moSbrSYS-xY="),
        ];
        for (secret, expected) in rows {
            let options = with(json!({"clobApiSecret": secret}));
            assert_eq!(
                signature_of(&options, &get(CLOSED_ONLY)),
                expected,
                "{secret}"
            );
        }
        let object = with(
            json!({"clobApiCredentials": {"key": "ck", "secret": "c2VjcmV0", "passphrase": "cp"}}),
        );
        let entries = signed(&object, &get(CLOSED_ONLY));
        assert_eq!(entries[1].1, "cHXXJMlZvSpUPuHrrgIP0AO0fPPxjayabDJKwY9pbQY=");
        assert_eq!(entries[3].1, "ck");
        assert_eq!(entries[4].1, "cp");
    }

    #[test]
    fn a_secret_that_cannot_be_a_key_fails_as_web_crypto_fails() {
        for secret in [
            "c",
            "c2Vjc",
            "c2=Vj",
            "c2==Vjcm",
            "c===",
            "====",
            "=",
            "==",
            "c2VjcmU==",
        ] {
            let error = failure(&with(json!({"clobApiSecret": secret})));
            assert_eq!(
                error.name.as_deref(),
                Some("InvalidCharacterError"),
                "{secret}"
            );
            assert_eq!(error.message, "Invalid character");
            assert_eq!(error.code, Some(json!(5)));
            assert_eq!(error.status, None);
        }
        let empty = failure(&with(json!({"clobApiSecret": "!!!"})));
        assert_eq!(empty.name.as_deref(), Some("DataError"));
        assert_eq!(empty.message, "Zero-length key is not supported");
        assert_eq!(empty.code, Some(json!(0)));
        let number = failure(&with(json!({"clobApiSecret": 12345})));
        assert_eq!(number.message, "base64.replace is not a function");
        for partial in [json!({"key": "ck"}), json!({}), json!("text"), json!(7)] {
            let error = failure(&with(json!({"clobApiCredentials": partial})));
            assert_eq!(
                error.message,
                "Cannot read properties of undefined (reading 'replace')"
            );
        }
        let null_secret = failure(&with(json!({"clobApiCredentials": {"secret": null}})));
        assert_eq!(
            null_secret.message,
            "Cannot read properties of null (reading 'replace')"
        );
    }

    #[test]
    fn missing_credentials_are_a_401() {
        let incomplete = [
            without("clobApiKey"),
            without("clobApiSecret"),
            without("clobApiPassphrase"),
            without("clobAddress"),
            with(json!({"clobAddress": ""})),
            with(json!({"clobApiKey": ""})),
        ];
        for options in incomplete {
            let error = failure(&options);
            assert_eq!(
                error.message,
                "Polymarket CLOB L2 credentials and clobAddress are required"
            );
            assert_eq!(error.status, Some(401));
            assert_eq!(error.body, Some(Value::Null));
        }
        // A null credentials object falls back to the plain options.
        let fallback = with(json!({"clobApiCredentials": null}));
        assert_eq!(
            signature_of(&fallback, &get(CLOSED_ONLY)),
            "ra1DsmLjYjaZ3QpLQwwmaw3szeXYR6uxeI8ZkQLzb04="
        );
    }

    /// The order the provider checks in: URL, signer, credentials, secret.
    #[test]
    fn the_checks_run_in_the_providers_order() {
        let signer = with(json!({"clobL2HeaderSigner": true, "clobAddress": ""}));
        assert_eq!(
            failure(&signer).message,
            "opts.clobL2HeaderSigner is not a function"
        );
        let bad_url = headers(&signer, Some(NOW_MS), &get("nope")).unwrap_err();
        assert_eq!(bad_url.message, "Invalid URL");
        let no_address = with(json!({"clobAddress": "", "clobApiSecret": 5}));
        assert_eq!(failure(&no_address).status, Some(401));
        assert!(headers(&probe_options(), None, &get(CLOSED_ONLY)).is_err());
    }

    /// The caller's own signer is asked for the headers: the core cannot
    /// call it, so the host does.
    #[test]
    fn a_signer_of_the_callers_own_is_asked() {
        let options = with(json!({"clobL2HeaderSigner": "function", "clobAddress": ""}));
        let order = Signed {
            method: "POST",
            url: "https://clob.polymarket.com/order?x=1",
            body: Some("{}"),
        };
        let Headers::Unsigned(unsigned) = headers(&options, Some(NOW_MS), &order).unwrap() else {
            panic!("signed without the signer");
        };
        let asked = json!({"method": "POST", "requestPath": "/order", "timestamp": 1_767_323_045, "body": "{}"});
        assert_eq!(unsigned.asked, asked);
        assert_eq!(unsigned.headers.len(), 5);
        assert_eq!(unsigned.headers[0], ("poly_address", "address"));
    }

    #[test]
    fn header_values_are_printed_as_javascript_prints_them() {
        let options =
            with(json!({"clobAddress": 12345, "clobApiKey": 5, "clobApiPassphrase": true}));
        let entries = signed(&options, &get(CLOSED_ONLY));
        assert_eq!(entries[0].1, "12345");
        assert_eq!(entries[1].1, "ra1DsmLjYjaZ3QpLQwwmaw3szeXYR6uxeI8ZkQLzb04=");
        assert_eq!(entries[3].1, "5");
        assert_eq!(entries[4].1, "true");
    }
}
