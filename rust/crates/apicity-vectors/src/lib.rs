//! Replay the differential vectors that the scripts in `rust/migrate` wrote
//! from the TypeScript packages.
//!
//! A vector is one line of JSON: `{"id", "fn", "in", "out"}` or, when the
//! TypeScript threw, `{"id", "fn", "in", "throws"}`. Each area has its own
//! gzipped file.
//!
//! Comparison is exact. Two numbers are equal when they are the same double,
//! the sign of a zero included; there is no tolerance. Object keys may come
//! in any order, because a Rust struct writes its fields in one fixed order
//! and JavaScript writes them in the order each code path set them; array
//! order must match.

use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;

use flate2::read::GzDecoder;
use serde_json::{json, Value};

/// How many failures of an area are shown.
const SHOWN: usize = 25;

/// Every vector of one area, in file order: `<dir>/<area>.jsonl.gz`.
pub fn read_vectors(dir: &Path, area: &str) -> Vec<Value> {
    let path = dir.join(format!("{area}.jsonl.gz"));
    let file = File::open(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    let mut text = String::new();
    GzDecoder::new(file)
        .read_to_string(&mut text)
        .unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    text.lines()
        .filter(|line| !line.is_empty())
        .map(|line| serde_json::from_str(line).unwrap_or_else(|error| panic!("{area}: {error}")))
        .collect()
}

/// The double a `{"$number": ..}` tag stands for: one JSON cannot carry.
pub fn tagged_number(value: &Value) -> Option<f64> {
    let object = value.as_object().filter(|object| object.len() == 1)?;
    match object.get("$number")?.as_str()? {
        "NaN" => Some(f64::NAN),
        "Infinity" => Some(f64::INFINITY),
        "-Infinity" => Some(f64::NEG_INFINITY),
        "-0" => Some(-0.0),
        _ => None,
    }
}

/// An input as plain JSON: a tagged -0 becomes the -0.0 that JSON can carry.
/// NaN and the infinities have no JSON form, so a payload cannot hold one.
pub fn plain_json(value: &Value) -> Value {
    if let Some(number) = tagged_number(value) {
        assert!(number == 0.0, "{value} has no JSON form");
        return json!(number);
    }
    match value {
        Value::Object(object) => {
            let fields = object
                .iter()
                .map(|(key, item)| (key.clone(), plain_json(item)));
            Value::Object(fields.collect())
        }
        Value::Array(items) => Value::Array(items.iter().map(plain_json).collect()),
        other => other.clone(),
    }
}

/// Whether `actual` is what Rust's JSON writes for the tagged double: null
/// for NaN and the infinities, and -0.0 for -0.
fn matches_tagged(expected: f64, actual: &Value) -> bool {
    if expected == 0.0 {
        return actual.as_f64().map(f64::to_bits) == Some(expected.to_bits());
    }
    actual.is_null()
}

/// Two tags are compared as they are; a typed result written through JSON
/// cannot say NaN or -0, and is held to what JSON writes for that double.
fn is_tagged_alike(expected: f64, actual: &Value) -> bool {
    match tagged_number(actual) {
        Some(other) => expected.to_bits() == other.to_bits(),
        None => matches_tagged(expected, actual),
    }
}

fn is_same_number(expected: &Value, actual: &Value) -> bool {
    match (expected.as_f64(), actual.as_f64()) {
        (Some(left), Some(right)) => left.to_bits() == right.to_bits(),
        _ => false,
    }
}

fn list_mismatch(expected: &[Value], actual: &[Value], path: &str) -> Option<String> {
    if expected.len() != actual.len() {
        let (wanted, got) = (expected.len(), actual.len());
        return Some(format!(
            "{path}: expected {wanted} items, got {got}: {actual:?}"
        ));
    }
    let mut pairs = expected.iter().zip(actual).enumerate();
    pairs.find_map(|(index, (left, right))| json_mismatch(left, right, &format!("{path}[{index}]")))
}

/// The first place two JSON values differ, or `None` when they are equal.
pub fn json_mismatch(expected: &Value, actual: &Value, path: &str) -> Option<String> {
    let differs = || Some(format!("{path}: expected {expected}, got {actual}"));
    if let Some(number) = tagged_number(expected) {
        return if is_tagged_alike(number, actual) {
            None
        } else {
            differs()
        };
    }
    match (expected, actual) {
        (Value::Number(_), Value::Number(_)) if is_same_number(expected, actual) => None,
        (Value::Array(left), Value::Array(right)) => list_mismatch(left, right, path),
        (Value::Object(left), Value::Object(right)) => {
            if let Some(key) = right.keys().find(|key| !left.contains_key(*key)) {
                return Some(format!("{path}.{key}: unexpected, got {}", right[key]));
            }
            left.iter().find_map(|(key, value)| match right.get(key) {
                Some(other) => json_mismatch(value, other, &format!("{path}.{key}")),
                None => Some(format!("{path}.{key}: missing, expected {value}")),
            })
        }
        _ if expected == actual => None,
        _ => differs(),
    }
}

/// What the Rust side produced for one vector.
pub enum Outcome {
    /// A result, as JSON. `None` stands for JavaScript's `undefined`.
    Value(Option<Value>),
    /// The Rust side returned an error with this message.
    Error(String),
}

/// Compare one vector's recorded outcome with the Rust outcome.
pub fn check(vector: &Value, outcome: Outcome) -> Result<(), String> {
    match (vector.get("out"), vector.get("throws"), outcome) {
        (Some(expected), _, Outcome::Value(actual)) => {
            let actual = actual.unwrap_or_else(|| json!({ "$undefined": true }));
            json_mismatch(expected, &actual, "out").map_or(Ok(()), Err)
        }
        (Some(expected), _, Outcome::Error(message)) => {
            Err(format!("expected {expected}, got the error: {message}"))
        }
        (None, Some(expected), Outcome::Error(message)) => {
            let is_same = expected.as_str() == Some(message.as_str());
            is_same
                .then_some(())
                .ok_or_else(|| format!("expected the error {expected}, got the error {message:?}"))
        }
        (None, Some(expected), Outcome::Value(actual)) => {
            let got = actual.map_or("undefined".to_string(), |value| value.to_string());
            Err(format!("expected the error {expected}, got {got}"))
        }
        (None, None, _) => Err("the vector has neither out nor throws".to_string()),
    }
}

/// Counts one area's vectors and keeps the first failures to show.
pub struct Tally {
    area: String,
    run: usize,
    passed: usize,
    failures: Vec<String>,
}

fn failure(vector: &Value, reason: &str) -> String {
    let id = vector.get("id").and_then(Value::as_str).unwrap_or("?");
    let input = vector.get("in").map(Value::to_string).unwrap_or_default();
    let input: String = input.chars().take(600).collect();
    format!("{id}\n    in: {input}\n    {reason}")
}

impl Tally {
    pub fn new(area: &str) -> Self {
        Self {
            area: area.to_string(),
            run: 0,
            passed: 0,
            failures: Vec::new(),
        }
    }

    pub fn record(&mut self, vector: &Value, result: Result<(), String>) {
        self.run += 1;
        match result {
            Ok(()) => self.passed += 1,
            Err(reason) if self.failures.len() < SHOWN => {
                self.failures.push(failure(vector, &reason));
            }
            Err(_) => {}
        }
    }

    /// Print the counts where `cargo test` shows them even on success, and
    /// fail the test if any vector failed.
    pub fn finish(self) {
        let Self {
            area,
            run,
            passed,
            failures,
        } = self;
        let failed = run - passed;
        let line = format!("vectors [{area}]: {run} run, {passed} passed, {failed} failed\n");
        std::io::stderr()
            .write_all(line.as_bytes())
            .expect("stderr");
        assert!(run > 0, "{area}: no vectors");
        assert!(
            failures.is_empty(),
            "{area}: {failed} of {run} vectors failed; the first {}:\n{}",
            failures.len(),
            failures.join("\n")
        );
    }
}

/// Replay every vector of one area through `run`, which is given the name of
/// the TypeScript function and its input.
pub fn replay(dir: &Path, area: &str, run: impl Fn(&str, &Value) -> Outcome) {
    let mut tally = Tally::new(area);
    for vector in &read_vectors(dir, area) {
        let name = vector["fn"].as_str().expect("a function name");
        tally.record(vector, check(vector, run(name, &vector["in"])));
    }
    tally.finish();
}
