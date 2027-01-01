//! `apicity-core` behind a plain C ABI.
//!
//! The JavaScript bindings load this as WebAssembly. How a function takes
//! its arguments and gives its answer is described in `apicity-abi`.
//!
//! A host loads a provider's spec once ([`apicity_load`]), asks the pay gate
//! about a paid call ([`apicity_gate`]), starts the call ([`apicity_start`])
//! to get the request to send, and hands back the answer
//! ([`apicity_advance`]), or, when [`apicity_head`] says the answer is a
//! stream, feeds the body as it arrives ([`apicity_feed`],
//! [`apicity_finish`]). When no answer comes, or no whole one, the core has
//! the package's words for it ([`apicity_unanswered`]).

mod session;
mod silence;
mod state;

use apicity_abi::{bytes_at, give_json};
use apicity_core::paygate::{verdict, GateKey};
use apicity_core::wire::{
    context_from_json, error_json, headers_from_json, input_from_json, output_json, sent_json,
    BytesAs,
};
use apicity_core::{
    document, helpers, local, safe_parse, Call, EndpointSpec, Error, HttpResponse, ProviderSpec,
    Result as CallResult, Step, StreamDecoder,
};
use serde_json::{json, Value};

use state::{with_state, Live};

fn failure(error: &Error) -> Value {
    json!({ "ok": false, "error": error_json(error) })
}

fn usage(message: impl Into<String>) -> Value {
    failure(&Error::usage(message))
}

/// The JSON document the host wrote at `ptr`.
///
/// # Safety
/// As [`bytes_at`].
unsafe fn json_at(ptr: *const u8, len: usize) -> Result<Value, Value> {
    serde_json::from_slice(bytes_at(ptr, len))
        .map_err(|error| usage(format!("argument is not JSON: {error}")))
}

fn load(spec: &[u8], schemas: &[u8]) -> Value {
    let schemas = (!schemas.is_empty()).then(|| String::from_utf8_lossy(schemas).into_owned());
    match serde_json::from_slice(spec) {
        Ok(provider) => {
            let id = with_state(|state| state.add_provider(provider, schemas));
            json!({ "ok": true, "provider": id })
        }
        Err(error) => usage(format!("provider spec does not parse: {error}")),
    }
}

/// Load one provider: its spec, and the document its requests are validated
/// with (both JSON text). Answers `{ok, provider}`: the number to start its
/// calls with.
///
/// # Safety
/// As [`bytes_at`], for both blocks.
#[no_mangle]
pub unsafe extern "C" fn apicity_load(
    spec_ptr: *const u8,
    spec_len: usize,
    schemas_ptr: *const u8,
    schemas_len: usize,
) -> *mut u8 {
    give_json(load_module(
        bytes_at(spec_ptr, spec_len),
        bytes_at(schemas_ptr, schemas_len),
    ))
}

/// A number among the arguments, or one that names nothing.
fn number_of(arguments: &Value, key: &str) -> u64 {
    arguments
        .get(key)
        .and_then(Value::as_u64)
        .unwrap_or(u64::MAX)
}

/// A place among the arguments, or one behind every other.
fn place_of(arguments: &Value, key: &str) -> usize {
    usize::try_from(number_of(arguments, key)).unwrap_or(usize::MAX)
}

/// The provider whose number `provider` is.
fn provider_of(arguments: &Value) -> Result<&'static ProviderSpec, Value> {
    let id = number_of(arguments, "provider");
    with_state(|state| state.provider(id))
        .ok_or_else(|| usage(format!("no provider {id} is loaded")))
}

/// The endpoint `{provider, endpoint}` names: the provider's number, and the
/// endpoint's place among everything the provider can be called for.
fn endpoint_of(arguments: &Value) -> Result<(&'static ProviderSpec, &'static EndpointSpec), Value> {
    let provider = provider_of(arguments)?;
    let place = place_of(arguments, "endpoint");
    let missing = || usage(format!("{} has no endpoint {place}", provider.provider));
    Ok((provider, provider.callable(place).ok_or_else(missing)?))
}

fn check(arguments: &Value) -> Result<Value, Value> {
    let provider = provider_of(arguments)?;
    let verdict = safe_parse(
        provider,
        place_of(arguments, "schema"),
        arguments.get("value"),
    );
    Ok(match verdict.map_err(|error| failure(&error))? {
        Ok(data) => json!({ "ok": true, "data": data }),
        Err(issues) => json!({ "ok": true, "issues": issues }),
    })
}

/// Hold a value against a schema: `{provider, schema, value}`, where `schema`
/// is its place in the provider's table. Answers `{ok, data | issues}` as
/// zod's `safeParse` does.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_check(ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).and_then(|arguments| check(&arguments));
    give_json(answer.unwrap_or_else(|error| error))
}

fn describe(arguments: &Value) -> Result<Value, Value> {
    let provider = provider_of(arguments)?;
    let written = document(provider, place_of(arguments, "schema"));
    let document = written.map_err(|error| failure(&error))?;
    Ok(json!({ "ok": true, "document": document }))
}

/// Write a schema as JSON Schema: `{provider, schema}`. Answers
/// `{ok, document}`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_document(ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).and_then(|arguments| describe(&arguments));
    give_json(answer.unwrap_or_else(|error| error))
}

/// Whether the pay gate lets a paid call go on: `{provider, endpoint, otp?,
/// secret?, canonical?, nowMs?}`, where no `secret` means no gate is armed and
/// `canonical` is the canonical text of the request. Answers `{ok}`, with
/// `jti` and `replayed` when a password approves the call: the host spends
/// `jti`, or raises `replayed` when it was spent before.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_gate(ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).and_then(|arguments| {
        let (_, endpoint) = endpoint_of(&arguments)?;
        verdict(&GateKey::of(endpoint), &arguments).map_err(|refusal| failure(&refusal.into()))
    });
    give_json(answer.unwrap_or_else(|error| error))
}

fn answer_locally(arguments: &Value) -> Result<Value, Value> {
    let (provider, endpoint) = endpoint_of(arguments)?;
    let input = input_from_json(arguments.get("input").unwrap_or(&Value::Null));
    let context = context_from_json(provider, arguments.get("context").unwrap_or(&Value::Null));
    match local::answer(endpoint, &input, &context) {
        Ok(value) => Ok(json!({ "ok": true, "value": value })),
        Err(error) => Err(failure(&error)),
    }
}

/// Answer a call of a function that sends nothing: takes what
/// [`apicity_start`] does. Answers `{ok, value}`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_local(ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).and_then(|arguments| answer_locally(&arguments));
    give_json(answer.unwrap_or_else(|error| error))
}

fn help(arguments: &Value) -> Result<Value, Value> {
    let provider = provider_of(arguments)?;
    let name = arguments
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let args = arguments
        .get("args")
        .and_then(Value::as_array)
        .map(Vec::as_slice);
    match helpers::call(provider, name, args.unwrap_or_default()) {
        Ok(Some(value)) => Ok(json!({ "ok": true, "value": value })),
        Ok(None) => Ok(json!({ "ok": true })),
        Err(error) => Err(failure(&error)),
    }
}

/// Call a small function a package exports beside its client: `{provider,
/// name, args}`. Answers `{ok, value}`, without a value for `undefined`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_helper(ptr: *const u8, len: usize) -> *mut u8 {
    let answer = json_at(ptr, len).and_then(|arguments| help(&arguments));
    give_json(answer.unwrap_or_else(|error| error))
}

fn start(arguments: &Value) -> Value {
    let (provider, endpoint) = match endpoint_of(arguments) {
        Ok(found) => found,
        Err(error) => return error,
    };
    let input = input_from_json(arguments.get("input").unwrap_or(&Value::Null));
    let context = context_from_json(provider, arguments.get("context").unwrap_or(&Value::Null));
    match Call::start(provider, endpoint, input, context) {
        Ok((call, request)) => {
            let request = sent_json(&call, &request);
            let id = with_state(|state| state.add_call(call));
            json!({ "ok": true, "call": id, "request": request })
        }
        Err(error) => failure(&error),
    }
}

/// Start a call: `{provider, endpoint, input: {positional, body}, context:
/// {options, nowMs, entropy}}`. Answers `{ok, call, request}`; the request
/// says how long to wait for its answer (`timer`).
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_start(ptr: *const u8, len: usize) -> *mut u8 {
    give_json(match json_at(ptr, len) {
        Ok(arguments) => start(&arguments),
        Err(error) => error,
    })
}

fn head_of(head: &Value, body: Vec<u8>) -> HttpResponse {
    let status = head.get("status").and_then(Value::as_u64).unwrap_or(0) as u16;
    let status_text = head.get("statusText").and_then(Value::as_str);
    HttpResponse::new(status, headers_from_json(head.get("headers")), body)
        .with_status_text(status_text.unwrap_or_default())
}

fn open_stream(call: u32, head: &Value) -> Value {
    with_state(|state| {
        let Some(live) = state.call_mut(call) else {
            return usage(format!("no call {call} is in flight"));
        };
        live.decoder = live.call.stream(&head_of(head, Vec::new()));
        json!({ "ok": true, "stream": live.decoder.is_some() })
    })
}

/// Tell a call the first of its answer: `{status, statusText, headers}`.
/// Answers `{ok, stream}`; when `stream` is true, feed the body with
/// [`apicity_feed`] instead of calling [`apicity_advance`].
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_head(call: u32, ptr: *const u8, len: usize) -> *mut u8 {
    give_json(match json_at(ptr, len) {
        Ok(head) => open_stream(call, &head),
        Err(error) => error,
    })
}

fn read_events(rule: Value) -> Value {
    match serde_json::from_value(rule) {
        Ok(rule) => {
            let reader = with_state(|state| state.add_reader(StreamDecoder::new(rule)));
            json!({ "ok": true, "reader": reader })
        }
        Err(error) => usage(format!("no rule to read a stream by: {error}")),
    }
}

/// Read a stream that belongs to no call as the rule says, a `StreamSpec`.
/// Answers `{ok, reader}`: a number for [`apicity_feed`], [`apicity_finish`]
/// and [`apicity_drop`].
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_events(ptr: *const u8, len: usize) -> *mut u8 {
    give_json(match json_at(ptr, len) {
        Ok(rule) => read_events(rule),
        Err(error) => error,
    })
}

/// What a stream has come to: the items just read, and the error that ended
/// it, if one did. The items before an error count.
fn streamed(items: Vec<Value>, done: bool, decoder: &mut StreamDecoder) -> Value {
    let mut out = json!({ "ok": true, "items": items, "done": done });
    if let Some(error) = decoder.take_failure() {
        out["error"] = error_json(&error);
    }
    out
}

fn feed(call: u32, chunk: &[u8]) -> Value {
    with_state(|state| {
        let Some(decoder) = state.decoder_mut(call) else {
            return usage(format!("call {call} is not streaming"));
        };
        let items = decoder.feed(chunk);
        streamed(items, decoder.is_done(), decoder)
    })
}

/// Feed raw bytes of a streamed body. Answers `{ok, items, done}`, with
/// `error` when an event ended the stream with one.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_feed(call: u32, ptr: *const u8, len: usize) -> *mut u8 {
    give_json(feed(call, bytes_at(ptr, len)))
}

fn finish(call: u32) -> Value {
    let Some(mut decoder) = with_state(|state| state.take_decoder(call)) else {
        return usage(format!("call {call} is not streaming"));
    };
    let items = decoder.finish();
    streamed(items, true, &mut decoder)
}

/// The streamed body ended. Answers as [`apicity_feed`] does and forgets the
/// call.
#[no_mangle]
pub extern "C" fn apicity_finish(call: u32) -> *mut u8 {
    give_json(finish(call))
}

/// Where a call stands: it goes on with another request, or it is over and
/// forgotten.
fn stepped(id: u32, live: Live, step: CallResult<Step>) -> Value {
    match step {
        Ok(Step::Done(output)) => {
            json!({ "ok": true, "done": true, "output": output_json(&output, BytesAs::Omitted) })
        }
        Ok(Step::Send(request)) => {
            let request = sent_json(&live.call, &request);
            with_state(|state| state.put_call(id, live));
            json!({ "ok": true, "done": false, "request": request })
        }
        Err(error) => failure(&error),
    }
}

fn advance(call: u32, head: &Value, body: &[u8]) -> Value {
    let Some(mut live) = with_state(|state| state.take_call(call)) else {
        return usage(format!("no call {call} is in flight"));
    };
    let step = live.call.advance(head_of(head, body.to_vec()));
    stepped(call, live, step)
}

/// Hand a call its whole answer: `{status, statusText, headers}` and the
/// body bytes.
/// Answers `{ok, done: true, output}` (bytes results name no bytes: the host
/// still holds the body), `{ok, done: false, request}` when the call needs
/// another request, or `{ok: false, error}`.
///
/// # Safety
/// As [`bytes_at`], for both blocks.
#[no_mangle]
pub unsafe extern "C" fn apicity_advance(
    call: u32,
    head_ptr: *const u8,
    head_len: usize,
    body_ptr: *const u8,
    body_len: usize,
) -> *mut u8 {
    give_json(match json_at(head_ptr, head_len) {
        Ok(head) => advance(call, &head, bytes_at(body_ptr, body_len)),
        Err(error) => error,
    })
}

fn unanswered(call: u32, said: &Value) -> Value {
    let Some(mut live) = with_state(|state| state.take_call(call)) else {
        return usage(format!("no call {call} is in flight"));
    };
    let hid = silence::quotes_key(&live.call, said);
    let step = silence::step(&mut live, said);
    let mut answer = stepped(call, live, step);
    answer["hid"] = json!(hid);
    answer
}

/// Tell a call that its request got no answer, or no whole one: `{silence:
/// "lost" | "late" | "stopped" | "cut", name, message, head?}`, where `name`
/// and `message` are what `fetch` raised and `head` is that of an answer
/// whose body did not arrive. When that is an error of the package's own
/// class, `own` describes it. Answers as [`apicity_advance`] does, with `hid`
/// true when the caller's key had to be taken out of `message`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_unanswered(call: u32, ptr: *const u8, len: usize) -> *mut u8 {
    give_json(match json_at(ptr, len) {
        Ok(said) => unanswered(call, &said),
        Err(error) => error,
    })
}

/// Forget a call that will not be finished (the request failed, or the
/// caller gave up).
#[no_mangle]
pub extern "C" fn apicity_drop(call: u32) {
    with_state(|state| state.forget(call));
}

/// The version of this build, as JSON text.
#[no_mangle]
pub extern "C" fn apicity_version() -> *mut u8 {
    give_json(json!(env!("CARGO_PKG_VERSION")))
}

#[cfg(test)]
mod tests;

#[cfg(not(target_arch = "wasm32"))]
pub use session::{
    apicity_feed_control, apicity_feed_open, apicity_session, apicity_session_drop,
    apicity_session_frame, apicity_session_locate, apicity_session_open,
};

#[cfg(not(all(feature = "replay", not(target_arch = "wasm32"))))]
use load as load_module;
#[cfg(all(feature = "replay", not(target_arch = "wasm32")))]
use state::load_module;
