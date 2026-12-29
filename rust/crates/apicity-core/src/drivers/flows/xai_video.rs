//! xAI: a picture into a clip, asked after until it is done.

use serde_json::{json, Map, Value};

use super::{field_of, read_like, request_like};
use crate::call::{CallState, Driver, Step};
use crate::error::{Error, Result};
use crate::json::{js_coerce, js_spread};
use crate::number::js_number;
use crate::request::{is_truthy, Input, PreparedRequest};
use crate::response::{HttpResponse, Output};

const MODEL: &str = "grok-imagine-video-1.5-preview";
const POLL_INTERVAL_MS: u64 = 5000;
/// The longest a JavaScript timer waits. One set to more goes off at once.
const LONGEST_TIMER_MS: f64 = 2_147_483_647.0;
const MAX_POLLS: u64 = 60;

/// What `scratch` holds between polls: the id the first answer gave, how
/// many times it was asked after, and the last answer.
const ID: &str = "id";
const POLLS: &str = "polls";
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
    match state.scratch.get(ID) {
        None => "undefined".to_string(),
        Some(id) => js_coerce(id),
    }
}

/// Ask after the clip, or give up when it was asked after often enough.
fn ask(state: &CallState, wait_ms: u64) -> Result<PreparedRequest> {
    let polls = state.scratch[POLLS].as_u64().unwrap_or(0);
    let limit = max_polls(state)?;
    let id = id_text(state);
    // `poll < maxPolls`, false for a limit that is no number.
    if (polls as f64) < js_number(Some(&limit)) {
        let input = Input::new([("requestId".to_string(), id)].into(), None);
        let mut request = request_like(state, "GET", "v1.videos", &input)?;
        request.wait_ms = wait_ms;
        return Ok(request);
    }
    let last = state.scratch.get(LAST).cloned();
    let known = || match state.scratch.get(ID) {
        Some(id) => json!({ "request_id": id }),
        None => json!({}),
    };
    let message = format!(
        "XAI video generation timed out after {} polls: {id}",
        js_coerce(&limit)
    );
    Err(error(message, 408).with_body(last.unwrap_or_else(known)))
}

/// `{ ...status, name: value }`, or without `name` when there is no value.
fn with_field(status: &Value, name: &str, value: Option<&Value>) -> Value {
    let mut out = js_spread(status);
    match value {
        Some(value) => {
            out.insert(name.to_string(), value.clone());
        }
        None => {
            out.shift_remove(name);
        }
    }
    Value::Object(out)
}

/// The first of two values that is neither missing nor `null`; the second
/// as it is.
fn or_else<'a>(first: Option<&'a Value>, second: Option<&'a Value>) -> Option<&'a Value> {
    first.filter(|value| !value.is_null()).or(second)
}

/// What an answer about the clip leads to.
fn poll_result(state: &mut CallState, status: Value) -> Result<Step> {
    let id = state.scratch.get(ID).cloned();
    let last = with_field(
        &status,
        "request_id",
        or_else(status.get("request_id"), id.as_ref()),
    );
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
            let named = with_field(&status, "request_id", id.as_ref());
            let model = json!(MODEL);
            let done = with_field(&named, "model", or_else(status.get("model"), Some(&model)));
            Ok(Step::Done(Output::Json(done)))
        }
        "failed" | "expired" => {
            let message = format!("XAI video generation {told}: {id_shown}");
            Err(error(message, 500).with_body(last))
        }
        _ => {
            state.scratch[LAST] = last;
            let polls = state.scratch[POLLS].as_u64().unwrap_or(0) + 1;
            state.scratch[POLLS] = json!(polls);
            Ok(Step::Send(ask(state, poll_interval(state)?)?))
        }
    }
}

/// The wait between two polls; anything a timer cannot wait for is none.
fn poll_interval(state: &CallState) -> Result<u64> {
    let told = field_of(state, "pollIntervalMs")?;
    Ok(told.map_or(POLL_INTERVAL_MS, |told| {
        let wait = js_number(Some(told));
        let is_timed = (0.0..=LONGEST_TIMER_MS).contains(&wait);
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
        let status = read_like(state, "GET", "v1.videos", response)?;
        if status.is_null() {
            let property = if state.step == 0 {
                "request_id"
            } else {
                "status"
            };
            return Err(Error::cannot_read(Some(&Value::Null), property));
        }
        if state.step > 0 {
            return poll_result(state, status);
        }
        if !is_truthy(status.get("request_id")) {
            return Err(
                error("XAI video generation started without a request_id".to_string(), 200)
                    .with_body(status),
            );
        }
        state.scratch = json!({ POLLS: 0 });
        if let Some(id) = status.get("request_id") {
            state.scratch[ID] = id.clone();
        }
        Ok(Step::Send(ask(state, 0)?))
    }
}
