//! X: per-request and per-resource rows keyed by operation.

use crate::compute::common::failed_with;
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::error::CostError;
use crate::types::{CostEstimate, CostSource, EstimateRequest};

/// The note an operation's estimate carries, if it carries one.
fn note_for(endpoint: Option<&str>) -> Option<&'static str> {
    match endpoint {
        Some("posts-read" | "users-read") => Some(
            "X read estimate is an upper bound before same-resource UTC-day deduplication (a soft guarantee); these routes do not qualify for Owned Reads.",
        ),
        Some("post") => Some(
            "URL detection is conservative; the summoned-post discount cannot be determined from the request and is not applied.",
        ),
        _ => None,
    }
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let endpoint = request.endpoint.as_deref();
    if endpoint == Some("media-upload") {
        return Ok(failed_with(
            CostSource::PerUnitTable,
            "x: console rate needed for media upload; no public price class is published",
        ));
    }
    let mut estimate = evaluate_per_unit(
        "x",
        &request.payload,
        PerUnitKey::Endpoint(endpoint),
        request.cost_hints.as_ref(),
    )?;
    if let Some(note) = note_for(endpoint) {
        estimate.notes = Some(vec![note.to_string()]);
    }
    Ok(estimate)
}
