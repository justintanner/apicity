//! Anthropic: token-billed. Hints of any kind switch the request from the
//! chars/4 heuristic to declared usage.

use crate::compute::common::{failed, heuristic_tokens};
use crate::compute::declared_usage::evaluate_declared_usage;
use crate::compute::token_rate::apply_token_rate;
use crate::error::CostError;
use crate::extract::extract_anthropic;
use crate::types::{CostEstimate, CostSource, EstimateRequest};

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let extract = match extract_anthropic(payload) {
        Ok(extract) => extract,
        Err(warnings) => return Ok(failed(CostSource::TokensHeuristicTable, warnings)),
    };
    if let Some(hints) = request.cost_hints.as_ref() {
        return evaluate_declared_usage("anthropic", &extract.model, payload, Some(hints), None);
    }
    Ok(apply_token_rate(
        "anthropic",
        &extract.model,
        heuristic_tokens(&extract.text),
        extract.max_output_tokens,
    ))
}
