//! The chars/4 path: a token row's rate applied to counts estimated from
//! the request's text (`applyTokenRate`).

use crate::pricing::{pricing_lookup, PricingEntry, PRICING_AS_OF};
use crate::types::{CostBreakdown, CostEstimate, CostSource, CostUnit};

use super::common::{estimate, model_not_found};

const NO_OUTPUT_CAP: &str = "maxOutputTokens not provided; output cost not included in estimate";

/// The counts without a rate: what a missing or per-unit row leaves.
fn counts_only(input_tokens: f64, output_tokens: f64) -> CostBreakdown {
    CostBreakdown {
        input_tokens: Some(input_tokens),
        output_tokens: Some(output_tokens),
        unit: Some(CostUnit::Tokens),
        ..CostBreakdown::default()
    }
}

/// Why the token path has no rate for this model. A per-unit row reaching
/// the token path means the provider has no per-unit route: say that, and do
/// not blame the caller for an argument that would not help.
fn no_token_row(provider: &str, model: &str, entry_exists: bool) -> String {
    if entry_exists {
        return format!(
            "{provider} '{model}' is per-unit billed but '{provider}' has no per-unit route in computeEstimate"
        );
    }
    model_not_found(provider, model)
}

/// Price `input_tokens` and the request's output cap at the model's token
/// rate. Without a cap the output side is left out and a warning says so.
pub(crate) fn apply_token_rate(
    provider: &str,
    model: &str,
    input_tokens: f64,
    max_output_tokens: Option<f64>,
) -> CostEstimate {
    let entry = pricing_lookup(provider, model);
    let mut warnings: Vec<String> = Vec::new();
    let output_tokens = max_output_tokens.unwrap_or(0.0);
    if max_output_tokens.is_none() {
        warnings.push(NO_OUTPUT_CAP.to_string());
    }
    let source = CostSource::TokensHeuristicTable;
    let Some(PricingEntry::Tokens(row)) = entry else {
        warnings.push(no_token_row(provider, model, entry.is_some()));
        return estimate(
            source,
            0.0,
            counts_only(input_tokens, output_tokens),
            PRICING_AS_OF,
            warnings,
        );
    };
    let rate = &row.rate;
    let usd = (input_tokens * rate.input + output_tokens * rate.output) / 1_000_000.0;
    let breakdown = CostBreakdown {
        input_usd_per_million: Some(rate.input),
        output_usd_per_million: Some(rate.output),
        ..counts_only(input_tokens, output_tokens)
    };
    estimate(source, usd, breakdown, &row.source.as_of, warnings)
}

/// The warning `apply_token_rate` adds when the request has no output cap.
pub(crate) fn no_output_cap_warning() -> String {
    NO_OUTPUT_CAP.to_string()
}
