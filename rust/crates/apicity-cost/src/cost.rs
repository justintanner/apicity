//! `createCost`: the estimator as an object, for callers that pass one around.

use crate::compute::compute_estimate;
use crate::error::CostError;
use crate::types::{CostEstimate, EstimateRequest};

/// The estimator behind `createCost()`. It holds nothing: every estimate is
/// a pure local lookup.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Cost;

impl Cost {
    /// A local USD estimate for one request. No network.
    pub fn estimate(&self, request: &EstimateRequest) -> Result<CostEstimate, CostError> {
        compute_estimate(request)
    }
}

/// The estimator object, `createCost()` in the TypeScript.
pub fn create_cost() -> Cost {
    Cost
}
