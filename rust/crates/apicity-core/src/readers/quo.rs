//! Quo: the caller's key and the phone numbers of the request stay out of
//! an error.

use serde_json::Value;

use super::Answer;
use crate::error::{Error, Result};
use crate::json::js_coerce;
use crate::redact::hide;
use crate::request::is_truthy;
use crate::response::Output;

/// `[request.from, ...request.to]`, or nothing where JavaScript trips over
/// it. The items of a text are its characters.
fn numbers(request: Option<&Value>) -> Option<Vec<String>> {
    let request = request?;
    let to: Vec<Value> = match request.get("to")? {
        Value::Array(items) => items.clone(),
        Value::String(text) => text.chars().map(|item| item.to_string().into()).collect(),
        _ => return None,
    };
    let given = request.get("from").into_iter().chain(&to);
    let secrets = given.filter(|value| is_truthy(Some(*value)));
    Some(secrets.map(js_coerce).collect())
}

/// `error` without `secrets` in what the server said.
fn without(secrets: &[String], status: u16, mut error: Error) -> Error {
    let start = format!("Quo API error {status}: ");
    if let Some(said) = error.message.strip_prefix(&start) {
        let hidden = secrets
            .iter()
            .fold(said.to_string(), |text, secret| hide(&text, secret));
        error.message = format!("{start}{hidden}");
    }
    error
}

/// quo.ts `sendMessage`
pub(super) fn answer(answer: &Answer) -> Result<Output> {
    if answer.response.is_success() {
        return answer.usual();
    }
    let Some(numbers) = numbers(answer.faults.input.body.as_ref()) else {
        return Err(answer.error("Quo request failed", 500));
    };
    let secrets: Vec<String> = answer
        .key
        .map(str::to_string)
        .into_iter()
        .chain(numbers)
        .collect();
    answer
        .usual()
        .map_err(|error| without(&secrets, answer.response.status, error))
}
