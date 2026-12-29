//! How each endpoint bills (`endpoint-billing.ts`).
//!
//! Row membership is exact on purpose: a new endpoint must never inherit a
//! free policy. `endpoint_billing` is total and fails closed, so an endpoint
//! with no reviewed record is unpriced.
//!
//! The records are embedded one file per provider, and a lookup parses only
//! its provider's file.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::data::LazyFiles;
use crate::endpoint_cost_policy::EndpointCostPolicyMatch;
use crate::types::{EndpointBilling, EndpointBillingKind, RateSource};

/// A billing record without the endpoint it belongs to.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BillingTerms {
    pub kind: EndpointBillingKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<RateSource>,
}

/// One reviewed billing record and the endpoints it covers.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EndpointBillingPolicy {
    #[serde(rename = "match")]
    pub matcher: EndpointCostPolicyMatch,
    pub billing: BillingTerms,
}

/// The endpoints of one provider that share one billing record, as
/// `export-cost.mjs` writes them. `at` is the index of the first row in the
/// whole `ENDPOINT_BILLING` list.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct BillingGroup {
    at: usize,
    billing: BillingTerms,
    rows: Vec<(Option<String>, Option<String>)>,
}

static GROUPS: LazyFiles<Vec<BillingGroup>> = LazyFiles::new("endpoint-billing/");

fn policy_of(provider: &str, group: &BillingGroup, row: usize) -> EndpointBillingPolicy {
    let (method, dot_path) = group.rows[row].clone();
    EndpointBillingPolicy {
        matcher: EndpointCostPolicyMatch {
            provider: provider.to_string(),
            method,
            dot_path,
        },
        billing: group.billing.clone(),
    }
}

/// The providers that have billing records, sorted. Reads no record.
pub fn endpoint_billing_providers() -> impl Iterator<Item = &'static str> {
    GROUPS.stems()
}

fn all_policies() -> Vec<EndpointBillingPolicy> {
    let mut indexed: Vec<(usize, EndpointBillingPolicy)> = Vec::new();
    for provider in GROUPS.stems() {
        for group in GROUPS.get(provider).into_iter().flatten() {
            for row in 0..group.rows.len() {
                indexed.push((group.at + row, policy_of(provider, group, row)));
            }
        }
    }
    indexed.sort_by_key(|(index, _)| *index);
    indexed.into_iter().map(|(_, policy)| policy).collect()
}

/// Every billing record, in the order the source lists them
/// (`ENDPOINT_BILLING`). This parses every provider's file; a lookup for one
/// endpoint should call [`endpoint_billing`] instead.
pub fn endpoint_billing_policies() -> &'static [EndpointBillingPolicy] {
    static POLICIES: OnceLock<Vec<EndpointBillingPolicy>> = OnceLock::new();
    POLICIES.get_or_init(all_policies)
}

/// The most specific billing record for an endpoint, the first listed among
/// equals. A provider's default stays unpriced.
pub fn resolve_endpoint_billing_policy(
    provider: &str,
    method: &str,
    dot_path: &str,
) -> Option<EndpointBillingPolicy> {
    let groups = GROUPS.get(provider)?;
    let mut best: Option<(u8, &BillingGroup, usize)> = None;
    for group in groups {
        for (row, (own_method, own_dot_path)) in group.rows.iter().enumerate() {
            let accepts = own_method.as_deref().is_none_or(|own| own == method)
                && own_dot_path.as_deref().is_none_or(|own| own == dot_path);
            if !accepts {
                continue;
            }
            let score = u8::from(own_dot_path.is_some()) * 2 + u8::from(own_method.is_some());
            if best.is_none_or(|(held, _, _)| score > held) {
                best = Some((score, group, row));
            }
        }
    }
    best.map(|(_, group, row)| policy_of(provider, group, row))
}

/// The billing record of an endpoint. Total, local and fail-closed: an
/// endpoint with no reviewed record, of a known provider or not, is unpriced.
pub fn endpoint_billing(provider: &str, method: &str, dot_path: &str) -> EndpointBilling {
    let terms = resolve_endpoint_billing_policy(provider, method, dot_path).map_or(
        BillingTerms {
            kind: EndpointBillingKind::Unpriced,
            unit: None,
            reason: Some("No reviewed billing record for this endpoint".to_string()),
            source: None,
        },
        |policy| policy.billing,
    );
    EndpointBilling {
        provider: provider.to_string(),
        method: method.to_string(),
        dot_path: dot_path.to_string(),
        kind: terms.kind,
        unit: terms.unit,
        reason: terms.reason,
        source: terms.source,
    }
}
