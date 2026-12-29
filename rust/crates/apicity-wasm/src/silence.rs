//! What a host says of a request that got no answer.

use apicity_core::{Call, Raised, Result, Silence, Step};
use serde_json::Value;

use crate::head_of;
use crate::state::Live;

fn text<'a>(said: &'a Value, key: &str) -> &'a str {
    said.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn silence_of(said: &Value) -> Silence {
    match text(said, "silence") {
        "late" => Silence::Late,
        "stopped" => Silence::Stopped,
        "cut" => Silence::Cut,
        _ => Silence::Lost,
    }
}

/// Whether the message of `fetch` has the caller's key in it.
pub fn quotes_key(call: &Call, said: &Value) -> bool {
    let message = text(said, "message");
    call.without_key(message) != message
}

/// What the package makes of it: before the head, in the body, or in a
/// stream.
pub fn step(live: &mut Live, said: &Value) -> Result<Step> {
    let (name, message) = (text(said, "name"), text(said, "message"));
    let raised = Raised { name, message };
    let silence = silence_of(said);
    if live.decoder.is_some() {
        return Err(live.call.stream_broken_off(silence, raised));
    }
    match said.get("head") {
        Some(head) => live
            .call
            .broken_off(head_of(head, Vec::new()), silence, raised),
        None => live.call.unanswered(silence, raised),
    }
}
