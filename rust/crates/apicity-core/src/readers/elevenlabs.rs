//! ElevenLabs: a redirect that is the result, JSON lines, an added field.

use serde_json::{json, Value};

use super::Answer;
use crate::error::{Error, Result};
use crate::json::{js_spread, js_trim};
use crate::number::{js_number, number_value};
use crate::response::Output;
use crate::v8_json;

/// transport.ts `makeRedirectRequest`: where the server would send a
/// browser. The redirect is not followed.
pub(super) fn redirect(answer: &Answer) -> Result<Output> {
    let status = answer.response.status;
    if !(200..400).contains(&status) {
        return Err(answer.refusal());
    }
    Ok(Output::Json(json!({
        "status": status,
        "location": answer.response.header("location"),
    })))
}

/// transport.ts `decodeNdjson`: one JSON value per line, blank lines aside.
pub(super) fn json_lines(answer: &Answer) -> Result<Output> {
    answer.accepted()?;
    let text = answer.response.text();
    let items = text
        .split('\n')
        .map(js_trim)
        .filter(|line| !line.is_empty())
        .map(|line| v8_json::parse(line).map_err(|message| Error::js("SyntaxError", message)))
        .collect::<Result<Vec<Value>>>()?;
    Ok(Output::Json(Value::Array(items)))
}

/// user.ts `userSubscription`: the characters left, which the API leaves
/// for the caller to work out.
pub(super) fn subscription(answer: &Answer) -> Result<Output> {
    let value = answer.json()?;
    if value.is_null() {
        return Err(Error::cannot_read(Some(&value), "character_limit"));
    }
    let mut fields = js_spread(&value);
    let number = |name: &str| js_number(value.get(name));
    let left = number("character_limit") - number("character_count");
    // `Math.max(0, NaN)` is NaN, where `f64::max` would drop it.
    let left = if left.is_nan() { left } else { left.max(0.0) };
    fields.insert("remaining_character_count".to_string(), number_value(left));
    Ok(Output::Json(Value::Object(fields)))
}
