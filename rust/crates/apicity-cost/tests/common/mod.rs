//! Replay the vectors `rust/migrate/export-cost-vectors.mjs` wrote from the
//! TypeScript package, which are under `rust/spec/cost/vectors`.

#![allow(dead_code)]

use std::path::PathBuf;

use apicity_cost::named;
use apicity_cost::CostError;
use serde::Serialize;
use serde_json::Value;

#[allow(unused_imports)]
pub use apicity_cost::named::tags::{decode as decode_js, encode as encode_js, number};
#[allow(unused_imports)]
pub use apicity_vectors::{check, json_mismatch, plain_json, Outcome, Tally};

/// `rust/spec/cost`.
pub fn spec_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../spec/cost")
}

/// Every vector of one area, in file order.
pub fn read_vectors(area: &str) -> Vec<Value> {
    apicity_vectors::read_vectors(&spec_dir().join("vectors"), area)
}

/// A text field of a vector's input.
pub fn text<'a>(input: &'a Value, key: &str) -> &'a str {
    input[key]
        .as_str()
        .unwrap_or_else(|| panic!("the input has no string {key}: {input}"))
}

/// A result written as JSON.
pub fn json_out<T: Serialize>(value: &T) -> Outcome {
    Outcome::Value(Some(
        serde_json::to_value(value).expect("the result is JSON"),
    ))
}

/// A result the TypeScript leaves `undefined` when there is none.
pub fn optional_out<T: Serialize>(value: Option<T>) -> Outcome {
    value.map_or(Outcome::Value(None), |value| json_out(&value))
}

/// A result, or the error the TypeScript throws.
pub fn result_out<T: Serialize>(result: Result<T, CostError>) -> Outcome {
    match result {
        Ok(value) => json_out(&value),
        Err(error) => Outcome::Error(error.to_string()),
    }
}

/// What the crate answers to a function's TypeScript name.
pub fn by_name(name: &str, input: &Value) -> Outcome {
    match named::call(name, input) {
        Ok(value) => Outcome::Value(value),
        Err(error) => Outcome::Error(error.to_string()),
    }
}

/// Replay every vector of one area through `run`, which names the Rust
/// function that stands for the vector's `fn`.
pub fn replay(area: &str, run: impl Fn(&str, &Value) -> Outcome) {
    apicity_vectors::replay(&spec_dir().join("vectors"), area, run);
}
