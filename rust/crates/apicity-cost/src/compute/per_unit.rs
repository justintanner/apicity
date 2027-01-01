//! The per-unit path (`evaluatePerUnit`): find the row, ask it how many
//! units the request bills and which variant it selects, and multiply.
//!
//! Everything a row knows about the shape of a payload lives in the row's own
//! functions, which `crate::pricing` runs. The hints travel beside the
//! payload for their whole life and are never merged into it, so the bytes
//! the pay gate signs stay exactly what the caller will send upstream.

use indexmap::IndexMap;

use crate::error::CostError;
use crate::extract::as_string;
use crate::js::JsonObject;
use crate::js_value::JsValue;
use crate::pricing::{is_object_prototype_key, pricing_lookup, PerUnitRow, PricingEntry};
use crate::types::{CostBreakdown, CostEstimate, CostHints, CostSource, CostUnit};

use super::common::{estimate, failed_with, model_not_found};

/// How the pricing key is found.
#[derive(Debug, Clone, Copy)]
pub(crate) enum PerUnitKey<'a> {
    /// The table is keyed by endpoint id (kie, elevenlabs, fal, ...): the
    /// caller's endpoint comes first, then `payload.model` / `model_id`.
    Endpoint(Option<&'a str>),
    /// The table is keyed by model name (xai, alibaba, ...): only the
    /// payload is read, so an endpoint can never be taken for a key.
    Model,
}

const SOURCE: CostSource = CostSource::PerUnitTable;

/// `asString(payload.model) ?? asString(payload.model_id)`.
fn key_from_payload(payload: &JsonObject) -> Option<&str> {
    as_string(payload.get("model")).or_else(|| as_string(payload.get("model_id")))
}

/// The pricing key, or `None` when there is none or it is empty.
fn pricing_key<'a>(payload: &'a JsonObject, key: PerUnitKey<'a>) -> Option<&'a str> {
    let from_payload = key_from_payload(payload);
    let found = match key {
        PerUnitKey::Endpoint(endpoint) => endpoint.or(from_payload),
        PerUnitKey::Model => from_payload,
    };
    found.filter(|key| !key.is_empty())
}

fn missing_key_warning(provider: &str, key: PerUnitKey<'_>) -> String {
    match key {
        PerUnitKey::Endpoint(_) => format!("{provider}: endpoint or payload.model is required"),
        PerUnitKey::Model => format!("{provider}: payload.model is required"),
    }
}

/// `entry.warn?.(payload, hints) ?? []`.
fn row_warnings(
    row: &PerUnitRow,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Vec<String>, CostError> {
    Ok(match row.warn(payload, hints)? {
        JsValue::Array(items) => items.iter().map(JsValue::to_js_string).collect(),
        JsValue::Undefined | JsValue::Null => Vec::new(),
        other => vec![other.to_js_string()],
    })
}

/// The row's own warnings when it has any, else the one given.
fn failed_with_row_warnings(
    row: &PerUnitRow,
    payload: &JsonObject,
    hints: Option<&CostHints>,
    fallback: String,
) -> Result<CostEstimate, CostError> {
    let custom = row_warnings(row, payload, hints)?;
    let warnings = if custom.is_empty() {
        vec![fallback]
    } else {
        custom
    };
    Ok(super::common::failed(SOURCE, warnings))
}

/// The warning for a request the row cannot count. Only a seconds-billed row
/// can be bounded by a duration hint, so only it is told about one.
fn no_units_warning(provider: &str, key: &str, unit: CostUnit) -> String {
    let hint_advice = if unit == CostUnit::Seconds {
        "; for endpoints whose schema has no duration, pass costHints.durationSeconds"
    } else {
        ""
    };
    format!(
        "{provider} '{key}': could not derive units from payload (check duration / text){hint_advice}"
    )
}

/// Each selector's pick, in order. All are asked before any is judged.
fn selections(
    row: &PerUnitRow,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Vec<JsValue>, CostError> {
    (0..row.select.len())
        .map(|index| row.pick(index, payload, hints))
        .collect()
}

/// The names of the required selectors whose pick found nothing.
fn missing_required<'a>(row: &'a PerUnitRow, picks: &[JsValue]) -> Vec<&'a str> {
    row.select
        .iter()
        .zip(picks)
        .filter(|(selector, value)| selector.required && value.is_undefined())
        .map(|(selector, _)| selector.name.as_str())
        .collect()
}

/// The picks that found something, joined by `|`: the key into `rates`.
fn variant_key(picks: &[JsValue]) -> String {
    picks
        .iter()
        .filter(|value| value.truthy())
        .map(JsValue::to_js_string)
        .collect::<Vec<String>>()
        .join("|")
}

fn selector_names(row: &PerUnitRow) -> String {
    row.select
        .iter()
        .map(|selector| selector.name.as_str())
        .collect::<Vec<&str>>()
        .join(", ")
}

/// The row's exact additional charge: 0 for a row without one, and `None`
/// when the row has one and it is not a finite amount of zero or more.
fn extra_usd(
    row: &PerUnitRow,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Option<f64>, CostError> {
    if !row.has_extra {
        return Ok(Some(0.0));
    }
    let extra = row.extra(payload, hints)?;
    Ok(extra
        .as_number()
        .filter(|usd| usd.is_finite() && *usd >= 0.0))
}

/// What `entry.rates[variantKey]` finds.
enum VariantRate {
    /// The variant's rate in USD per unit.
    Rate(f64),
    /// The variant key names a member every JavaScript object inherits
    /// (`constructor`, `toString`, ...). The TypeScript reads `rates` with a
    /// plain lookup, finds that member and multiplies by it: the figure is
    /// NaN and the breakdown has no rate.
    Inherited,
}

fn variant_rate(rates: &IndexMap<String, f64>, variant: &str) -> Option<VariantRate> {
    match rates.get(variant) {
        Some(rate) => Some(VariantRate::Rate(*rate)),
        None => is_object_prototype_key(variant).then_some(VariantRate::Inherited),
    }
}

/// The priced estimate: units times the variant's rate, plus the extra.
fn priced(
    row: &PerUnitRow,
    units: &JsValue,
    rate: &VariantRate,
    extra: f64,
    warnings: Vec<String>,
) -> CostEstimate {
    // JavaScript multiplies whatever `units` returned; every row returns a
    // number, and anything else is read as `Number(value)`.
    let units = units.to_number();
    let (per_unit, per_unit_usd) = match rate {
        VariantRate::Rate(rate) => (*rate, Some(*rate)),
        VariantRate::Inherited => (f64::NAN, None),
    };
    let breakdown = CostBreakdown {
        units: Some(units),
        unit: Some(row.unit),
        per_unit_usd,
        extra_usd: (extra > 0.0).then_some(extra),
        ..CostBreakdown::default()
    };
    estimate(
        SOURCE,
        units * per_unit + extra,
        breakdown,
        &row.source.as_of,
        warnings,
    )
}

/// Price a request against the row its key names, optionally substituting
/// `scoped_rates` for the row's own rate map (an Alibaba media id in another
/// deployment scope).
fn evaluate_row(
    provider: &str,
    key: &str,
    row: &PerUnitRow,
    scoped_rates: Option<&IndexMap<String, f64>>,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    let units = row.units(payload, hints)?;
    if units.is_undefined() {
        let fallback = no_units_warning(provider, key, row.unit);
        return failed_with_row_warnings(row, payload, hints, fallback);
    }
    let picks = selections(row, payload, hints)?;
    let missing = missing_required(row, &picks);
    if !missing.is_empty() {
        return Ok(failed_with(
            SOURCE,
            format!(
                "{provider} '{key}': missing required selector(s): {}",
                missing.join(", ")
            ),
        ));
    }
    let variant = variant_key(&picks);
    let rates = scoped_rates.unwrap_or(&row.rates);
    let Some(rate) = variant_rate(rates, &variant) else {
        return Ok(failed_with(
            SOURCE,
            format!(
                "{provider} '{key}': no rate for variant '{variant}' (selectors: {})",
                selector_names(row)
            ),
        ));
    };
    let Some(extra) = extra_usd(row, payload, hints)? else {
        let fallback =
            format!("{provider} '{key}': could not derive exact additional charge from payload");
        return failed_with_row_warnings(row, payload, hints, fallback);
    };
    let warnings = row_warnings(row, payload, hints)?;
    Ok(priced(row, &units, &rate, extra, warnings))
}

/// How an Alibaba media call overrides its primary table row.
#[derive(Debug, Clone, Copy)]
pub(crate) enum PerUnitOverride<'a> {
    /// Use the table's own row and rates.
    Default,
    /// Evaluate a full scoped per-unit row instead of the table's own row.
    Row(PerUnitRow),
    /// Use the table's own row with another scope's rate map.
    Rates(&'a IndexMap<String, f64>),
}

/// The generic dispatcher for per-unit providers.
pub(crate) fn evaluate_per_unit(
    provider: &str,
    payload: &JsonObject,
    key: PerUnitKey<'_>,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    evaluate_per_unit_scoped(provider, payload, key, hints, PerUnitOverride::Default)
}

/// The per-unit dispatcher with an optional scoped row or rate-table override.
pub(crate) fn evaluate_per_unit_scoped(
    provider: &str,
    payload: &JsonObject,
    key: PerUnitKey<'_>,
    hints: Option<&CostHints>,
    scoped: PerUnitOverride<'_>,
) -> Result<CostEstimate, CostError> {
    let Some(pricing_key) = pricing_key(payload, key) else {
        return Ok(failed_with(SOURCE, missing_key_warning(provider, key)));
    };
    match pricing_lookup(provider, pricing_key) {
        None => Ok(failed_with(SOURCE, model_not_found(provider, pricing_key))),
        Some(PricingEntry::PerUnit(row)) => match scoped {
            PerUnitOverride::Default => {
                evaluate_row(provider, pricing_key, &row, None, payload, hints)
            }
            PerUnitOverride::Row(scoped_row) => {
                evaluate_row(provider, pricing_key, &scoped_row, None, payload, hints)
            }
            PerUnitOverride::Rates(rates) => {
                evaluate_row(provider, pricing_key, &row, Some(rates), payload, hints)
            }
        },
        // A token row, or a member every JavaScript object inherits.
        Some(_) => Ok(failed_with(
            SOURCE,
            format!("{provider} '{pricing_key}' is token-billed, not per-unit"),
        )),
    }
}
