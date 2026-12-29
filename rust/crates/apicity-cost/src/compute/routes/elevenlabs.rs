//! ElevenLabs: per-unit rows keyed by an operation (`endpoint`) where the
//! table has one, else by the model the request names.

use crate::compute::common::{estimate as build_estimate, failed_with, hint, is_bool};
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::error::CostError;
use crate::extract::{as_object, as_string};
use crate::js::JsonObject;
use crate::pricing::{pricing_entry, pricing_lookup, PricingEntry};
use crate::types::{CostBreakdown, CostEstimate, CostHints, CostSource, CostUnit, EstimateRequest};

/// Content that is stored and not converted costs nothing.
fn stored_not_converted() -> CostEstimate {
    let mut estimate = build_estimate(
        CostSource::Free,
        0.0,
        CostBreakdown::default(),
        "2026-11-04",
        Vec::new(),
    );
    estimate.zero_reason =
        Some("auto_convert is false or absent: the content is stored, not converted".to_string());
    estimate
}

/// The model a request names: in the body, in a realtime session, or, for a
/// project conversion, in the hints.
fn model_of<'a>(
    endpoint: Option<&str>,
    payload: &'a JsonObject,
    hints: Option<&'a CostHints>,
) -> Option<&'a str> {
    let session = as_object(payload.get("session"));
    as_string(payload.get("model_id"))
        .or_else(|| as_string(payload.get("model")))
        .or_else(|| as_string(session.and_then(|session| session.get("model"))))
        .or_else(|| {
            (endpoint == Some("project-conversion"))
                .then(|| as_string(hint(hints, "model")))
                .flatten()
        })
}

/// Whether the row under `key` bills characters.
fn bills_characters(key: &str) -> bool {
    match pricing_lookup("elevenlabs", key) {
        Some(PricingEntry::PerUnit(row)) => row.unit == CostUnit::Characters,
        _ => false,
    }
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let endpoint = request.endpoint.as_deref();
    if endpoint == Some("auto-convert") && !is_bool(payload.get("auto_convert"), true) {
        return Ok(stored_not_converted());
    }
    if let Some(operation) =
        endpoint.filter(|name| matches!(*name, "music-stem-separation" | "production-order"))
    {
        return Ok(failed_with(
            CostSource::PerUnitTable,
            format!("ElevenLabs {operation}: no published list rate; an order quote is required"),
        ));
    }
    let own_endpoint =
        endpoint.filter(|name| !name.is_empty() && pricing_entry("elevenlabs", name).is_some());
    let key = own_endpoint
        .or_else(|| model_of(endpoint, payload, hints))
        .filter(|key| !key.is_empty());
    let Some(key) = key else {
        let warning = if endpoint == Some("project-conversion") {
            "ElevenLabs conversion requires payload.model_id or costHints.model"
        } else {
            "ElevenLabs requires payload.model_id or payload.model"
        };
        return Ok(failed_with(CostSource::PerUnitTable, warning));
    };
    let mut result = evaluate_per_unit(
        "elevenlabs",
        payload,
        PerUnitKey::Endpoint(Some(key)),
        hints,
    )?;
    if !result.warnings.is_empty() && bills_characters(key) {
        result.warnings = result
            .warnings
            .iter()
            .map(|warning| format!("{warning}; provide inline text or costHints.characters"))
            .collect();
    }
    Ok(result)
}
