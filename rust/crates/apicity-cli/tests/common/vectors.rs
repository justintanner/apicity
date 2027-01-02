//! Every endpoint both CLIs know, as a call: the inputs are the ones the
//! request vectors in `rust/spec/vectors` were recorded with.

use std::io::Read;
use std::path::PathBuf;
use std::sync::LazyLock;

use apicity_core::EndpointSpec;
use indexmap::{IndexMap, IndexSet};
use serde::Deserialize;
use serde_json::{json, Value};

use super::calls::endpoint_of;
use super::server::{Answer, Pace};
use super::sweep::Swept;
use super::{case, repo_root, Case};

/// Fake credentials for every provider, so every endpoint gets as far as
/// sending its request.
pub fn with_credentials(case: Case, provider: &str) -> Case {
    let spec = apicity_spec::provider(provider).expect("a provider of the spec");
    match provider {
        "s3" => case
            .env("S3_ACCESS_KEY_ID", "AKIAFAKE")
            .env("S3_SECRET_ACCESS_KEY", "fake/secret")
            .env("S3_ENDPOINT", "{server}"),
        "b2" => case
            .env("B2_ACCESS_KEY_ID", "AKIAFAKE")
            .env("B2_SECRET_ACCESS_KEY", "fake/secret")
            .env("B2_REGION", "us-west-004")
            .env("B2_ENDPOINT", "{server}"),
        "polymarket" => case
            .env(
                "POLYMARKET_CLOB_API_KEY",
                "00000000-0000-0000-0000-000000000001",
            )
            .env("POLYMARKET_CLOB_API_SECRET", "c2VjcmV0LXNlY3JldC1zZWNyZXQ=")
            .env("POLYMARKET_CLOB_API_PASSPHRASE", "passphrase")
            // The well-known first test account of every Ethereum tool.
            .env(
                "POLYMARKET_ADDRESS",
                "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
            )
            .env(
                "POLYMARKET_PRIVATE_KEY",
                "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
            )
            .env("POLYMARKET_SIGNATURE_TYPE", "0"),
        _ if spec.env_var.is_empty() => case,
        _ => case.env(&spec.env_var, "test-key"),
    }
}

/// Signed headers carry the time of the call; everything else is compared.
pub fn loose_headers(provider: &str) -> &'static [&'static str] {
    match provider {
        "s3" | "b2" => &["authorization"],
        "polymarket" => &["poly_signature", "poly_timestamp"],
        _ => &[],
    }
}

/// A file in a recorded input is written as bytes; the CLI takes files only
/// at declared arguments, so elsewhere its text stands in for it.
fn without_blobs(value: &Value) -> Value {
    match value {
        Value::Object(map) if map.contains_key("$blob") => Value::String("file text".to_string()),
        Value::Object(map) => Value::Object(
            map.iter()
                .map(|(key, item)| (key.clone(), without_blobs(item)))
                .collect(),
        ),
        Value::Array(items) => Value::Array(items.iter().map(without_blobs).collect()),
        other => other.clone(),
    }
}

fn vector_file(provider: &str) -> PathBuf {
    repo_root().join(format!("rust/spec/vectors/{provider}.jsonl.gz"))
}

/// Only the inputs are needed. Do not retain the requests and responses
/// from the compressed vector files in the test process.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Vector {
    provider: String,
    method: String,
    dot_path: String,
    name: String,
    #[serde(default)]
    input: Value,
}

fn vector_lines(provider: &str) -> &'static [Vector] {
    static INPUTS: LazyLock<IndexMap<&str, Vec<Vector>>> = LazyLock::new(|| {
        apicity_spec::provider_names()
            .map(|name| (name, read_vectors(name)))
            .collect()
    });
    &INPUTS[provider]
}

fn read_vectors(provider: &str) -> Vec<Vector> {
    let path = vector_file(provider);
    let file = std::fs::File::open(&path)
        .unwrap_or_else(|error| panic!("{} must be readable: {error}", path.display()));
    let mut text = String::new();
    flate2::read::GzDecoder::new(file)
        .read_to_string(&mut text)
        .expect("a vector file is gzipped text");
    text.lines()
        .map(|line| serde_json::from_str(line).expect("a vector is one JSON line"))
        .collect()
}

/// One vector for every endpoint of a provider: the one of this name, or the
/// `full` one of an endpoint that has none of that name, as when the path is
/// all it takes. Functions that are no endpoint have vectors too; the CLIs do
/// not know them, so they are left out.
fn one_for_each_endpoint(name: &str, provider: &str) -> Vec<&'static Vector> {
    let mut chosen: IndexMap<(&str, &str), &Vector> = IndexMap::new();
    for vector in vector_lines(provider) {
        if vector.name != name && vector.name != "full" {
            continue;
        }
        let (method, dot_path) = (vector.method.as_str(), vector.dot_path.as_str());
        if apicity_spec::endpoint(provider, method, dot_path).is_none() {
            continue;
        }
        let key = (method, dot_path);
        let is_wanted = vector.name == name;
        let is_stand_in = vector.name == "full" && !chosen.contains_key(&key);
        if is_wanted || is_stand_in {
            chosen.insert(key, vector);
        }
    }
    chosen.into_values().collect()
}

fn endpoint_called(vector: &Vector) -> &'static EndpointSpec {
    let (method, dot_path) = (&vector.method, &vector.dot_path);
    let found = apicity_spec::endpoint(&vector.provider, method, dot_path);
    found.expect("a vector of an endpoint").1
}

/// The case's server as a base URL. Some packages put a path right behind
/// what they are given, so there it has to end in a slash.
fn server_for(endpoint: &EndpointSpec) -> &'static str {
    let base = endpoint.http.as_ref().map(|http| &http.base);
    match base.and_then(|base| base.keeps_slash) {
        Some(true) => "{server}/",
        _ => "{server}",
    }
}

/// Whether requests of this endpoint can go to a host of its own, whatever
/// `--base-url` says. A wrong `false` cannot hide: the oracle refuses a
/// request that nothing shows.
fn may_have_own_host(endpoint: &EndpointSpec) -> bool {
    let is_s3 = matches!(endpoint.provider.as_str(), "s3" | "b2");
    match &endpoint.http {
        // The spec does not say what the base URL replaces.
        Some(http) => http.base.at.is_none(),
        // Written by hand. Those of S3 go where they are told to, but for
        // the one that lists directory buckets.
        None => !is_s3 || endpoint.dot_path == "buckets.listDirectory",
    }
}

/// The case with a recording of its call, which shows the method, the
/// address, the headers and the body of every request, also of one that
/// never reaches the case's server.
pub fn recorded(case: Case) -> Case {
    const CAPTURE: &str = "APICITY_HAR_CAPTURE";
    match case.env.iter().any(|(name, _)| name == CAPTURE) {
        true => case,
        false => case.env(CAPTURE, "all"),
    }
}

/// A call whose recording differs on purpose. Before an order is signed, the
/// package looks two things up at once; the Rust one looks up the second when
/// the first is there. So where the first fails, it records one request less.
pub const LOOKS_TWO_THINGS_UP: (&str, &str) = ("polymarket", "clob.placeOrder");

/// The command line that gives an endpoint a vector's input.
pub fn command_line(vector: &Vector) -> Case {
    let mut call = case(&[
        &vector.provider,
        &vector.dot_path,
        "--method",
        &vector.method,
        "--base-url",
        server_for(endpoint_called(vector)),
    ]);
    let input = &vector.input;
    for (name, value) in input["positional"].as_object().into_iter().flatten() {
        call = call.arg(&format!("--{name}={}", value.as_str().unwrap_or_default()));
    }
    match input.get("body") {
        Some(body) => call.arg("--data").arg(&without_blobs(body).to_string()),
        None => call,
    }
}

/// The same with a fake key in the environment.
pub fn command_with_key(vector: &Vector) -> Case {
    with_credentials(command_line(vector), &vector.provider)
}

/// The same call with no `--method` on its line.
pub fn without_method(mut call: Case) -> Case {
    if let Some(at) = call.args.iter().position(|arg| arg == "--method") {
        call.args.drain(at..at + 2);
    }
    call
}

/// The vector's call with its path arguments and no request at all.
pub fn without_request(vector: &Vector) -> Vector {
    let mut bare = vector.clone();
    if let Some(input) = bare.input.as_object_mut() {
        input.shift_remove("body");
    }
    bare
}

/// The vector's call with its path arguments and `null` for a request.
pub fn with_null_request(vector: &Vector) -> Vector {
    let mut empty = without_request(vector);
    empty.input["body"] = Value::Null;
    empty
}

/// An id with everything in it that ends a part of an address.
const SPLITTING_ID: &str = "a/b?c#d";

/// Ids that are, or hold, a step in a path. `encodeURIComponent` leaves the
/// dots alone, and a URL parser walks them.
const STEPPING_IDS: [&str; 4] = [".", "..", "a/./b", "a/../b"];

/// The ids of an endpoint: what its address takes from the call.
struct Ids {
    /// Arguments of their own on the command line.
    positional: Vec<String>,
    /// Those of them the endpoint can be called without.
    optional: Vec<String>,
    /// Fields of the request.
    fields: Vec<String>,
}

fn ids_of(endpoint: &EndpointSpec) -> Ids {
    let shape = endpoint.call_shape.as_ref();
    let positional = shape.iter().flat_map(|shape| &shape.positional);
    let declared = shape.iter().flat_map(|shape| &shape.fields);
    let appended = endpoint.http.iter().flat_map(|http| &http.append);
    let mut fields: Vec<String> = declared.map(|field| field.property.clone()).collect();
    fields.extend(appended.filter_map(|slot| slot.path.as_ref()?.first().cloned()));
    Ids {
        optional: positional
            .clone()
            .filter(|entry| entry.optional)
            .map(|entry| entry.param.clone())
            .collect(),
        positional: positional.map(|entry| entry.param.clone()).collect(),
        fields,
    }
}

/// The vector's call with `text` for each of these ids.
fn with_ids(vector: &Vector, positional: &[String], fields: &[String], text: &str) -> Vector {
    let mut call = vector.clone();
    for name in positional {
        call.input["positional"][name] = json!(text);
    }
    for name in fields {
        call.input["body"][name] = json!(text);
    }
    call
}

/// The vector's call with ids that could leave their place in its address:
/// all of them split it, with and without the optional ones, and each in
/// turn steps out of it. None for an endpoint without ids.
pub fn with_ids_that_escape(vector: &Vector) -> Vec<Vector> {
    let ids = ids_of(endpoint_called(vector));
    let all = ids.positional.len() + ids.fields.len();
    let mut calls = Vec::new();
    if all > 0 {
        calls.push(with_ids(vector, &ids.positional, &ids.fields, SPLITTING_ID));
    }
    if !ids.optional.is_empty() && all > ids.optional.len() {
        let mut bare = calls[0].clone();
        if let Some(given) = bare.input["positional"].as_object_mut() {
            given.retain(|name, _| !ids.optional.contains(name));
        }
        calls.push(bare);
    }
    for text in STEPPING_IDS {
        let one = std::slice::from_ref;
        calls.extend(
            ids.positional
                .iter()
                .map(|id| with_ids(vector, one(id), &[], text)),
        );
        calls.extend(
            ids.fields
                .iter()
                .map(|id| with_ids(vector, &[], one(id), text)),
        );
    }
    calls
}

/// The body of a provider's vectors of this name, with its endpoint.
pub fn bodies_named(name: &str, provider: &str) -> Vec<(&'static EndpointSpec, Value)> {
    vector_lines(provider)
        .iter()
        .filter(|vector| vector.name == name)
        .filter_map(|vector| {
            let body = without_blobs(vector.input.get("body")?);
            let (method, dot_path) = (&vector.method, &vector.dot_path);
            let (_, endpoint) = apicity_spec::endpoint(provider, method, dot_path)?;
            Some((endpoint, body))
        })
        .collect()
}

/// Every endpoint, called with its vector of this name; the `n`th call is
/// answered with the `n`th of `answers`, over and over.
pub fn calls_named(name: &str, answers: &[Answer]) -> Vec<Swept> {
    calls_from(name, answers, command_with_key)
}

/// The same, with the command line a vector becomes left to the caller.
pub fn calls_from(name: &str, answers: &[Answer], command: fn(&Vector) -> Case) -> Vec<Swept> {
    calls_from_each(name, answers, |vector| vec![command(vector)])
}

/// The same, with any number of command lines for a vector. A call that may
/// go to a host of the endpoint's own is recorded: nothing else shows it.
pub fn calls_from_each(
    name: &str,
    answers: &[Answer],
    commands: impl Fn(&Vector) -> Vec<Case>,
) -> Vec<Swept> {
    apicity_spec::provider_names()
        .flat_map(|provider| one_for_each_endpoint(name, provider))
        .flat_map(|vector| {
            let is_hidden = may_have_own_host(endpoint_called(vector));
            let cases = commands(vector).into_iter();
            cases.map(move |case| match is_hidden {
                true => (recorded(case), loose_headers(&vector.provider)),
                false => (case, loose_headers(&vector.provider)),
            })
        })
        .zip(answers.iter().cycle())
        .map(|((case, loose_headers), answer)| Swept {
            case,
            answer: answer.clone(),
            loose_headers,
        })
        .collect()
}

/// The first `most` calls of each provider.
pub fn first_of_each_provider(calls: Vec<Swept>, most: usize) -> Vec<Swept> {
    let mut taken: IndexMap<String, usize> = IndexMap::new();
    let is_wanted = |call: &Swept| {
        let count = taken.entry(call.case.args[0].clone()).or_default();
        *count += 1;
        *count <= most
    };
    calls.into_iter().filter(is_wanted).collect()
}

/// One call for every way a provider's failures are read: its endpoints share
/// a few.
pub fn one_of_each_reader(calls: Vec<Swept>) -> Vec<Swept> {
    let mut taken: IndexSet<String> = IndexSet::new();
    let is_new = |call: &Swept| {
        let response = endpoint_of(&call.case).and_then(|endpoint| endpoint.response);
        let rules = response.map(|response| (response.errors, response.fails));
        taken.insert(format!("{} {rules:?}", call.case.args[0]))
    };
    calls.into_iter().filter(is_new).collect()
}

/// Every field some package looks for in the JSON of a failure, by its path.
/// `everyLookup` in `rust/migrate/lib/lookups.mjs` finds them. Two in one
/// line only count together.
const EXPLAINING_FIELDS: [&str; 28] = [
    "code",
    "code message",
    "data.code",
    "description",
    "detail",
    "detail.0.msg",
    "detail.code detail.message",
    "detail.message",
    "detail.status",
    "error",
    "error detail",
    "error.code",
    "error.code error.message",
    "error.docs_url",
    "error.error_user_msg",
    "error.errors.0.message",
    "error.message",
    "error.status",
    "error.type",
    "error_code",
    "error_summary",
    "errors.0.message",
    "message",
    "msg",
    "status",
    "success",
    "title",
    "type",
];

/// `value` with `text` at the path `keys`; a number is a place in a list.
fn with_text_at(value: Value, keys: &[&str], text: &str) -> Value {
    let Some((key, rest)) = keys.split_first() else {
        return Value::String(text.to_string());
    };
    if key.parse::<usize>().is_ok() {
        return Value::Array(vec![with_text_at(Value::Null, rest, text)]);
    }
    let mut fields = value.as_object().cloned().unwrap_or_default();
    let inner = fields.shift_remove(*key).unwrap_or_default();
    fields.insert(key.to_string(), with_text_at(inner, rest, text));
    Value::Object(fields)
}

/// A failure that is explained in these fields and nowhere else.
fn explained_in(paths: &str) -> Answer {
    let body = paths.split(' ').fold(Value::Null, |body, path| {
        let keys: Vec<&str> = path.split('.').collect();
        with_text_at(body, &keys, &format!("words in {path}"))
    });
    Answer::status_json(400, &body.to_string())
}

/// Codes that are no HTTP status. A package can make its provider's code the
/// status of the error, whatever it is.
const ODD_CODES: [&str; 3] = ["-1", "1.5", "70000"];

/// A failure a provider reports in a good answer.
fn failed_with(code: &str) -> Answer {
    Answer::json(&format!(
        r#"{{"code":{code},"msg":"words in msg","data":null}}"#
    ))
}

pub fn explained_answers() -> Vec<Answer> {
    let explained = EXPLAINING_FIELDS.into_iter().map(explained_in);
    explained
        .chain(ODD_CODES.into_iter().map(failed_with))
        .collect()
}

pub fn ordinary_answer() -> Answer {
    Answer::json(r#"{"id":"x","ok":true,"n":[1,2.5]}"#)
}

const EVENTS: &str = "data: {\"a\":1}\n\ndata: {\"b\":2}\n\ndata: [DONE]\n\n";

pub fn stream_answer(events: &str) -> Answer {
    Answer::new(200, "text/event-stream", events.as_bytes())
}

/// Connections that break: before the answer, and within a result, a stream,
/// an explained error and a plain one.
pub fn broken_answers() -> Vec<Answer> {
    vec![
        ordinary_answer().pace(Pace::Dropped),
        ordinary_answer().pace(Pace::BrokenOff),
        stream_answer(EVENTS).pace(Pace::BrokenOff),
        Answer::status_json(500, r#"{"error":{"message":"it broke down"}}"#).pace(Pace::BrokenOff),
        Answer::new(429, "text/plain", b"slow down, please").pace(Pace::BrokenOff),
    ]
}

/// What a call for a stream may be answered with.
pub fn stream_answers() -> Vec<Answer> {
    vec![
        stream_answer(EVENTS),
        stream_answer(EVENTS).pace(Pace::BrokenOff),
        stream_answer("data: {\"a\":1}\n\ndata: {\"b\":"),
        stream_answer("data: {\"a\":1}\n\ndata: {\"b\":2}\n\n"),
        stream_answer("event: error\ndata: {\"error\":{\"message\":\"no\"}}\n\n"),
        stream_answer(": ping\r\n\r\ndata: {\"a\":1}\r\n\r\ndata:[DONE]\r\n\r\n"),
        stream_answer(""),
        ordinary_answer(),
        ordinary_answer().pace(Pace::BrokenOff),
        Answer::status_json(500, r#"{"error":{"message":"it broke down"}}"#),
        Answer::status_json(500, r#"{"error":{"message":"it broke down"}}"#).pace(Pace::BrokenOff),
    ]
}

/// The vector's call, asking for a stream.
pub fn with_stream(vector: &Vector) -> Vector {
    let mut streaming = vector.clone();
    if !streaming.input["body"].is_object() {
        streaming.input["body"] = json!({});
    }
    streaming.input["body"]["stream"] = json!(true);
    streaming
}

/// Whether the endpoint of a call can hand out its answer item by item.
pub fn can_stream(call: &Swept) -> bool {
    let response = endpoint_of(&call.case).and_then(|endpoint| endpoint.response);
    response.is_some_and(|response| response.stream.is_some())
}

/// Answers no caller hopes for. Their number shares no factor with the
/// usual size of a family of endpoints, so most providers meet each.
pub fn unwelcome_answers() -> Vec<Answer> {
    vec![
        Answer::status_json(
            400,
            r#"{"error":{"message":"bad size","code":"invalid","type":"t"}}"#,
        ),
        Answer::status_json(401, r#"{"error":"bad key","message":"who are you"}"#),
        Answer::status_json(
            402,
            r#"{"detail":{"status":"quota","message":"no credits left"}}"#,
        ),
        Answer::status_json(403, r#"{"code":403,"msg":"not allowed","data":null}"#),
        Answer::new(404, "text/html", b"<html><body>Not Found</body></html>"),
        Answer::status_json(
            422,
            r#"{"detail":[{"loc":["body","size"],"msg":"field required"}]}"#,
        ),
        Answer::status_json(429, r#"{"error":{"message":"slow down"}}"#).header("retry-after", "7"),
        Answer::new(500, "", b""),
        Answer::status_json(503, r#"["a","list"]"#),
        Answer::new(200, "application/json", b"{\"cut\": "),
        Answer::new(200, "text/plain", b"plain words"),
        Answer::new(200, "application/json", b""),
        Answer::status_json(200, r#"{"code":500,"msg":"inner failure","data":null}"#),
    ]
}
