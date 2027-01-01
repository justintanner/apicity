//! Replay the calls whose requests got no answer: the connection failed, the
//! timer ran out, the caller gave up, or the answer broke off half way.
//!
//! One vector holds all the ways one request of a call can go unanswered,
//! with what the oracle's call ended with each time and the timer that ran.

use apicity_core::wire::error_from_json;
use apicity_core::{Call, Error, HttpResponse, Output, Raised, Silence, Step, Timer};
use serde_json::{json, Map, Value};

use crate::outcome::diff_outcome;
use crate::vectors::{answers_of, context_of, input_of, Found, Suite};
use crate::Tally;

/// What the oracle's `fetch` raised (`rust/migrate/lib/silence.mjs`).
const LOST: &str = "zz fetch failed";
const BROKEN: &str = "zz terminated";

type Outcome = Result<Output, Error>;

/// The call as it stands when its request `step` is out.
fn call_at<'a>(
    suite: &Suite,
    found: Found<'a>,
    vector: &Value,
    answers: &[HttpResponse],
    step: usize,
) -> Result<Call<'a>, String> {
    let input = input_of(found.endpoint, vector);
    let context = context_of(suite, found.provider, vector);
    let (mut call, _) = Call::start(found.provider, found.endpoint, input, context)
        .map_err(|error| format!("no request: {error}"))?;
    for index in 0..step {
        let answer = answers.get(index).or(answers.last()).ok_or("no answer")?;
        let next = call
            .advance(answer.clone())
            .map_err(|error| error.to_string())?;
        if !matches!(next, Step::Send(_)) {
            return Err(format!("done after {} requests", index + 1));
        }
    }
    Ok(call)
}

/// What the call makes of `answer`, whose body breaks off half way, never
/// comes or is given up by the caller.
fn broken(call: &mut Call, answer: HttpResponse, silence: Silence) -> Result<Step, Error> {
    let raised = match silence {
        Silence::Cut | Silence::Lost => Raised::type_error(BROKEN),
        Silence::Late | Silence::Stopped => Raised::aborted(),
    };
    if call.stream(&answer).is_some() {
        return Err(call.stream_broken_off(silence, raised));
    }
    call.broken_off(answer, silence, raised)
}

/// The error answer the oracle broke off, or never gave a body.
fn failure() -> HttpResponse {
    let headers = [("content-type", "application/json")];
    HttpResponse {
        status: 503,
        status_text: "zz Not Now".to_string(),
        headers: headers
            .map(|(name, value)| (name.into(), value.into()))
            .into(),
        ..HttpResponse::default()
    }
}

/// `answer` without its headers, but the one every text in a `Response` has.
fn bare(answer: HttpResponse) -> HttpResponse {
    let headers = [("content-type", "text/plain;charset=UTF-8")];
    HttpResponse {
        headers: headers
            .map(|(name, value)| (name.into(), value.into()))
            .into(),
        ..answer
    }
}

/// What the call does when its request is silenced the way `kind` says.
fn silenced(call: &mut Call, kind: &str, answer: HttpResponse) -> Result<Step, Error> {
    let lost = Raised::type_error(LOST);
    match kind {
        "lost" => call.unanswered(Silence::Lost, lost),
        "late" => call.unanswered(Silence::Late, Raised::aborted()),
        "stopped" => call.unanswered(Silence::Stopped, Raised::aborted()),
        "withheld" => broken(call, answer, Silence::Late),
        "quit" => broken(call, answer, Silence::Stopped),
        "failedCut" => broken(call, failure(), Silence::Cut),
        "failedLate" => broken(call, failure(), Silence::Late),
        "failedQuit" => broken(call, failure(), Silence::Stopped),
        "bareCut" => broken(call, bare(answer), Silence::Cut),
        _ => broken(call, answer, Silence::Cut),
    }
}

/// What the call ends with after `first`: whatever it still sends gets the
/// usual answer.
fn ending(mut call: Call, first: Result<Step, Error>, answer: &HttpResponse) -> Outcome {
    match first? {
        Step::Done(output) => Ok(output),
        Step::Send(_) => match call.advance(answer.clone())? {
            Step::Done(output) => Ok(output),
            Step::Send(_) => Err(Error::usage("it goes on and on")),
        },
    }
}

/// Why the timer that is running is not the oracle's.
fn diff_timer(silence: &Value, timer: Option<Timer>) -> Option<String> {
    let noted = silence.pointer("/timers/0");
    let want = noted.map(|noted| {
        let is_first = noted["id"] == json!(0);
        json!({
            "ms": noted["delay"].as_f64(),
            "whole": silence["timesBody"],
            "shared": is_first && silence["step"] != json!(0),
            "yields": silence.pointer("/beside/stuck") == Some(&json!(true)),
        })
    });
    let step = silence["step"].as_u64().unwrap_or(0);
    let got = timer.map(|timer| {
        json!({
            "ms": timer.ms,
            "whole": timer.whole,
            "shared": timer.shared && step > 0,
            "yields": timer.yields,
        })
    });
    (want != got).then(|| format!("timer {got:?} != {want:?}"))
}

/// Whether the oracle's result is a stream that breaks off in the hands of
/// its caller, where this call read the body itself and raises the same.
fn is_broken_later(outcome: &Value, actual: &Outcome) -> bool {
    let streams = outcome["value"]
        .as_object()
        .into_iter()
        .flat_map(Map::values);
    let mut errors = streams.filter_map(|item| item.pointer("/$stream/error")?.as_str());
    let raised = actual.as_ref().err().map(|error| error.message.as_str());
    errors.any(|error| Some(error) == raised)
}

/// The ways a request goes unanswered, as the vectors name them.
const KINDS: [&str; 11] = [
    "lost",
    "own",
    "late",
    "withheld",
    "stopped",
    "quit",
    "cut",
    "failedCut",
    "failedLate",
    "failedQuit",
    "bareCut",
];

/// Replay every silence of `vector`.
pub(crate) fn run(suite: &Suite, found: Found, vector: &Value, label: &str, tally: &mut Tally) {
    let silence = &vector["silence"];
    let step = silence["step"].as_u64().unwrap_or(0) as usize;
    let answers = answers_of(suite, vector);
    let at_step = || call_at(suite, found, vector, &answers, step);
    match at_step().map(|call| diff_timer(silence, call.timer())) {
        Ok(None) => tally.pass(),
        Ok(Some(diff)) => tally.fail(format!("{label}: {diff}")),
        Err(message) => {
            tally.fail(format!("{label}: {message}"));
            return;
        }
    }
    let answer_to = |index: usize| answers.get(index).or(answers.last()).cloned();
    let answer = answer_to(step).unwrap_or_default();
    let next = answer_to(step + 1).unwrap_or_default();
    for kind in KINDS {
        let (Some(outcome), Ok(mut call)) = (silence.get(kind), at_step()) else {
            continue;
        };
        let first = match kind {
            "own" => call.raised(error_from_json(&silence["raised"])),
            _ => silenced(&mut call, kind, answer.clone()),
        };
        let actual = ending(call, first, &next);
        if is_broken_later(outcome, &actual) {
            tally.pass();
            continue;
        }
        match diff_outcome(outcome, suite.universal(), &actual) {
            Some(diff) => tally.fail(format!("{label} {kind}: {diff}")),
            None => tally.pass(),
        }
    }
}
