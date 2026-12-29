//! Carry one call: send each request it asks for and give it the answers,
//! until it is done.

use std::ops::ControlFlow;
use std::time::Instant;

use apicity_core::{
    Call, Error, HttpResponse, Output, PreparedRequest, Result, Step, StreamDecoder,
};
use serde_json::Value;

use crate::exchange::{open, Arriving, Exchange, SendPlan};
use crate::unanswered::Unanswered;

/// Given the package's description of one request, return its signed fields.
pub type HeaderSigner = dyn Fn(&Value) -> Result<Value> + Send + Sync;

/// Takes an item of a stream and says whether to go on.
type OnItem<'a> = &'a mut dyn FnMut(&Value) -> ControlFlow<()>;

/// What a caller may watch while a call runs, and how much of the answers it
/// wants besides what the package reads.
#[derive(Default)]
pub struct Hooks<'a> {
    /// Told about every request as soon as the status and headers of its
    /// answer are in, or it has failed. The body is still empty.
    pub on_head: Option<&'a mut dyn FnMut(&Exchange)>,
    /// Told about every request and its answer once they are over, a failed
    /// one included.
    pub on_exchange: Option<&'a mut dyn FnMut(&Exchange)>,
    /// Given each item of a streamed answer as it arrives. When it breaks,
    /// the caller has left: the call is over and the connection is closed.
    /// Without it a stream is collected and returned whole.
    pub on_item: Option<OnItem<'a>>,
    /// Read every body to its end, for the record `on_exchange` makes: also
    /// one the package leaves unread, and a stream past its end marker.
    pub whole_bodies: bool,
    /// Do without the body of a good answer: the call ends at the head, and a
    /// result that would hold the body has it empty.
    pub head_is_enough: bool,
}

fn tell(hook: &mut Option<&mut dyn FnMut(&Exchange)>, exchange: &Exchange) {
    if let Some(hook) = hook {
        hook(exchange);
    }
}

/// Hand out what a decoder completed: to the caller's hook when there is
/// one, until it breaks, else into the list the call returns.
fn deliver(found: Vec<Value>, hooks: &mut Hooks, kept: &mut Vec<Value>) -> ControlFlow<()> {
    let Some(on_item) = hooks.on_item.as_mut() else {
        kept.extend(found);
        return ControlFlow::Continue(());
    };
    found.iter().try_for_each(on_item)
}

/// What a call has to go on.
enum Received {
    /// The answer with its whole body.
    Whole,
    /// The head only: nobody reads the body.
    Head,
    /// The head, and why the body did not arrive whole.
    Broken(Unanswered),
    /// A stream, which is read already, and what came of it.
    Stream(Box<Result<Output>>),
}

/// Why the body of this answer ends early, if it does.
fn why_cut(exchange: &Exchange) -> Option<Unanswered> {
    let failure = exchange.cut.as_ref()?;
    Some(Unanswered::new(failure, &exchange.request.url))
}

/// Read a streamed answer and hand out its items as they arrive. It is over
/// when the decoder says so, whether or not the server closes the connection,
/// or when the caller leaves. What came before a failure has been handed out
/// by then.
fn read_stream(
    call: &Call,
    mut decoder: StreamDecoder,
    exchange: &mut Exchange,
    arriving: &mut Arriving,
    hooks: &mut Hooks,
) -> Result<Output> {
    let mut kept = Vec::new();
    while !decoder.is_done() {
        let Some(bytes) = exchange.read_on(arriving) else {
            break;
        };
        if deliver(decoder.feed(bytes), hooks, &mut kept).is_break() {
            return Ok(Output::Events(kept));
        }
    }
    if let Some(why) = why_cut(exchange) {
        return Err(call.stream_broken_off(why.silence, why.raised()));
    }
    let has_left = deliver(decoder.finish(), hooks, &mut kept).is_break();
    match decoder.take_failure() {
        Some(error) if !has_left => Err(error),
        _ => Ok(Output::Events(kept)),
    }
}

/// Wait for as much of the answer as the call needs.
fn receive(
    call: &Call,
    head: &HttpResponse,
    exchange: &mut Exchange,
    arriving: &mut Arriving,
    hooks: &mut Hooks,
) -> Received {
    let is_enough = hooks.head_is_enough && head.is_success();
    if is_enough || !call.reads_body(head.status) {
        return Received::Head;
    }
    if let Some(decoder) = call.stream(head) {
        let outcome = read_stream(call, decoder, exchange, arriving, hooks);
        return Received::Stream(Box::new(outcome));
    }
    exchange.read_rest(arriving);
    why_cut(exchange).map_or(Received::Whole, Received::Broken)
}

/// Send one request of the call and give it what came back.
fn step(
    agent: &ureq::Agent,
    call: &mut Call,
    mut request: PreparedRequest,
    hooks: &mut Hooks,
    plan: &SendPlan,
    signer: Option<&HeaderSigner>,
) -> Result<Step> {
    let Some(unsigned) = request.unsigned.take() else {
        return exchange_step(agent, call, &request, hooks, plan);
    };
    let sign =
        signer.ok_or_else(|| Error::usage("a signer of the caller's own is not supported here"))?;
    // The core already serialized the body and chose the path and clock.
    // An error from the signer itself is outside the package's fetch handler.
    let signed = sign(&unsigned.asked)?;
    for &(name, field) in &unsigned.headers {
        let value = match signed.get(field) {
            Some(Value::String(text)) => crate::fetch::trimmed(text).to_string(),
            Some(value @ Value::Number(_)) if field == "timestamp" => {
                apicity_core::json::stringify(value)
            }
            _ => return Err(Error::usage(format!("the signer must supply {field}"))),
        };
        request.headers.push((name.to_string(), value));
    }
    call.check_signed_headers(&request.headers)?;
    request.headers.sort_by(|a, b| a.0.cmp(&b.0));
    exchange_step(agent, call, &request, hooks, plan).map_err(|mut error| {
        for (_, field) in unsigned.headers {
            if matches!(field, "address" | "timestamp") {
                continue;
            }
            if let Some(value) = signed[field].as_str() {
                error.hide_secret(value);
            }
        }
        error
    })
}

fn exchange_step(
    agent: &ureq::Agent,
    call: &mut Call,
    request: &PreparedRequest,
    hooks: &mut Hooks,
    plan: &SendPlan,
) -> Result<Step> {
    let (mut exchange, mut arriving) = open(agent, request, plan)?;
    tell(&mut hooks.on_head, &exchange);
    let head = match &exchange.answer {
        Ok(head) => head.clone(),
        Err(failure) => {
            tell(&mut hooks.on_exchange, &exchange);
            let why = Unanswered::new(failure, &request.url);
            return call.unanswered(why.silence, why.raised());
        }
    };
    let received = receive(call, &head, &mut exchange, &mut arriving, hooks);
    if hooks.whole_bodies {
        // The call has what it needs: its timer is off, and how the rest
        // ends no longer matters to it.
        arriving.stop_timer();
        exchange.read_rest(&mut arriving);
    }
    tell(&mut hooks.on_exchange, &exchange);
    match received {
        Received::Whole => call.advance(exchange.answer.unwrap_or(head)),
        Received::Head => call.advance(head),
        Received::Broken(why) => call.broken_off(head, why.silence, why.raised()),
        Received::Stream(outcome) => outcome.map(Step::Done),
    }
}

/// Run a call from its first request to its end.
pub(crate) fn carry(
    agent: &ureq::Agent,
    mut call: Call,
    mut request: PreparedRequest,
    hooks: &mut Hooks,
    signer: Option<&HeaderSigner>,
) -> Result<Output> {
    let started = Instant::now();
    loop {
        let plan = SendPlan::new(call.timer(), started.elapsed());
        match step(agent, &mut call, request, hooks, &plan, signer)? {
            Step::Send(next) => request = next,
            Step::Done(output) => return Ok(output),
        }
    }
}
