//! Calls of one endpoint and model, added up.

use std::cmp::Ordering;
use std::collections::{BTreeMap, HashSet};

use apicity_cost::{ActualBasis, ActualUsage, Verdict};
use apicity_har::js::json::cmp_utf16;
use indexmap::IndexMap;
use serde::Serialize;
use serde_json::Value;

use crate::har::cost::calls::CallCost;
use crate::har::cost::corrections::{RateVote, RowKey};
use crate::har::cost::numbers::{rounded, significant};
use crate::har::values::compare_optional;

/// An amount, and how many calls it covers.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Amount {
    pub calls: usize,
    pub usd: f64,
}

impl Amount {
    fn add(&mut self, usd: f64) {
        self.calls += 1;
        self.usd += usd;
    }
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "kebab-case")]
pub struct BasisCounts {
    pub stated: usize,
    pub derived: usize,
    pub usage_only: usize,
    pub none: usize,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActualTotals {
    pub calls: usize,
    pub usd: f64,
    pub list_usd: f64,
    pub basis: BasisCounts,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Ratios {
    pub samples: usize,
    pub p50: Option<f64>,
    pub p95: Option<f64>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "kebab-case")]
pub struct VerdictCounts {
    pub r#match: usize,
    pub over: usize,
    pub under: usize,
    pub no_estimate: usize,
    pub no_actual: usize,
    pub free: usize,
}

/// One line of the report.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CostGroup {
    pub provider: String,
    pub method: String,
    pub endpoint: String,
    pub model: Option<String>,
    pub calls: usize,
    pub settled_calls: usize,
    pub quoted: Amount,
    pub recomputed: Amount,
    pub actual: ActualTotals,
    pub ratio: Ratios,
    pub verdicts: VerdictCounts,
    /// What the settled calls used, by the name of the unit.
    pub usage: BTreeMap<String, f64>,
    pub captured_before_rate: usize,
}

impl BasisCounts {
    fn add(&mut self, basis: ActualBasis) {
        match basis {
            ActualBasis::Stated => self.stated += 1,
            ActualBasis::Derived => self.derived += 1,
            ActualBasis::UsageOnly => self.usage_only += 1,
            ActualBasis::None => self.none += 1,
        }
    }

    pub fn named(&self) -> [(&'static str, usize); 4] {
        [
            ("stated", self.stated),
            ("derived", self.derived),
            ("usage-only", self.usage_only),
            ("none", self.none),
        ]
    }
}

impl VerdictCounts {
    fn add(&mut self, verdict: Verdict) {
        match verdict {
            Verdict::Match => self.r#match += 1,
            Verdict::Over => self.over += 1,
            Verdict::Under => self.under += 1,
            Verdict::NoEstimate => self.no_estimate += 1,
            Verdict::NoActual => self.no_actual += 1,
            Verdict::Free => self.free += 1,
        }
    }

    pub fn named(&self) -> [(&'static str, usize); 6] {
        [
            ("match", self.r#match),
            ("over", self.over),
            ("under", self.under),
            ("no-estimate", self.no_estimate),
            ("no-actual", self.no_actual),
            ("free", self.free),
        ]
    }
}

/// Every count of a usage by its name in the report.
fn usage_counts(usage: &ActualUsage) -> Vec<(String, f64)> {
    let Ok(Value::Object(counts)) = serde_json::to_value(usage) else {
        return Vec::new();
    };
    counts
        .into_iter()
        .filter_map(|(name, count)| Some((name, count.as_f64()?)))
        .collect()
}

fn percentile(sorted: &[f64], share: f64) -> Option<f64> {
    let place = (share * sorted.len() as f64).ceil() as usize;
    sorted.get(place.checked_sub(1)?).copied().map(significant)
}

fn ratios_of(costs: &[CallCost]) -> Ratios {
    let settled = costs.iter().filter(|cost| cost.actual.settled);
    let mut ratios: Vec<f64> = settled.filter_map(|cost| cost.comparison.ratio).collect();
    ratios.sort_by(f64::total_cmp);
    Ratios {
        samples: ratios.len(),
        p50: percentile(&ratios, 0.5),
        p95: percentile(&ratios, 0.95),
    }
}

/// The paid and the list price of the settled calls. An unsettled figure can
/// still move, so it is left out.
fn actual_totals(costs: &[CallCost]) -> ActualTotals {
    let mut totals = ActualTotals::default();
    for cost in costs {
        let actual = &cost.actual;
        totals.basis.add(actual.basis);
        let list_usd = actual
            .stated_list_usd
            .or(actual.usd)
            .filter(|_| actual.settled);
        if let Some(list_usd) = list_usd {
            totals.calls += 1;
            totals.usd += actual.usd.unwrap_or(0.0);
            totals.list_usd += list_usd;
        }
    }
    totals.usd = rounded(totals.usd);
    totals.list_usd = rounded(totals.list_usd);
    totals
}

fn usage_totals(costs: &[CallCost]) -> BTreeMap<String, f64> {
    let mut totals: BTreeMap<String, f64> = BTreeMap::new();
    let settled = costs.iter().filter(|cost| cost.actual.settled);
    for (name, count) in settled.flat_map(|cost| usage_counts(&cost.actual.usage)) {
        *totals.entry(name).or_insert(0.0) += count;
    }
    totals
        .into_iter()
        .map(|(name, total)| (name, rounded(total)))
        .collect()
}

fn amounts(usd: impl Iterator<Item = f64>) -> Amount {
    let mut amount = Amount::default();
    usd.for_each(|usd| amount.add(usd));
    Amount {
        usd: rounded(amount.usd),
        ..amount
    }
}

fn group_of(costs: &[CallCost]) -> CostGroup {
    let first = &costs[0];
    let mut verdicts = VerdictCounts::default();
    costs
        .iter()
        .for_each(|cost| verdicts.add(cost.comparison.verdict));
    // A failed quote compares as no estimate, so it adds nothing.
    let quoted = costs.iter().filter(|cost| cost.is_quoted);
    CostGroup {
        provider: first.endpoint.provider.clone(),
        method: first.endpoint.method.clone(),
        endpoint: first.endpoint.dot_path.clone(),
        model: first.model.clone(),
        calls: costs.len(),
        settled_calls: costs.iter().filter(|cost| cost.actual.settled).count(),
        quoted: amounts(quoted.filter_map(|cost| cost.comparison.estimate_usd)),
        recomputed: amounts(costs.iter().filter_map(|cost| cost.recomputed_usd)),
        actual: actual_totals(costs),
        ratio: ratios_of(costs),
        verdicts,
        usage: usage_totals(costs),
        captured_before_rate: costs.iter().filter(|cost| cost.is_before_rate).count(),
    }
}

fn compare_groups(left: &CostGroup, right: &CostGroup) -> Ordering {
    cmp_utf16(&left.provider, &right.provider)
        .then_with(|| cmp_utf16(&left.endpoint, &right.endpoint))
        .then_with(|| cmp_utf16(&left.method, &right.method))
        .then_with(|| compare_optional(left.model.as_deref(), right.model.as_deref()))
}

/// The groups in the report's order, and the votes that may be trusted.
///
/// A capture older than its rate shows a price change, not an error, so its
/// group never proposes. A missed charge on known rates means one of them is
/// wrong, so nothing else solved on that row can be trusted, on any endpoint.
pub fn group_costs(costs: Vec<CallCost>) -> (Vec<CostGroup>, Vec<RateVote>) {
    let wrong_rows: HashSet<RowKey> = costs
        .iter()
        .filter_map(|cost| cost.wrong_row.clone())
        .collect();
    let mut by_key: IndexMap<(String, Option<String>), Vec<CallCost>> = IndexMap::new();
    for cost in costs {
        let key = (cost.endpoint.key(), cost.model.clone());
        by_key.entry(key).or_default().push(cost);
    }
    let mut groups: Vec<CostGroup> = by_key.values().map(|costs| group_of(costs)).collect();
    groups.sort_by(compare_groups);
    let votes = by_key
        .into_values()
        .filter(|costs| !costs.iter().any(|cost| cost.is_before_rate))
        .flatten()
        .filter_map(|cost| cost.vote)
        .filter(|vote| !wrong_rows.contains(&vote.row))
        .collect();
    (groups, votes)
}
