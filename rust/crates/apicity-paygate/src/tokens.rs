//! The tokens themselves, which `apicity-cost` makes and checks.

use std::time::{SystemTime, UNIX_EPOCH};

use apicity_cost::js::trim;
use apicity_cost::paygate;
use apicity_node::fs::read_text;
use serde_json::{json, Map, Value};

/// `Date.now()`.
fn now_ms() -> u64 {
    let elapsed = SystemTime::now().duration_since(UNIX_EPOCH);
    elapsed
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or_default()
}

pub fn random_hex(bytes: usize) -> Result<String, String> {
    let mut random = vec![0; bytes];
    getrandom::getrandom(&mut random).map_err(|error| error.to_string())?;
    Ok(hex::encode(random))
}

fn call(name: &str, input: Value) -> Result<Value, String> {
    let answer = paygate::call(name, &input).ok_or_else(|| format!("{name} is not a function"))?;
    answer
        .map(Option::unwrap_or_default)
        .map_err(|error| error.message)
}

fn token(name: &str, mut input: Value) -> Result<String, String> {
    input["entropy"] = json!(random_hex(16)?);
    input["nowMs"] = json!(now_ms());
    let token = call(name, input)?;
    Ok(token.as_str().unwrap_or_default().to_string())
}

/// The shared secret. It is only ever read from a file: a variable would be
/// seen by every program this one starts and by whoever lists processes.
pub fn secret_in(file: &str) -> Result<String, String> {
    let text = read_text(file)?;
    let secret = trim(&text);
    match secret.is_empty() {
        true => Err(format!("Secret file {file} is empty")),
        false => Ok(secret.to_string()),
    }
}

/// The parts of a call that were given: `(name, value)`.
fn given(parts: &[(&str, Option<&str>)]) -> Value {
    let parts = parts
        .iter()
        .filter_map(|(name, value)| Some((name.to_string(), (*value)?.into())));
    Value::Object(parts.collect::<Map<String, Value>>())
}

/// What a password is for.
pub struct OtpCall<'a> {
    pub provider: Option<&'a str>,
    pub method: Option<&'a str>,
    pub dot_path: &'a str,
    pub ttl: Option<&'a str>,
}

/// What a password is bound to: the hash of a request, or the request.
pub enum Bound<'a> {
    Hash(&'a str),
    Request(Value),
}

pub fn mint_otp(secret: &str, otp: &OtpCall, bound: Bound) -> Result<String, String> {
    let hash = match &bound {
        Bound::Hash(hash) => Some(*hash),
        Bound::Request(_) => None,
    };
    let call = given(&[
        ("provider", otp.provider),
        ("method", otp.method),
        ("dotPath", Some(otp.dot_path)),
        ("requestHash", hash),
        ("ttl", otp.ttl),
    ]);
    let mut input = json!({ "secret": secret, "call": call });
    if let Bound::Request(request) = &bound {
        input["canonical"] = json!(apicity_core::paygate::canonicalize_json(request));
    }
    token("mintOtp", input)
}

pub fn mint_grant(secret: &str, provider: &str, ttl: Option<&str>) -> Result<String, String> {
    let mut input = given(&[("ttl", ttl)]);
    input["secret"] = json!(secret);
    input["provider"] = json!(provider);
    token("mintGrant", input)
}

/// A grant that is good.
pub struct Grant {
    pub id: String,
    /// When it ends, in milliseconds since 1970.
    pub ends_ms: i64,
}

/// The grant a token is, or the code that says why it is not good.
pub fn verify_grant(token: &str, secret: &str, provider: &str) -> Result<Grant, String> {
    let input = json!({
        "token": token,
        "secret": secret,
        "provider": provider,
        "nowSeconds": now_ms() / 1000,
    });
    let verified = call("verifyGrant", input)?;
    let payload = &verified["payload"];
    match verified["ok"].as_bool() {
        Some(true) => Ok(Grant {
            id: payload["jti"].as_str().unwrap_or_default().to_string(),
            ends_ms: payload["exp"].as_f64().unwrap_or_default() as i64 * 1000,
        }),
        _ => Err(verified["code"].as_str().unwrap_or_default().to_string()),
    }
}

/// Fails for a name no Apicity provider has.
pub fn check_provider(provider: &str) -> Result<(), String> {
    let is_known = call("isGrantProviderName", json!({ "provider": provider }))?;
    (is_known == true).then_some(()).ok_or_else(|| {
        format!("Unknown provider \"{provider}\". Expected a known apicity provider name.")
    })
}
