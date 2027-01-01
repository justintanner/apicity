//! What the TypeScript package exports, called by its TypeScript name with
//! JSON arguments: how a host without Rust types, the WebAssembly module,
//! reaches this crate. The golden vectors come in through the same door.
//!
//! An argument that is missing is JavaScript's `undefined`. One of the wrong
//! kind is a `TypeError`, in words of this crate's own.

mod estimate;
mod frontier;
mod quotes;
mod rows;
mod tables;
pub mod tags;

use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::{Map, Value};

use crate::error::CostError;
use crate::js::JsonObject;
use crate::types::CostHints;

/// What a function gives back; `None` is JavaScript's `undefined`.
pub type Answer = Result<Option<Value>, CostError>;

/// The functions of one area: the answer, or `None` for a name of another.
type Area = fn(&str, &Value) -> Option<Answer>;

const AREAS: [Area; 5] = [
    estimate::call,
    tables::call,
    quotes::call,
    frontier::call,
    rows::call,
];

/// Call the function of this name.
pub fn call(name: &str, input: &Value) -> Answer {
    AREAS
        .iter()
        .find_map(|area| area(name, input))
        .unwrap_or_else(|| Err(CostError::new(format!("there is no function {name}"))))
}

fn wrong(key: &str, wanted: &str) -> CostError {
    CostError::type_error(format!("{key} must be {wanted}"))
}

/// An argument that must be text.
fn text<'a>(input: &'a Value, key: &str) -> Result<&'a str, CostError> {
    input
        .get(key)
        .and_then(Value::as_str)
        .ok_or_else(|| wrong(key, "a string"))
}

/// An argument that must be an object.
fn object<'a>(input: &'a Value, key: &str) -> Result<&'a JsonObject, CostError> {
    input
        .get(key)
        .and_then(Value::as_object)
        .ok_or_else(|| wrong(key, "an object"))
}

/// The hints among the arguments, if any.
fn hints(input: &Value) -> Option<CostHints> {
    let hints = input.get("hints").and_then(Value::as_object)?;
    Some(CostHints(hints.clone()))
}

/// The three parts that name an endpoint.
fn endpoint(input: &Value) -> Result<(&str, &str, &str), CostError> {
    Ok((
        text(input, "provider")?,
        text(input, "method")?,
        text(input, "dotPath")?,
    ))
}

/// The arguments as the type a function takes.
fn typed<T: DeserializeOwned>(input: &Value) -> Result<T, CostError> {
    serde_json::from_value(input.clone()).map_err(|error| CostError::type_error(error.to_string()))
}

/// A result as JSON.
fn plain<T: Serialize>(value: &T) -> Answer {
    serde_json::to_value(value)
        .map(Some)
        .map_err(|error| CostError::new(error.to_string()))
}

/// A result that is `undefined` when there is none.
fn optional<T: Serialize>(value: Option<T>) -> Answer {
    value.map_or(Ok(None), |value| plain(&value))
}

/// An object of these fields.
fn fields<const N: usize>(fields: [(&str, Value); N]) -> Value {
    let named = fields.map(|(name, value)| (name.to_string(), value));
    Value::Object(Map::from_iter(named))
}
