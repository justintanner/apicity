//! The tokens of the pay gate: one-time passwords and provider grants, made
//! and checked. The host brings the clock and the random bytes, writes the
//! canonical text of a request itself (JavaScript has values JSON has not),
//! and keeps the ledger of what was spent.

use apicity_core::paygate::{
    self, canonical_text_hash, is_provider_name, parse_ttl, split_otp, verdict, GateKey, Minted,
    GRANT_DEFAULT_TTL_SECONDS, GRANT_MAX_TTL_SECONDS, ID_BYTES,
};
use apicity_core::wire::error_json;
use apicity_core::Error;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde_json::{json, Value};

use crate::js::number_value;
use crate::js_value::JsValue;
use crate::named::tags::{decode, number};
use crate::named::Answer;
use crate::{endpoint_billing_providers, paid_endpoints, CostError};

fn text<'a>(input: &'a Value, key: &str) -> &'a str {
    input.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn from_core(error: Error) -> CostError {
    CostError::new(error.message)
}

/// The clock and the random bytes a token is made of.
fn minted(input: &Value) -> Result<Minted, CostError> {
    let entropy: Option<[u8; ID_BYTES]> = hex::decode(text(input, "entropy"))
        .ok()
        .and_then(|bytes| bytes.try_into().ok());
    let entropy = entropy.ok_or_else(|| CostError::new("a token needs 16 random bytes"))?;
    let now = number(input.get("nowMs")).filter(|now| now.is_finite());
    let now = now.ok_or_else(|| CostError::new("a token needs the time"))?;
    Ok(Minted {
        now_ms: now.floor() as i64,
        entropy,
    })
}

/// The gated endpoint a call names, whose provider and method may be left
/// out where its path belongs to no other.
fn call_key(call: &Value) -> Result<GateKey<'_>, CostError> {
    let dot_path = text(call, "dotPath");
    let (provider, method) = (text(call, "provider"), text(call, "method"));
    if !provider.is_empty() && !method.is_empty() {
        return Ok(GateKey {
            provider,
            method,
            dot_path,
        });
    }
    let fits = |key: &str, own: &str| call.get(key).is_none_or(|given| given == own);
    let mut matches = paid_endpoints()
        .iter()
        .map(|entry| &entry.key)
        .filter(|key| {
            key.dot_path == dot_path
                && fits("method", &key.method)
                && fits("provider", &key.provider)
        });
    match (matches.next(), matches.next()) {
        (Some(key), None) => Ok(GateKey {
            provider: &key.provider,
            method: &key.method,
            dot_path,
        }),
        _ => Err(CostError::new(format!(
            "Cannot resolve provider/method for dotPath \"{dot_path}\". Pass {{ provider, \
             method }} explicitly."
        ))),
    }
}

fn is_request_hash(text: &str) -> bool {
    let text = text.to_ascii_lowercase();
    let digits = text.strip_prefix("sha256:").unwrap_or_default();
    digits.len() == 64 && digits.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// The hash a password is bound to: the one the call gives, or the one of
/// the request it gives, whose canonical text the host wrote.
fn request_hash(input: &Value) -> Result<String, CostError> {
    let given = input["call"].get("requestHash");
    let canonical = input.get("canonical").and_then(Value::as_str);
    match (given, canonical) {
        (Some(hash), None) => Some(hash.as_str().unwrap_or_default())
            .filter(|hash| is_request_hash(hash))
            .map(str::to_string)
            .ok_or_else(|| {
                CostError::new(
                    "Invalid requestHash: expected \"sha256:\" followed by 64 hex digits",
                )
            }),
        (None, Some(canonical)) => Ok(canonical_text_hash(canonical)),
        _ => Err(CostError::new(
            "mintOtp requires exactly one of request or requestHash",
        )),
    }
}

fn ttl_of(text: &str) -> Result<f64, CostError> {
    parse_ttl(text).ok_or_else(|| {
        CostError::new(format!(
            "Invalid TTL format: {text}. Expected format like 10m, 1h, 30s."
        ))
    })
}

/// `{secret, call: {provider?, method?, dotPath, requestHash?, ttl?},
/// canonical?, entropy, nowMs}`: a password for that call.
fn mint_otp(input: &Value) -> Answer {
    let secret = text(input, "secret");
    if secret.is_empty() {
        return Err(CostError::new("mintOtp requires a non-empty secret"));
    }
    let hash = request_hash(input)?;
    let call = &input["call"];
    let key = call_key(call)?;
    let ttl = match call.get("ttl").and_then(Value::as_str) {
        Some(text) => ttl_of(text)?,
        None => number(call.get("ttl")).unwrap_or(paygate::DEFAULT_TTL_SECONDS),
    };
    let token = paygate::mint_otp(secret, &key, &hash, ttl, minted(input)?);
    token
        .map(|token| Some(Value::from(token)))
        .map_err(from_core)
}

/// `{otp}`: the payload of a password, and its signature in base64.
fn parse_otp(input: &Value) -> Answer {
    let (payload, signature) = split_otp(text(input, "otp")).map_err(CostError::new)?;
    Ok(Some(
        json!({ "payload": payload, "signature": BASE64.encode(signature) }),
    ))
}

/// `{nowSeconds, secret, expected, payloadHash, otp}`: whether a password is
/// good, all but whether it was spent.
fn verify_otp(input: &Value) -> Answer {
    let expected = &input["expected"];
    let key = GateKey {
        provider: text(expected, "provider"),
        method: text(expected, "method"),
        dot_path: text(expected, "dotPath"),
    };
    let now = number(input.get("nowSeconds")).unwrap_or(f64::NAN);
    let (otp, secret) = (text(input, "otp"), text(input, "secret"));
    let verified = paygate::verify_otp(&key, text(input, "payloadHash"), otp, secret, now);
    Ok(Some(match verified {
        Ok(jti) => json!({ "ok": true, "jti": jti }),
        Err(refused) => json!({ "ok": false, "code": refused.code, "message": refused.message }),
    }))
}

fn grant_ttl(given: &JsValue) -> Result<f64, CostError> {
    let seconds = match given {
        JsValue::Undefined => return Ok(GRANT_DEFAULT_TTL_SECONDS),
        JsValue::String(text) => parse_ttl(text).ok_or_else(|| {
            CostError::new(format!(
                "Invalid grant TTL format: {text}. Expected format like 30m, 1h, 24h."
            ))
        })?,
        other => other.to_number(),
    };
    if !seconds.is_finite() || seconds.fract() != 0.0 || seconds <= 0.0 {
        return Err(CostError::new(format!(
            "Invalid grant TTL: {}. Expected a whole number of seconds above 0.",
            given.to_js_string()
        )));
    }
    if seconds > GRANT_MAX_TTL_SECONDS {
        let seconds = JsValue::Number(seconds).to_js_string();
        return Err(CostError::new(format!(
            "Grant TTL {seconds}s exceeds the 24-hour maximum (86400s)."
        )));
    }
    Ok(seconds)
}

fn valid_name(provider: &str) -> Result<&str, CostError> {
    is_provider_name(provider)
        .then_some(provider)
        .ok_or_else(|| {
            CostError::new(format!(
                "Invalid provider name \"{provider}\": expected ^[a-z0-9][a-z0-9-]*$"
            ))
        })
}

/// `{secret, provider, ttl?, entropy, nowMs}`: a grant for that provider.
fn mint_grant(input: &Value) -> Answer {
    let secret = text(input, "secret");
    if secret.is_empty() {
        return Err(CostError::new("mintGrant requires a non-empty secret"));
    }
    let provider = valid_name(text(input, "provider"))?;
    let ttl = input.get("ttl").map_or(JsValue::Undefined, decode);
    let token = paygate::mint_grant(secret, provider, grant_ttl(&ttl)?, minted(input)?);
    token
        .map(|token| Some(Value::from(token)))
        .map_err(from_core)
}

/// `{token, secret, provider, nowSeconds}`: the grant's payload, or why it
/// is not good.
fn verify_grant(input: &Value) -> Answer {
    let provider = text(input, "provider");
    let now = number(input.get("nowSeconds")).unwrap_or(f64::NAN);
    let verified =
        paygate::verify_grant(text(input, "token"), text(input, "secret"), provider, now);
    Ok(Some(match verified {
        Ok(grant) => json!({ "ok": true, "payload": {
            "v": 1,
            "jti": grant.jti,
            "provider": provider,
            "iat": number_value(grant.iat),
            "exp": number_value(grant.exp),
        } }),
        Err(refused) => json!({ "ok": false, "code": refused.code, "message": refused.message }),
    }))
}

fn is_known_provider(provider: &str) -> bool {
    let is_paid = || {
        paid_endpoints()
            .iter()
            .any(|entry| entry.key.provider == provider)
    };
    is_provider_name(provider)
        && (endpoint_billing_providers().any(|known| known == provider) || is_paid())
}

/// `{provider, method, dotPath, otp?, secret?, canonical?, nowMs?}`: the
/// gate's word on a call; see [`verdict`].
fn gate(input: &Value) -> Answer {
    let key = GateKey {
        provider: text(input, "provider"),
        method: text(input, "method"),
        dot_path: text(input, "dotPath"),
    };
    let word = verdict(&key, input);
    Ok(Some(word.unwrap_or_else(
        |refused| json!({ "ok": false, "error": error_json(&refused.into()) }),
    )))
}

/// Call the function `name`, if it is one of these.
pub fn call(name: &str, input: &Value) -> Option<Answer> {
    let provider = text(input, "provider");
    Some(match name {
        "canonicalHash" => Ok(Some(json!(canonical_text_hash(text(input, "canonical"))))),
        "gate" => gate(input),
        "grantFileName" => {
            valid_name(provider).map(|name| Some(json!(paygate::grant_file_name(name))))
        }
        "isGrantProviderName" => Ok(Some(json!(is_known_provider(provider)))),
        "mintGrant" => mint_grant(input),
        "mintOtp" => mint_otp(input),
        "parseOtp" => parse_otp(input),
        "parseTtl" => ttl_of(text(input, "ttl")).map(|seconds| Some(number_value(seconds))),
        "verifyGrant" => verify_grant(input),
        "verifyOtp" => verify_otp(input),
        _ => return None,
    })
}
