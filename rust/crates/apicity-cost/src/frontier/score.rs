//! How a frontier board scores its models, and how a score prints
//! (`frontier/score.ts`).
//!
//! Image, video, text-to-speech and music boards rank by Elo. Speech-to-text
//! boards rank by word error rate, lowest first. The speech-to-speech board
//! ranks by a 0-100 composite index.

use serde::{Deserialize, Serialize};

use crate::js;

/// What a board measures. `Elo` and `Index` rank highest first; `Wer` ranks
/// lowest first.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FrontierMetricKey {
    Elo,
    Wer,
    Index,
}

impl FrontierMetricKey {
    /// The name the TypeScript uses.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Elo => "elo",
            Self::Wer => "wer",
            Self::Index => "index",
        }
    }

    /// How many decimals a score of this metric prints with: Elo whole, a
    /// WER percentage with two, an index with one.
    pub fn decimals(self) -> usize {
        match self {
            Self::Elo => 0,
            Self::Wer => 2,
            Self::Index => 1,
        }
    }
}

/// A board's metric: what it measures and how to label it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FrontierMetric {
    pub key: FrontierMetricKey,
    /// Column heading: `Elo`, `WER (%)` or `Index`.
    pub label: String,
    /// Printed after the number; today only `%`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    pub higher_is_better: bool,
}

/// One score as text: `1162` for Elo, `1.73%` for a WER percentage, `90.1`
/// for an index, followed by the metric's unit when it has one.
pub fn format_frontier_score(score: f64, metric: &FrontierMetric) -> String {
    let text = js::to_fixed(score, metric.key.decimals());
    match &metric.unit {
        Some(unit) => format!("{text}{unit}"),
        None => text,
    }
}
