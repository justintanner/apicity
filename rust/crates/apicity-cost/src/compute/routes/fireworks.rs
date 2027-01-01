//! Fireworks: token-billed. Chat models are priced from declared usage, or
//! from the chars/4 heuristic with the request's output cap; embedding and
//! reranking models bill input tokens only.

use serde_json::Value;

use crate::compute::common::{
    failed, failed_with, heuristic_tokens, hint, hints_with, is_safe_count, is_zero,
};
use crate::compute::declared_usage::{evaluate_declared_usage, has_declared_usage};
use crate::compute::token_rate::no_output_cap_warning;
use crate::error::CostError;
use crate::extract::{as_string, extract_chat};
use crate::js::{self, JsonObject};
use crate::pricing::required_constant;
use crate::types::{CostEstimate, CostHints, CostSource, EstimateRequest};

/// The endpoints with a published price.
const PRICED_ENDPOINTS: [&str; 3] = ["chat", "embeddings", "rerank"];

/// `Object.hasOwn(FIREWORKS_EMBEDDING_RATES, model)`: an embedding or
/// reranking model, which bills input tokens only.
fn is_input_only(model: &str) -> bool {
    required_constant("fireworks", "FIREWORKS_EMBEDDING_RATES")
        .as_object()
        .is_some_and(|rates| rates.contains_key(model))
}

fn is_non_empty_text(value: &Value) -> bool {
    value.as_str().is_some_and(|text| !text.is_empty())
}

/// A non-empty list of token ids.
fn is_token_id_list(value: &Value) -> bool {
    value
        .as_array()
        .is_some_and(|ids| !ids.is_empty() && ids.iter().all(is_safe_count))
}

fn list_length(value: &Value) -> f64 {
    value.as_array().map_or(0.0, |items| items.len() as f64)
}

/// The tokens of a non-empty embedding input list: texts by chars/4, token
/// ids by count, lists of token ids by their total count.
fn list_tokens(items: &[Value]) -> Option<f64> {
    if items.iter().all(is_non_empty_text) {
        let texts = items.iter().filter_map(Value::as_str);
        return Some(texts.fold(0.0, |sum, text| sum + heuristic_tokens(text)));
    }
    if items.iter().all(is_safe_count) {
        return Some(items.len() as f64);
    }
    if items.iter().all(is_token_id_list) {
        return Some(items.iter().fold(0.0, |sum, ids| sum + list_length(ids)));
    }
    None
}

/// The input tokens of an embedding request, counted from `payload.input`.
fn embedding_tokens(input: Option<&Value>) -> Option<f64> {
    match input {
        Some(Value::String(text)) if !text.is_empty() => Some(heuristic_tokens(text)),
        Some(Value::Array(items)) if !items.is_empty() => list_tokens(items),
        _ => None,
    }
}

/// An estimate counted from the request's text is marked as a heuristic,
/// whatever it came to.
fn as_heuristic(mut estimate: CostEstimate) -> CostEstimate {
    estimate.source = CostSource::TokensHeuristicTable;
    estimate
}

/// An embedding or reranking model: no output tokens, and the input counted
/// from the request when the caller declares none.
fn input_only(
    model: &str,
    reranker: bool,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    let declared_output = hint(hints, "outputTokens");
    if declared_output.is_some() && !is_zero(declared_output) {
        return Ok(failed_with(
            CostSource::DeclaredTokensTable,
            "fireworks: embedding/rerank outputTokens must be 0",
        ));
    }
    if has_declared_usage(hints) {
        let declared = hints_with(hints, vec![("outputTokens", Value::from(0))]);
        return evaluate_declared_usage("fireworks", model, payload, Some(&declared), None);
    }
    if reranker {
        return Ok(failed_with(
            CostSource::DeclaredTokensTable,
            "fireworks: pass costHints.inputTokens for reranking; model-specific query/document template tokens cannot be counted from text alone",
        ));
    }
    let Some(tokens) = embedding_tokens(payload.get("input")) else {
        return Ok(failed_with(
            CostSource::DeclaredTokensTable,
            "fireworks: pass costHints.inputTokens or non-empty embedding input",
        ));
    };
    let counted = hints_with(
        hints,
        vec![
            ("inputTokens", js::number_value(tokens)),
            ("outputTokens", Value::from(0)),
        ],
    );
    evaluate_declared_usage("fireworks", model, payload, Some(&counted), None).map(as_heuristic)
}

/// A chat model with no declared usage: chars/4 for the input and the
/// request's output cap for the output.
fn chat_heuristic(
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    let extract = match extract_chat("fireworks", payload) {
        Ok(extract) => extract,
        Err(warnings) => return Ok(failed(CostSource::TokensHeuristicTable, warnings)),
    };
    let counted = hints_with(
        hints,
        vec![
            (
                "inputTokens",
                js::number_value(heuristic_tokens(&extract.text)),
            ),
            (
                "outputTokens",
                js::number_value(extract.max_output_tokens.unwrap_or(0.0)),
            ),
            ("cacheReadInputTokens", Value::from(0)),
        ],
    );
    let mut result = evaluate_declared_usage("fireworks", model, payload, Some(&counted), None)
        .map(as_heuristic)?;
    if extract.max_output_tokens.is_none() {
        result.warnings.push(no_output_cap_warning());
    }
    Ok(result)
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let endpoint = request.endpoint.as_deref();
    let Some(model) = as_string(payload.get("model")).filter(|model| !model.is_empty()) else {
        return Ok(failed_with(
            CostSource::TokensHeuristicTable,
            "fireworks: payload.model is required",
        ));
    };
    if let Some(endpoint) = endpoint.filter(|endpoint| !PRICED_ENDPOINTS.contains(endpoint)) {
        return Ok(failed_with(
            CostSource::PerUnitTable,
            format!("fireworks: no published price for endpoint '{endpoint}' and model '{model}'"),
        ));
    }
    let input_only_model = is_input_only(model);
    let reranker = model.ends_with("/qwen3-reranker-8b");
    let mismatched = match endpoint {
        Some("chat") => input_only_model,
        Some("embeddings") => !input_only_model,
        Some("rerank") => !reranker,
        _ => false,
    };
    if let Some(endpoint) = endpoint.filter(|_| mismatched) {
        return Ok(failed_with(
            CostSource::DeclaredTokensTable,
            format!(
                "fireworks: model '{model}' has no published rate for {endpoint}; a model-specific price is required"
            ),
        ));
    }
    if input_only_model {
        return input_only(model, reranker, payload, hints);
    }
    if has_declared_usage(hints) {
        return evaluate_declared_usage("fireworks", model, payload, hints, None);
    }
    chat_heuristic(model, payload, hints)
}
