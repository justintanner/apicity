//! A token row priced only from counts the caller declares
//! (`evaluateDeclaredTokens`): KIE's Gemini TTS models and the KIE chat
//! models that publish a token rate.
//!
//! Nothing is inferred from text, and both counts are required: an absent
//! output count fails closed and is not read as zero, because output is the
//! expensive side. A rate that publishes a cache-read or cache-write price
//! also requires that count. `inputTokens` stays the total; the cache counts
//! are disjoint subsets of it.

use serde_json::Value;

use crate::js;
use crate::pricing::TokenPricing;
use crate::types::{CostBreakdown, CostEstimate, CostHints, CostSource, CostUnit};

use super::common::{count_or_zero, estimate, hint, is_safe_count, unknown_tokens};

/// The names of the counts that are required and absent, and of those that
/// are present and not a non-negative safe integer.
#[derive(Default)]
struct CountProblems {
    missing: Vec<&'static str>,
    invalid: Vec<&'static str>,
}

impl CountProblems {
    fn consider(&mut self, value: Option<&Value>, required: bool, name: &'static str) {
        match value {
            None if required => self.missing.push(name),
            None => {}
            Some(value) if !is_safe_count(value) => self.invalid.push(name),
            Some(_) => {}
        }
    }

    fn any(&self) -> bool {
        !self.missing.is_empty() || !self.invalid.is_empty()
    }

    fn warnings(&self, provider: &str, key: &str) -> Vec<String> {
        let mut warnings: Vec<String> = Vec::new();
        if !self.missing.is_empty() {
            warnings.push(format!(
                "{provider} '{key}' is billed per token and the request carries no token count; pass {}. Characters are not tokens and no published conversion exists, so no estimate is quoted.",
                self.missing.join(" and ")
            ));
        }
        if !self.invalid.is_empty() {
            warnings.push(format!(
                "{} must be a non-negative integer",
                self.invalid.join(" and ")
            ));
        }
        warnings
    }
}

/// The four counts a declared-tokens estimate reads.
struct DeclaredCounts {
    input: f64,
    output: f64,
    cache_read: f64,
    cache_write: f64,
}

fn priced(entry: &TokenPricing, counts: &DeclaredCounts) -> CostEstimate {
    let rate = &entry.rate;
    let uncached = counts.input - counts.cache_read - counts.cache_write;
    let usd = (uncached * rate.input
        + counts.cache_read * rate.cache_read.unwrap_or(0.0)
        + counts.cache_write * rate.cache_write.unwrap_or(0.0)
        + counts.output * rate.output)
        / 1_000_000.0;
    let breakdown = CostBreakdown {
        input_tokens: Some(counts.input),
        output_tokens: Some(counts.output),
        unit: Some(CostUnit::Tokens),
        input_usd_per_million: Some(rate.input),
        output_usd_per_million: Some(rate.output),
        cache_read_input_tokens: rate.cache_read.map(|_| counts.cache_read),
        cache_read_usd_per_million: rate.cache_read,
        cache_write_input_tokens: rate.cache_write.map(|_| counts.cache_write),
        cache_write_usd_per_million: rate.cache_write,
        ..CostBreakdown::default()
    };
    estimate(
        CostSource::DeclaredTokensTable,
        usd,
        breakdown,
        &entry.source.as_of,
        Vec::new(),
    )
}

/// Price a token row from `hints.inputTokens`, `hints.outputTokens` and,
/// where the row has the rate, the two cache counts.
pub(crate) fn evaluate_declared_tokens(
    provider: &str,
    pricing_key: &str,
    entry: &TokenPricing,
    hints: Option<&CostHints>,
) -> CostEstimate {
    let rate = &entry.rate;
    let wants_cache_read = rate.cache_read.is_some();
    let wants_cache_write = rate.cache_write.is_some();
    let input_tokens = hint(hints, "inputTokens");
    let output_tokens = hint(hints, "outputTokens");
    let cache_read_tokens = hint(hints, "cacheReadInputTokens");
    let cache_write_tokens = hint(hints, "cacheWriteInputTokens");

    let mut problems = CountProblems::default();
    problems.consider(input_tokens, true, "costHints.inputTokens");
    problems.consider(output_tokens, true, "costHints.outputTokens");
    problems.consider(
        cache_read_tokens,
        wants_cache_read,
        "costHints.cacheReadInputTokens",
    );
    problems.consider(
        cache_write_tokens,
        wants_cache_write,
        "costHints.cacheWriteInputTokens",
    );
    let closed = |warnings: Vec<String>| unknown_tokens(&entry.source.as_of, warnings);
    if problems.any() {
        return closed(problems.warnings(provider, pricing_key));
    }
    let unpriced_cache = (!wants_cache_read && count_or_zero(cache_read_tokens) > 0.0)
        || (!wants_cache_write && count_or_zero(cache_write_tokens) > 0.0);
    if unpriced_cache {
        return closed(vec![format!(
            "{provider} '{pricing_key}' publishes no rate for the declared cached tokens; no estimate is quoted"
        )]);
    }
    let counts = DeclaredCounts {
        input: count_or_zero(input_tokens),
        output: count_or_zero(output_tokens),
        cache_read: if wants_cache_read {
            count_or_zero(cache_read_tokens)
        } else {
            0.0
        },
        cache_write: if wants_cache_write {
            count_or_zero(cache_write_tokens)
        } else {
            0.0
        },
    };
    if counts.cache_read + counts.cache_write > counts.input {
        return closed(vec![format!(
            "{provider} '{pricing_key}': costHints.cacheReadInputTokens + costHints.cacheWriteInputTokens ({}) exceed costHints.inputTokens ({})",
            js::number_to_string(counts.cache_read + counts.cache_write),
            js::number_to_string(counts.input)
        )]);
    }
    priced(entry, &counts)
}
