//! The functions the pricing modules export and the estimator calls
//! (`fireworksEntry`, `fireworksPricingProblem`, `falH3MaxSecondsFloor`,
//! `falDynamicBilledUnit`).
//!
//! They are the TypeScript's own code, run by [`crate::script`]: this module
//! hands the arguments over and reads the answer back into the crate's
//! types. An answer keeps what JSON cannot say (`undefined`, NaN, an
//! infinity), so it is read field by field and not through JSON.

use indexmap::IndexMap;
use serde::de::DeserializeOwned;

use crate::error::CostError;
use crate::js::JsonObject;
use crate::js_value::JsValue;
use crate::pricing::{is_object_prototype_key, pricing_entry, ModelPricing, TokenPricing};
use crate::script;
use crate::types::{CostBreakdown, CostEstimate, CostHints, Currency};

/// The caller's hints as an argument: `undefined` when there are none.
fn hints_argument(hints: Option<&CostHints>) -> JsValue {
    hints.map_or(JsValue::Undefined, |hints| JsValue::from_object(&hints.0))
}

/// `(key, payload, hints)`: the arguments every per-request rule takes.
fn request_arguments(key: &str, payload: &JsonObject, hints: Option<&CostHints>) -> [JsValue; 3] {
    [
        JsValue::String(key.to_string()),
        JsValue::from_object(payload),
        hints_argument(hints),
    ]
}

/// `fireworksPricingProblem(model, payload, hints)`: why Fireworks' bundled
/// rates do not price this request, if they do not.
pub(crate) fn fireworks_pricing_problem(
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Option<String>, CostError> {
    let problem = script::call_function(
        "pricing/fireworks",
        "fireworksPricingProblem",
        &request_arguments(model, payload, hints),
    )?;
    Ok(problem.truthy().then(|| problem.to_js_string()))
}

/// What `fireworksEntry` answers.
pub(crate) enum ScriptEntry {
    /// `undefined`: the model has no row.
    Missing,
    /// A value that is no token row.
    NotTokens,
    Tokens(Box<TokenPricing>),
}

/// A token row read from the object a pricing rule returned.
fn token_row(value: &JsValue) -> Result<TokenPricing, CostError> {
    match serde_json::from_value::<ModelPricing>(value.to_json()) {
        Ok(ModelPricing::Tokens(row)) => Ok(row),
        Ok(ModelPricing::PerUnit(_)) => Err(CostError::new(
            "a pricing rule returned a per-unit row where a token row is read",
        )),
        Err(error) => Err(CostError::new(format!(
            "a pricing rule returned a token row that does not parse: {error}"
        ))),
    }
}

/// `fireworksEntry(model, payload, hints)`: the model's row, with the
/// priority rate in place of the standard one when the request asks for
/// priority processing.
///
/// The TypeScript reads its table with a plain lookup, so a model named
/// after a member every JavaScript object inherits (`constructor`) finds that
/// member: a value that is no row. That is answered here, before the rule is
/// run, because a function cannot cross back from it.
pub(crate) fn fireworks_entry(
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<ScriptEntry, CostError> {
    if pricing_entry("fireworks", model).is_none() && is_object_prototype_key(model) {
        return Ok(ScriptEntry::NotTokens);
    }
    let entry = script::call_function(
        "pricing/fireworks",
        "fireworksEntry",
        &request_arguments(model, payload, hints),
    )?;
    if !entry.truthy() {
        return Ok(ScriptEntry::Missing);
    }
    if entry.get("kind").as_str() != Some("tokens") {
        return Ok(ScriptEntry::NotTokens);
    }
    token_row(&entry).map(|row| ScriptEntry::Tokens(Box::new(row)))
}

/// A number field: `None` when the field is absent or holds no number.
fn number_field(object: &IndexMap<String, JsValue>, key: &str) -> Option<f64> {
    object.get(key).and_then(JsValue::as_number)
}

/// A field whose shape JSON can say (a name, a nested record).
fn json_field<T: DeserializeOwned>(object: &IndexMap<String, JsValue>, key: &str) -> Option<T> {
    let value = object.get(key).filter(|value| !value.is_undefined())?;
    serde_json::from_value(value.to_json()).ok()
}

/// A list of texts; anything else is no list.
fn text_list(value: &JsValue) -> Option<Vec<String>> {
    value
        .as_array()
        .map(|items| items.iter().map(JsValue::to_js_string).collect())
}

fn breakdown_from_js(breakdown: &IndexMap<String, JsValue>) -> CostBreakdown {
    let number = |key: &str| number_field(breakdown, key);
    CostBreakdown {
        input_tokens: number("inputTokens"),
        output_tokens: number("outputTokens"),
        units: number("units"),
        unit: json_field(breakdown, "unit"),
        input_usd_per_million: number("inputUsdPerMillion"),
        output_usd_per_million: number("outputUsdPerMillion"),
        per_unit_usd: number("perUnitUsd"),
        extra_usd: number("extraUsd"),
        cache_read_input_tokens: number("cacheReadInputTokens"),
        cache_write_input_tokens: number("cacheWriteInputTokens"),
        cache_write_1h_input_tokens: number("cacheWrite1hInputTokens"),
        cache_read_usd_per_million: number("cacheReadUsdPerMillion"),
        cache_write_usd_per_million: number("cacheWriteUsdPerMillion"),
        cache_write_1h: json_field(breakdown, "cacheWrite1h"),
        context_tier: json_field(breakdown, "contextTier"),
        modalities: json_field(breakdown, "modalities"),
    }
}

/// An estimate a pricing rule built, read back field by field so that a
/// figure JSON cannot carry (an infinity from an absurd duration) survives.
fn estimate_from_js(value: &JsValue) -> Result<CostEstimate, CostError> {
    let malformed = |field: &str| {
        CostError::new(format!(
            "a pricing rule returned an estimate without a usable {field}"
        ))
    };
    let estimate = value.as_object().ok_or_else(|| malformed("shape"))?;
    let breakdown = value
        .get("breakdown")
        .as_object()
        .ok_or_else(|| malformed("breakdown"))?;
    Ok(CostEstimate {
        usd: number_field(estimate, "usd").ok_or_else(|| malformed("usd"))?,
        currency: Currency::Usd,
        source: json_field(estimate, "source").ok_or_else(|| malformed("source"))?,
        breakdown: breakdown_from_js(breakdown),
        rate_as_of: value.get("rateAsOf").as_str().map(str::to_string),
        warnings: text_list(value.get("warnings")).ok_or_else(|| malformed("warnings"))?,
        notes: text_list(value.get("notes")),
        zero_reason: value.get("zeroReason").as_str().map(str::to_string),
    })
}

/// `falH3MaxSecondsFloor(endpoint, payload, hints)`: the per-second lower
/// bound of an H3 Max card when the request fixes both the length and the
/// resolution, else `None`.
pub(crate) fn fal_h3_max_seconds_floor(
    endpoint: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Option<CostEstimate>, CostError> {
    let floor = script::call_function(
        "pricing/fal",
        "falH3MaxSecondsFloor",
        &request_arguments(endpoint, payload, hints),
    )?;
    if !floor.truthy() {
        return Ok(None);
    }
    estimate_from_js(&floor).map(Some)
}

/// The unit a dynamically priced fal endpoint bills, and why the request
/// cannot fix it.
pub(crate) struct BilledUnit {
    pub(crate) unit: String,
    pub(crate) why: String,
}

/// `falDynamicBilledUnit(endpoint)`: the billed unit recorded for a
/// dynamically priced fal endpoint, if any.
pub(crate) fn fal_dynamic_billed_unit(endpoint: &str) -> Result<Option<BilledUnit>, CostError> {
    let billed = script::call_function(
        "pricing/fal",
        "falDynamicBilledUnit",
        &[JsValue::String(endpoint.to_string())],
    )?;
    if !billed.truthy() {
        return Ok(None);
    }
    Ok(Some(BilledUnit {
        unit: billed.get("unit").to_js_string(),
        why: billed.get("why").to_js_string(),
    }))
}
