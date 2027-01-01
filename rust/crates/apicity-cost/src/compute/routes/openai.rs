//! OpenAI: the GPT Image models bill per image or per image token, every
//! other model per token.
//!
//! Any declared token count opts a request into declared usage, and a row
//! that bills cache writes, a long-context tier or per-modality rates
//! requires it. Without either, the chars/4 path runs.

use crate::compute::common::{failed, failed_with, heuristic_tokens};
use crate::compute::declared_usage::{
    evaluate_declared_usage, has_declared_usage, openai_pricing_problem, requires_declared_usage,
};
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::compute::token_rate::apply_token_rate;
use crate::error::CostError;
use crate::extract::{as_string, extract_openai};
use crate::pricing::{pricing_lookup, PricingEntry};
use crate::types::{CostEstimate, CostSource, EstimateRequest};

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    if let Some(problem) = openai_pricing_problem(payload, hints) {
        return Ok(failed_with(CostSource::DeclaredTokensTable, problem));
    }
    let model = as_string(payload.get("model")).filter(|model| !model.is_empty());
    let entry = model.and_then(|model| pricing_lookup("openai", model));
    if matches!(entry, Some(PricingEntry::PerUnit(_))) {
        return evaluate_per_unit("openai", payload, PerUnitKey::Model, hints);
    }
    let requires = entry
        .and_then(|entry| entry.tokens())
        .is_some_and(requires_declared_usage);
    if let Some(model) = model.filter(|_| has_declared_usage(hints) || requires) {
        return evaluate_declared_usage("openai", model, payload, hints, None);
    }
    let extract = match extract_openai(payload) {
        Ok(extract) => extract,
        Err(warnings) => return Ok(failed(CostSource::TokensHeuristicTable, warnings)),
    };
    Ok(apply_token_rate(
        "openai",
        &extract.model,
        heuristic_tokens(&extract.text),
        extract.max_output_tokens,
    ))
}
