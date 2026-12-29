//! The cost tier of every provider endpoint (`endpoint-cost-policy.ts`).
//!
//! `classify_endpoint` is total and fails closed: an endpoint is prohibitive
//! unless a reviewed policy says otherwise. A policy matches when its provider
//! matches and its method and dot path, where it names them, match too; the
//! most specific match wins, so an exact dot path overrides a provider-wide
//! default.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::cost_tier::CostTier;
use crate::data;

/// The tier assigned to an endpoint: a cost tier applied to an endpoint.
pub type EndpointCostTier = CostTier;

/// The matcher half of a policy. Leaving out `method` or `dot_path` makes the
/// policy match any.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EndpointCostPolicyMatch {
    pub provider: String,
    /// Uppercase HTTP method, e.g. `POST`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    /// Exact dot path, e.g. `v1.images.generations`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dot_path: Option<String>,
}

impl EndpointCostPolicyMatch {
    /// Whether this matcher accepts an endpoint.
    pub(crate) fn accepts(&self, provider: &str, method: &str, dot_path: &str) -> bool {
        self.provider == provider
            && self.method.as_deref().is_none_or(|own| own == method)
            && self.dot_path.as_deref().is_none_or(|own| own == dot_path)
    }

    /// How specific the matcher is: a dot path counts 2, a method 1.
    pub(crate) fn specificity(&self) -> u8 {
        u8::from(self.dot_path.is_some()) * 2 + u8::from(self.method.is_some())
    }
}

/// A reviewed cost-tier assignment for a set of endpoints.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EndpointCostPolicy {
    #[serde(rename = "match")]
    pub matcher: EndpointCostPolicyMatch,
    pub tier: EndpointCostTier,
    /// Why the endpoints have this tier.
    pub rationale: String,
}

/// Cost tiers an example runner must not execute without an explicit opt-in.
pub const GATED_COST_TIERS: [EndpointCostTier; 2] = [CostTier::Expensive, CostTier::Prohibitive];

/// Every policy, in the order the source lists them (`ENDPOINT_COST_POLICIES`).
pub fn endpoint_cost_policies() -> &'static [EndpointCostPolicy] {
    static POLICIES: OnceLock<Vec<EndpointCostPolicy>> = OnceLock::new();
    POLICIES.get_or_init(|| data::parse("endpoint-cost-policy.json"))
}

/// The most specific policy for an endpoint, the first listed among equals.
/// `None` means the endpoint has no explicit classification.
pub fn resolve_endpoint_cost_policy(
    provider: &str,
    method: &str,
    dot_path: &str,
) -> Option<&'static EndpointCostPolicy> {
    let mut best: Option<&'static EndpointCostPolicy> = None;
    for policy in endpoint_cost_policies() {
        if !policy.matcher.accepts(provider, method, dot_path) {
            continue;
        }
        let beats =
            best.is_none_or(|held| policy.matcher.specificity() > held.matcher.specificity());
        if beats {
            best = Some(policy);
        }
    }
    best
}

/// The cost tier of an endpoint: prohibitive unless a policy says otherwise.
pub fn classify_endpoint(provider: &str, method: &str, dot_path: &str) -> EndpointCostTier {
    resolve_endpoint_cost_policy(provider, method, dot_path)
        .map_or(CostTier::Prohibitive, |policy| policy.tier)
}

/// Whether an endpoint has an explicit policy, not the fail-closed default.
pub fn is_endpoint_explicitly_classified(provider: &str, method: &str, dot_path: &str) -> bool {
    resolve_endpoint_cost_policy(provider, method, dot_path).is_some()
}

/// Whether an example for this endpoint may run with no opt-in: only a cheap
/// endpoint may.
pub fn should_run_endpoint_by_default(provider: &str, method: &str, dot_path: &str) -> bool {
    classify_endpoint(provider, method, dot_path) == CostTier::Cheap
}
