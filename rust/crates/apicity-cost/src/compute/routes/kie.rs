//! KIE: per-unit for every media model; Gemini TTS and the chat models that
//! publish a token rate bill per token.
//!
//! The route follows the pricing row's own kind, so the table stays the one
//! place that says which models bill which way.

use serde_json::Value;

use crate::compute::common::{failed_with, has_tools, hint, is_set_flag, is_text, service_tier};
use crate::compute::declared_tokens::evaluate_declared_tokens;
use crate::compute::declared_usage::evaluate_declared_usage;
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::error::CostError;
use crate::extract::as_string;
use crate::js::JsonObject;
use crate::pricing::{pricing_lookup, PricingEntry, TokenPricing};
use crate::types::{CostEstimate, CostHints, CostSource, EstimateRequest};

/// `{ inputTokens: hints?.inputTokens, outputTokens: hints?.outputTokens }`:
/// Gemini TTS predates chat pricing and reads these two counts only.
fn input_output_hints(hints: Option<&CostHints>) -> CostHints {
    ["inputTokens", "outputTokens"]
        .into_iter()
        .filter_map(|field| hint(hints, field).map(|value| (field, value.clone())))
        .fold(CostHints::new(), |hints, (field, value)| {
            hints.with(field, value)
        })
}

/// `payload.input.output_format === "svg"`.
fn asks_for_svg(payload: &JsonObject) -> bool {
    payload
        .get("input")
        .and_then(Value::as_object)
        .and_then(|input| input.get("output_format"))
        .and_then(Value::as_str)
        == Some("svg")
}

/// A token row, priced only from the counts the caller declares.
fn tokens(
    pricing_key: &str,
    entry: &TokenPricing,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    if pricing_key.starts_with("google/gemini-") && pricing_key.ends_with("-tts") {
        let declared = input_output_hints(hints);
        return Ok(evaluate_declared_tokens(
            "kie",
            pricing_key,
            entry,
            Some(&declared),
        ));
    }
    let tier = service_tier(payload, hints);
    let uplifted_tier = tier.is_some() && !is_text(tier, "default") && !is_text(tier, "auto");
    if uplifted_tier || is_set_flag(hint(hints, "regionalProcessing")) {
        return Ok(failed_with(
            CostSource::DeclaredTokensTable,
            "kie: only standard processing is priced; tier, batch or regional uplifts are not bundled",
        ));
    }
    // GPT Image 2.6 bills text and image tokens at different rates, so it is
    // priced only from declared modality usage.
    if entry.modality_rates.is_some() {
        let mut result = evaluate_declared_usage("kie", pricing_key, payload, hints, Some(entry))?;
        if asks_for_svg(payload) {
            result.warnings.push(
                "kie: SVG output also bills the svg.model author's input and output tokens, which this estimate does not include"
                    .to_string(),
            );
        }
        return Ok(result);
    }
    let mut result = evaluate_declared_tokens("kie", pricing_key, entry, hints);
    if has_tools(payload) {
        result
            .warnings
            .push("kie: tool fees are not included in this token estimate".to_string());
    }
    Ok(result)
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let endpoint = request.endpoint.as_deref();
    let pricing_key = endpoint
        .or_else(|| as_string(payload.get("model")))
        .or_else(|| as_string(payload.get("model_id")))
        .filter(|key| !key.is_empty());
    let entry = pricing_key.and_then(|key| pricing_lookup("kie", key).map(|entry| (key, entry)));
    if let Some((key, PricingEntry::Tokens(row))) = entry {
        return tokens(key, row, payload, hints);
    }
    evaluate_per_unit("kie", payload, PerUnitKey::Endpoint(endpoint), hints)
}
