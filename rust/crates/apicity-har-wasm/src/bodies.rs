//! The bodies a host is reading, by number.

use std::cell::RefCell;
use std::collections::HashMap;

use apicity_har::body::{kept_form, BodyKeeper, BodyKind, BodyLimits, KeptBody};
use apicity_har::named::{form_of, Answer, Thrown};
use serde_json::{json, Value};

#[derive(Default)]
struct Bodies {
    last: u32,
    open: HashMap<u32, BodyKeeper>,
}

thread_local! {
    static BODIES: RefCell<Bodies> = RefCell::new(Bodies::default());
}

fn with_bodies<T>(run: impl FnOnce(&mut Bodies) -> T) -> T {
    BODIES.with(|bodies| run(&mut bodies.borrow_mut()))
}

/// A size of the host's, which can be beyond this machine's.
fn size(input: &Value, name: &str, or: usize) -> usize {
    let given = input.get(name).and_then(Value::as_u64);
    given.map_or(or, |size| usize::try_from(size).unwrap_or(usize::MAX))
}

fn flag(input: &Value, name: &str) -> bool {
    input.get(name).and_then(Value::as_bool).unwrap_or_default()
}

/// `{contentType?, isStreamed, isResponse, max?, holdUpTo?, tail?}`; answers
/// the body's number.
fn opened(input: &Value) -> Answer {
    let is_response = flag(input, "isResponse");
    let usual = match is_response {
        true => BodyLimits::RESPONSE,
        false => BodyLimits::REQUEST,
    };
    let limits = BodyLimits {
        max: size(input, "max", usual.max),
        hold_up_to: size(input, "holdUpTo", usual.hold_up_to),
        tail: size(input, "tail", usual.tail),
    };
    let kind = BodyKind {
        content_type: input
            .get("contentType")
            .and_then(Value::as_str)
            .map(str::to_string),
        is_streamed: flag(input, "isStreamed"),
        is_response,
    };
    let number = with_bodies(|bodies| {
        bodies.last = bodies.last.wrapping_add(1);
        bodies
            .open
            .insert(bodies.last, BodyKeeper::new(kind, limits));
        bodies.last
    });
    Ok(Some(json!(number)))
}

pub fn push(number: u32, bytes: &[u8]) {
    with_bodies(|bodies| {
        if let Some(body) = bodies.open.get_mut(&number) {
            body.push(bytes);
        }
    });
}

fn written(body: &KeptBody) -> Answer {
    serde_json::to_value(body)
        .map(Some)
        .map_err(|error| Thrown::type_error(error.to_string()))
}

/// `{body, hasFailed}`; answers what is kept.
fn closed(input: &Value) -> Answer {
    let number = input
        .get("body")
        .and_then(Value::as_u64)
        .unwrap_or_default();
    let body = with_bodies(|bodies| {
        bodies
            .open
            .remove(&u32::try_from(number).unwrap_or_default())
    });
    let body = body.ok_or_else(|| Thrown::type_error(format!("there is no body {number}")))?;
    written(&body.finish(flag(input, "hasFailed")))
}

/// The functions that belong to the module alone.
pub fn call(name: &str, input: &Value) -> Option<Answer> {
    match name {
        "openBody" => Some(opened(input)),
        "closeBody" => Some(closed(input)),
        "keptForm" => Some(written(&kept_form(&form_of(input)))),
        _ => None,
    }
}
