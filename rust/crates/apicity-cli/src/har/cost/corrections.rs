//! What a rate would have to be for the bills to be right. Port of
//! `har-cost-corrections.ts`.

use std::collections::HashMap;

use apicity_cost::js_value::JsValue;
use apicity_cost::pricing::{PerUnitRow, TokenPricing, TokenRate};
use apicity_cost::{CostActual, CostError, CostHints};
use apicity_har::js::json::cmp_utf16;
use serde::Serialize;
use serde_json::{Map, Value};

use crate::har::cost::numbers::significant;
use crate::har::values::sorted_unique;
use crate::json_text::quote;

/// How closely calls must agree, and how far a rate may be from its bills.
const AGREEMENT: f64 = 0.01;
const PER_MILLION: f64 = 1_000_000.0;
/// One call can be a promotion or a hand-written fixture. It can fill an
/// empty rate, but it cannot overturn a published one.
const CALLS_TO_CHANGE_A_RATE: usize = 2;
/// KIE rounds a chat charge to 0.01 credit (0.00005 USD), so a solved part
/// under 100 of those steps moves by over 1% on rounding alone.
const KIE_SMALLEST_SOLVED_USD: f64 = 0.005;
const STANDARD_TIERS: [&str; 3] = ["default", "auto", "standard"];

/// One row of a rate table.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct RowKey {
    pub provider: String,
    pub pricing_key: String,
}

impl RowKey {
    pub fn new(provider: &str, pricing_key: &str) -> Self {
        Self {
            provider: provider.to_string(),
            pricing_key: pricing_key.to_string(),
        }
    }
}

/// One call's answer to "what would this rate have to be?".
#[derive(Debug, Clone, PartialEq)]
pub struct RateVote {
    pub row: RowKey,
    field: String,
    unit: String,
    current: Option<f64>,
    implied: f64,
    file: String,
}

/// A vote, or word that this rate's row cannot be trusted, or neither.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Solved {
    pub vote: Option<RateVote>,
    pub is_contradicted: bool,
}

impl Solved {
    fn nothing() -> Self {
        Self::default()
    }

    fn contradicted(is_contradicted: bool) -> Self {
        Self {
            vote: None,
            is_contradicted,
        }
    }
}

/// A rate that enough calls agree on.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Proposal {
    pub provider: String,
    pub pricing_key: String,
    pub field: String,
    pub unit: String,
    pub current: Option<f64>,
    pub implied: f64,
    pub calls: usize,
    pub files: Vec<String>,
}

/// The charge to solve from, or `None` if the call cannot speak for a rate.
/// A zero charge is a failed task or a promotion. A fee or a tier of its own
/// bills more than the rates in the equation, which solving would absorb.
fn stated_of(actual: &CostActual) -> Option<f64> {
    let has_fee = actual
        .uncovered_charge
        .as_ref()
        .is_some_and(|charge| !charge.is_empty());
    let tier = actual
        .service_tier
        .as_deref()
        .filter(|tier| !tier.is_empty());
    if has_fee || tier.is_some_and(|tier| !STANDARD_TIERS.contains(&tier)) {
        return None;
    }
    actual
        .stated_list_usd
        .or(actual.stated_usd)
        .filter(|stated| *stated > 0.0)
}

/// So many tokens at one rate, which may be the unknown.
struct TokenPart {
    field: &'static str,
    count: f64,
    rate: Option<f64>,
    /// A cached read never costs more than the input it replaces, and the
    /// dearest published write is twice the input. A solve beyond that means
    /// the known rates or a fee are off.
    most_of_input: f64,
}

fn token_parts(actual: &CostActual, rate: &TokenRate) -> Option<Vec<TokenPart>> {
    let usage = &actual.usage;
    let (input, output) = (usage.input_tokens?, usage.output_tokens?);
    let cached = usage.cache_read_input_tokens.unwrap_or(0.0);
    let written = usage.cache_write_input_tokens.unwrap_or(0.0);
    let one_hour = usage.cache_write_1h_input_tokens.unwrap_or(0.0);
    // Input counts its cached and written subsets, so less than those is
    // unreadable.
    if input < cached + written || one_hour < 0.0 || one_hour > written {
        return None;
    }
    let part = |field, count, rate, most_of_input| TokenPart {
        field,
        count,
        rate,
        most_of_input,
    };
    let write_field = match rate.cache_write_5m {
        None => "cacheWrite",
        Some(_) => "cacheWrite5m",
    };
    Some(vec![
        part("input", input - cached - written, Some(rate.input), 1.0),
        part("output", output, Some(rate.output), 1.0),
        part("cacheRead", cached, rate.cache_read, 1.0),
        part(
            write_field,
            written - one_hour,
            rate.cache_write.or(rate.cache_write_5m),
            2.0,
        ),
        part("cacheWrite1h", one_hour, rate.cache_write_1h, 2.0),
    ])
}

/// Tokens that bill at a rate this equation does not hold.
fn has_other_modalities(actual: &CostActual) -> bool {
    let usage = &actual.usage;
    [
        usage.audio_input_tokens,
        usage.image_input_tokens,
        usage.audio_output_tokens,
        usage.image_output_tokens,
    ]
    .iter()
    .any(|count| count.is_some_and(|count| count != 0.0))
}

/// Solve (stated - known parts) / count when one token rate is unknown.
///
/// A call with no unknown rate proves nothing, but if its known rates miss
/// the stated charge one of them is wrong, and nothing solved against them
/// can be trusted.
pub fn token_vote(actual: &CostActual, entry: &TokenPricing, row: &RowKey, file: &str) -> Solved {
    let Some(stated) = stated_of(actual) else {
        return Solved::nothing();
    };
    let has_other_rates = entry.long_context.is_some() || entry.modality_rates.is_some();
    if has_other_rates || has_other_modalities(actual) {
        return Solved::nothing();
    }
    let Some(parts) = token_parts(actual, &entry.rate) else {
        return Solved::nothing();
    };
    let counted: Vec<&TokenPart> = parts.iter().filter(|part| part.count > 0.0).collect();
    let known = counted.iter().fold(0.0, |usd, part| {
        usd + (part.count * part.rate.unwrap_or(0.0)) / PER_MILLION
    });
    let unknown: Vec<&&TokenPart> = counted.iter().filter(|part| part.rate.is_none()).collect();
    let part = match unknown.as_slice() {
        [] => return Solved::contradicted((stated - known).abs() > stated * AGREEMENT),
        [part] => part,
        _ => return Solved::nothing(),
    };
    let solved = stated - known;
    if row.provider == "kie" && solved < KIE_SMALLEST_SOLVED_USD {
        return Solved::nothing();
    }
    let implied = (solved / part.count) * PER_MILLION;
    if implied < 0.0 || implied > entry.rate.input * part.most_of_input {
        return Solved::contradicted(true);
    }
    Solved {
        is_contradicted: false,
        vote: Some(RateVote {
            row: row.clone(),
            field: part.field.to_string(),
            unit: "USD per 1M tokens".to_string(),
            current: None,
            implied,
            file: file.to_string(),
        }),
    }
}

/// The variant of a per-unit row a request selects: its selectors' values,
/// an empty one joining no key. `None` when a required one finds nothing.
fn variant_of(
    entry: &PerUnitRow,
    payload: &Map<String, Value>,
    hints: Option<&CostHints>,
) -> Result<Option<String>, CostError> {
    let mut parts: Vec<String> = Vec::new();
    for (index, selector) in entry.select.iter().enumerate() {
        let value = entry.pick(index, payload, hints)?;
        if selector.required && value.is_undefined() {
            return Ok(None);
        }
        if value.truthy() {
            parts.push(value.to_js_string());
        }
    }
    Ok(Some(parts.join("|")))
}

fn has_items(value: &JsValue) -> bool {
    value.as_array().is_some_and(|items| !items.is_empty())
}

/// A per-unit row has one rate per variant, so that rate is the only
/// unknown. The table counts the units: only it knows that a reference video
/// bills its read seconds, and it refuses a request it cannot count. Seconds
/// an answer reports reach it as the same hint the estimator takes.
pub fn unit_vote(
    actual: &CostActual,
    entry: &PerUnitRow,
    payload: Option<&Map<String, Value>>,
    row: &RowKey,
    file: &str,
) -> Result<Solved, CostError> {
    let (Some(stated), Some(payload)) = (stated_of(actual), payload) else {
        return Ok(Solved::nothing());
    };
    let hints = actual
        .usage
        .seconds
        .map(|seconds| CostHints::new().duration_seconds(seconds));
    let hints = hints.as_ref();
    let count = entry.units(payload, hints)?;
    let is_counted = !count.is_undefined() && count.to_number() > 0.0;
    // A row that warns says its figure is a floor, and a solve would misread
    // what is above it.
    if !is_counted || has_items(&entry.warn(payload, hints)?) {
        return Ok(Solved::nothing());
    }
    let Some(variant) = variant_of(entry, payload, hints)? else {
        return Ok(Solved::nothing());
    };
    let extra = match entry.has_extra {
        true => entry.extra(payload, hints)?.as_number(),
        false => Some(0.0),
    };
    let Some(extra) = extra.filter(|extra| extra.is_finite() && *extra >= 0.0) else {
        return Ok(Solved::nothing());
    };
    let implied = (stated - extra) / count.to_number();
    if implied < 0.0 {
        return Ok(Solved::contradicted(true));
    }
    let unit = entry.unit.as_str();
    Ok(Solved {
        is_contradicted: false,
        vote: Some(RateVote {
            row: row.clone(),
            field: format!("rates[{}]", quote(&variant)),
            unit: format!("USD per {}", unit.strip_suffix('s').unwrap_or(unit)),
            current: entry.rates.get(&variant).copied(),
            implied,
            file: file.to_string(),
        }),
    })
}

/// The middle of numbers in ascending order.
fn median(sorted: &[f64]) -> f64 {
    let middle = sorted.len() / 2;
    match sorted.len() % 2 {
        0 => (sorted[middle - 1] + sorted[middle]) / 2.0,
        _ => sorted[middle],
    }
}

/// One rate's votes as a proposal, if they agree and say something new.
fn proposal_of(votes: &[RateVote]) -> Option<Proposal> {
    let first = votes.first()?;
    let mut solved: Vec<f64> = votes.iter().map(|vote| vote.implied).collect();
    solved.sort_by(f64::total_cmp);
    let (lowest, highest) = (solved[0], solved[solved.len() - 1]);
    if highest - lowest > lowest * AGREEMENT {
        return None;
    }
    let implied = median(&solved);
    if let Some(current) = first.current {
        let is_same = (implied - current).abs() <= current * AGREEMENT;
        if is_same || votes.len() < CALLS_TO_CHANGE_A_RATE {
            return None;
        }
    }
    Some(Proposal {
        provider: first.row.provider.clone(),
        pricing_key: first.row.pricing_key.clone(),
        field: first.field.clone(),
        unit: first.unit.clone(),
        current: first.current,
        implied: significant(implied),
        calls: votes.len(),
        files: sorted_unique(votes.iter().map(|vote| vote.file.as_str())),
    })
}

/// A proposal for every rate whose calls all agree within 1%, sorted.
pub fn proposals_from(votes: Vec<RateVote>) -> Vec<Proposal> {
    let mut by_rate: HashMap<(RowKey, String), Vec<RateVote>> = HashMap::new();
    for vote in votes {
        by_rate
            .entry((vote.row.clone(), vote.field.clone()))
            .or_default()
            .push(vote);
    }
    let mut proposals: Vec<Proposal> = by_rate
        .values()
        .filter_map(|votes| proposal_of(votes))
        .collect();
    proposals.sort_by(|left, right| {
        cmp_utf16(&left.provider, &right.provider)
            .then_with(|| cmp_utf16(&left.pricing_key, &right.pricing_key))
            .then_with(|| cmp_utf16(&left.field, &right.field))
    });
    proposals
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn vote(implied: f64, current: Option<f64>, file: &str) -> RateVote {
        RateVote {
            row: RowKey::new("kie", "m"),
            field: "cacheRead".to_string(),
            unit: "USD per 1M tokens".to_string(),
            current,
            implied,
            file: file.to_string(),
        }
    }

    #[test]
    fn one_call_fills_an_empty_rate_and_changes_no_published_one() {
        assert_eq!(proposals_from(vec![vote(1.0, None, "a")]).len(), 1);
        assert_eq!(proposals_from(vec![vote(1.0, Some(2.0), "a")]).len(), 0);
        let two = vec![vote(1.0, Some(2.0), "b"), vote(1.005, Some(2.0), "a")];
        let proposals = proposals_from(two);
        assert_eq!(proposals[0].implied, 1.0025);
        assert_eq!(proposals[0].files, ["a", "b"]);
    }

    #[test]
    fn calls_that_disagree_propose_nothing() {
        assert_eq!(
            proposals_from(vec![vote(1.0, None, "a"), vote(1.02, None, "b")]).len(),
            0
        );
        let near = vec![vote(1.0, Some(1.005), "a"), vote(1.0, Some(1.005), "b")];
        assert_eq!(proposals_from(near).len(), 0);
    }

    /// Two hundred five-minute writes and a hundred one-hour ones: each has a
    /// rate of its own, and only the missing one is solved for.
    #[test]
    fn one_hour_writes_are_solved_apart_from_the_others() {
        let solve = |rate: Value, one_hour: u32| {
            let actual: CostActual = serde_json::from_value(json!({
                "provider": "anthropic", "dotPath": null, "model": "m",
                "usage": {
                    "inputTokens": 1000, "outputTokens": 100, "cacheReadInputTokens": 0,
                    "cacheWriteInputTokens": 300, "cacheWrite1hInputTokens": one_hour,
                },
                "evidence": [], "statedUsd": 0.0029, "statedListUsd": null, "derivedUsd": null,
                "usd": 0.0029, "basis": "stated", "settled": true, "rateAsOf": null, "warnings": [],
            }))
            .expect("a bill");
            let entry: TokenPricing = serde_json::from_value(
                json!({"rate": rate, "source": {"url": "u", "asOf": "2026-12-31"}}),
            )
            .expect("a row");
            token_vote(&actual, &entry, &RowKey::new("anthropic", "m"), "a.har")
        };
        let missing = solve(json!({"input": 2, "output": 6, "cacheWrite5m": 2.5}), 100);
        let vote = missing.vote.expect("one rate is missing");
        assert_eq!(vote.field, "cacheWrite1h");
        assert!((vote.implied - 4.0).abs() < 1e-12, "{}", vote.implied);
        let whole = json!({"input": 2, "output": 6, "cacheWrite5m": 2.5, "cacheWrite1h": 4});
        assert_eq!(solve(whole, 100), Solved::nothing());
        // More one-hour writes than writes: the numbers are unreadable.
        let bare = solve(json!({"input": 2, "output": 6}), 301);
        assert_eq!(bare, Solved::nothing());
    }
}
