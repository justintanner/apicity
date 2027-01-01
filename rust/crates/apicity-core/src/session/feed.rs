//! The two older functions that hand back a connection at once, to be looped
//! over: Fireworks' streaming transcription and xAI's `ws.v1.realtime`. They
//! use the platform's own `WebSocket`, which reports no reason for anything:
//! the loop just ends.

use serde_json::{json, Value};

use crate::encode::encode_uri_component;
use crate::error::{Error, Result};
use crate::guard_headers::{refusal, trimmed};
use crate::json::{js_coerce, js_join, stringify};
use crate::request::{is_truthy, Context};
use crate::v8_json;
use crate::web::SearchParams;

use super::Handshake;

/// What a server may send before it is too much: undici's own limit is higher
/// than any message of these two.
const MAX_PAYLOAD: usize = 128 * 1024 * 1024;

/// Which of the two.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Feed {
    FireworksTranscription,
    XaiRealtime,
}

/// The feed the spec calls `name`.
pub fn feed_of(name: &str) -> Option<Feed> {
    match name {
        "fireworks-transcription" => Some(Feed::FireworksTranscription),
        "xai-feed" => Some(Feed::XaiRealtime),
        _ => None,
    }
}

fn text_or(options: &Value, name: &str, default: &str) -> String {
    let given = options.get(name).filter(|value| !value.is_null());
    given.map_or(default.to_string(), js_coerce)
}

/// `url.replace(/^http/, "ws")`
fn socket_scheme(url: &str) -> String {
    url.strip_prefix("http")
        .map_or(url.to_string(), |rest| format!("ws{rest}"))
}

/// The query of the transcription: only what is given, and a temperature even
/// when it is zero.
fn transcription_query(options: &Value) -> SearchParams {
    let mut search = SearchParams::new();
    let key = options
        .get("apiKey")
        .map_or("undefined".to_string(), js_coerce);
    search.set("Authorization", key);
    for name in ["language", "prompt", "temperature", "response_format"] {
        let value = options.get(name);
        let is_sent = if name == "temperature" {
            value.is_some()
        } else {
            is_truthy(value)
        };
        if let Some(value) = value.filter(|_| is_sent) {
            search.set(name, js_coerce(value));
        }
    }
    if let Some(Value::Array(items)) = options.get("timestamp_granularities") {
        search.set("timestamp_granularities", js_join(items, ","));
    }
    search
}

/// The options a client's own function reads: the caller's, with what the
/// client was made with.
pub fn client_options(feed: Feed, options: &Value, context: &Context) -> Value {
    let mut out = crate::json::js_spread(options);
    let of_client = |name: &str| {
        context
            .options
            .get(name)
            .filter(|value| !value.is_null())
            .cloned()
    };
    let base = match feed {
        Feed::FireworksTranscription => {
            let own = options
                .get("baseURL")
                .filter(|value| !value.is_null())
                .cloned();
            own.or_else(|| of_client("audioStreamingBaseURL"))
        }
        Feed::XaiRealtime => {
            of_client("baseURL").or_else(|| context.base_url.clone().map(Value::from))
        }
    };
    out.shift_remove("baseURL");
    out.extend(base.map(|base| ("baseURL".to_string(), base)));
    let key = context.options.get("apiKey").cloned();
    out.shift_remove("apiKey");
    out.extend(
        key.or_else(|| context.credential.clone().map(Value::from))
            .map(|key| ("apiKey".to_string(), key)),
    );
    Value::Object(out)
}

fn handshake(url: String) -> Handshake {
    Handshake {
        url,
        headers: Vec::new(),
        protocols: Vec::new(),
        without_headers: Vec::new(),
        timeout: Value::Null,
        max_payload: MAX_PAYLOAD,
        reads_refusals: false,
    }
}

/// xAI's voice agent is signed in to with a header, which only some platforms
/// can send.
fn agent(address: String, token: &str) -> Result<Handshake> {
    let bearer = format!("Bearer {token}");
    if let Some(refused) = refusal([("Authorization", bearer.as_str())]) {
        return Err(Error::type_error(refused));
    }
    let header = ("Authorization".to_string(), trimmed(&bearer).to_string());
    Ok(Handshake {
        headers: vec![header],
        without_headers: vec![format!("xai-client-secret.{token}")],
        ..handshake(address)
    })
}

/// A session without a model signs in as OpenAI's own do.
fn like_openai(address: String, token: &str) -> Handshake {
    let protocols = [
        "realtime",
        &format!("openai-insecure-api-key.{token}"),
        "openai-beta.realtime-v1",
    ];
    Handshake {
        protocols: protocols.map(str::to_string).to_vec(),
        ..handshake(address)
    }
}

/// What to open the socket with, or why the package opens none. `options` is
/// the function's own argument, with the client's `apiKey` and `baseURL` where
/// the caller gave none.
pub fn open(feed: Feed, options: &Value) -> Result<Handshake> {
    match feed {
        Feed::FireworksTranscription => {
            let base = text_or(options, "baseURL", "wss://audio-streaming.api.fireworks.ai");
            let query = transcription_query(options).to_text();
            let address = format!("{base}/v1/audio/transcriptions/streaming?{query}");
            Ok(handshake(address))
        }
        Feed::XaiRealtime => {
            let base = socket_scheme(&text_or(options, "baseURL", "https://api.x.ai/v1"));
            let own = options.get("token").filter(|token| !token.is_null());
            let token = own
                .or(options.get("apiKey"))
                .map_or("undefined".to_string(), js_coerce);
            let model = options.get("model").filter(|model| is_truthy(Some(model)));
            let Some(model) = model.map(js_coerce) else {
                return Ok(like_openai(format!("{base}/realtime"), &token));
            };
            let model = encode_uri_component(&model);
            agent(format!("{base}/realtime?model={model}"), &token)
        }
    }
}

/// The event in a text. Fireworks passes over a text that is no JSON; xAI
/// lets the error out of its message handler, where nobody catches it.
pub fn read(text: &str) -> Option<Value> {
    v8_json::parse(text).ok()
}

/// What the caller of a transcription can tell the server besides audio.
#[derive(Debug, Clone, PartialEq)]
pub enum Control {
    /// Forget what was said: `clearState(resetId)`.
    Clear { event_id: String, reset_id: String },
    /// Send the number back with the next result: `trace(traceId)`.
    Trace { event_id: String, trace_id: Value },
    /// No more audio: `close()`.
    Finish,
}

/// The text a control is sent as.
pub fn control(control: &Control) -> Result<String> {
    Ok(stringify(&match control {
        Control::Clear { event_id, reset_id } => {
            json!({ "event_id": event_id, "object": "stt.state.clear", "reset_id": reset_id })
        }
        Control::Trace { event_id, trace_id } => {
            json!({ "event_id": event_id, "object": "stt.input.trace", "trace_id": trace_id })
        }
        Control::Finish => json!({ "checkpoint_id": "final" }),
    }))
}
