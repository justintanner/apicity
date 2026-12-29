//! xAI: a picture into a clip, asked after until it is done.

use serde_json::{json, Map, Value};

use super::{field_of, read_like, request_like};
use crate::call::{CallState, Driver, Step};
use crate::error::{Error, Result};
use crate::json::{js_coerce, js_spread};
use crate::number::js_number;
use crate::request::{is_truthy, Input, PreparedRequest};
use crate::response::{HttpResponse, Output};
use crate::silence::LONGEST_MS;

const MODEL: &str = "grok-imagine-video-1.5-preview";
const POLL_INTERVAL_MS: u64 = 5000;
const MAX_POLLS: u64 = 60;
/// How many polls in a row may fail before the call does.
const MOST_FAILURES: u64 = 3;

/// What `scratch` holds between polls: the id the first answer gave, how
/// many times it was asked after, how many of the last polls failed, and the
/// last answer.
const ID: &str = "id";
const POLLS: &str = "polls";
const FAILURES: &str = "failures";
const LAST: &str = "last";

/// xai.ts `imageToVideo`
pub(super) struct ImageToVideo;

fn error(message: String, status: u16) -> Error {
    Error::api("XaiError", message, status)
}

/// `image`, or the object a file id stands for.
fn image_of(state: &CallState) -> Result<Option<Value>> {
    if let Some(image) = field_of(state, "image")? {
        return Ok(Some(match image {
            Value::String(url) => json!({ "url": url }),
            other => other.clone(),
        }));
    }
    let id = field_of(state, "image_file_id")?;
    Ok(id.map(|id| json!({ "file_id": id })))
}

/// The generation request, field by field in the order the package sends.
fn generation(state: &CallState) -> Result<Value> {
    if let Some(model) = field_of(state, "model")?.filter(|model| *model != MODEL) {
        let message = format!("Grok Imagine image-to-video uses {MODEL}");
        return Err(error(message, 400).with_body(json!({ "model": model })));
    }
    let Some(image) = image_of(state)? else {
        let message = "XAI image-to-video requires image or image_file_id".to_string();
        return Err(error(message, 400).with_body(Value::Null));
    };
    let mut request = Map::new();
    let mut take = |name: &str| -> Result<()> {
        if let Some(value) = field_of(state, name)? {
            request.insert(name.to_string(), value.clone());
        }
        Ok(())
    };
    take("prompt")?;
    request.insert("model".to_string(), json!(MODEL));
    request.insert("image".to_string(), image);
    for name in ["duration", "aspect_ratio", "resolution", "storage_options"] {
        if let Some(value) = field_of(state, name)? {
            request.insert(name.to_string(), value.clone());
        }
    }
    Ok(Value::Object(request))
}

/// How many times the clip may be asked after, as the caller wrote it.
fn max_polls(state: &CallState) -> Result<Value> {
    Ok(field_of(state, "maxPolls")?
        .cloned()
        .unwrap_or(json!(MAX_POLLS)))
}

/// The id of the generation as a template string prints it.
fn id_text(state: &CallState) -> String {
    js_coerce(&state.scratch[ID])
}

/// The id in the first answer: without one nobody can ask after the clip.
fn id_of(start: &Value) -> Result<&Value> {
    let id = start.get("request_id").filter(|id| is_truthy(Some(id)));
    id.ok_or_else(|| {
        // The status of the answer, so that nobody takes it for a reason to
        // start, and pay for, another clip.
        let message = "XAI video generation started without a request_id".to_string();
        error(message, 200).with_body(start.clone())
    })
}

fn counted(state: &CallState, name: &str) -> u64 {
    state.scratch[name].as_u64().unwrap_or(0)
}

/// Whether the clip may be asked after once more: `poll < maxPolls`, false
/// for a limit that is no number.
fn has_polls_left(state: &CallState) -> Result<bool> {
    let limit = js_number(Some(&max_polls(state)?));
    Ok((counted(state, POLLS) as f64) < limit)
}

/// Ask after the clip, or give up when it was asked after often enough.
fn ask(state: &CallState, wait_ms: u64) -> Result<PreparedRequest> {
    let id = id_text(state);
    if has_polls_left(state)? {
        let input = Input::new([("requestId".to_string(), id)].into(), None);
        let mut request = request_like(state, "GET", "v1.videos", &input)?;
        request.wait_ms = wait_ms;
        return Ok(request);
    }
    let limit = max_polls(state)?;
    let last = state.scratch.get(LAST).cloned();
    let known = || json!({ "request_id": state.scratch[ID] });
    let message = format!(
        "XAI video generation timed out after {} polls: {id}",
        js_coerce(&limit)
    );
    Err(error(message, 408).with_body(last.unwrap_or_else(known)))
}

/// `{ ...status, name: value }`
fn with_field(status: &Value, name: &str, value: &Value) -> Value {
    let mut out = js_spread(status);
    out.insert(name.to_string(), value.clone());
    Value::Object(out)
}

/// `status[name] ?? usual`
fn or_else<'a>(status: &'a Value, name: &str, usual: &'a Value) -> &'a Value {
    let given = status.get(name).filter(|value| !value.is_null());
    given.unwrap_or(usual)
}

/// What an answer about the clip leads to.
fn poll_result(state: &mut CallState, status: Value) -> Result<Step> {
    let id = state.scratch[ID].clone();
    let last = with_field(&status, "request_id", or_else(&status, "request_id", &id));
    let told = status.get("status").and_then(Value::as_str).unwrap_or("");
    let id_shown = id_text(state);
    match told {
        "done" => {
            let video = status.get("video");
            let url = video.and_then(|video| video.get("url"));
            if !is_truthy(url) {
                let message =
                    format!("XAI video generation completed without a video URL: {id_shown}");
                return Err(error(message, 502).with_body(last));
            }
            let named = with_field(&status, "request_id", &id);
            let model = json!(MODEL);
            let done = with_field(&named, "model", or_else(&status, "model", &model));
            Ok(Step::Done(Output::Json(done)))
        }
        "failed" | "expired" => {
            let message = format!("XAI video generation {told}: {id_shown}");
            Err(error(message, 500).with_body(last))
        }
        _ => {
            state.scratch[LAST] = last;
            Ok(Step::Send(ask(state, poll_interval(state)?)?))
        }
    }
}

/// What a poll leads to that failed with `error`: another one, if that may
/// end otherwise.
fn poll_failed(state: &mut CallState, error: Error) -> Result<Step> {
    let failures = counted(state, FAILURES) + 1;
    state.scratch[FAILURES] = json!(failures);
    if !error.may_pass() || failures >= MOST_FAILURES || !has_polls_left(state)? {
        return Err(error);
    }
    Ok(Step::Send(ask(state, poll_interval(state)?)?))
}

/// What the end of a poll leads to: the answer about the clip, or why there
/// is none.
fn polled(state: &mut CallState, answer: Result<Value>) -> Result<Step> {
    state.scratch[POLLS] = json!(counted(state, POLLS) + 1);
    let step = match answer {
        Ok(Value::Null) => Err(Error::cannot_read(Some(&Value::Null), "request_id")),
        Ok(status) => {
            state.scratch[FAILURES] = json!(0);
            poll_result(state, status)
        }
        Err(error) => poll_failed(state, error),
    };
    step.map_err(Error::without_retry)
}

/// What the answer to the generation request leads to. From here on the clip
/// is paid for: whatever goes wrong, nobody is to start another one.
fn started(state: &mut CallState, start: Value) -> Result<Step> {
    if start.is_null() {
        return Err(Error::cannot_read(Some(&start), "request_id"));
    }
    state.scratch = json!({ POLLS: 0, FAILURES: 0, ID: id_of(&start)? });
    ask(state, 0).map(Step::Send).map_err(Error::without_retry)
}

/// The wait between two polls; anything a timer cannot wait for is none.
fn poll_interval(state: &CallState) -> Result<u64> {
    let told = field_of(state, "pollIntervalMs")?;
    Ok(told.map_or(POLL_INTERVAL_MS, |told| {
        let wait = js_number(Some(told));
        let is_timed = (0.0..=LONGEST_MS).contains(&wait);
        if is_timed {
            wait as u64
        } else {
            0
        }
    }))
}

impl Driver for ImageToVideo {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let input = Input::new(Default::default(), Some(generation(state)?));
        request_like(state, "POST", "v1.videos.generations", &input)
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let answer = read_like(state, "GET", "v1.videos", response);
        if state.step > 0 {
            return polled(state, answer);
        }
        started(state, answer?)
    }

    fn unanswered(&self, state: &mut CallState, error: Error) -> Result<Step> {
        if state.step > 0 {
            return polled(state, Err(error));
        }
        Err(error)
    }
}
