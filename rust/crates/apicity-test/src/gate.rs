//! Replay the calls of paid endpoints before a pay gate: the passwords are
//! the TypeScript package's own, and so are the verdicts.

use apicity_core::paygate::{dispatch_gated, GateConfig, GateKey, SpentPasswords};
use apicity_core::{Call, Context, Error, Input, Output};
use serde_json::Value;

use crate::outcome::diff_outcome;
use crate::vectors::Found;
use crate::Tally;

/// What becomes of one call: the gate's refusal, or that of the endpoint
/// behind it, or nothing when its request leaves.
fn verdict(
    found: Found,
    context: &Context,
    call: &Value,
    secret: Option<&str>,
    spent: &mut SpentPasswords,
) -> Result<Output, Error> {
    let Found { provider, endpoint } = found;
    let config = secret.map(|secret| GateConfig {
        secret,
        replay_store: spent,
        now_ms: call["nowMs"].as_i64().unwrap_or(0),
    });
    let otp = call.get("otp").and_then(Value::as_str);
    let body = &call["body"];
    dispatch_gated(&GateKey::of(endpoint), body, otp, config)?;
    let input = Input::new(Default::default(), Some(body.clone()));
    Call::start(provider, endpoint, input, context.clone())?;
    Ok(Output::Empty)
}

/// Why the verdict is not the oracle's.
fn diff(call: &Value, actual: &Result<Output, Error>) -> Option<String> {
    let Some(error) = call.get("error") else {
        let refused = actual.as_ref().err();
        return refused.map(|error| format!("refused: {}", error.message));
    };
    let expected = serde_json::json!({ "ok": false, "error": error });
    diff_outcome(&expected, &Value::Null, actual)
}

/// Whether the call has no request at all, which only JavaScript can do.
fn is_without_request(call: &Value) -> bool {
    call.pointer("/body/$undefined").is_some()
}

/// Replay the calls of one client, in their order.
pub(crate) fn run(found: Found, context: &Context, gate: &Value, label: &str, tally: &mut Tally) {
    let secret = gate.get("secret").and_then(Value::as_str);
    let mut spent = SpentPasswords::default();
    for call in gate["calls"].as_array().into_iter().flatten() {
        if is_without_request(call) {
            tally.skip("a call without a request, which only JavaScript can make");
            continue;
        }
        let actual = verdict(found, context, call, secret, &mut spent);
        match diff(call, &actual) {
            Some(diff) => tally.fail(format!("{label} {}: {diff}", call["name"])),
            None => tally.pass(),
        }
    }
}
