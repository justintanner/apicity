//! `computeEstimate`: a local USD estimate for one request.
//!
//! `routes` sends a request to the rules of its provider. A token-billed
//! model is priced from the length of its text (`token_rate`) or from the
//! usage the caller declares (`declared_usage`, `declared_tokens`), a
//! per-unit model by its pricing row's own rules (`per_unit`), and the few
//! rules a pricing module exports as functions are called through
//! `script_calls`. This file is the entry point: it adds what holds for every
//! route of a provider.

mod common;
mod declared_tokens;
mod declared_usage;
mod per_unit;
mod routes;
mod script_calls;
mod token_rate;

use crate::error::CostError;
use crate::pricing::required_constant;
use crate::types::{CostEstimate, EstimateRequest};

use self::common::unique_in_order;
use self::declared_usage::openai_warnings;

pub use self::declared_usage::evaluate_declared_usage;

/// Every ElevenLabs estimate that prices something says which list it is from.
fn with_list_note(estimate: CostEstimate) -> CostEstimate {
    if estimate.zero_reason.is_some() {
        return estimate;
    }
    let note = required_constant("elevenlabs", "ELEVENLABS_LIST_NOTE")
        .as_str()
        .unwrap_or_default();
    CostEstimate {
        notes: Some(vec![note.to_string()]),
        ..estimate
    }
}

/// An OpenAI request with tools warns about their fees on every route, once.
fn with_tool_warnings(estimate: CostEstimate, request: &EstimateRequest) -> CostEstimate {
    let added = openai_warnings(&request.payload);
    if added.is_empty() {
        return estimate;
    }
    let mut warnings = estimate.warnings;
    warnings.extend(added);
    CostEstimate {
        warnings: unique_in_order(warnings),
        ..estimate
    }
}

/// A local USD estimate for one request. No network.
///
/// A request the tables cannot price comes back as `usd: 0` with warnings.
/// An error is what the TypeScript throws: a provider it does not handle, or
/// a pricing rule that tripped over the payload.
pub fn compute_estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let estimate = routes::compute_estimate_base(request)?;
    Ok(match request.provider.as_str() {
        "elevenlabs" => with_list_note(estimate),
        "openai" => with_tool_warnings(estimate, request),
        _ => estimate,
    })
}
