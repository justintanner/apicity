//! The one cost-tier scale (`cost-tier.ts`).
//!
//! Tiers key off the per-call USD estimate:
//!
//! - cheap: at most USD 0.01, free endpoints included
//! - expensive: above USD 0.01 and at most USD 1.00
//! - prohibitive: above USD 1.00, or no known cost policy (unknown fails safe)
//!
//! Each finite tier includes its upper bound.

use serde::{Deserialize, Serialize};

use crate::types::CostEstimate;

/// The cost tiers, cheapest first.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CostTier {
    Cheap,
    Expensive,
    Prohibitive,
}

impl CostTier {
    /// The name the TypeScript uses.
    pub fn as_str(self) -> &'static str {
        match self {
            CostTier::Cheap => "cheap",
            CostTier::Expensive => "expensive",
            CostTier::Prohibitive => "prohibitive",
        }
    }
}

/// All tiers in ascending cost order.
pub const COST_TIERS: [CostTier; 3] = [CostTier::Cheap, CostTier::Expensive, CostTier::Prohibitive];

/// Inclusive upper bound, in USD, of the cheap tier.
pub const CHEAP_MAX_USD: f64 = 0.01;

/// Inclusive upper bound, in USD, of the expensive tier.
pub const EXPENSIVE_MAX_USD: f64 = 1.0;

/// The part of an estimate the tier policy reads.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TierEstimate {
    /// Estimated per-call cost in USD.
    pub usd: f64,
    /// Estimate source; `"free"` marks a free endpoint.
    pub source: String,
    /// Whether the breakdown applied a token rate or a per-unit rate.
    pub has_rate: bool,
}

impl From<&CostEstimate> for TierEstimate {
    fn from(estimate: &CostEstimate) -> Self {
        let breakdown = &estimate.breakdown;
        Self {
            usd: estimate.usd,
            source: estimate.source.as_str().to_string(),
            has_rate: breakdown.input_usd_per_million.is_some()
                || breakdown.output_usd_per_million.is_some()
                || breakdown.per_unit_usd.is_some(),
        }
    }
}

/// Classify a USD cost. A missing, non-finite or negative cost is an unknown
/// policy and so prohibitive.
pub fn classify_cost_usd(usd: Option<f64>) -> CostTier {
    let Some(usd) = usd.filter(|usd| usd.is_finite() && *usd >= 0.0) else {
        return CostTier::Prohibitive;
    };
    if usd <= CHEAP_MAX_USD {
        return CostTier::Cheap;
    }
    if usd <= EXPENSIVE_MAX_USD {
        return CostTier::Expensive;
    }
    CostTier::Prohibitive
}

/// Whether an estimate resolved a concrete rate: a free endpoint, or a
/// breakdown that applied a token or per-unit rate. A `usd: 0` from a
/// pricing-table miss carries none of those and is unknown, as is no estimate.
pub fn is_cost_policy_known(estimate: Option<&TierEstimate>) -> bool {
    estimate.is_some_and(|estimate| estimate.source == "free" || estimate.has_rate)
}

/// Classify an estimate. One with no known cost policy is prohibitive.
pub fn classify_estimate(estimate: Option<&TierEstimate>) -> CostTier {
    match estimate {
        Some(known) if is_cost_policy_known(estimate) => classify_cost_usd(Some(known.usd)),
        _ => CostTier::Prohibitive,
    }
}

/// `is_cost_policy_known` for a full estimate.
pub fn estimate_policy_known(estimate: &CostEstimate) -> bool {
    is_cost_policy_known(Some(&TierEstimate::from(estimate)))
}
