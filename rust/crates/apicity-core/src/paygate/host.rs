//! The pay gate for a host that keeps the ledger and the clock.

use serde_json::{json, Value};

use super::{approved, canonical_text_hash, dispatch_gated, replayed, GateKey, PayGateError};
use crate::wire::error_json;

/// The gate's word on one paid call: `{otp?, secret?, canonical?, nowMs?}`,
/// where no `secret` means no gate is armed and `canonical` is the canonical
/// text of the request. Answers `{ok}`, with `jti` and `replayed` when a
/// password approves the call: the host spends `jti`, or raises `replayed`
/// when it was spent before.
pub fn verdict(key: &GateKey, arguments: &Value) -> Result<Value, PayGateError> {
    let text = |name: &str| arguments.get(name).and_then(Value::as_str);
    let Some(secret) = text("secret") else {
        dispatch_gated(key, &Value::Null, text("otp"), None)?;
        return Ok(json!({ "ok": true }));
    };
    let hash = || canonical_text_hash(text("canonical").unwrap_or_default());
    // Without a clock no password is still good.
    let now_ms = arguments
        .get("nowMs")
        .and_then(Value::as_i64)
        .unwrap_or(i64::MAX);
    let jti = approved(key, hash, text("otp"), secret, now_ms)?;
    let spent = error_json(&replayed(key, &jti).into());
    Ok(json!({ "ok": true, "jti": jti, "replayed": spent }))
}
