//! The provider switch (`computeEstimateBase`): one route per provider.
//!
//! A route reads the request the way its provider bills: token-billed models
//! go to the chars/4 heuristic or to declared usage, per-unit models to the
//! pricing row's own rules, and a provider that bills both ways routes on the
//! row's kind, so the tables stay the one place that says which is which.

mod alibaba;
mod anthropic;
mod bach;
mod coding;
mod elevenlabs;
mod fal;
mod fireworks;
mod google;
mod kie;
mod openai;
mod s3;
mod simple;
mod x;
mod xai;

use serde_json::Value;

use crate::error::CostError;
use crate::js;
use crate::types::{CostEstimate, EstimateRequest};

/// The error for a provider no route handles, naming the whole request as
/// `JSON.stringify` writes it.
fn unhandled(request: &EstimateRequest) -> CostError {
    let written = serde_json::to_value(request).unwrap_or(Value::Null);
    CostError::new(format!(
        "computeEstimate: unhandled request {}",
        js::json_stringify(&written)
    ))
}

/// The estimate of one request, before the notes and warnings that
/// `compute_estimate` adds for every route of a provider.
pub(super) fn compute_estimate_base(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    match request.provider.as_str() {
        "xai" => xai::estimate(request),
        "openai" => openai::estimate(request),
        "anthropic" => anthropic::estimate(request),
        "alibaba" => alibaba::estimate(request),
        "google" => google::estimate(request),
        "fireworks" => fireworks::estimate(request),
        "kimicoding" | "zaicoding" => coding::estimate(request),
        "quo" => simple::quo(request),
        "kie" => kie::estimate(request),
        "elevenlabs" => elevenlabs::estimate(request),
        "fal" => fal::estimate(request),
        "machgen" => simple::machgen(request),
        "nunchux" => simple::nunchux(request),
        "googleflow" => simple::googleflow(request),
        "wavespeed" => simple::wavespeed(request),
        "agnes" => simple::agnes(request),
        "bach" => bach::estimate(request),
        "s3" => s3::estimate(request),
        "x" => x::estimate(request),
        "free-media-upload" => Ok(simple::free_media_upload()),
        _ => Err(unhandled(request)),
    }
}
