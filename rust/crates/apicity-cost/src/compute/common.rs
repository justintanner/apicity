//! Pieces every part of the estimator shares: the estimate that failed
//! closed, the chars/4 token count, and JavaScript's comparisons over values
//! that may be absent.
//!
//! The TypeScript reads a payload and the caller's hints as untyped objects
//! and tells four things apart that Rust's types would merge: a field that is
//! absent (`undefined`), one that is `null`, one of the wrong type, and one
//! that is right. A field is therefore read here as `Option<&Value>`, where
//! `None` is `undefined` and `Some(Value::Null)` is `null`, and each helper
//! names the JavaScript comparison it stands for.

use serde_json::Value;

use crate::js::{self, JsonObject};
use crate::pricing::PRICING_AS_OF;
use crate::types::{CostBreakdown, CostEstimate, CostHints, CostSource, Currency};

/// `Math.ceil(text.length / 4)`: the chars/4 token heuristic. `length`
/// counts UTF-16 units, so an emoji is two.
pub(crate) fn heuristic_tokens(text: &str) -> f64 {
    (js::utf16_len(text) as f64 / 4.0).ceil()
}

/// An estimate with no notes and no zero reason.
pub(crate) fn estimate(
    source: CostSource,
    usd: f64,
    breakdown: CostBreakdown,
    rate_as_of: &str,
    warnings: Vec<String>,
) -> CostEstimate {
    CostEstimate {
        usd,
        currency: Currency::Usd,
        source,
        breakdown,
        rate_as_of: Some(rate_as_of.to_string()),
        warnings,
        notes: None,
        zero_reason: None,
    }
}

/// The estimate that failed closed: no figure, no breakdown, the warnings
/// that say why, dated by the tables as a whole.
pub(crate) fn failed(source: CostSource, warnings: Vec<String>) -> CostEstimate {
    estimate(
        source,
        0.0,
        CostBreakdown::default(),
        PRICING_AS_OF,
        warnings,
    )
}

/// `failed` with one warning.
pub(crate) fn failed_with(source: CostSource, warning: impl Into<String>) -> CostEstimate {
    failed(source, vec![warning.into()])
}

/// The token-priced estimate that could not be quoted: it names the unit and
/// the row's date but carries no rate, so a reader sees it as unknown.
pub(crate) fn unknown_tokens(rate_as_of: &str, warnings: Vec<String>) -> CostEstimate {
    let breakdown = CostBreakdown {
        unit: Some(crate::types::CostUnit::Tokens),
        ..CostBreakdown::default()
    };
    estimate(
        CostSource::DeclaredTokensTable,
        0.0,
        breakdown,
        rate_as_of,
        warnings,
    )
}

/// `hints?.[field]`.
pub(crate) fn hint<'a>(hints: Option<&'a CostHints>, field: &str) -> Option<&'a Value> {
    hints.and_then(|hints| hints.get(field))
}

/// `first ?? second`: `undefined` and `null` both fall through.
pub(crate) fn nullish_or<'a>(
    first: Option<&'a Value>,
    second: Option<&'a Value>,
) -> Option<&'a Value> {
    match first {
        None | Some(Value::Null) => second,
        value => value,
    }
}

/// `hints?.serviceTier ?? payload.service_tier`: the tier a request ran on.
pub(crate) fn service_tier<'a>(
    payload: &'a JsonObject,
    hints: Option<&'a CostHints>,
) -> Option<&'a Value> {
    nullish_or(hint(hints, "serviceTier"), payload.get("service_tier"))
}

/// `value === "text"`.
pub(crate) fn is_text(value: Option<&Value>, text: &str) -> bool {
    value.and_then(Value::as_str) == Some(text)
}

/// `value === flag`.
pub(crate) fn is_bool(value: Option<&Value>, flag: bool) -> bool {
    value.and_then(Value::as_bool) == Some(flag)
}

/// `value === 0`, which -0 also is.
pub(crate) fn is_zero(value: Option<&Value>) -> bool {
    value.and_then(js::number_of) == Some(0.0)
}

/// `value !== undefined && value !== false`: how a flag such as
/// `regionalProcessing` counts as set.
pub(crate) fn is_set_flag(value: Option<&Value>) -> bool {
    value.is_some() && !is_bool(value, false)
}

/// `typeof x === "number" && Number.isSafeInteger(x) && x >= 0`: a count of
/// tokens that can be billed.
pub(crate) fn is_safe_count(value: &Value) -> bool {
    js::number_of(value).is_some_and(|x| js::is_safe_integer(x) && x >= 0.0)
}

/// The same for a field that may be absent; absent is not a count.
pub(crate) fn is_token_count(value: Option<&Value>) -> bool {
    value.is_some_and(is_safe_count)
}

/// `value ?? 0` for a count that has already passed `is_token_count` or is
/// absent.
pub(crate) fn count_or_zero(value: Option<&Value>) -> f64 {
    value.and_then(js::number_of).unwrap_or(0.0)
}

/// `Array.isArray(payload.tools) && payload.tools.length > 0`.
pub(crate) fn has_tools(payload: &JsonObject) -> bool {
    payload
        .get("tools")
        .and_then(Value::as_array)
        .is_some_and(|tools| !tools.is_empty())
}

/// `{ ...hints, field: value, ... }`: the caller's hints with some fields
/// set. A field the caller already gave keeps its place, as a spread does.
pub(crate) fn hints_with(hints: Option<&CostHints>, fields: Vec<(&str, Value)>) -> CostHints {
    let mut object: JsonObject = hints.map(|hints| hints.0.clone()).unwrap_or_default();
    for (field, value) in fields {
        object.insert(field.to_string(), value);
    }
    CostHints(object)
}

/// The warning for a model that has no row.
pub(crate) fn model_not_found(provider: &str, model: &str) -> String {
    format!("model '{model}' not found in pricing table for provider '{provider}'")
}

/// `[...new Set(items)]`: each warning once, in first-seen order.
pub(crate) fn unique_in_order(items: Vec<String>) -> Vec<String> {
    let mut unique: Vec<String> = Vec::with_capacity(items.len());
    for item in items {
        if !unique.contains(&item) {
            unique.push(item);
        }
    }
    unique
}
