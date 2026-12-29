//! In-process throughput of the core over the golden vectors: how long the
//! runtime takes to build a request, and to build one and read its answer.
//!
//! The cases are the request vectors that sent exactly one request and were
//! answered by the plain JSON responder, so `rust/bench/sdk.mjs` can time the
//! TypeScript packages and the generated JavaScript bindings on the same set.

use std::hint::black_box;
use std::path::Path;
use std::time::{Duration, Instant};

use apicity_core::{Call, Catalog, Context, EndpointSpec, HttpResponse, Input, ProviderSpec, Step};
use serde_json::{json, Value};

use crate::vectors::{context_of, input_of, read_vectors, requests_sent, response_of, Suite};

/// One call the benchmark repeats.
struct Case<'a> {
    provider: &'a ProviderSpec,
    endpoint: &'a EndpointSpec,
    input: Input,
    context: Context,
    response: HttpResponse,
}

/// How long `calls` calls took.
pub struct Timing {
    pub name: &'static str,
    pub calls: usize,
    pub elapsed: Duration,
}

impl Timing {
    fn nanos_per_call(&self) -> f64 {
        self.elapsed.as_nanos() as f64 / self.calls.max(1) as f64
    }

    fn calls_per_second(&self) -> f64 {
        self.calls as f64 / self.elapsed.as_secs_f64().max(f64::MIN_POSITIVE)
    }

    fn to_json(&self) -> Value {
        json!({
            "name": self.name,
            "calls": self.calls,
            "milliseconds": self.elapsed.as_secs_f64() * 1000.0,
            "nanosPerCall": self.nanos_per_call(),
            "callsPerSecond": self.calls_per_second(),
        })
    }
}

/// Whether the benchmark can run `vector`: one request, the JSON responder,
/// and an answer that is not a stream.
fn is_benchable(vector: &Value) -> bool {
    let streamed = vector.pointer("/outcome/value/$asyncIterable").is_some();
    if streamed {
        return false;
    }
    requests_sent(vector) == 1
        && vector.get("responder").and_then(Value::as_str) == Some("json")
        && vector.get("outcome").and_then(|outcome| outcome.get("ok")) == Some(&Value::Bool(true))
}

fn case_of<'a>(suite: &Suite<'a>, vector: &Value) -> Option<Case<'a>> {
    if !is_benchable(vector) {
        return None;
    }
    let field = |name: &str| vector.get(name).and_then(Value::as_str).unwrap_or("");
    let provider = suite.catalog.provider(field("provider"))?;
    let endpoint = suite
        .catalog
        .endpoint(field("provider"), field("method"), field("dotPath"))?;
    // The declarative endpoints only: `rust/bench/sdk.mjs` takes the same.
    if endpoint.transport != "http" || endpoint.http.is_none() || endpoint.response.is_none() {
        return None;
    }
    Some(Case {
        provider,
        endpoint,
        input: input_of(endpoint, vector),
        context: context_of(suite, provider, vector),
        response: response_of(suite.responders.get("json")?),
    })
}

/// Build the request of every case, `rounds` times.
fn time_build(cases: &[Case], rounds: usize) -> Timing {
    let started = Instant::now();
    let mut calls = 0;
    for _ in 0..rounds {
        for case in cases {
            let started = Call::start(
                case.provider,
                case.endpoint,
                case.input.clone(),
                case.context.clone(),
            );
            calls += usize::from(black_box(started).is_ok());
        }
    }
    Timing {
        name: "build a request",
        calls,
        elapsed: started.elapsed(),
    }
}

/// Build the request of one case and read its answer.
fn call_once(case: &Case) -> bool {
    let Ok((mut call, _request)) = Call::start(
        case.provider,
        case.endpoint,
        case.input.clone(),
        case.context.clone(),
    ) else {
        return false;
    };
    matches!(
        black_box(call.advance(case.response.clone())),
        Ok(Step::Done(_))
    )
}

/// Build a request and read its answer for every case, `rounds` times.
fn time_calls(cases: &[Case], rounds: usize) -> Timing {
    let started = Instant::now();
    let mut calls = 0;
    for _ in 0..rounds {
        calls += cases.iter().filter(|case| call_once(case)).count();
    }
    Timing {
        name: "build a request and read the answer",
        calls,
        elapsed: started.elapsed(),
    }
}

/// Time the core over the vectors under `dir` and print what it measured.
pub fn run(
    catalog: &Catalog,
    dir: &Path,
    providers: &[String],
    rounds: usize,
    as_json: bool,
) -> Result<(), String> {
    let suite = Suite::load(catalog, dir, false)?;
    let vectors: Vec<Value> = read_vectors(dir, providers)
        .into_iter()
        .collect::<Result<_, _>>()?;
    let cases: Vec<Case> = vectors
        .iter()
        .filter_map(|vector| case_of(&suite, vector))
        .collect();
    // One untimed round, so the first timed one does not pay for page faults.
    time_calls(&cases, 1);
    let timings = [time_build(&cases, rounds), time_calls(&cases, rounds)];
    if as_json {
        let report = json!({
            "runtime": "rust",
            "cases": cases.len(),
            "rounds": rounds,
            "timings": timings.iter().map(Timing::to_json).collect::<Vec<_>>(),
        });
        println!("{report}");
        return Ok(());
    }
    println!("{} cases, {rounds} rounds", cases.len());
    for timing in &timings {
        println!(
            "{}: {} calls in {:.1} ms, {:.0} ns a call, {:.0} calls a second",
            timing.name,
            timing.calls,
            timing.elapsed.as_secs_f64() * 1000.0,
            timing.nanos_per_call(),
            timing.calls_per_second(),
        );
    }
    Ok(())
}
