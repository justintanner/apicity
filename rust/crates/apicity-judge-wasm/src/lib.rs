//! EXPERIMENT (ac-1see66): what is left of `apicity-wasm` when a browser
//! only judges values. The same ABI for `load`, `check` and `document`; the
//! provider's spec is not read, and there are no calls, signatures, streams,
//! sessions or pay gate.

use std::cell::RefCell;

use apicity_abi::{bytes_at, give_json};
use apicity_check::{Failure, SchemaId, SchemaSource, Schemas};
use serde_json::{json, Value};

thread_local! {
    static LOADED: RefCell<Vec<&'static SchemaSource>> = const { RefCell::new(Vec::new()) };
}

fn refusal(kind: &str, message: &str) -> Value {
    json!({ "ok": false, "error": { "kind": kind, "message": message } })
}

fn failure(failure: Failure) -> Value {
    match failure {
        Failure::Thrown(message) => refusal("type", &message),
        Failure::Unsupported(message) => refusal("unsupported", &message),
    }
}

/// # Safety
/// As [`bytes_at`], for both blocks. The first is the provider's spec, which
/// judging does not need.
#[no_mangle]
pub unsafe extern "C" fn apicity_load(
    _spec_ptr: *const u8,
    _spec_len: usize,
    schemas_ptr: *const u8,
    schemas_len: usize,
) -> *mut u8 {
    let text = String::from_utf8_lossy(bytes_at(schemas_ptr, schemas_len)).into_owned();
    let source = Box::leak(Box::new(SchemaSource::new(Box::leak(
        text.into_boxed_str(),
    ))));
    let id = LOADED.with(|loaded| {
        let mut loaded = loaded.borrow_mut();
        loaded.push(source);
        loaded.len() - 1
    });
    give_json(json!({ "ok": true, "provider": id }))
}

fn placed(arguments: &Value) -> Result<(&'static Schemas, SchemaId), Value> {
    let number = |key| {
        let number = arguments.get(key).and_then(Value::as_u64);
        number.map_or(usize::MAX, |number| number as usize)
    };
    let source = LOADED.with(|loaded| loaded.borrow().get(number("provider")).copied());
    let missing = || refusal("usage", "no such provider or schema is loaded");
    let schemas = source.ok_or_else(missing)?.schemas().map_err(failure)?;
    Ok((schemas, schemas.at(number("schema")).ok_or_else(missing)?))
}

fn asked(
    ptr: *const u8,
    len: usize,
    answer: impl FnOnce(&Value) -> Result<Value, Value>,
) -> *mut u8 {
    // SAFETY: the exported functions promise what `bytes_at` asks for.
    let arguments = serde_json::from_slice::<Value>(unsafe { bytes_at(ptr, len) });
    give_json(match arguments {
        Ok(arguments) => answer(&arguments).unwrap_or_else(|error| error),
        Err(error) => refusal("usage", &error.to_string()),
    })
}

/// # Safety
/// As [`bytes_at`].
#[no_mangle]
pub unsafe extern "C" fn apicity_check(ptr: *const u8, len: usize) -> *mut u8 {
    asked(ptr, len, |arguments| {
        let (schemas, schema) = placed(arguments)?;
        let verdict = schemas.judge_told(schema, arguments.get("value"));
        Ok(match verdict.map_err(failure)? {
            Ok(data) => json!({ "ok": true, "data": data }),
            Err(issues) => json!({ "ok": true, "issues": issues }),
        })
    })
}

/// # Safety
/// As [`bytes_at`].
#[cfg(feature = "document")]
#[no_mangle]
pub unsafe extern "C" fn apicity_document(ptr: *const u8, len: usize) -> *mut u8 {
    asked(ptr, len, |arguments| {
        let (schemas, schema) = placed(arguments)?;
        let document = schemas.document(schema).map_err(failure)?;
        Ok(json!({ "ok": true, "document": document }))
    })
}
