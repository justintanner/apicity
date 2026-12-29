//! Approvals for the pay gate, minted here rather than by the code under
//! test: one-time passwords and provider grants, signed as
//! `packages/provider/cost/src/paygate.ts` and `paygate-grant.ts` sign them.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use hmac::{Hmac, Mac};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

/// The secret every armed case uses.
pub const SECRET: &str = "a shared secret";

/// 2100-01-01, in seconds: tokens that must not expire during a test.
pub const FAR_FUTURE: i64 = 4_102_444_800;

const GRANT_PREFIX: &str = "apicity-grant-v1.";

fn signature(secret: &str, message: &str) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("any key fits HMAC");
    mac.update(message.as_bytes());
    URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
}

/// The hash a password is bound to. `canonical` is the request's JSON with
/// its keys already in order: written out by hand, so the test does not
/// lean on the sorting it checks.
pub fn request_hash(canonical: &str) -> String {
    format!(
        "sha256:{}",
        hex::encode(Sha256::digest(canonical.as_bytes()))
    )
}

/// The payload of a good password for one call.
pub fn otp_payload(provider: &str, method: &str, dot_path: &str, canonical: &str) -> Value {
    json!({
        "v": 1,
        "jti": "0123456789abcdef0123456789abcdef",
        "provider": provider,
        "method": method,
        "dotPath": dot_path,
        "requestHash": request_hash(canonical),
        "iat": 1_700_000_000,
        "exp": FAR_FUTURE,
    })
}

/// Sign any text as a password's payload.
pub fn signed_otp(secret: &str, payload_text: &str) -> String {
    let segment = URL_SAFE_NO_PAD.encode(payload_text);
    format!("{segment}.{}", signature(secret, &segment))
}

pub fn otp(payload: &Value) -> String {
    signed_otp(SECRET, &payload.to_string())
}

/// The payload of a good grant: an hour from `now` for one provider.
pub fn grant_payload(provider: &str, now: i64) -> Value {
    json!({
        "v": 1,
        "jti": "feedfacefeedfacefeedfacefeedface",
        "provider": provider,
        "iat": now,
        "exp": now + 3600,
    })
}

/// Sign any text as a grant's payload.
pub fn signed_grant(secret: &str, payload_text: &str) -> String {
    let segment = URL_SAFE_NO_PAD.encode(payload_text);
    let signed = format!("{GRANT_PREFIX}{segment}");
    format!("{signed}.{}", signature(secret, &signed))
}

pub fn grant(payload: &Value) -> String {
    signed_grant(SECRET, &payload.to_string())
}

/// The payload with one field changed; `Value::Null` takes it out.
pub fn changed(payload: &Value, field: &str, value: Value) -> Value {
    let mut map: Map<String, Value> = payload.as_object().expect("a payload is an object").clone();
    match value {
        Value::Null => map.shift_remove(field),
        value => map.insert(field.to_string(), value),
    };
    Value::Object(map)
}

/// The marker file that says a password was spent.
pub fn marker_name(jti: &str) -> String {
    format!("{}.consumed", hex::encode(Sha256::digest(jti.as_bytes())))
}

/// Seconds since the epoch, now.
pub fn now_seconds() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("the clock is past 1970")
        .as_secs() as i64
}
