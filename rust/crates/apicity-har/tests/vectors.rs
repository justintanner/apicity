//! Replay the vectors `rust/migrate/export-har-vectors.mjs` wrote from the
//! TypeScript package, which are under `rust/spec/har/vectors`.

use std::path::PathBuf;

use apicity_har::body::{keep_body, BodyKind, BodyLimits, KeptBody};
use apicity_har::js::base64;
use apicity_har::named;
use apicity_har::persist::{input_string_placeholder, media_placeholder, OCTET_STREAM};
use apicity_vectors::{check, json_mismatch, plain_json, read_vectors, replay, Outcome, Tally};
use serde_json::{json, Value};

fn vectors() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../spec/har/vectors")
}

/// What the crate answers to a function's TypeScript name.
fn by_name(name: &str, input: &Value) -> Outcome {
    match named::call(name, &plain_json(input)) {
        Ok(value) => Outcome::Value(value),
        Err(thrown) => Outcome::Error(thrown.message),
    }
}

fn replay_all(areas: &[&str], run: impl Fn(&str, &Value) -> Outcome) {
    for area in areas {
        replay(&vectors(), area, &run);
    }
}

#[test]
fn the_small_rules_answer_what_the_package_answers() {
    let areas = [
        "rules-names",
        "rules-checkpoints",
        "rules-secrets",
        "rules-outcomes",
        "rules-polly",
    ];
    replay_all(&areas, by_name);
}

#[test]
fn recordings_are_scrubbed_as_the_package_scrubs_them() {
    replay_all(&["scrub-entries", "scrub-hars", "scrub-headers"], by_name);
}

/// The input of a call as the host walks it, which asks the crate about its
/// texts and its bytes.
fn summarized(input: &Value) -> Value {
    if let Value::String(text) = input {
        return input_string_placeholder(text).unwrap_or_else(|| input.clone());
    }
    match (input, input["type"].as_str(), input["data"].as_array()) {
        (Value::Object(_), Some("Buffer"), Some(data)) => {
            let bytes: Vec<u8> = data
                .iter()
                .map(|byte| byte.as_u64().unwrap() as u8)
                .collect();
            media_placeholder(&bytes, OCTET_STREAM)
        }
        (Value::Object(fields), ..) => fields
            .iter()
            .map(|(name, value)| (name.clone(), summarized(value)))
            .collect(),
        (Value::Array(items), ..) => items.iter().map(summarized).collect(),
        _ => input.clone(),
    }
}

#[test]
fn media_is_taken_out_as_the_package_does() {
    replay_all(&["media-requests", "media-text", "media-forms"], by_name);
    replay_all(&["media-inputs"], |_, input| {
        Outcome::Value(Some(summarized(&plain_json(&input["input"]))))
    });
}

/// The row itself: the crate says where it is.
fn found_row(input: &Value) -> Outcome {
    match by_name("findMatchingRow", input) {
        Outcome::Value(place) => {
            let place = place.and_then(|place| place.as_u64());
            let row = place.map(|place| input["rows"][place as usize].clone());
            Outcome::Value(Some(row.unwrap_or_default()))
        }
        other => other,
    }
}

#[test]
fn a_request_finds_the_row_the_package_finds() {
    replay_all(&["matching-rows"], |name, input| match name {
        "findMatchingRow" => found_row(input),
        _ => by_name(name, input),
    });
}

#[test]
fn an_entry_is_the_exchange_the_package_makes_of_it() {
    replay_all(&["matching-exchanges"], by_name);
}

fn header(message: &Value, name: &str) -> Option<String> {
    let headers = message["headers"].as_array()?;
    let pair = headers.iter().find(|pair| pair[0] == name)?;
    pair[1].as_str().map(str::to_string)
}

fn limit(options: &Value, name: &str, or: usize) -> usize {
    options[name].as_u64().map_or(or, |size| size as usize)
}

/// Read the body of a message as the host does: a request that was aborted
/// is not read at all.
fn kept(message: &Value, is_streamed: bool, limits: BodyLimits, is_response: bool) -> KeptBody {
    let is_aborted = message["isAborted"] == true;
    let chunks = message["body"]["chunks"].as_array().filter(|_| !is_aborted);
    let bytes: Vec<u8> = chunks
        .into_iter()
        .flatten()
        .flat_map(|chunk| base64::decode(chunk.as_str().expect("base64")))
        .collect();
    let kind = BodyKind {
        content_type: header(message, "content-type"),
        is_streamed,
        is_response: is_response && !message["body"].is_null(),
    };
    keep_body(
        kind,
        limits,
        &bytes,
        message["body"]["fails"] == true || is_aborted,
    )
}

fn recorded(input: &Value) -> Outcome {
    let (request, response) = (&input["request"], &input["response"]);
    let (timing, options) = (&input["timing"], &input["options"]);
    let max = limit(options, "maxBodyBytes", BodyLimits::REQUEST.max);
    let hold_up_to = limit(options, "maxSummarizeBytes", BodyLimits::REQUEST.hold_up_to);
    let tail = limit(options, "sseTailBytes", BodyLimits::RESPONSE.tail);
    let content_type = header(response, "content-type")
        .unwrap_or_default()
        .to_lowercase();
    let is_streamed = options["streamed"]
        .as_bool()
        .unwrap_or(content_type.contains("text/event-stream"));

    let mut sent = request.clone();
    let body = kept(
        request,
        false,
        BodyLimits {
            max,
            hold_up_to,
            tail: 0,
        },
        false,
    );
    sent["body"] = match request["body"].is_null() {
        true => Value::Null,
        false => serde_json::to_value(body).expect("JSON"),
    };
    let mut answered = response.clone();
    if !response.is_null() {
        let limits = BodyLimits {
            max,
            hold_up_to: 0,
            tail,
        };
        let body = kept(response, is_streamed, limits, true);
        answered["body"] = serde_json::to_value(body).expect("JSON");
    }
    let started = timing["startedAt"].as_str().expect("a time");
    let started = match started.contains('T') {
        true => started.to_string(),
        false => format!("{started}T00:00:00.000Z"),
    };
    let answer = by_name(
        "exchangeToEntry",
        &json!({
            "request": sent,
            "response": answered,
            "streamed": is_streamed,
            "role": options["role"],
            "startedAt": started,
            "durationMs": timing["durationMs"],
        }),
    );
    let Outcome::Value(Some(mut answer)) = answer else {
        return answer;
    };
    // What the host adds: the timings it was given.
    for (name, value) in timing["timings"].as_object().into_iter().flatten() {
        answer["entry"]["timings"][name] = value.clone();
    }
    Outcome::Value(Some(answer["entry"].take()))
}

/// A form is parsed by the host, and so are the limits a caller gives.
fn is_the_hosts(vector: &Value) -> bool {
    let content_type = header(&vector["in"]["request"], "content-type");
    vector.get("throws").is_some()
        || content_type.is_some_and(|name| name.starts_with("multipart/form-data"))
}

#[test]
fn bodies_are_kept_as_the_package_keeps_them() {
    let mut tally = Tally::new("bodies");
    let all = read_vectors(&vectors(), "bodies");
    let ours: Vec<&Value> = all.iter().filter(|vector| !is_the_hosts(vector)).collect();
    for vector in &ours {
        tally.record(vector, check(vector, recorded(&vector["in"])));
    }
    tally.finish();
    let left = all.len() - ours.len();
    eprintln!("vectors [bodies]: {left} are for the host, which the JavaScript test replays");
    assert!(ours.len() > left);
}

#[test]
fn every_vector_file_is_replayed() {
    let source = include_str!("vectors.rs");
    let files = std::fs::read_dir(vectors()).expect("the vectors");
    for file in files {
        let name = file
            .expect("a file")
            .file_name()
            .into_string()
            .expect("a name");
        let area = name.trim_end_matches(".jsonl.gz");
        assert!(
            source.contains(&format!("\"{area}\"")),
            "no test replays {area}"
        );
    }
}

#[test]
fn the_comparison_can_fail() {
    assert!(json_mismatch(&json!({"a": 1}), &json!({"a": 2}), "out").is_some());
}
