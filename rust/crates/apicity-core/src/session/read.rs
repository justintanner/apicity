//! Reading the server's frames.

use serde_json::{Map, Value};

use crate::v8_json;

use super::kinds::Reader;
use super::msgpack::{self, Malformed};
use super::Frame;

/// What one frame comes to.
#[derive(Debug, PartialEq)]
pub(super) enum Read {
    Event(Value),
    /// The server's last word: nothing it closes with after it is an error.
    Final(Value),
    /// An event that says why the server is about to close.
    Warned(Value),
    /// DashScope refuses the session: `{code, message}`. The server closes it.
    Refused(Map<String, Value>),
    /// The server is about to close the session for this: `{status, error}`.
    Doomed(Map<String, Value>),
    /// fal's runner failed.
    Failed(Map<String, Value>),
    /// A note that is not for the caller.
    Note,
}

type Reading = std::result::Result<Read, Malformed>;

fn json_of(text: &str) -> std::result::Result<Value, Malformed> {
    v8_json::parse(text).map_err(|_| Malformed)
}

/// The JSON in a frame, whichever kind it is.
fn value_of(frame: &Frame) -> std::result::Result<Value, Malformed> {
    match frame {
        Frame::Text(text) => json_of(text),
        Frame::Binary(bytes) => json_of(&String::from_utf8_lossy(bytes)),
    }
}

/// The JSON in a frame that must be a text.
fn text_value(frame: &Frame) -> std::result::Result<Value, Malformed> {
    match frame {
        Frame::Text(text) => json_of(text),
        Frame::Binary(_) => Err(Malformed),
    }
}

fn is_text(value: Option<&Value>) -> bool {
    value.is_some_and(Value::is_string)
}

fn object(value: Value) -> std::result::Result<Map<String, Value>, Malformed> {
    match value {
        Value::Object(map) => Ok(map),
        _ => Err(Malformed),
    }
}

/// The object, when it holds a text under `key`.
fn with_text(value: Value, key: &str) -> std::result::Result<Map<String, Value>, Malformed> {
    let map = object(value)?;
    if is_text(map.get(key)) {
        Ok(map)
    } else {
        Err(Malformed)
    }
}

fn live(value: Value) -> Reading {
    let event = with_text(value, "type")?;
    let is_last = event["type"] == "session.closed";
    let event = Value::Object(event);
    Ok(if is_last {
        Read::Final(event)
    } else {
        Read::Event(event)
    })
}

fn dash_scope(value: Value, has_final: bool) -> Reading {
    let map = object(value)?;
    if is_text(map.get("type")) {
        let is_last = has_final && map["type"] == "session.closed";
        let event = Value::Object(map);
        return Ok(if is_last {
            Read::Final(event)
        } else {
            Read::Event(event)
        });
    }
    let refuses = is_text(map.get("code")) && is_text(map.get("message"));
    if refuses {
        Ok(Read::Refused(map))
    } else {
        Err(Malformed)
    }
}

fn headed(value: Value) -> Reading {
    let map = object(value)?;
    let event = map.get("header").and_then(|header| header.get("event"));
    if is_text(event) {
        Ok(Read::Event(Value::Object(map)))
    } else {
        Err(Malformed)
    }
}

fn message(value: Value) -> Reading {
    let map = with_text(value, "message_type")?;
    let warns = is_text(map.get("error"));
    let event = Value::Object(map);
    Ok(if warns {
        Read::Warned(event)
    } else {
        Read::Event(event)
    })
}

fn fal(frame: &Frame) -> Reading {
    let map = object(match frame {
        Frame::Text(text) => json_of(text)?,
        Frame::Binary(bytes) => msgpack::decode(bytes)?,
    })?;
    let named = |key: &str| map.get(key).and_then(Value::as_str);
    if named("type") == Some("x-fal-message") {
        return Ok(Read::Note);
    }
    if named("type") == Some("x-fal-error") {
        return Ok(Read::Failed(map));
    }
    if named("status") == Some("error") && named("error").is_some() {
        return Ok(Read::Doomed(map));
    }
    if named("type").is_some() {
        Ok(Read::Event(Value::Object(map)))
    } else {
        Err(Malformed)
    }
}

pub(super) fn read(reader: Reader, frame: &Frame) -> Reading {
    match reader {
        Reader::Typed => {
            with_text(text_value(frame)?, "type").map(|event| Read::Event(Value::Object(event)))
        }
        Reader::Live => live(value_of(frame)?),
        Reader::DashScope => dash_scope(value_of(frame)?, false),
        Reader::DashScopeLive => dash_scope(value_of(frame)?, true),
        Reader::Headed => headed(text_value(frame)?),
        Reader::Object => object(value_of(frame)?).map(|map| Read::Event(Value::Object(map))),
        Reader::Message => message(value_of(frame)?),
        Reader::Fal => fal(frame),
    }
}
