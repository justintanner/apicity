//! One-time passwords: each approves one call of one endpoint with one
//! request, until it expires.

use serde_json::{json, Map, Number, Value};

use super::token::{constant_time_equal, refused, sealed, sign, Minted};
use super::{GateKey, PayGateError};
use crate::error::Result;
use crate::json::f64_to_js_string;
use crate::node_base64::decode_lenient;
use crate::v8_json;

/// How long a password is good when nobody says: ten minutes.
pub const DEFAULT_TTL_SECONDS: f64 = 600.0;

/// The payload of a password, as far as verification reads it.
#[derive(Debug, Clone, PartialEq)]
pub struct OtpPayload {
    pub jti: String,
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    pub request_hash: String,
    pub exp: Number,
}

pub(super) fn is_one(value: Option<&Value>) -> bool {
    value.and_then(Value::as_f64) == Some(1.0)
}

fn payload_of(parsed: &Value) -> Option<OtpPayload> {
    let map = parsed.as_object()?;
    if !is_one(map.get("v")) || !map.get("iat").is_some_and(Value::is_number) {
        return None;
    }
    let text = |key: &str| map.get(key).and_then(Value::as_str).map(str::to_string);
    Some(OtpPayload {
        jti: text("jti")?,
        provider: text("provider")?,
        method: text("method")?,
        dot_path: text("dotPath")?,
        request_hash: text("requestHash")?,
        exp: map.get("exp")?.as_number()?.clone(),
    })
}

/// Split a password into its payload, as it stands in the token, and its
/// signature. The error is the message the gate reports as `otp-malformed`.
pub fn split_otp(otp: &str) -> std::result::Result<(Value, Vec<u8>), String> {
    let parts: Vec<&str> = otp.split('.').collect();
    let [payload, signature] = parts.as_slice() else {
        return Err("OTP must contain exactly one '.' separator".to_string());
    };
    let text = String::from_utf8_lossy(&decode_lenient(payload)).into_owned();
    let parsed = v8_json::parse(&text).map_err(|_| "OTP payload is not valid JSON".to_string())?;
    if payload_of(&parsed).is_none() {
        return Err("OTP payload missing required fields".to_string());
    }
    Ok((parsed, decode_lenient(signature)))
}

/// [`split_otp`], with the payload as far as verification reads it.
pub fn parse_otp(otp: &str) -> std::result::Result<(OtpPayload, Vec<u8>), String> {
    let (parsed, signature) = split_otp(otp)?;
    let payload = payload_of(&parsed).ok_or("OTP payload missing required fields")?;
    Ok((payload, signature))
}

/// Check a password against the call it is presented for, all but whether it
/// was spent; its id when it is good. `now` is in seconds since the epoch.
pub fn verify_otp(
    key: &GateKey,
    request_hash: &str,
    otp: &str,
    secret: &str,
    now: f64,
) -> std::result::Result<String, PayGateError> {
    let (payload, signature) =
        parse_otp(otp).map_err(|message| key.refuse("otp-malformed", message))?;
    let signed = otp.split('.').next().unwrap_or_default();
    if !constant_time_equal(&sign(secret, signed), &signature) {
        return Err(key.refuse("otp-invalid-signature", "OTP signature is invalid"));
    }
    let exp = payload.exp.as_f64().unwrap_or(f64::NEG_INFINITY);
    if exp < now {
        let (exp, now) = (f64_to_js_string(exp), f64_to_js_string(now));
        return Err(key.refuse(
            "otp-expired",
            format!("OTP expired at {exp} (now is {now})"),
        ));
    }
    let bound = GateKey {
        provider: &payload.provider,
        method: &payload.method,
        dot_path: &payload.dot_path,
    };
    if bound != *key {
        let message = format!("OTP bound to {bound}, but call is {key}");
        return Err(key.refuse("otp-mismatched-request", message));
    }
    if payload.request_hash != request_hash {
        let message = format!(
            "OTP request hash mismatch: expected {request_hash}, got {}",
            payload.request_hash
        );
        return Err(key.refuse("otp-mismatched-request", message));
    }
    Ok(payload.jti)
}

/// `sha256:` and 64 hex digits, in lower case; `None` for anything else.
fn as_request_hash(text: &str) -> Option<String> {
    let text = text.to_ascii_lowercase();
    let digits = text.strip_prefix("sha256:")?;
    let is_hash = digits.len() == 64 && digits.bytes().all(|byte| byte.is_ascii_hexdigit());
    is_hash.then_some(text)
}

/// Make a password for a call of `key` with the request that has
/// `request_hash` ([`canonical_hash`](super::canonical_hash)), good for
/// `ttl_seconds`.
pub fn mint_otp(
    secret: &str,
    key: &GateKey,
    request_hash: &str,
    ttl_seconds: f64,
    minted: Minted,
) -> Result<String> {
    if secret.is_empty() {
        return Err(refused("mintOtp requires a non-empty secret"));
    }
    let request_hash = as_request_hash(request_hash).ok_or_else(|| {
        refused("Invalid requestHash: expected \"sha256:\" followed by 64 hex digits")
    })?;
    let iat = minted.seconds();
    let exp = Number::from_f64(iat as f64 + ttl_seconds)
        .ok_or_else(|| refused(format!("Invalid TTL: {ttl_seconds}")))?;
    let mut payload = Map::new();
    let fields = [
        ("v", json!(1)),
        ("jti", json!(minted.id())),
        ("provider", json!(key.provider)),
        ("method", json!(key.method)),
        ("dotPath", json!(key.dot_path)),
        ("requestHash", json!(request_hash)),
        ("iat", json!(iat)),
        ("exp", Value::Number(exp)),
    ];
    for (name, value) in fields {
        payload.insert(name.to_string(), value);
    }
    Ok(sealed(secret, "", &Value::Object(payload)))
}
