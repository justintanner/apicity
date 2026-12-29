//! Pricing a MachGen upscale with MachGen's own quote (`machgen-quote.ts`).
//!
//! A Topaz upscale bills vendor credits that depend on its source's frames
//! and resolution, not on anything in the request. The bundled table
//! therefore has no Topaz rate, and
//! [`crate::compute::compute_estimate`] fails closed.
//!
//! MachGen prices the exact request with `POST /api/v0/upscale/quote`. The
//! quote is free and creates no task, and a recorded Topaz upscale billed
//! exactly its quote. MachGen's REST docs do not list the endpoint, so
//! MachGen may change it without notice.
//!
//! As with [`crate::fal_dynamic`], the network stays with the caller: this
//! module takes the quote as a closure and performs no I/O. The TypeScript
//! resolver is `async` only because it awaits that injected call; the crate
//! has no async runtime, so the closure here is an ordinary one that returns
//! the parsed response or the failure's message.

use crate::compute::compute_estimate;
use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::js_value::JsValue;
use crate::pricing;
use crate::types::{CostBreakdown, CostEstimate, CostHints, CostSource, Currency, EstimateRequest};

/// Micro-dollars in a dollar: the quote's `cost_micros` is in millionths.
const MICROS_PER_USD: f64 = 1e6;

/// MachGen's quote response as it was parsed: `JsValue::from_json(&body)`.
///
/// Kept as the value that arrived because a malformed answer is part of the
/// resolver's job: it degrades to the local estimate with a warning. This
/// module reads `cost_micros` and nothing else.
pub type MachGenUpscaleQuote = JsValue;

/// Options for [`resolve_machgen_upscale_estimate`].
#[derive(Debug, Clone, Copy, Default)]
pub struct ResolveMachGenUpscaleEstimateOptions<'a> {
    /// Cost-only hints, forwarded to the local path.
    pub hints: Option<&'a CostHints>,
}

/// `String(payload.model)`: the model as the TypeScript writes it into a
/// table lookup and a warning, whatever its type; a missing one is the text
/// `undefined`.
fn model_text(payload: &JsonObject) -> String {
    payload
        .get("model")
        .map_or_else(|| "undefined".to_string(), js::to_js_string)
}

/// Whether MachGen's quote, rather than the bundled table, prices a request:
/// an `UPSCALE` on a model the table has no rates for, such as the Topaz
/// upscalers. MiniMax-H3's upscale is priced locally.
pub fn is_machgen_quote_priced(payload: &JsonObject) -> bool {
    let is_upscale = payload
        .get("task_type")
        .and_then(|task_type| task_type.as_str())
        .is_some_and(|task_type| task_type == "UPSCALE");
    is_upscale && pricing::pricing_entry("machgen", &model_text(payload)).is_none()
}

fn with_warning(estimate: CostEstimate, warning: String) -> CostEstimate {
    let mut warnings = estimate.warnings;
    warnings.push(warning);
    CostEstimate {
        warnings,
        ..estimate
    }
}

/// The quote's cost in micro-dollars, when it is a finite amount of at
/// least zero.
fn usable_micros(answer: &MachGenUpscaleQuote) -> Option<f64> {
    answer
        .get("cost_micros")
        .as_number()
        .filter(|micros| micros.is_finite() && *micros >= 0.0)
}

fn quoted_estimate(micros: f64) -> CostEstimate {
    CostEstimate {
        usd: micros / MICROS_PER_USD,
        currency: Currency::Usd,
        source: CostSource::PerUnitTable,
        breakdown: CostBreakdown::default(),
        // MachGen priced this request now, not as of a table pull.
        rate_as_of: None,
        warnings: Vec::new(),
        notes: None,
        zero_reason: None,
    }
}

/// Resolve a MachGen estimate, asking MachGen's quote only where the bundled
/// table has no rate ([`is_machgen_quote_priced`]). Every other request
/// falls through to `compute_estimate` unchanged and never reaches the
/// quote.
///
/// The quote's `cost_micros` becomes the estimate, in USD, with no warning.
/// A failed or malformed answer degrades to the local `usd: 0` plus a
/// warning that names it, and is not an error: an estimate is advisory.
///
/// `quote` is MachGen's quote call: it gets the payload to quote and returns
/// the parsed response, or the failure's message. An error from this
/// function is what the TypeScript throws: a pricing rule that tripped over
/// the payload.
pub fn resolve_machgen_upscale_estimate(
    payload: &JsonObject,
    quote: impl FnOnce(&JsonObject) -> Result<MachGenUpscaleQuote, String>,
    options: ResolveMachGenUpscaleEstimateOptions<'_>,
) -> Result<CostEstimate, CostError> {
    let local = compute_estimate(&EstimateRequest {
        provider: "machgen".to_string(),
        payload: payload.clone(),
        endpoint: None,
        base_url: None,
        cost_hints: options.hints.cloned(),
    })?;
    if !is_machgen_quote_priced(payload) {
        return Ok(local);
    }
    let model = model_text(payload);
    let answer = match quote(payload) {
        Ok(answer) => answer,
        Err(message) => {
            return Ok(with_warning(
                local,
                format!("MachGen upscale quote failed for '{model}': {message}"),
            ));
        }
    };
    let Some(micros) = usable_micros(&answer) else {
        return Ok(with_warning(
            local,
            format!("MachGen upscale quote for '{model}' returned no usable cost_micros"),
        ));
    };
    Ok(quoted_estimate(micros))
}
