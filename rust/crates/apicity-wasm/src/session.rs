//! WebSocket sessions for a host that has the socket.
//!
//! The host opens one with [`apicity_session_open`], tells it what happens to
//! its socket with [`apicity_session`] and [`apicity_session_frame`], and does
//! what the answers say: raise `error`, send `frame`, hand on `event`, and
//! drop the socket once `stopped`.

use std::cell::RefCell;
use std::collections::HashMap;

use apicity_abi::{bytes_at, give_json};
use apicity_core::session::feed::{self, Control};
use apicity_core::session::{self, Frame, Handshake, Heard, Kind, Outlet, Session};
use apicity_core::wire::{context_from_json, error_json, headers_from_json, input_from_json};
use apicity_core::{Error, HttpResponse, Result as CoreResult};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde_json::{json, Value};

use super::{endpoint_of, failure, json_at, usage};

#[derive(Default)]
struct Sessions {
    open: HashMap<u32, Session>,
    last: u32,
}

thread_local! {
    static SESSIONS: RefCell<Sessions> = RefCell::new(Sessions::default());
}

fn with_sessions<T>(work: impl FnOnce(&mut Sessions) -> T) -> T {
    SESSIONS.with(|sessions| work(&mut sessions.borrow_mut()))
}

fn handshake_json(handshake: &Handshake) -> Value {
    json!({
        "url": handshake.url,
        "headers": handshake.headers,
        "protocols": handshake.protocols,
        "withoutHeaders": handshake.without_headers,
        "timeout": handshake.timeout,
        "maxPayload": handshake.max_payload,
        "readsRefusals": handshake.reads_refusals,
    })
}

/// The options of a call of a client's own function: `{provider, endpoint,
/// input, context}` names the client, beside the caller's `options`.
fn options_of(
    arguments: &Value,
    merge: impl Fn(&Value, &Value) -> Result<Value, Value>,
) -> Result<Value, Value> {
    let options = arguments.get("options").unwrap_or(&Value::Null);
    match arguments.get("context") {
        Some(context) => merge(options, context),
        None => Ok(options.clone()),
    }
}

/// The kind of session `{session}` names.
fn kind_in(arguments: &Value) -> Result<&'static Kind, Value> {
    let name = arguments
        .get("session")
        .and_then(Value::as_str)
        .unwrap_or_default();
    session::kind_of(name).ok_or_else(|| usage(format!("no session is called {name}")))
}

fn open(arguments: &Value) -> Result<Value, Value> {
    let kind = kind_in(arguments)?;
    if arguments.get("aborted") == Some(&Value::Bool(true)) {
        return Err(failure(&kind.cancelled()));
    }
    let options = options_of(arguments, |options, context| {
        let (provider, _) = endpoint_of(arguments)?;
        let input = input_from_json(arguments.get("input").unwrap_or(&Value::Null));
        Ok(kind.client_options(options, &input, &context_from_json(provider, context)))
    })?;
    let (session, handshake) = Session::open(kind, &options).map_err(|error| failure(&error))?;
    let id = with_sessions(|sessions| {
        sessions.last = sessions.last.wrapping_add(1);
        sessions.open.insert(sessions.last, session);
        sessions.last
    });
    Ok(json!({
        "ok": true,
        "session": id,
        "handshake": handshake_json(&handshake),
    }))
}

/// Begin a session: `{session, options}`, where `session` is its name in the
/// spec, and `{provider, endpoint, input, context}` as [`super::apicity_start`]
/// takes them for a function of a client; `aborted: true` for a caller who has
/// given up already. Answers `{ok, session, handshake}`: a number, and what to
/// open the socket with.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_session_open(ptr: *const u8, len: usize) -> *mut u8 {
    give_json(
        json_at(ptr, len)
            .and_then(|arguments| open(&arguments))
            .unwrap_or_else(|error| error),
    )
}

fn frame_json(frame: &Frame) -> Value {
    match frame {
        Frame::Text(text) => json!({ "text": text }),
        Frame::Binary(bytes) => json!({ "base64": BASE64.encode(bytes) }),
    }
}

/// The answer after a step: the error it raised, if any, and whether the
/// socket is to be dropped.
fn told(session: &Session, error: Option<Error>) -> Value {
    let mut out = json!({ "ok": true, "stopped": session.is_stopped() });
    if let Some(error) = error {
        out["error"] = error_json(&error);
    }
    out
}

fn sent(session: &Session, frame: CoreResult<Frame>) -> Value {
    match frame {
        Ok(frame) => {
            let mut out = told(session, None);
            out["frame"] = frame_json(&frame);
            out
        }
        Err(error) => told(session, Some(error)),
    }
}

fn outlet_of(step: &Value) -> Outlet {
    let waiting = step.get("waiting").and_then(Value::as_u64).unwrap_or(0);
    Outlet {
        is_open: step.get("isOpen").and_then(Value::as_bool).unwrap_or(false),
        waiting: usize::try_from(waiting).unwrap_or(usize::MAX),
    }
}

fn answer_of(step: &Value) -> HttpResponse {
    let status = step.get("status").and_then(Value::as_u64).unwrap_or(0) as u16;
    HttpResponse::new(status, headers_from_json(step.get("headers")), Vec::new())
}

fn take(session: &mut Session, step: &Value) -> Value {
    let field = |name: &str| step.get(name).unwrap_or(&Value::Null);
    let text = |name: &str| field(name).as_str();
    match text("do").unwrap_or_default() {
        "upgraded" => {
            session.upgraded(&answer_of(step));
            told(session, None)
        }
        "opened" => {
            session.opened();
            told(session, None)
        }
        "refused" => {
            let error = session.refused(&answer_of(step), text("body"));
            told(session, Some(error))
        }
        "failed" => {
            let error = session.failed();
            told(session, error)
        }
        "closed" => {
            let code = field("code").as_u64().unwrap_or(1006) as u16;
            let error = session.closed(code, text("reason").unwrap_or_default());
            let mut out = told(session, error);
            out["lapsed"] = error_json(&session.kind().lapsed());
            out
        }
        "cancelled" => {
            let error = session.cancelled();
            told(session, error)
        }
        "stop" => {
            session.stop();
            told(session, None)
        }
        "send" => {
            let frame = session.send(field("event"), outlet_of(step));
            sent(session, frame)
        }
        "audio" if session.kind().sends_audio_as_bytes() => {
            // The host sends its bytes itself.
            let checked = session.send_audio(&[], &Value::Null, outlet_of(step));
            told(session, checked.err())
        }
        "audio" => {
            let audio = BASE64
                .decode(text("base64").unwrap_or_default())
                .unwrap_or_default();
            let frame = session.send_audio(&audio, field("options"), outlet_of(step));
            sent(session, frame)
        }
        "commit" => {
            let frame = session.commit(outlet_of(step));
            sent(session, frame)
        }
        other => usage(format!("a session takes no step {other}")),
    }
}

fn step(id: u32, work: impl FnOnce(&mut Session) -> Value) -> Value {
    with_sessions(|sessions| match sessions.open.get_mut(&id) {
        Some(session) => work(session),
        None => usage(format!("no session {id} is open")),
    })
}

/// Tell a session what happened, or ask it for a frame: `{do, …}` with
/// `upgraded` `{headers}`, `opened`, `refused` `{status, headers, body?}`,
/// `failed`, `closed` `{code, reason}`, `cancelled`, `stop`, `send` `{event}`,
/// `audio` `{base64, options}` or `commit`, the last three with the state of
/// the socket: `{isOpen, waiting}`. Answers `{ok, stopped}`, with `error` for
/// the caller, or `frame`: `{text}` or `{base64}`. Audio that goes out as it is
/// needs no `base64` and gets no `frame`. After `closed` there is `lapsed`,
/// the error for every later send, and the session can be dropped.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_session(session: u32, ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).map(|said| step(session, |session| take(session, &said)));
    give_json(answer.unwrap_or_else(|error| error))
}

fn hear(session: &mut Session, frame: &Frame) -> Value {
    match session.received(frame) {
        Heard::Event(event) => {
            let mut out = told(session, None);
            out["event"] = event;
            out
        }
        Heard::Error(error) => told(session, Some(*error)),
        Heard::Nothing => told(session, None),
    }
}

/// Read a message of the server: its bytes, and whether they are binary.
/// Answers `{ok, stopped}` with an `event` or an `error` for the caller, or
/// neither.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_session_frame(
    session: u32,
    is_binary: u32,
    ptr: *const u8,
    len: usize,
) -> *mut u8 {
    let bytes = bytes_at(ptr, len);
    let frame = match is_binary {
        0 => Frame::Text(String::from_utf8_lossy(bytes).into_owned()),
        _ => Frame::Binary(bytes.to_vec()),
    };
    give_json(step(session, |session| hear(session, &frame)))
}

/// Forget a session whose socket is gone.
#[no_mangle]
pub extern "C" fn apicity_session_drop(session: u32) {
    with_sessions(|sessions| {
        sessions.open.remove(&session);
    });
}

fn open_feed(arguments: &Value) -> Result<Value, Value> {
    let name = arguments
        .get("session")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let feed = feed::feed_of(name).ok_or_else(|| usage(format!("no feed is called {name}")))?;
    let options = options_of(arguments, |options, context| {
        let (provider, _) = endpoint_of(arguments)?;
        Ok(feed::client_options(
            feed,
            options,
            &context_from_json(provider, context),
        ))
    })?;
    let handshake = feed::open(feed, &options).map_err(|error| failure(&error))?;
    Ok(json!({ "ok": true, "handshake": handshake_json(&handshake) }))
}

/// What to open the socket of a feed with: `{session, provider, endpoint,
/// options, context}` as [`apicity_session_open`] takes them. Answers `{ok,
/// handshake}`. A feed keeps nothing in mind.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_feed_open(ptr: *const u8, len: usize) -> *mut u8 {
    give_json(
        json_at(ptr, len)
            .and_then(|arguments| open_feed(&arguments))
            .unwrap_or_else(|error| error),
    )
}

fn control_of(step: &Value) -> Result<Control, Value> {
    let text = |name: &str| {
        step.get(name)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    match text("do").as_str() {
        "clear" => Ok(Control::Clear {
            event_id: text("eventId"),
            reset_id: text("resetId"),
        }),
        "trace" => {
            let trace_id = step.get("traceId").cloned().unwrap_or(Value::Null);
            Ok(Control::Trace {
                event_id: text("eventId"),
                trace_id,
            })
        }
        "finish" => Ok(Control::Finish),
        other => Err(usage(format!("a feed has no control {other}"))),
    }
}

/// The text a control of a transcription feed is sent as: `{do: "clear",
/// eventId, resetId}`, `{do: "trace", eventId, traceId}` or `{do: "finish"}`.
/// Answers `{ok, text}`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_feed_control(ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).and_then(|step| {
        let text = feed::control(&control_of(&step)?).map_err(|error| failure(&error))?;
        Ok(json!({ "ok": true, "text": text }))
    });
    give_json(answer.unwrap_or_else(|error| error))
}

fn locate(arguments: &Value) -> Result<Value, Value> {
    let options = arguments.get("options").unwrap_or(&Value::Null);
    let url = kind_in(arguments)?
        .target(options)
        .map_err(|error| failure(&error))?;
    Ok(json!({ "ok": true, "value": url }))
}

/// Where a session's socket is, as the package's own URL function answers it:
/// `{session, options}`. Answers `{ok, value}`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_session_locate(ptr: *const u8, len: usize) -> *mut u8 {
    give_json(
        json_at(ptr, len)
            .and_then(|arguments| locate(&arguments))
            .unwrap_or_else(|error| error),
    )
}
