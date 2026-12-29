//! Section 1: how much an endpoint was called, and how that went.

use std::collections::HashMap;

use apicity_cost::js::round;
use apicity_har::js::json::cmp_utf16;
use apicity_har::outcome::{exchange_succeeded, status_of};
use serde::Serialize;
use serde_json::Value;

use crate::har::corpus::{row_key, text_in, Call, MatchedBy, MatchedExchange, Outcome, Rows};
use crate::har::masked_url::{masked_url, MaskedUrl};
use crate::har::report::shape::{compare_numbers, Availability};

/// How many calls ended which way.
#[derive(Debug, Clone, Copy, Default, Serialize)]
pub struct Outcomes {
    pub ok: usize,
    pub provider_error: usize,
    pub local_error: usize,
    pub network_error: usize,
}

impl Outcomes {
    fn of(calls: &[&Call]) -> Self {
        let count = |outcome| calls.iter().filter(|call| call.outcome == outcome).count();
        Self {
            ok: count(Outcome::Ok),
            provider_error: count(Outcome::ProviderError),
            local_error: count(Outcome::LocalError),
            network_error: count(Outcome::NetworkError),
        }
    }

    pub fn plus(self, other: Self) -> Self {
        Self {
            ok: self.ok + other.ok,
            provider_error: self.provider_error + other.provider_error,
            local_error: self.local_error + other.local_error,
            network_error: self.network_error + other.network_error,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct CallsBySource {
    annotated: usize,
    legacy: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct Exchanges {
    pub primary: usize,
    pub auxiliary: usize,
    local: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Matches {
    strict: usize,
    lenient: usize,
    sole_entry: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExchangeSuccess {
    succeeded: usize,
    failed: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct StatusCount {
    status: f64,
    count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct Polls {
    #[serde(flatten)]
    pub availability: Availability,
    repeats: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Latency {
    samples: usize,
    pub p50: Option<f64>,
    pub p95: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TargetCount {
    target: String,
    count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Volume {
    pub calls: usize,
    calls_by_source: CallsBySource,
    pub outcomes: Outcomes,
    pub exchanges: Exchanges,
    matched_by: Matches,
    exchange_success: ExchangeSuccess,
    status_histogram: Vec<StatusCount>,
    pub polls: Polls,
    pub latency_ms: Latency,
    /// Where else the calls went: uploads, downloads, polls.
    auxiliary_targets: Vec<TargetCount>,
}

/// The smallest sample that a share of all samples does not exceed.
fn percentile(sorted: &[f64], share: f64) -> Option<f64> {
    let rank = (share * sorted.len() as f64).ceil() as usize;
    sorted.get(rank.checked_sub(1)?).copied()
}

fn latency(primary: &[&MatchedExchange]) -> Latency {
    let time = |sent: &&MatchedExchange| sent.exchange.entry.get("time")?.as_f64();
    let is_time = |time: &f64| time.is_finite() && *time >= 0.0;
    let mut times: Vec<f64> = primary
        .iter()
        .filter_map(time)
        .filter(is_time)
        .map(round)
        .collect();
    times.sort_by(|left, right| compare_numbers(*left, *right));
    Latency {
        samples: times.len(),
        p50: percentile(&times, 0.5),
        p95: percentile(&times, 0.95),
    }
}

fn status_histogram(primary: &[&MatchedExchange]) -> Vec<StatusCount> {
    let mut statuses: Vec<f64> = primary
        .iter()
        .map(|sent| status_of(&sent.exchange.entry))
        .collect();
    statuses.sort_by(|left, right| compare_numbers(*left, *right));
    statuses
        .chunk_by(|left, right| left == right)
        .map(|run| StatusCount {
            status: run[0],
            count: run.len(),
        })
        .collect()
}

/// How often the capture left out a poll that said the same as the last.
fn poll_repeats(captured: &[&Call]) -> f64 {
    let repeats = |entry: &Value| {
        entry
            .pointer("/_apicity/pollRepeat")
            .and_then(Value::as_f64)
    };
    captured
        .iter()
        .flat_map(|call| {
            let primary = call.primary.iter().map(|sent| &sent.exchange.entry);
            primary.chain(&call.auxiliary).chain(&call.local)
        })
        .filter_map(repeats)
        .fold(0.0, |sum, repeats| sum + repeats.max(0.0))
}

/// `openai GET v1.files`, or the masked address no endpoint claims.
fn target(entry: &Value, provider: &str, rows: &Rows) -> String {
    if let Some(endpoint) = rows.find(entry, provider) {
        return row_key(endpoint);
    }
    let request = &entry["request"];
    let MaskedUrl { host, path } = masked_url(text_in(request, "url"));
    format!("{} {host}{path}", text_in(request, "method"))
}

fn auxiliary_targets(calls: &[&Call], rows: &Rows) -> Vec<TargetCount> {
    let mut counts: HashMap<String, usize> = HashMap::new();
    for call in calls {
        for entry in &call.auxiliary {
            *counts
                .entry(target(entry, &call.endpoint.provider, rows))
                .or_default() += 1;
        }
    }
    let mut counts: Vec<TargetCount> = counts
        .into_iter()
        .map(|(target, count)| TargetCount { target, count })
        .collect();
    counts.sort_by(|left, right| cmp_utf16(&left.target, &right.target));
    counts
}

/// `unannotated` says why polls cannot be known.
pub fn volume(
    calls: &[&Call],
    captured: &[&Call],
    rows: &Rows,
    unannotated: Option<&str>,
) -> Volume {
    let primary: Vec<&MatchedExchange> = calls.iter().flat_map(|call| &call.primary).collect();
    let succeeded = calls
        .iter()
        .flat_map(|call| {
            call.primary
                .iter()
                .map(|sent| (&call.endpoint.provider, sent))
        })
        .filter(|(provider, sent)| exchange_succeeded(provider, &sent.exchange.entry))
        .count();
    let matched = |how| primary.iter().filter(|sent| sent.matched_by == how).count();
    Volume {
        calls: calls.len(),
        calls_by_source: CallsBySource {
            annotated: captured.len(),
            legacy: calls.len() - captured.len(),
        },
        outcomes: Outcomes::of(calls),
        exchanges: Exchanges {
            primary: primary.len(),
            auxiliary: calls.iter().map(|call| call.auxiliary.len()).sum(),
            local: calls.iter().map(|call| call.local.len()).sum(),
        },
        matched_by: Matches {
            strict: matched(MatchedBy::Strict),
            lenient: matched(MatchedBy::Lenient),
            sole_entry: matched(MatchedBy::SoleEntry),
        },
        exchange_success: ExchangeSuccess {
            succeeded,
            failed: primary.len() - succeeded,
        },
        status_histogram: status_histogram(&primary),
        polls: Polls {
            availability: Availability::unless(unannotated),
            repeats: poll_repeats(captured),
        },
        latency_ms: latency(&primary),
        auxiliary_targets: auxiliary_targets(calls, rows),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_percentile_is_a_sample() {
        let samples: Vec<f64> = (1..=20).map(f64::from).collect();
        assert_eq!(percentile(&samples, 0.5), Some(10.0));
        assert_eq!(percentile(&samples, 0.95), Some(19.0));
        assert_eq!(percentile(&[7.0], 0.95), Some(7.0));
        assert_eq!(percentile(&[], 0.5), None);
    }
}
