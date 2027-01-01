//! `@apicity/cost` behind a plain C ABI, for WebAssembly: the functions of
//! `apicity-cost`, and the tokens of the pay gate, by the names the
//! TypeScript package gives them.
//!
//! How a function takes its arguments and gives its answer is described in
//! `apicity-abi`.

use apicity_abi::{bytes_at, give_json};
use apicity_cost::named::{self, Answer};
use apicity_cost::{paygate, CostError};
use serde_json::{json, Value};

fn answer(name: &str, input: &[u8]) -> Answer {
    let input: Value = serde_json::from_slice(input)
        .map_err(|error| CostError::type_error(format!("argument is not JSON: {error}")))?;
    paygate::call(name, &input).unwrap_or_else(|| named::call(name, &input))
}

fn told(answer: Answer) -> Value {
    match answer {
        Ok(Some(value)) => json!({ "value": value }),
        // JavaScript's `undefined`.
        Ok(None) => json!({}),
        Err(error) => json!({ "error": { "name": error.name, "message": error.message } }),
    }
}

/// Call a function: its name, and its arguments as one JSON object. Answers
/// `{value}`, `{}` for `undefined`, or `{error: {name, message}}`.
///
/// # Safety
/// As [`bytes_at`], for both blocks.
#[cfg_attr(target_arch = "wasm32", no_mangle)]
pub unsafe extern "C" fn apicity_call(
    name_ptr: *const u8,
    name_len: usize,
    input_ptr: *const u8,
    input_len: usize,
) -> *mut u8 {
    let name = String::from_utf8_lossy(bytes_at(name_ptr, name_len));
    give_json(told(answer(&name, bytes_at(input_ptr, input_len))))
}

#[cfg(test)]
mod tests;
