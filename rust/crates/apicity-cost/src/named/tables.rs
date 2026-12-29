//! What the endpoint tables say: how an endpoint bills, its cost tier, and
//! whether the pay gate covers it.

use serde_json::Value;

use super::tags::number;
use super::{endpoint, optional, plain, text, Answer};
use crate::cost_tier::{classify_cost_usd, classify_estimate, is_cost_policy_known, TierEstimate};
use crate::endpoint_billing::{endpoint_billing, resolve_endpoint_billing_policy};
use crate::endpoint_cost_policy::{
    classify_endpoint, is_endpoint_explicitly_classified, resolve_endpoint_cost_policy,
    should_run_endpoint_by_default,
};
use crate::error::CostError;
use crate::paid_endpoints::{is_paid_endpoint, lookup_paid_endpoint};

const RATE_FIELDS: [&str; 3] = ["inputUsdPerMillion", "outputUsdPerMillion", "perUnitUsd"];

/// The part of an estimate the tier policy reads.
fn tier_estimate(input: &Value) -> Result<Option<TierEstimate>, CostError> {
    let Some(estimate) = input.get("estimate").filter(|value| !value.is_null()) else {
        return Ok(None);
    };
    let has = |field: &str| {
        estimate
            .get("breakdown")
            .and_then(|rates| rates.get(field))
            .is_some()
    };
    Ok(Some(TierEstimate {
        usd: number(estimate.get("usd"))
            .ok_or_else(|| CostError::type_error("estimate.usd must be a number"))?,
        source: text(estimate, "source")?.to_string(),
        has_rate: RATE_FIELDS.iter().any(|field| has(field)),
    }))
}

fn tier(name: &str, input: &Value) -> Answer {
    let estimate = tier_estimate(input)?;
    match name {
        "isCostPolicyKnown" => plain(&is_cost_policy_known(estimate.as_ref())),
        _ => plain(&classify_estimate(estimate.as_ref())),
    }
}

fn of_endpoint(name: &str, input: &Value) -> Option<Answer> {
    let (provider, method, dot_path) = match endpoint(input) {
        Ok(parts) => parts,
        Err(error) => return Some(Err(error)),
    };
    Some(match name {
        "endpointBilling" => plain(&endpoint_billing(provider, method, dot_path)),
        "resolveEndpointBillingPolicy" => {
            optional(resolve_endpoint_billing_policy(provider, method, dot_path))
        }
        "classifyEndpoint" => plain(&classify_endpoint(provider, method, dot_path)),
        "resolveEndpointCostPolicy" => {
            optional(resolve_endpoint_cost_policy(provider, method, dot_path))
        }
        "isEndpointExplicitlyClassified" => plain(&is_endpoint_explicitly_classified(
            provider, method, dot_path,
        )),
        "shouldRunEndpointByDefault" => {
            plain(&should_run_endpoint_by_default(provider, method, dot_path))
        }
        "lookupPaidEndpoint" => optional(lookup_paid_endpoint(provider, method, dot_path)),
        "isPaidEndpoint" => plain(&is_paid_endpoint(provider, method, dot_path)),
        _ => return None,
    })
}

/// The functions that take an endpoint.
const OF_ENDPOINT: [&str; 8] = [
    "classifyEndpoint",
    "endpointBilling",
    "isEndpointExplicitlyClassified",
    "isPaidEndpoint",
    "lookupPaidEndpoint",
    "resolveEndpointBillingPolicy",
    "resolveEndpointCostPolicy",
    "shouldRunEndpointByDefault",
];

pub fn call(name: &str, input: &Value) -> Option<Answer> {
    match name {
        "classifyCostUsd" => Some(plain(&classify_cost_usd(number(input.get("usd"))))),
        "isCostPolicyKnown" | "classifyEstimate" => Some(tier(name, input)),
        name if OF_ENDPOINT.contains(&name) => of_endpoint(name, input),
        _ => None,
    }
}
