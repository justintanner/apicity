//! Kimi Coding and Z.ai Coding: flat coding plans that bill nothing per
//! call. The estimate is a list-price comparison, and every answer says so.

use crate::anthropic_cache::{anthropic_cache_ttl_of_payload, AnthropicCacheTtl};
use crate::compute::common::{failed, failed_with, heuristic_tokens};
use crate::compute::declared_usage::evaluate_declared_usage;
use crate::compute::token_rate::apply_token_rate;
use crate::error::CostError;
use crate::extract::extract_chat;
use crate::pricing::{pricing_lookup, PricingEntry};
use crate::types::{CostEstimate, CostSource, EstimateRequest};

/// The Kimi models whose list key is no longer documented.
const KIMI_UNDOCUMENTED: [&str; 2] = ["kimi-k2", "kimi-k2.5"];

fn with_notes(mut estimate: CostEstimate, notes: Vec<String>) -> CostEstimate {
    estimate.notes = Some(notes);
    estimate
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let provider = request.provider.as_str();
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let extract = match extract_chat(provider, payload) {
        Ok(extract) => extract,
        Err(warnings) => return Ok(failed(CostSource::TokensHeuristicTable, warnings)),
    };
    let model = extract.model.as_str();
    let entry = pricing_lookup(provider, model);
    let notes = vec![format!(
        "{provider}: list-price comparison only; the coding plan bills 0 per call, never use this as an actual charge"
    )];
    let kimi = provider == "kimicoding";
    let Some(entry) = entry.filter(|_| !(kimi && KIMI_UNDOCUMENTED.contains(&model))) else {
        let closed = failed_with(
            CostSource::TokensHeuristicTable,
            format!("{provider}: no documented current list key for model '{model}'"),
        );
        return Ok(with_notes(closed, notes));
    };
    // Kimi's TTL split is not part of the Anthropic-only hint contract.
    if kimi && anthropic_cache_ttl_of_payload(payload) != AnthropicCacheTtl::FiveMinutes {
        let closed = failed_with(
            CostSource::DeclaredTokensTable,
            "kimicoding: 1h cache TTL comparison is not bundled",
        );
        return Ok(with_notes(closed, notes));
    }
    let bills_cache_writes = match entry {
        PricingEntry::Tokens(row) => row.rate.cache_write.is_some(),
        _ => false,
    };
    let result = if hints.is_some() || bills_cache_writes {
        evaluate_declared_usage(provider, model, payload, hints, None)?
    } else {
        apply_token_rate(
            provider,
            model,
            heuristic_tokens(&extract.text),
            extract.max_output_tokens,
        )
    };
    Ok(with_notes(result, notes))
}
