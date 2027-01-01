//! Runs the pricing modules' own code.
//!
//! A per-unit pricing row is not only data: it carries small functions that
//! read a request (`units`, each selector's `pick`, `warn`, `extra`), and a
//! few pricing modules export functions the estimator calls. Those are
//! exported from the TypeScript as expression trees
//! (`rust/spec/cost/script/<module>.json`, written by
//! `rust/migrate/export-cost.mjs`, which documents the tree format) and run
//! here by a small evaluator, so a rate edit upstream needs no Rust change.
//!
//! This file is the whole interface the rest of the crate uses. Behind it,
//! `module` finds a module's items and the crate `apicity-script` runs them.

#[cfg(test)]
mod coverage;
mod module;

use apicity_script::{
    call_value, from_js, from_json_object, get_property, to_js, Res, Value, TO_FIXED_RANGE,
};

use crate::error::CostError;
use crate::js::JsonObject;
use crate::js_value::JsValue;

/// Which function of a per-unit row to call.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RowSlot {
    /// `row.units(payload, hints)`.
    Units,
    /// `row.select[index].pick(payload, hints)`.
    Pick(usize),
    /// `row.warn?.(payload, hints)`: `undefined` when the row has none.
    Warn,
    /// `row.extra?.(payload, hints)`: `undefined` when the row has none.
    Extra,
}

/// The row `PRICING[provider][key]`: a property of the table the provider's
/// pricing module exports under the provider's name.
fn row(provider: &str, key: &str) -> Res<Value> {
    module::module(&format!("pricing/{provider}"))?
        .property(provider, key)?
        .ok_or_else(|| format!("unsupported: {provider} has no pricing row {key}"))
}

/// A scoped per-unit row `constant[key][scope]` exported beside a provider's
/// table (e.g. `ALIBABA_SCOPED_MEDIA_ROWS["qwen-audio-4-live"]["Chinese mainland"]`).
fn scoped_row(provider: &str, constant: &str, key: &str, scope: &str) -> Res<Value> {
    let table = module::module(&format!("pricing/{provider}"))?.lookup(constant)?;
    let by_scope = get_property(&table, key)?;
    let found = get_property(&by_scope, scope)?;
    if found.is_nullish() {
        return Err(format!(
            "unsupported: {provider} {constant} has no pricing row {key} for scope {scope}"
        ));
    }
    Ok(found)
}

/// The row's function in one slot; `undefined` when the row has none.
fn slot_function(row: &Value, slot: RowSlot) -> Res<Value> {
    match slot {
        RowSlot::Units => get_property(row, "units"),
        RowSlot::Warn => get_property(row, "warn"),
        RowSlot::Extra => get_property(row, "extra"),
        RowSlot::Pick(index) => {
            let selectors = get_property(row, "select")?;
            get_property(&get_property(&selectors, &index.to_string())?, "pick")
        }
    }
}

fn run_row_value(
    row: &Value,
    slot: RowSlot,
    payload: &JsonObject,
    hints: Option<&JsonObject>,
) -> Res<JsValue> {
    let function = slot_function(row, slot)?;
    let optional = matches!(slot, RowSlot::Warn | RowSlot::Extra);
    if optional && function.is_nullish() {
        return Ok(JsValue::Undefined);
    }
    let args = [
        from_json_object(payload),
        hints.map_or(Value::Undefined, from_json_object),
    ];
    to_js(&call_value(&function, &args)?)
}

fn run_row(
    provider: &str,
    key: &str,
    slot: RowSlot,
    payload: &JsonObject,
    hints: Option<&JsonObject>,
) -> Res<JsValue> {
    run_row_value(&row(provider, key)?, slot, payload, hints)
}

fn run_scoped_row(
    provider: &str,
    constant: &str,
    key: &str,
    scope: &str,
    slot: RowSlot,
    payload: &JsonObject,
    hints: Option<&JsonObject>,
) -> Res<JsValue> {
    run_row_value(
        &scoped_row(provider, constant, key, scope)?,
        slot,
        payload,
        hints,
    )
}

/// A rule's failure as the error JavaScript throws. No rule throws on its
/// own, so each failure is a language error, and all but one kind of those
/// are `TypeError`s.
fn thrown(message: String) -> CostError {
    if message == TO_FIXED_RANGE {
        return CostError::range_error(message);
    }
    CostError::type_error(message)
}

/// Call one function of the per-unit row `PRICING[provider][key]`.
///
/// `hints` absent is `undefined`, as the TypeScript passes it. An error is
/// what the function threw, with JavaScript's message.
pub fn call_row(
    provider: &str,
    key: &str,
    slot: RowSlot,
    payload: &JsonObject,
    hints: Option<&JsonObject>,
) -> Result<JsValue, CostError> {
    run_row(provider, key, slot, payload, hints).map_err(thrown)
}

/// Call one function of a scoped per-unit row `constant[key][scope]`.
pub fn call_scoped_row(
    provider: &str,
    constant: &str,
    key: &str,
    scope: &str,
    slot: RowSlot,
    payload: &JsonObject,
    hints: Option<&JsonObject>,
) -> Result<JsValue, CostError> {
    run_scoped_row(provider, constant, key, scope, slot, payload, hints).map_err(thrown)
}

fn run_function(module: &str, name: &str, args: &[JsValue]) -> Res<JsValue> {
    let function = module::module(module)?.lookup(name)?;
    let args: Vec<Value> = args.iter().map(from_js).collect();
    to_js(&call_value(&function, &args)?)
}

/// Call a function a pricing module exports, e.g.
/// `call_function("pricing/fireworks", "fireworksEntry", &[..])`.
pub fn call_function(module: &str, name: &str, args: &[JsValue]) -> Result<JsValue, CostError> {
    run_function(module, name, args).map_err(thrown)
}
