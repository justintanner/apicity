//! Provider grants: a signed statement that every gated call of one provider
//! is approved until it expires, a day at most.

use serde_json::{json, Map, Value};

use super::canonical::utf16_order;
use super::otp::is_one;
use super::token::{constant_time_equal, refused as misuse, sealed, sign, Minted};
use crate::error::Result;
use crate::json::f64_to_js_string;
use crate::node_base64::decode_lenient;
use crate::v8_json;

pub const GRANT_TOKEN_PREFIX: &str = "apicity-grant-v1.";
/// How long a grant is good when nobody says: an hour.
pub const GRANT_DEFAULT_TTL_SECONDS: f64 = 3_600.0;
pub const GRANT_MAX_TTL_SECONDS: f64 = 86_400.0;
/// How far ahead of this clock the clock of who made a grant may be.
pub const GRANT_CLOCK_SKEW_SECONDS: f64 = 300.0;
const PAYLOAD_KEYS: [&str; 5] = ["exp", "iat", "jti", "provider", "v"];

/// A verified grant: its id, and when it begins and ends, in seconds since
/// the epoch.
#[derive(Debug, Clone, PartialEq)]
pub struct GrantPayload {
    pub jti: String,
    pub iat: f64,
    pub exp: f64,
}

/// Why a grant was not accepted: a code from the fixed `grant-*` set and the
/// message that goes with it.
#[derive(Debug, Clone, PartialEq)]
pub struct GrantRefused {
    pub code: &'static str,
    pub message: String,
}

fn refused(code: &'static str, message: impl Into<String>) -> GrantRefused {
    GrantRefused {
        code,
        message: message.into(),
    }
}

fn malformed(message: &str) -> GrantRefused {
    refused("grant-malformed", message)
}

fn is_base64url(text: &str) -> bool {
    let is_letter = |byte: u8| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-';
    !text.is_empty() && text.bytes().all(is_letter)
}

/// `^[a-z0-9][a-z0-9-]*$`: a name no path can hide in.
pub fn is_provider_name(text: &str) -> bool {
    let is_letter = |byte: u8| byte.is_ascii_lowercase() || byte.is_ascii_digit();
    let is_tail = |byte: &u8| is_letter(*byte) || *byte == b'-';
    match text.as_bytes().split_first() {
        Some((first, rest)) => is_letter(*first) && rest.iter().all(is_tail),
        None => false,
    }
}

fn whole(value: Option<&Value>) -> Option<f64> {
    value?
        .as_f64()
        .filter(|number| number.is_finite() && number.fract() == 0.0)
}

/// The claims of a payload, when every one of them is in range.
fn claims(record: &Map<String, Value>) -> Option<(String, f64, f64)> {
    let jti = record.get("jti")?.as_str().filter(|jti| !jti.is_empty())?;
    let provider = record.get("provider")?.as_str()?;
    let (iat, exp) = (whole(record.get("iat"))?, whole(record.get("exp"))?);
    let is_right = is_one(record.get("v"))
        && is_provider_name(provider)
        && exp > iat
        && exp - iat <= GRANT_MAX_TTL_SECONDS;
    is_right.then(|| (jti.to_string(), iat, exp))
}

/// The two segments of a token, its payload and its signature.
fn segments(token: &str) -> std::result::Result<(&str, &str), GrantRefused> {
    let Some(remainder) = token.strip_prefix(GRANT_TOKEN_PREFIX) else {
        return Err(malformed("Grant token has an invalid prefix"));
    };
    match remainder.split('.').collect::<Vec<_>>().as_slice() {
        [payload, signature] if is_base64url(payload) && is_base64url(signature) => {
            Ok((payload, signature))
        }
        _ => Err(malformed("Grant token envelope is malformed")),
    }
}

fn record_of(segment: &str) -> std::result::Result<Map<String, Value>, GrantRefused> {
    let text = String::from_utf8_lossy(&decode_lenient(segment)).into_owned();
    let parsed = v8_json::parse(&text).map_err(|_| malformed("Grant payload is not valid JSON"))?;
    let Value::Object(record) = parsed else {
        return Err(malformed("Grant payload must be an object"));
    };
    let mut keys: Vec<&str> = record.keys().map(String::as_str).collect();
    keys.sort_by(|left, right| utf16_order(left, right));
    if keys != PAYLOAD_KEYS {
        return Err(malformed("Grant payload has unexpected or missing fields"));
    }
    Ok(record)
}

/// Verify a provider grant, the signature before anything it says. `now` is
/// in seconds since the epoch.
pub fn verify_grant(
    token: &str,
    secret: &str,
    provider: &str,
    now: f64,
) -> std::result::Result<GrantPayload, GrantRefused> {
    if secret.is_empty() {
        let message = "Grant signature verification requires a non-empty secret";
        return Err(refused("grant-invalid-signature", message));
    }
    let (payload, signature) = segments(token)?;
    let expected = sign(secret, &format!("{GRANT_TOKEN_PREFIX}{payload}"));
    if !constant_time_equal(&decode_lenient(signature), &expected) {
        return Err(refused(
            "grant-invalid-signature",
            "Grant signature is invalid",
        ));
    }
    let record = record_of(payload)?;
    let Some((jti, iat, exp)) = claims(&record) else {
        return Err(malformed(
            "Grant payload claims are invalid or exceed 24h lifetime",
        ));
    };
    let clock = f64_to_js_string(now);
    if iat > now + GRANT_CLOCK_SKEW_SECONDS {
        let iat = f64_to_js_string(iat);
        let message = format!("Grant is not yet valid (issued at {iat}, now is {clock})");
        return Err(refused("grant-not-yet-valid", message));
    }
    if now > exp {
        let exp = f64_to_js_string(exp);
        let message = format!("Grant expired at {exp} (now is {clock})");
        return Err(refused("grant-expired", message));
    }
    if record.get("provider").and_then(Value::as_str) != Some(provider) {
        let message = format!("Grant is not valid for provider {provider}");
        return Err(refused("grant-mismatched-provider", message));
    }
    Ok(GrantPayload { jti, iat, exp })
}

/// Make a grant for `provider`, good for `ttl_seconds`: a whole number, a
/// day at most.
pub fn mint_grant(
    secret: &str,
    provider: &str,
    ttl_seconds: f64,
    minted: Minted,
) -> Result<String> {
    if secret.is_empty() {
        return Err(misuse("mintGrant requires a non-empty secret"));
    }
    if !is_provider_name(provider) {
        return Err(misuse(format!(
            "Invalid provider name \"{provider}\": expected ^[a-z0-9][a-z0-9-]*$"
        )));
    }
    let ttl = f64_to_js_string(ttl_seconds);
    if ttl_seconds.fract() != 0.0 || ttl_seconds <= 0.0 || !ttl_seconds.is_finite() {
        return Err(misuse(format!(
            "Invalid grant TTL: {ttl}. Expected a whole number of seconds above 0."
        )));
    }
    if ttl_seconds > GRANT_MAX_TTL_SECONDS {
        return Err(misuse(format!(
            "Grant TTL {ttl}s exceeds the 24-hour maximum (86400s)."
        )));
    }
    let iat = minted.seconds();
    let payload = json!({
        "v": 1,
        "jti": minted.id(),
        "provider": provider,
        "iat": iat,
        "exp": iat + ttl_seconds as i64,
    });
    Ok(sealed(secret, GRANT_TOKEN_PREFIX, &payload))
}

/// The file a provider's grant is kept in, inside the grant directory.
pub fn grant_file_name(provider: &str) -> String {
    format!("{provider}.grant")
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINTED: Minted = Minted {
        now_ms: 1_000_000,
        entropy: [7; 16],
    };

    fn code(token: &str, secret: &str, provider: &str, now: f64) -> &'static str {
        verify_grant(token, secret, provider, now).unwrap_err().code
    }

    #[test]
    fn a_grant_is_checked_claim_by_claim() {
        let token = mint_grant("secret", "openai", 3600.0, MINTED).expect("a grant");
        let good = verify_grant(&token, "secret", "openai", 2000.0).expect("good");
        assert_eq!(
            (good.jti, good.iat, good.exp),
            ("07".repeat(16), 1000.0, 4600.0)
        );
        assert_eq!(
            code(&token, "other", "openai", 2000.0),
            "grant-invalid-signature"
        );
        assert_eq!(
            code(&token, "", "openai", 2000.0),
            "grant-invalid-signature"
        );
        assert_eq!(
            code(&token, "secret", "xai", 2000.0),
            "grant-mismatched-provider"
        );
        assert_eq!(code(&token, "secret", "openai", 5000.0), "grant-expired");
        assert_eq!(
            code(&token, "secret", "openai", 100.0),
            "grant-not-yet-valid"
        );
        assert_eq!(code("nope", "secret", "openai", 2000.0), "grant-malformed");
    }

    #[test]
    fn a_grant_is_good_for_a_day_at_most() {
        let mint = |ttl: f64| mint_grant("secret", "openai", ttl, MINTED);
        assert!(mint(86_400.0).is_ok());
        for odd in [0.0, -1.0, 1.5, 86_401.0, f64::NAN, f64::INFINITY] {
            assert!(mint(odd).is_err(), "{odd}");
        }
        assert!(mint_grant("", "openai", 60.0, MINTED).is_err());
        assert!(mint_grant("secret", "../x", 60.0, MINTED).is_err());
    }
}
