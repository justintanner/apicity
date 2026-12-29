//! The providers whose route is one per-unit lookup: Quo, MachGen, Nunchux,
//! Google Flow, WaveSpeed and Agnes, and free media upload, which costs
//! nothing.

use crate::compute::common::estimate as build_estimate;
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::error::CostError;
use crate::pricing::PRICING_AS_OF;
use crate::types::{CostBreakdown, CostEstimate, CostSource, EstimateRequest};

/// A per-unit lookup under the request's endpoint, else its model.
fn by_endpoint(provider: &str, request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    evaluate_per_unit(
        provider,
        &request.payload,
        PerUnitKey::Endpoint(request.endpoint.as_deref()),
        request.cost_hints.as_ref(),
    )
}

/// A per-unit lookup under the request's model only.
fn by_model(provider: &str, request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    evaluate_per_unit(
        provider,
        &request.payload,
        PerUnitKey::Model,
        request.cost_hints.as_ref(),
    )
}

/// Quo: text messages, under the `messages` row unless the caller names
/// another.
pub(super) fn quo(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    evaluate_per_unit(
        "quo",
        &request.payload,
        PerUnitKey::Endpoint(Some(request.endpoint.as_deref().unwrap_or("messages"))),
        request.cost_hints.as_ref(),
    )
}

pub(super) fn machgen(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    by_model("machgen", request)
}

/// Nunchux: keyed by model, except the Kling endpoints, which are keyed by
/// endpoint id.
pub(super) fn nunchux(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let kling = request
        .endpoint
        .as_deref()
        .is_some_and(|endpoint| endpoint.starts_with("klingai/"));
    if kling {
        return by_endpoint("nunchux", request);
    }
    by_model("nunchux", request)
}

/// Google Flow: keyed by endpoint. An upscale that comes to nothing with no
/// warning is a real zero, and says why.
pub(super) fn googleflow(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let mut result = by_endpoint("googleflow", request)?;
    let free_upscale = request.endpoint.as_deref() == Some("videos/upscale")
        && result.usd == 0.0
        && result.warnings.is_empty();
    if free_upscale {
        result.zero_reason =
            Some("720p and 1080p upscaling are free for a video of up to 10 seconds".to_string());
    }
    Ok(result)
}

pub(super) fn wavespeed(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    by_endpoint("wavespeed", request)
}

pub(super) fn agnes(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    by_model("agnes", request)
}

/// Free file hosting: no charge.
pub(super) fn free_media_upload() -> CostEstimate {
    build_estimate(
        CostSource::Free,
        0.0,
        CostBreakdown::default(),
        PRICING_AS_OF,
        Vec::new(),
    )
}
