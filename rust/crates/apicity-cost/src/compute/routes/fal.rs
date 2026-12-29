//! fal: per-unit rows keyed by endpoint id.
//!
//! An endpoint on the dynamic list is unpriced by design, not unknown: it
//! bills a unit the request does not fix. The estimator stays local and does
//! not make the call that would price it, but it names that call, and where
//! the endpoint's card and a recorded bill were checked it names the billed
//! unit and why the request cannot fix it.

use crate::compute::common::estimate as build_estimate;
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::compute::script_calls::{fal_dynamic_billed_unit, fal_h3_max_seconds_floor, BilledUnit};
use crate::error::CostError;
use crate::pricing::{required_constant, PRICING_AS_OF};
use crate::types::{CostBreakdown, CostEstimate, CostSource, EstimateRequest};

/// Whether a fal endpoint is deliberately unpriced and not unknown.
fn is_fal_dynamic_endpoint(endpoint: &str) -> bool {
    required_constant("fal", "FAL_DYNAMIC_PRICING_ENDPOINTS")
        .as_array()
        .is_some_and(|endpoints| {
            endpoints
                .iter()
                .any(|listed| listed.as_str() == Some(endpoint))
        })
}

const HOW_TO_PRICE: &str = "fal reports the billed units after the call (x-fal-billable-units); to price them, pass them as unitQuantity to resolveFalDynamicEstimate, which calls fal's own pricing API: POST https://api.fal.ai/v1/models/pricing/estimate, exposed as fal.v1.models.pricing.estimate, with FAL_ADMIN_API_KEY.";

/// The warning for a dynamically priced endpoint: what it bills, when that
/// is recorded, and the call that prices it.
fn dynamic_warning(endpoint: &str, billed: Option<&BilledUnit>) -> String {
    let unit = match billed {
        Some(billed) => format!(
            "fal '{endpoint}' bills {}. This estimator cannot derive that quantity from the request payload: {}, so no local rate exists for it. ",
            billed.unit, billed.why
        ),
        None => format!(
            "fal '{endpoint}' is billed on a unit this estimator cannot derive from the request payload (compute seconds, delivered output metadata, or tokens with no published per-image constant), so no local rate exists for it. "
        ),
    };
    format!("{unit}{HOW_TO_PRICE}")
}

/// A dynamically priced endpoint. The H3 Max cards that publish a per-second
/// rate quote that part when the request fixes the length and the
/// resolution; every other request gets the warning.
fn dynamic(endpoint: &str, request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let hints = request.cost_hints.as_ref();
    if let Some(floor) = fal_h3_max_seconds_floor(endpoint, &request.payload, hints)? {
        return Ok(floor);
    }
    let billed = fal_dynamic_billed_unit(endpoint)?;
    Ok(build_estimate(
        CostSource::PerUnitTable,
        0.0,
        CostBreakdown::default(),
        PRICING_AS_OF,
        vec![dynamic_warning(endpoint, billed.as_ref())],
    ))
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let endpoint = request.endpoint.as_deref();
    if let Some(endpoint) = endpoint.filter(|endpoint| is_fal_dynamic_endpoint(endpoint)) {
        return dynamic(endpoint, request);
    }
    evaluate_per_unit(
        "fal",
        &request.payload,
        PerUnitKey::Endpoint(endpoint),
        request.cost_hints.as_ref(),
    )
}
