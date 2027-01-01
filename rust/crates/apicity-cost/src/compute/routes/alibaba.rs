//! Alibaba: the one provider that bills both ways. The Qwen chat models are
//! token-billed and priced per deployment scope; the image and video models
//! bill per image or per second and quote one scope each.
//!
//! The route follows the pricing row's own kind, so an unknown model still
//! reaches the token path and its warning.

use crate::compute::common::failed_with;
use crate::compute::declared_usage::evaluate_declared_usage;
use crate::compute::per_unit::{evaluate_per_unit_scoped, PerUnitKey, PerUnitOverride};
use crate::deployment::{
    alibaba_allowed_modalities, alibaba_media_entry, alibaba_scope, alibaba_token_entry,
    scoped_payload_problem, AlibabaDeployment, AlibabaMediaEntry, AlibabaScope,
};
use crate::error::CostError;
use crate::extract::{as_object, as_string};
use crate::js::JsonObject;
use crate::pricing::{pricing_lookup, PricingEntry};
use crate::types::{CostEstimate, CostHints, CostSource, EstimateRequest};

const TOKEN_PLAN_WARNING: &str = "Alibaba Token Plan meters plan credits. See Usage in Model Studio for actual consumption. A per-call USD rate is unavailable.";

/// The Token Plan has no per-call rate, and so no date of one either.
fn token_plan() -> CostEstimate {
    let mut estimate = failed_with(CostSource::PerUnitTable, TOKEN_PLAN_WARNING);
    estimate.rate_as_of = None;
    estimate
}

/// `{ ...result, notes: [...(result.notes ?? []), ...scope.notes] }`: an
/// estimate that was evaluated says what the scope was resolved from. One
/// that failed closed before evaluation is returned without notes.
fn with_scope_notes(mut result: CostEstimate, scope_notes: Vec<String>) -> CostEstimate {
    let mut notes = result.notes.take().unwrap_or_default();
    notes.extend(scope_notes);
    result.notes = Some(notes);
    result
}

/// A media model, priced per unit in the scope its row or scoped media rates
/// quote. The request body may be nested one level down, under
/// `payload.payload`.
fn media(
    model: &str,
    scope: AlibabaScope,
    request: &EstimateRequest,
    nested: Option<&JsonObject>,
    scope_notes: Vec<String>,
) -> Result<CostEstimate, CostError> {
    let scoped = match alibaba_media_entry(model, scope)? {
        Ok(AlibabaMediaEntry::Default) => PerUnitOverride::Default,
        Ok(AlibabaMediaEntry::Row(row)) => PerUnitOverride::Row(row),
        Ok(AlibabaMediaEntry::Rates(rates)) => PerUnitOverride::Rates(rates),
        Err(warning) => return Ok(failed_with(CostSource::PerUnitTable, warning)),
    };
    let payload = &request.payload;
    let per_unit_payload = match nested {
        Some(nested) if as_string(payload.get("model")).is_none() => nested,
        _ => payload,
    };
    evaluate_per_unit_scoped(
        "alibaba",
        per_unit_payload,
        PerUnitKey::Model,
        request.cost_hints.as_ref(),
        scoped,
    )
    .map(|result| with_scope_notes(result, scope_notes))
}

/// A token model, priced from declared usage at the scope's row.
fn tokens(
    model: &str,
    scope: AlibabaScope,
    payload: &JsonObject,
    hints: Option<&CostHints>,
    scope_notes: Vec<String>,
) -> Result<CostEstimate, CostError> {
    let allowed = alibaba_allowed_modalities(model);
    if let Some(problem) = scoped_payload_problem("alibaba", payload, hints, allowed) {
        return Ok(failed_with(CostSource::DeclaredTokensTable, problem));
    }
    match alibaba_token_entry(model, scope, payload, hints) {
        Ok(entry) => evaluate_declared_usage("alibaba", model, payload, hints, Some(&entry))
            .map(|result| with_scope_notes(result, scope_notes)),
        Err(warning) => Ok(failed_with(CostSource::DeclaredTokensTable, warning)),
    }
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let nested = as_object(payload.get("payload"));
    let model: &str = as_string(payload.get("model"))
        .or_else(|| as_string(nested.and_then(|nested| nested.get("model"))))
        .unwrap_or_default();
    let resolution = alibaba_scope(request.base_url.as_deref(), hints, model)?;
    let deployment = match resolution.scope {
        Ok(deployment) => deployment,
        Err(warning) => return Ok(failed_with(CostSource::DeclaredTokensTable, warning)),
    };
    if model.is_empty() {
        return Ok(failed_with(
            CostSource::DeclaredTokensTable,
            "alibaba: payload.model is required",
        ));
    }
    let AlibabaDeployment::Scope(scope) = deployment else {
        return Ok(token_plan());
    };
    let per_unit = matches!(
        pricing_lookup("alibaba", model),
        Some(PricingEntry::PerUnit(_))
    );
    if per_unit {
        media(model, scope, request, nested, resolution.notes)
    } else {
        tokens(model, scope, payload, hints, resolution.notes)
    }
}
