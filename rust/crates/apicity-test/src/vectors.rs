//! Replay the golden vectors: every probe the TypeScript oracle answered.
//!
//! A vector holds the call, the requests the oracle sent for it and what the
//! oracle returned or raised for one canned answer. Each is replayed through
//! [`Call`]: the requests the core builds must be the oracle's, byte for
//! byte, and fed the same answers it must reach the same result.

use std::collections::HashMap;
use std::fs;
use std::path::Path;

use apicity_core::wire::response_from_json;
use apicity_core::{
    drivers, local, Call, Catalog, Context, EndpointSpec, Error, HttpResponse, Input, Output,
    PreparedRequest, ProviderSpec, Raised, Silence, Step,
};
use apicity_transport::Outgoing;
use indexmap::IndexMap;
use serde_json::{Map, Value};

use crate::compare::diff_request;
use crate::load::read_gzip;
use crate::markers::with_files;
use crate::outcome::diff_outcome;
use crate::Tally;
use crate::{gate, silence};

/// The tallies one pass over the vectors fills.
#[derive(Default)]
pub struct VectorTallies {
    pub requests: Tally,
    pub responses: Tally,
    /// Calls the oracle ended without sending a request.
    pub refusals: Tally,
    /// Requests that got no answer.
    pub silences: Tally,
    /// Paid calls before an armed, a misconfigured and an unarmed gate.
    pub gates: Tally,
}

impl VectorTallies {
    pub fn failed(&self) -> usize {
        let all = [
            &self.requests,
            &self.responses,
            &self.refusals,
            &self.silences,
            &self.gates,
        ];
        all.iter().map(|tally| tally.failed).sum()
    }
}

/// The endpoint a vector calls, with its provider.
#[derive(Clone, Copy)]
pub(crate) struct Found<'a> {
    pub(crate) provider: &'a ProviderSpec,
    pub(crate) endpoint: &'a EndpointSpec,
}

pub(crate) struct Suite<'a> {
    pub(crate) catalog: &'a Catalog,
    pub(crate) responders: HashMap<String, Value>,
    meta: Map<String, Value>,
    /// Per-provider header spellings (`surface/<provider>.json` `headers`).
    header_names: HashMap<String, HashMap<String, String>>,
    universal: Value,
    entropy: Vec<u8>,
    verbose: bool,
}

/// The byte stream the probes pinned every source of randomness to
/// (`rust/migrate/lib/capture.mjs`).
fn pinned_entropy(count: usize) -> Vec<u8> {
    let mut state: u32 = 0x2545_f491;
    (0..count)
        .map(|_| {
            state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (state >> 24) as u8
        })
        .collect()
}

pub(crate) fn positional_of(input: &Value) -> IndexMap<String, String> {
    let mut out = IndexMap::new();
    let Some(map) = input.get("positional").and_then(Value::as_object) else {
        return out;
    };
    for (key, value) in map {
        out.insert(key.clone(), apicity_core::json::js_string(value));
    }
    out
}

/// A canned answer; one that names no status is a plain success.
pub(crate) fn response_of(responder: &Value) -> HttpResponse {
    let mut response = response_from_json(responder);
    if responder.get("status").is_none() {
        response.status = 200;
    }
    response
}

pub(crate) fn input_of(endpoint: &EndpointSpec, vector: &Value) -> Input {
    let empty = Value::Null;
    let raw = vector.get("input").unwrap_or(&empty);
    let body = raw.get("body").map(with_files);
    Input::from_cli(endpoint, positional_of(raw), body)
}

/// The context a probe of `provider` ran under: its options, the pinned
/// clock and the pinned random stream.
pub(crate) fn context_of(suite: &Suite, provider: &ProviderSpec, vector: &Value) -> Context {
    let meta = suite.meta.get(&provider.provider);
    let object_at = |holder: Option<&Value>| {
        holder
            .and_then(|holder| holder.get("options"))
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default()
    };
    // The client's options, then the one this probe changed or left out.
    let mut options = object_at(meta);
    options.extend(object_at(Some(vector)));
    for name in vector
        .get("without")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        options.shift_remove(name.as_str().unwrap_or(""));
    }
    let credential = options
        .get(&provider.option_key)
        .and_then(Value::as_str)
        .map(str::to_string);
    Context {
        credential,
        base_url: ["baseURL", "baseUrl"]
            .iter()
            .find_map(|name| options.get(*name)?.as_str())
            .map(str::to_string),
        options,
        now_ms: meta
            .and_then(|meta| meta.get("nowMs"))
            .and_then(Value::as_i64),
        entropy: suite.entropy.clone(),
    }
}

pub(crate) fn requests_sent(vector: &Value) -> usize {
    match vector.get("requests").and_then(Value::as_array) {
        Some(requests) => requests.len(),
        None => vector
            .get("requestCount")
            .and_then(Value::as_u64)
            .unwrap_or(0) as usize,
    }
}

/// A call as a vector has it, and what it was answered.
struct Recorded<'a> {
    provider: &'a ProviderSpec,
    endpoint: &'a EndpointSpec,
    /// The requests the oracle sent, when they are written down.
    requests: Option<&'a Vec<Value>>,
    /// How many there were.
    count: usize,
    /// Whether the oracle's call ran to its end.
    is_whole: bool,
    answers: Vec<HttpResponse>,
}

/// What replaying one vector through the core produced.
struct Replay {
    /// Why a request differed from the oracle's, if one did.
    request_diff: Option<String>,
    /// The result, when the call ran to its end.
    result: Option<Result<Output, Error>>,
}

fn replay(recorded: &Recorded, input: Input, context: Context) -> Replay {
    let Recorded { count, answers, .. } = recorded;
    let count = *count;
    let mut out = Replay {
        request_diff: None,
        result: None,
    };
    let started = Call::start(recorded.provider, recorded.endpoint, input, context);
    let (mut call, first) = match started {
        Ok(started) => started,
        Err(error) => {
            out.request_diff = Some(format!("no request: {error}"));
            out.result = Some(Err(error));
            return out;
        }
    };
    let mut request: PreparedRequest = first;
    for index in 0..count.max(1) {
        if let Some(want) = recorded.requests.and_then(|requests| requests.get(index)) {
            if out.request_diff.is_none() {
                out.request_diff =
                    diff_request(want, &request).map(|diff| format!("request {index}: {diff}"));
            }
        }
        // One answer per request of the call, the last one for the rest.
        let Some(response) = answers.get(index).or(answers.last()) else {
            return out;
        };
        match call.advance(response.clone()) {
            Ok(Step::Send(next)) => request = next,
            Ok(Step::Done(output)) => {
                if index + 1 < count && out.request_diff.is_none() {
                    out.request_diff = Some(format!(
                        "stopped after {} requests, the oracle sent {count}",
                        index + 1
                    ));
                }
                out.result = Some(Ok(output));
                return out;
            }
            Err(error) => {
                out.result = Some(Err(error));
                return out;
            }
        }
    }
    if recorded.is_whole && out.request_diff.is_none() {
        out.request_diff = Some(format!("wants more than the oracle's {count} requests"));
    }
    out
}

/// What the call of `vector` was answered, request by request.
pub(crate) fn answers_of(suite: &Suite, vector: &Value) -> Vec<HttpResponse> {
    let responder = match vector.get("responder") {
        Some(Value::String(name)) => suite.responders.get(name),
        inline => inline.filter(|inline| inline.is_object()),
    };
    match responder.and_then(|responder| responder.get("script")) {
        Some(script) => script
            .as_array()
            .into_iter()
            .flatten()
            .map(response_of)
            .collect(),
        None => responder.map(response_of).into_iter().collect(),
    }
}

/// Why a vector is not replayed at all.
fn skip_reason(endpoint: &EndpointSpec) -> &'static str {
    if endpoint.transport == "websocket" {
        return "a WebSocket endpoint";
    }
    if endpoint.http.is_none() && drivers::lookup(endpoint).is_none() {
        return match endpoint.transport.as_str() {
            "http" => "the endpoint has no request binding",
            _ => "the endpoint's driver is not written",
        };
    }
    "the endpoint cannot be requested"
}

/// What `fetch` says about a request it does not send: the transport's part,
/// and the packages quote it in their own words.
fn fetch_refusal(suite: &Suite, provider: &str, request: &PreparedRequest) -> Option<String> {
    let mut spelled = request.clone();
    if let Some(names) = suite.header_names.get(provider) {
        for (name, _) in &mut spelled.headers {
            if let Some(original) = names.get(name.as_str()) {
                *name = original.clone();
            }
        }
    }
    let refused = Outgoing::new(&spelled).ok()?.refusal()?;
    Some(refused.fetch_message(&request.url))
}

/// The oracle's error without the caller's key in its message: what `fetch`
/// says of a request may quote it, and this runtime never repeats it there,
/// whatever the package does.
fn discreet(outcome: &Value, call: &Call) -> Value {
    let mut outcome = outcome.clone();
    if let Some(message) = outcome.pointer_mut("/error/message") {
        let said = message.as_str().unwrap_or("");
        *message = Value::from(call.without_key(said));
    }
    outcome
}

/// The error a call ends with when `fetch` refuses `request` and whatever
/// the call sends in its place, or the request it does send.
fn refused_error(
    suite: &Suite,
    provider: &str,
    mut call: Call,
    mut request: PreparedRequest,
) -> Result<Error, PreparedRequest> {
    while let Some(refusal) = fetch_refusal(suite, provider, &request) {
        let raised = Raised::type_error(&refusal);
        match call.unanswered(Silence::Lost, raised) {
            Err(error) => return Ok(error),
            Ok(Step::Send(next)) => request = next,
            Ok(Step::Done(_)) => return Err(request),
        }
    }
    Err(request)
}

/// Replay a call the oracle ended without sending anything: this one must
/// end the same way, refused by the core or by `fetch`.
fn run_refused(
    suite: &Suite,
    provider: &str,
    started: Result<(Call, PreparedRequest), Error>,
    outcome: &Value,
    label: &str,
    tally: &mut Tally,
) {
    let (outcome, error) = match started {
        Err(error) => (outcome.clone(), error),
        Ok((call, request)) => {
            let outcome = discreet(outcome, &call);
            match refused_error(suite, provider, call, request) {
                Ok(error) => (outcome, error),
                Err(request) => {
                    let why = outcome.pointer("/error/message").unwrap_or(&Value::Null);
                    tally.fail(format!(
                        "{label}: sends {} {}; the oracle ends with {why}",
                        request.method, request.url
                    ));
                    return;
                }
            }
        }
    };
    match diff_outcome(&outcome, &suite.universal, &Err(error)) {
        Some(diff) => tally.fail(format!("{label}: refused otherwise: {diff}")),
        None => tally.pass(),
    }
}

/// Replay a call of a function that sends nothing.
fn run_local(suite: &Suite, found: Found, vector: &Value, label: &str, tally: &mut Tally) {
    let input = input_of(found.endpoint, vector);
    let context = context_of(suite, found.provider, vector);
    let actual = local::answer(found.endpoint, &input, &context).map(Output::Json);
    let outcome = vector.get("outcome").unwrap_or(&Value::Null);
    match diff_outcome(outcome, &suite.universal, &actual) {
        Some(diff) => tally.fail(format!("{label}: {diff}")),
        None => tally.pass(),
    }
}

fn run_vector(suite: &Suite, vector: &Value, tallies: &mut VectorTallies) {
    let field = |name: &str| vector.get(name).and_then(Value::as_str).unwrap_or("");
    let label = format!(
        "{} {} {} [{}]",
        field("provider"),
        field("method"),
        field("dotPath"),
        field("name")
    );
    let found = suite
        .catalog
        .provider(field("provider"))
        .and_then(|provider| {
            suite
                .catalog
                .endpoint(field("provider"), field("method"), field("dotPath"))
                .map(|endpoint| (provider, endpoint))
        });
    let Some((provider, endpoint)) = found else {
        tallies
            .requests
            .fail(format!("{label}: endpoint is not in the spec"));
        return;
    };
    let found = Found { provider, endpoint };
    if vector.get("silence").is_some() {
        silence::run(suite, found, vector, &label, &mut tallies.silences);
        return;
    }
    if let Some(gated) = vector.get("gate") {
        let context = context_of(suite, provider, vector);
        gate::run(found, &context, gated, &label, &mut tallies.gates);
        return;
    }
    if local::is_local(endpoint) {
        run_local(suite, found, vector, &label, &mut tallies.responses);
        return;
    }
    let requests = vector.get("requests").and_then(Value::as_array);
    let count = requests_sent(vector);
    let driven = drivers::lookup(endpoint).is_some();
    let can_request = endpoint.http.is_some() || driven;
    let can_refuse = can_request || !endpoint.refuses.is_empty();
    let can_answer = can_request && (endpoint.response.is_some() || driven);
    let outcome = vector
        .get("outcome")
        .filter(|outcome| outcome.get("timeout").is_none() && outcome.get("ok").is_some());
    if count == 0 && can_refuse {
        let Some(outcome) = outcome else {
            tallies.refusals.skip("the oracle's call did not finish");
            return;
        };
        let input = input_of(endpoint, vector);
        let context = context_of(suite, provider, vector);
        let started = Call::start(provider, endpoint, input, context);
        run_refused(suite, &provider.provider, started, outcome, &label, &mut tallies.refusals);
        return;
    }
    if !can_request {
        let reason = skip_reason(endpoint);
        if requests.is_some() {
            tallies.requests.skip(reason);
        }
        tallies.responses.skip(reason);
        return;
    }
    let answers = match can_answer {
        true => answers_of(suite, vector),
        false => Vec::new(),
    };
    let recorded = Recorded {
        provider,
        endpoint,
        requests,
        count,
        is_whole: outcome.is_some(),
        answers,
    };
    let input = input_of(endpoint, vector);
    let result = replay(&recorded, input, context_of(suite, provider, vector));
    if requests.is_some() {
        match &result.request_diff {
            Some(diff) => tallies.requests.fail(format!("{label}: {diff}")),
            None => {
                if suite.verbose {
                    println!("ok request {label}");
                }
                tallies.requests.pass();
            }
        }
    }
    match (outcome, &result.result) {
        (Some(outcome), Some(actual)) if can_answer => {
            match diff_outcome(outcome, &suite.universal, actual) {
                Some(diff) => tallies.responses.fail(format!("{label}: {diff}")),
                None => {
                    if suite.verbose {
                        println!("ok response {label}");
                    }
                    tallies.responses.pass();
                }
            }
        }
        (None, _) => tallies.responses.skip("the oracle's call did not finish"),
        _ if !can_answer => tallies.responses.skip("the endpoint has no response rule"),
        _ => tallies.responses.skip("the call did not reach a result"),
    }
}

fn load_json<T: serde::de::DeserializeOwned>(path: &Path) -> Result<T, String> {
    let text = fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))?;
    serde_json::from_str(&text).map_err(|error| format!("{}: {error}", path.display()))
}

impl<'a> Suite<'a> {
    /// The answer that most probes got, as the oracle returns it.
    pub(crate) fn universal(&self) -> &Value {
        &self.universal
    }

    /// The responders and probe settings every vector under `dir` refers to.
    pub(crate) fn load(catalog: &'a Catalog, dir: &Path, verbose: bool) -> Result<Self, String> {
        let responders = load_json::<HashMap<String, Value>>(&dir.join("responders.json"))?;
        let meta = load_json::<Map<String, Value>>(&dir.join("meta.json"))?;
        let universal = responders
            .get("json")
            .and_then(|responder| responder.get("text"))
            .and_then(Value::as_str)
            .and_then(|text| serde_json::from_str(text).ok())
            .unwrap_or(Value::Null);
        let mut header_names = HashMap::new();
        if let Some(surface_dir) = dir.parent().map(|parent| parent.join("surface")) {
            if let Ok(entries) = fs::read_dir(surface_dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.extension().is_some_and(|ext| ext == "json") {
                        if let Ok(surface) = load_json::<Value>(&path) {
                            let names = surface
                                .get("headers")
                                .and_then(Value::as_object)
                                .map(|map| {
                                    map.iter()
                                        .filter_map(|(k, v)| {
                                            Some((k.clone(), v.as_str()?.to_string()))
                                        })
                                        .collect::<HashMap<_, _>>()
                                })
                                .unwrap_or_default();
                            if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                                header_names.insert(stem.to_string(), names);
                            }
                        }
                    }
                }
            }
        }
        Ok(Self {
            catalog,
            responders,
            meta,
            header_names,
            universal,
            entropy: pinned_entropy(4096),
            verbose,
        })
    }
}

/// The provider a vector file holds, from its name.
fn provider_of(path: &Path) -> String {
    path.file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("")
        .trim_end_matches(".jsonl.gz")
        .to_string()
}

/// Every vector of the chosen providers under `dir`, in file order. A file
/// or line that cannot be read comes back as its message.
pub(crate) fn read_vectors(dir: &Path, providers: &[String]) -> Vec<Result<Value, String>> {
    let Ok(entries) = fs::read_dir(dir) else {
        return vec![Err(format!("{}: cannot read the vectors", dir.display()))];
    };
    let mut paths: Vec<_> = entries
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.ends_with(".jsonl.gz"))
        })
        .filter(|path| providers.is_empty() || providers.contains(&provider_of(path)))
        .collect();
    paths.sort();
    let mut out = Vec::new();
    for path in paths {
        let Ok(text) = read_gzip(&path) else {
            out.push(Err(format!("{}: unreadable", path.display())));
            continue;
        };
        let provider = provider_of(&path);
        out.extend(
            text.lines()
                .filter(|line| !line.trim().is_empty())
                .map(|line| {
                    serde_json::from_str::<Value>(line)
                        .map_err(|error| format!("{provider}: bad vector line: {error}"))
                }),
        );
    }
    out
}

/// Run every vector under `dir`.
pub fn run(catalog: &Catalog, dir: &Path, providers: &[String], verbose: bool) -> VectorTallies {
    let mut tallies = VectorTallies::default();
    let suite = match Suite::load(catalog, dir, verbose) {
        Ok(suite) => suite,
        Err(message) => {
            tallies.requests.fail(message);
            return tallies;
        }
    };
    for vector in read_vectors(dir, providers) {
        match vector {
            Ok(vector) => run_vector(&suite, &vector, &mut tallies),
            Err(message) => tallies.requests.fail(message),
        }
    }
    tallies
}
