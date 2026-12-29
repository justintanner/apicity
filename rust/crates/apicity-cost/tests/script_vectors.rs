//! Replays the vectors of `vectors/script.mjs`: every function of every
//! per-unit pricing row, and every function a pricing module exports, run by
//! the script evaluator and compared with what JavaScript returned or threw.

mod common;

use apicity_cost::js_value::JsValue;
use apicity_cost::script::call_function;
use common::{by_name, check, decode_js, encode_js, read_vectors, text, Outcome, Tally};
use serde_json::{json, Value};

/// One function's outcome as `vectors/script.mjs` writes it inside a row.
fn attempt(result: Outcome) -> Value {
    match result {
        Outcome::Value(value) => value.unwrap_or_default(),
        Outcome::Error(message) => json!({ "$throws": message }),
    }
}

/// Every function of the row a vector names.
fn row_outcome(input: &Value, picks: usize) -> Outcome {
    let call = |slot: Value| {
        let mut asked = input.clone();
        asked["slot"] = slot;
        attempt(by_name("row", &asked))
    };
    let picked: Vec<Value> = (0..picks).map(|index| call(json!(index))).collect();
    Outcome::Value(Some(json!({
        "units": call(json!("units")),
        "picks": picked,
        "warn": call(json!("warn")),
        "extra": call(json!("extra")),
    })))
}

fn replay_rows(area: &str) {
    let mut tally = Tally::new(area);
    for vector in &read_vectors(area) {
        let picks = vector["out"]["picks"].as_array().map_or(0, Vec::len);
        tally.record(vector, check(vector, row_outcome(&vector["in"], picks)));
    }
    tally.finish();
}

#[test]
fn every_row_function_gives_what_javascript_gives() {
    replay_rows("script-rows");
}

#[test]
fn the_rules_that_read_texts_give_what_javascript_gives() {
    replay_rows("script-texts");
}

#[test]
fn every_exported_function_gives_what_javascript_gives() {
    let mut tally = Tally::new("script-functions");
    for vector in &read_vectors("script-functions") {
        let input = &vector["in"];
        let args: Vec<JsValue> = input["args"]
            .as_array()
            .expect("args")
            .iter()
            .map(decode_js)
            .collect();
        let outcome = match call_function(text(input, "module"), text(input, "name"), &args) {
            Ok(value) => Outcome::Value(Some(encode_js(&value))),
            Err(error) => Outcome::Error(error.to_string()),
        };
        tally.record(vector, check(vector, outcome));
    }
    tally.finish();
}
