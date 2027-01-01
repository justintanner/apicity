//! Polymarket: answers read by their content type, and a clock whose body is
//! a bare number.

use serde_json::Value;

use super::Answer;
use crate::drivers::polymarket::reply;
use crate::error::Result;
use crate::json::js_trim;
use crate::number::{number_value, text_to_number};
use crate::response::{payload_of, Output};

/// _helpers.ts `readSuccessBody`
pub(super) fn answer(answer: &Answer) -> Result<Output> {
    reply::read(&answer.response)
}

/// _helpers.ts `makeGetBinaryRequest`
pub(super) fn bytes(answer: &Answer) -> Result<Output> {
    match answer.response.is_success() {
        true => Ok(payload_of(answer.response.clone())),
        false => Err(reply::http_error(&answer.response)),
    }
}

/// clob.ts `clobTime`
pub(super) fn time(answer: &Answer) -> Result<Output> {
    if !answer.response.is_success() {
        return Err(reply::http_error(&answer.response));
    }
    let text = answer.response.text();
    let text = js_trim(&text);
    let seconds = text_to_number(text);
    if seconds.is_finite() {
        return Ok(Output::Json(number_value(seconds)));
    }
    let message = format!("Polymarket /time response was not a finite number: {text}");
    Err(answer
        .error(message, 200)
        .with_body(Value::String(text.to_string())))
}
