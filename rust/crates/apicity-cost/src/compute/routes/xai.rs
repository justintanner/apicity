//! xAI: the Grok Imagine models and a few fixed operations bill per unit,
//! everything else per token.
//!
//! The route follows the pricing row's own kind. A hand-kept list of media
//! endpoints would be a second source of truth that misprices the day xAI
//! ships one and nobody updates it. An unknown model falls through to the
//! token path and its warning.

use crate::compute::common::{
    failed, failed_with, heuristic_tokens, hint, is_set_flag, is_text, service_tier,
};
use crate::compute::declared_usage::{
    evaluate_declared_usage, has_declared_usage, requires_declared_usage, xai_multiplier,
    xai_pricing_problem, xai_warnings,
};
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::compute::token_rate::apply_token_rate;
use crate::error::CostError;
use crate::extract::{as_string, extract_xai};
use crate::js::JsonObject;
use crate::pricing::{pricing_lookup, PricingEntry};
use crate::types::{CostEstimate, CostHints, CostSource, EstimateRequest};

/// The operations priced under a fixed key and not under the wire model.
/// Media stays keyed by model.
const FIXED_OPERATION_KEYS: [&str; 5] = [
    "text-to-speech",
    "speech-to-text",
    "speech-to-text-streaming",
    "collections-search",
    "file-download",
];

/// A fixed operation: priced per unit, with no tier or regional uplift.
fn fixed_operation(
    endpoint: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    let tier = service_tier(payload, hints);
    let uplifted_tier = tier.is_some() && !is_text(tier, "default") && !is_text(tier, "auto");
    if uplifted_tier || is_set_flag(hint(hints, "regionalProcessing")) {
        return Ok(failed_with(
            CostSource::PerUnitTable,
            "xai: costHints.serviceTier / service_tier and costHints.regionalProcessing uplifts are documented only for text models",
        ));
    }
    evaluate_per_unit("xai", payload, PerUnitKey::Endpoint(Some(endpoint)), hints)
}

/// The declared-usage path, when the request takes it: any declared count
/// opts in, and a row that needs billed counts requires it.
fn declared_route(
    model: &str,
    entry: Option<PricingEntry>,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Option<CostEstimate>, CostError> {
    if let Some(problem) = xai_pricing_problem(model, payload, hints) {
        return Ok(Some(failed_with(CostSource::DeclaredTokensTable, problem)));
    }
    let requires = entry
        .and_then(|entry| entry.tokens())
        .is_some_and(requires_declared_usage);
    if has_declared_usage(hints) || requires {
        return evaluate_declared_usage("xai", model, payload, hints, None).map(Some);
    }
    Ok(None)
}

/// The chars/4 path, with xAI's tier and regional multiplier on the figure
/// and on the two rates.
fn heuristic_route(payload: &JsonObject, hints: Option<&CostHints>) -> CostEstimate {
    let extract = match extract_xai(payload) {
        Ok(extract) => extract,
        Err(warnings) => return failed(CostSource::TokensHeuristicTable, warnings),
    };
    let mut estimate = apply_token_rate(
        "xai",
        &extract.model,
        heuristic_tokens(&extract.text),
        extract.max_output_tokens,
    );
    let multiplier = xai_multiplier(payload, hints);
    estimate.usd *= multiplier;
    let breakdown = &mut estimate.breakdown;
    breakdown.input_usd_per_million = breakdown
        .input_usd_per_million
        .map(|rate| rate * multiplier);
    breakdown.output_usd_per_million = breakdown
        .output_usd_per_million
        .map(|rate| rate * multiplier);
    estimate.warnings.extend(xai_warnings(payload));
    estimate
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let fixed = request
        .endpoint
        .as_deref()
        .filter(|endpoint| FIXED_OPERATION_KEYS.contains(endpoint));
    if let Some(endpoint) = fixed {
        return fixed_operation(endpoint, payload, hints);
    }
    let model = as_string(payload.get("model")).filter(|model| !model.is_empty());
    let entry = model.and_then(|model| pricing_lookup("xai", model));
    if matches!(entry, Some(PricingEntry::PerUnit(_))) {
        return evaluate_per_unit("xai", payload, PerUnitKey::Model, hints);
    }
    if let Some(model) = model {
        if let Some(estimate) = declared_route(model, entry, payload, hints)? {
            return Ok(estimate);
        }
    }
    Ok(heuristic_route(payload, hints))
}
