//! BACH: per-second rows keyed by the model name, which the API accepts in
//! any letter case.

use serde_json::Value;

use crate::compute::common::failed_with;
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::error::CostError;
use crate::extract::as_string;
use crate::js::{self, JsonObject};
use crate::pricing::{is_object_prototype_key, required_constant};
use crate::types::{CostEstimate, CostSource, EstimateRequest};

const DEFAULT_MODEL: &str = "Bach-1.0-Pro";

/// The model a request names: `payload.model_name` when it is set at all,
/// else the model, the model id, the endpoint or the default.
fn raw_model<'a>(payload: &'a JsonObject, endpoint: Option<&'a str>) -> Option<&'a str> {
    if let Some(model_name) = payload.get("model_name") {
        return model_name.as_str();
    }
    as_string(payload.get("model"))
        .or_else(|| as_string(payload.get("model_id")))
        .or(endpoint)
        .or(Some(DEFAULT_MODEL))
}

/// `BACH_MODEL_BY_LOWER[raw.toLowerCase()] ?? raw`: the table's spelling of
/// a model name given in any case.
///
/// The TypeScript reads the map with a plain lookup, so a name that
/// lower-cases to a member every object inherits (`constructor`) finds that
/// member, and the pricing key becomes its text.
fn canonical_model(raw: &str) -> String {
    let lower = raw.to_lowercase();
    let listed = required_constant("bach", "BACH_MODEL_BY_LOWER")
        .as_object()
        .and_then(|models| models.get(&lower))
        .and_then(Value::as_str);
    match listed {
        Some(model) => model.to_string(),
        None if is_object_prototype_key(&lower) => js::inherited_member_text(&lower),
        None => raw.to_string(),
    }
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let raw = raw_model(payload, request.endpoint.as_deref());
    if payload.contains_key("model_name") && raw.is_none() {
        return Ok(failed_with(
            CostSource::PerUnitTable,
            "bach: payload.model_name must be a string",
        ));
    }
    let canonical = raw.map(canonical_model);
    evaluate_per_unit(
        "bach",
        payload,
        PerUnitKey::Endpoint(canonical.as_deref()),
        request.cost_hints.as_ref(),
    )
}
