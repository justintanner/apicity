//! Compare what the core returned or raised with what the oracle did.

use apicity_core::{Error, Output};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

pub(crate) fn clip(text: &str) -> String {
    text.chars().take(300).collect()
}

fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

fn output_json(output: &Output) -> Value {
    match output {
        Output::Empty => serde_json::json!({ "$undefined": true }),
        Output::Json(value) => value.clone(),
        Output::Text(text) => Value::String(text.clone()),
        Output::Bytes(payload) => serde_json::json!({
            "$bytes": { "size": payload.bytes.len(), "sha256": sha256_hex(&payload.bytes) }
        }),
        Output::Events(items) => serde_json::json!({ "$asyncIterable": items }),
    }
}

/// The bytes marker an expected value carries, under any of its names.
fn expected_bytes(expected: &Value) -> Option<&Value> {
    let map = expected.as_object()?;
    ["$bytes", "$blob", "$stream"]
        .iter()
        .find_map(|key| map.get(*key))
}

/// Whether `value` is the oracle's marker `{name: …}` and nothing else.
fn is_marker(value: &Value, name: &str) -> bool {
    value
        .as_object()
        .is_some_and(|map| map.len() == 1 && map.contains_key(name))
}

/// The oracle's value as JSON has it. A property that held `undefined` or a
/// method is a marker there and absent here, and a number that is not finite
/// is `null`, as `JSON.stringify` writes it.
fn as_json(value: &Value) -> Value {
    if is_marker(value, "$number") {
        return Value::Null;
    }
    let is_absent = |item: &Value| is_marker(item, "$undefined") || is_marker(item, "$fn");
    match value {
        Value::Array(items) => Value::Array(items.iter().map(as_json).collect()),
        Value::Object(map) => Value::Object(
            map.iter()
                .filter(|(_, item)| !is_absent(item))
                .map(|(key, item)| (key.clone(), as_json(item)))
                .collect(),
        ),
        other => other.clone(),
    }
}

/// Whether `bytes` are the ones the marker `expected` stands for.
fn diff_bytes(expected: &Value, bytes: &[u8]) -> Option<String> {
    let want = expected.get("sha256").and_then(Value::as_str).unwrap_or("");
    (sha256_hex(bytes) != want).then(|| "bytes differ".to_string())
}

fn diff_ok(expected: &Value, universal: &Value, output: &Output) -> Option<String> {
    if expected.get("$responder").is_some() {
        return match output {
            Output::Json(value) if value == universal => None,
            other => Some(format!(
                "expected the answer itself, got {}",
                clip(&format!("{other:?}"))
            )),
        };
    }
    if let Some(status) = expected.pointer("/$response/status") {
        return match output {
            Output::Bytes(payload) if *status != payload.status => {
                Some(format!("response status {} != {status}", payload.status))
            }
            // A trace notes the status alone; a probe the bytes as well.
            Output::Bytes(payload) => expected
                .pointer("/$response/sha256")
                .and_then(|_| diff_bytes(&expected["$response"], &payload.bytes)),
            other => Some(format!(
                "expected a raw response, got {}",
                clip(&format!("{other:?}"))
            )),
        };
    }
    if let Some(bytes) = expected_bytes(expected) {
        let Output::Bytes(payload) = output else {
            return Some(format!(
                "expected bytes, got {}",
                clip(&format!("{output:?}"))
            ));
        };
        return diff_bytes(bytes, &payload.bytes);
    }
    let actual = output_json(output);
    if &actual == expected {
        return None;
    }
    let wanted = match is_marker(expected, "$undefined") {
        true => expected.clone(),
        false => as_json(expected),
    };
    first_difference(&wanted, &actual, "$").map(|difference| format!("result {difference}"))
}

/// The digest of a file marker, which stands for its bytes.
fn digest_of(value: &Value) -> Option<&Value> {
    expected_bytes(value)?.get("sha256")
}

/// Where `actual` first departs from `expected`, as a path and both values.
pub(crate) fn first_difference(expected: &Value, actual: &Value, at: &str) -> Option<String> {
    if digest_of(expected).is_some() && digest_of(expected) == digest_of(actual) {
        return None;
    }
    match (expected, actual) {
        (Value::Object(want), Value::Object(got)) => {
            let keys = want
                .keys()
                .chain(got.keys().filter(|key| !want.contains_key(*key)));
            keys.into_iter().find_map(|key| {
                let place = format!("{at}.{key}");
                match (want.get(key), got.get(key)) {
                    (Some(want), Some(got)) => first_difference(want, got, &place),
                    (Some(want), None) => {
                        Some(format!("{place}: missing, not {}", clip(&want.to_string())))
                    }
                    (None, got) => Some(format!(
                        "{place}: {} is not in the oracle's",
                        clip(&got.map(Value::to_string).unwrap_or_default())
                    )),
                }
            })
        }
        (Value::Array(want), Value::Array(got)) if want.len() != got.len() => Some(format!(
            "{at}: {} items, not {}: the last is {}",
            got.len(),
            want.len(),
            clip(&want.last().map(Value::to_string).unwrap_or_default())
        )),
        (Value::Array(want), Value::Array(got)) => {
            want.iter()
                .zip(got)
                .enumerate()
                .find_map(|(index, (want, got))| {
                    first_difference(want, got, &format!("{at}[{index}]"))
                })
        }
        // One number, however the answer wrote it: `0.0` is `0`.
        (Value::Number(want), Value::Number(got)) if want.as_f64() == got.as_f64() => None,
        (want, got) if want == got => None,
        (want, got) => Some(format!(
            "{at}: {} != {}",
            clip(&got.to_string()),
            clip(&want.to_string())
        )),
    }
}

/// The first property only some error classes have that is not the oracle's.
/// `bodyIsError` says that the body is an error of JavaScript's: only the
/// runtime of the JavaScript clients can hand that on.
fn diff_extra(expected: &Value, error: &Error) -> Option<String> {
    const TOLD_APART: [&str; 6] = ["name", "message", "status", "code", "body", "bodyIsError"];
    let hint = error
        .hint
        .clone()
        .map(|hint| ("hint".to_string(), Value::from(hint)));
    let mark = error
        .no_retry
        .then(|| ("noRetry".to_string(), Value::from(true)));
    let others = error.extra.clone().into_iter();
    let extra: Map<String, Value> = others.chain(hint).chain(mark).collect();
    let named = expected.as_object().into_iter().flat_map(Map::keys);
    let mut keys = named
        .chain(extra.keys())
        .filter(|key| !TOLD_APART.contains(&key.as_str()));
    keys.find_map(|key| {
        let (want, got) = (expected.get(key), extra.get(key));
        (want != got).then(|| format!("{key} {got:?} != {want:?}"))
    })
}

/// Why the status of the error is not the oracle's: a package may tell one
/// that is none of HTTP's, which is among the other properties then.
fn diff_status(expected: &Value, error: &Error) -> Option<String> {
    let told = error.status.map(Value::from);
    let told = told.or_else(|| error.extra.get("status").cloned());
    match (expected.get("status"), told) {
        (None, None) => None,
        (Some(want), Some(got)) => first_difference(want, &got, "status"),
        (want, got) => Some(format!("status {got:?} != {want:?}")),
    }
}

pub(crate) fn diff_error(expected: &Value, error: &Error) -> Option<String> {
    let text = |key: &str| expected.get(key).and_then(Value::as_str);
    if text("name") != error.name.as_deref() {
        return Some(format!("error name {:?} != {:?}", error.name, text("name")));
    }
    if text("message") != Some(error.message.as_str()) {
        return Some(format!(
            "message {} != {}",
            clip(&error.message),
            clip(text("message").unwrap_or("<none>"))
        ));
    }
    if let Some(difference) = diff_status(expected, error) {
        return Some(difference);
    }
    if expected.get("code") != error.code.as_ref() {
        return Some(format!(
            "code {:?} != {:?}",
            error.code,
            expected.get("code")
        ));
    }
    if let Some(difference) = diff_extra(expected, error) {
        return Some(difference);
    }
    if expected.get("body") != error.body.as_ref() {
        return Some(format!(
            "body {} != {}",
            clip(&format!("{:?}", error.body)),
            clip(&format!("{:?}", expected.get("body")))
        ));
    }
    None
}

/// Why the core's result differs from the oracle's outcome, or `None`.
pub fn diff_outcome(
    expected: &Value,
    universal: &Value,
    actual: &Result<Output, Error>,
) -> Option<String> {
    let ok = expected.get("ok").and_then(Value::as_bool).unwrap_or(false);
    match (ok, actual) {
        (true, Ok(output)) => {
            let value = expected.get("value").cloned().unwrap_or(Value::Null);
            diff_ok(&value, universal, output)
        }
        (false, Err(error)) => {
            let want = expected.get("error").cloned().unwrap_or(Value::Null);
            diff_error(&want, error)
        }
        // A stream that broke off: the oracle kept what came before the error.
        (true, Err(error)) if expected.pointer("/value/$asyncIterable").is_some() => {
            let want = expected.pointer("/value/$error").unwrap_or(&Value::Null);
            diff_error(want, error)
        }
        (true, Err(error)) => Some(format!("raised {:?}: {}", error.name, clip(&error.message))),
        (false, Ok(output)) => Some(format!(
            "returned {} but the oracle raised {}",
            clip(&format!("{output:?}")),
            clip(
                &expected
                    .get("error")
                    .map(Value::to_string)
                    .unwrap_or_default()
            )
        )),
    }
}
