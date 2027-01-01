//! Replays `rust/spec/cost/vectors/frontier.jsonl.gz`, written by
//! `vectors/frontier.mjs` from the TypeScript frontier registry: the lookup,
//! the three tables, the price of an endpoint, and how prices and scores
//! print. Every vector is replayed and compared exactly.

mod common;

use std::sync::OnceLock;

use apicity_cost::frontier::{
    clean_frontier_rate, format_frontier_rate, frontier_price, frontier_snapshot,
    frontier_snapshots, frontier_types, FrontierPricedEndpoint, FrontierType, FRONTIER_TYPE_CODES,
};
use apicity_cost::js_value::JsValue;
use common::{
    by_name, check, decode_js, encode_js, json_out, read_vectors, result_out, text, Outcome, Tally,
};
use serde_json::Value;

/// The functions each test replays. Together they are every `fn` the vector
/// file holds; `no_vector_is_left_out` checks that.
const ROW_FUNCTIONS: [&str; 1] = ["frontier"];
const TYPE_FUNCTIONS: [&str; 1] = ["frontierType"];
const TABLE_FUNCTIONS: [&str; 4] = [
    "FRONTIER_TYPE_CODES",
    "FRONTIER_TYPES",
    "FRONTIER.keys",
    "FRONTIER",
];
const PRICE_FUNCTIONS: [&str; 1] = ["frontierPrice"];
const PRICE_TEXT_FUNCTIONS: [&str; 3] = [
    "formatFrontierPrice",
    "cleanFrontierRate",
    "formatFrontierRate",
];
const SCORE_TEXT_FUNCTIONS: [&str; 1] = ["formatFrontierScore"];
/// The functions the package exports.
const EXPORTED: [&str; 4] = [
    "formatFrontierPrice",
    "formatFrontierScore",
    "frontier",
    "frontierType",
];

fn vectors() -> &'static [Value] {
    static VECTORS: OnceLock<Vec<Value>> = OnceLock::new();
    VECTORS.get_or_init(|| read_vectors("frontier"))
}

fn function_of(vector: &Value) -> &str {
    vector["fn"].as_str().expect("a vector names its function")
}

/// A string field that may be left out.
fn optional_text<'a>(input: &'a Value, key: &str) -> Option<&'a str> {
    input.get(key).and_then(Value::as_str)
}

/// A number of a vector's input: plain, or tagged when JSON cannot carry it.
fn number(value: &Value) -> f64 {
    decode_js(value)
        .as_number()
        .unwrap_or_else(|| panic!("not a number: {value}"))
}

/// A double as the vector files write it, tags included.
fn number_out(value: f64) -> Outcome {
    Outcome::Value(Some(encode_js(&JsValue::Number(value))))
}

fn text_out(value: String) -> Outcome {
    Outcome::Value(Some(Value::String(value)))
}

fn type_of_code(code: &str) -> FrontierType {
    serde_json::from_value(Value::String(code.to_string()))
        .unwrap_or_else(|error| panic!("{code} is not a type code: {error}"))
}

fn replay_snapshot_keys() -> Outcome {
    let keys: Vec<&str> = frontier_snapshots()
        .map(|(kind, _)| kind.as_str())
        .collect();
    json_out(&keys)
}

fn replay_snapshot(input: &Value) -> Outcome {
    json_out(frontier_snapshot(type_of_code(text(input, "type"))))
}

fn replay_frontier_price(input: &Value) -> Outcome {
    let endpoint = FrontierPricedEndpoint {
        provider: text(input, "provider"),
        dot_path: text(input, "dotPath"),
        model_id: optional_text(input, "modelId"),
        pricing_key: optional_text(input, "pricingKey"),
    };
    result_out(frontier_price(endpoint))
}

/// What the Rust port gives for one vector, or `None` for a function this
/// file does not know.
fn replay(vector: &Value) -> Option<Outcome> {
    let input: &Value = &vector["in"];
    let outcome = match function_of(vector) {
        "FRONTIER_TYPE_CODES" => json_out(&FRONTIER_TYPE_CODES),
        "FRONTIER_TYPES" => json_out(&frontier_types()),
        "FRONTIER.keys" => replay_snapshot_keys(),
        "FRONTIER" => replay_snapshot(input),
        "frontierPrice" => replay_frontier_price(input),
        "cleanFrontierRate" => number_out(clean_frontier_rate(number(&input["value"]))),
        "formatFrontierRate" => text_out(format_frontier_rate(number(&input["value"]))),
        exported if EXPORTED.contains(&exported) => by_name(exported, input),
        _ => return None,
    };
    Some(outcome)
}

/// Replay every vector of the named functions and report the count.
fn run_family(name: &str, functions: &[&str]) {
    let mut tally = Tally::new(name);
    for vector in vectors() {
        if !functions.contains(&function_of(vector)) {
            continue;
        }
        let outcome = replay(vector).expect("a replay for every listed function");
        tally.record(vector, check(vector, outcome));
    }
    tally.finish();
}

#[test]
fn frontier_rows_match() {
    run_family("frontier: frontier()", &ROW_FUNCTIONS);
}

#[test]
fn frontier_type_names_match() {
    run_family("frontier: frontierType()", &TYPE_FUNCTIONS);
}

#[test]
fn frontier_tables_match() {
    run_family("frontier: tables", &TABLE_FUNCTIONS);
}

#[test]
fn frontier_prices_match() {
    run_family("frontier: frontierPrice()", &PRICE_FUNCTIONS);
}

#[test]
fn frontier_price_text_matches() {
    run_family("frontier: price text", &PRICE_TEXT_FUNCTIONS);
}

#[test]
fn frontier_score_text_matches() {
    run_family("frontier: formatFrontierScore()", &SCORE_TEXT_FUNCTIONS);
}

/// Every vector belongs to one of the families above, so a function the
/// generator gains cannot go unreplayed.
#[test]
fn no_vector_is_left_out() {
    let families: [&[&str]; 6] = [
        &ROW_FUNCTIONS,
        &TYPE_FUNCTIONS,
        &TABLE_FUNCTIONS,
        &PRICE_FUNCTIONS,
        &PRICE_TEXT_FUNCTIONS,
        &SCORE_TEXT_FUNCTIONS,
    ];
    let known: Vec<&str> = families
        .iter()
        .flat_map(|family| family.iter().copied())
        .collect();
    let mut unplaced: Vec<&str> = vectors()
        .iter()
        .map(function_of)
        .filter(|name| !known.contains(name))
        .collect();
    unplaced.sort_unstable();
    unplaced.dedup();
    assert!(
        unplaced.is_empty(),
        "no test replays the functions {unplaced:?}"
    );
}
