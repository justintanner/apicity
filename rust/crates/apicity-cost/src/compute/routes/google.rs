//! Google: the video and image generators bill per unit; the Gemini models
//! bill per token and are priced from declared usage only.
//!
//! The bundled token rates are those of global express mode, and of the
//! multi-region hosts for the models listed there. A `baseURL` that names
//! any other region fails closed.

use serde_json::Value;

use crate::compute::common::failed_with;
use crate::compute::declared_usage::evaluate_declared_usage;
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::deployment::{parse_base_url, scoped_payload_problem, AllowedScopedModalities};
use crate::error::CostError;
use crate::extract::as_string;
use crate::pricing::{pricing_lookup, required_constant, PricingEntry, TokenPricing};
use crate::types::{CostEstimate, CostSource, EstimateRequest};

/// `pathname.match(/\/locations\/([^/]+)/)?.[1]`: the first path segment
/// that follows `/locations/` and is not empty.
fn location_of(pathname: &str) -> Option<&str> {
    const MARKER: &str = "/locations/";
    pathname.match_indices(MARKER).find_map(|(index, _)| {
        let rest = &pathname[index + MARKER.len()..];
        let end = rest.find('/').unwrap_or(rest.len());
        (end > 0).then(|| &rest[..end])
    })
}

/// `hostname.match(/^aiplatform\.(us|eu)\.rep\.googleapis\.com$/)?.[1]`.
fn rep_location_of(hostname: &str) -> Option<&str> {
    hostname
        .strip_prefix("aiplatform.")
        .and_then(|rest| rest.strip_suffix(".rep.googleapis.com"))
        .filter(|location| matches!(*location, "us" | "eu"))
}

/// Whether the model is priced on the multi-region host of `location`.
fn is_multi_region_model(model: &str, location: &str) -> bool {
    required_constant("google", "GOOGLE_MULTI_REGION_MODELS")
        .as_object()
        .and_then(|models| models.get(model))
        .and_then(Value::as_array)
        .is_some_and(|locations| {
            locations
                .iter()
                .any(|allowed| allowed.as_str() == Some(location))
        })
}

/// Why the bundled rates do not price a request sent to `base_url`, if they
/// do not.
fn base_url_problem(base_url: &str, model: &str) -> Option<&'static str> {
    let Some(url) = parse_base_url(base_url) else {
        return Some("google: invalid baseURL");
    };
    let location = location_of(&url.pathname);
    let is_global =
        url.hostname == "aiplatform.googleapis.com" && matches!(location, None | Some("global"));
    let is_allowed_multi_region = rep_location_of(&url.hostname).is_some_and(|rep_location| {
        is_multi_region_model(model, rep_location)
            && location.is_none_or(|location| location == rep_location)
    });
    (!is_global && !is_allowed_multi_region).then_some(
        "google: baseURL region is not bundled; only global express mode and listed multi-region models are priced",
    )
}

/// The modalities the model's row prices apart from text.
fn allowed_modalities(row: Option<&TokenPricing>) -> AllowedScopedModalities {
    let rates = row.and_then(|row| row.modality_rates.as_ref());
    AllowedScopedModalities {
        image: rates.is_some_and(|rates| rates.image.is_some()),
        audio: rates.is_some_and(|rates| rates.audio.is_some()),
        video: rates.is_some_and(|rates| rates.video.is_some()),
    }
}

/// The note that says which published rate card priced the request.
fn rates_note(row: Option<&TokenPricing>, allowed: AllowedScopedModalities) -> String {
    let audio_output = row
        .and_then(|row| row.modality_rates.as_ref())
        .and_then(|rates| rates.audio.as_ref())
        .is_some_and(|audio| audio.output.is_some());
    let as_of = row.map_or("", |row| row.source.as_of.as_str());
    if allowed.video && audio_output {
        return format!(
            "Google Live API Non-global text/audio/image/video rates, snapshot {as_of}."
        );
    }
    if allowed.video {
        return "Google Standard global multimodal video/image/text rates, snapshot 2026-11-22."
            .to_string();
    }
    if allowed.image {
        return "Google Standard global multimodal image/text rates, snapshot 2026-11-21."
            .to_string();
    }
    if allowed.audio && audio_output {
        return format!(
            "Google text-input/audio-output (TTS) rates, snapshot {as_of}; promotional rates have a dated expiry in the bundled table."
        );
    }
    if allowed.audio && row.is_some() {
        return format!("Google audio-input/text-output list rates, snapshot {as_of}.");
    }
    "Google Standard global text rates, snapshot 2026-11-04; introductory prices have dated expiry in the bundled table."
        .to_string()
}

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let hints = request.cost_hints.as_ref();
    let model: &str = request
        .endpoint
        .as_deref()
        .or_else(|| as_string(payload.get("model")))
        .unwrap_or_default();
    let entry = pricing_lookup("google", model);
    if matches!(entry, Some(PricingEntry::PerUnit(_))) {
        return evaluate_per_unit("google", payload, PerUnitKey::Endpoint(Some(model)), hints);
    }
    let region_problem = request
        .base_url
        .as_deref()
        .and_then(|base_url| base_url_problem(base_url, model));
    if let Some(problem) = region_problem {
        return Ok(failed_with(CostSource::DeclaredTokensTable, problem));
    }
    let row = entry.and_then(|entry| entry.tokens());
    let allowed = allowed_modalities(row);
    if let Some(problem) = scoped_payload_problem("google", payload, hints, allowed) {
        return Ok(failed_with(CostSource::DeclaredTokensTable, problem));
    }
    let mut result = evaluate_declared_usage("google", model, payload, hints, None)?;
    result
        .notes
        .get_or_insert_with(Vec::new)
        .push(rates_note(row, allowed));
    Ok(result)
}
