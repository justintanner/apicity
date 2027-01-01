//! `@apicity/har` behind a plain C ABI, for WebAssembly: the functions of
//! `apicity-har` by the names the TypeScript package gives them, and the
//! bodies of an exchange, which are read as they arrive.
//!
//! How a function takes its arguments and gives its answer is described in
//! `apicity-abi`.

mod bodies;

use apicity_abi::{bytes_at, give_json};
use apicity_har::js::json::parse;
use apicity_har::named::{self, Answer, Thrown};
use apicity_har::persist::{media_placeholder, OCTET_STREAM};
use serde_json::{json, Value};

/// The arguments: read as JavaScript writes them, half of a surrogate pair
/// included.
fn arguments(input: &[u8]) -> Result<Value, Thrown> {
    parse(&String::from_utf8_lossy(input))
        .map_err(|error| Thrown::type_error(format!("argument is not JSON: {error}")))
}

fn answer(name: &str, input: &[u8]) -> Answer {
    let input = arguments(input)?;
    bodies::call(name, &input).unwrap_or_else(|| named::call(name, &input))
}

fn told(answer: Answer) -> Value {
    match answer {
        Ok(Some(value)) => json!({ "value": value }),
        // JavaScript's `undefined`.
        Ok(None) => json!({}),
        Err(Thrown { name, message }) => json!({ "error": { "name": name, "message": message } }),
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

/// The next bytes of the body whose number `openBody` gave. Answers `{}`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_push(body: u32, ptr: *const u8, len: usize) -> *mut u8 {
    bodies::push(body, bytes_at(ptr, len));
    give_json(json!({}))
}

/// What stands for these bytes in a recording. Answers `{value}`.
///
/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_placeholder(ptr: *const u8, len: usize) -> *mut u8 {
    give_json(json!({ "value": media_placeholder(bytes_at(ptr, len), OCTET_STREAM) }))
}

#[cfg(test)]
mod tests;
