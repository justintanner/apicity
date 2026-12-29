//! The committed frontier registry (`frontier/index.ts`).
//!
//! For each task type (text-to-image, speech-to-text, ...) the registry holds
//! one leaderboard snapshot: the ranked models and, for each, the provider
//! endpoints that reach it. [`frontier`] flattens a snapshot into one row per
//! endpoint, in rank order, with a price summary from the bundled rate
//! tables.
//!
//! The registry is data (`rust/spec/cost/frontier`), written by
//! `rust/migrate/export-cost.mjs` from the generated `frontier/data.ts`. It
//! is compiled in as text and parsed on first use: the type table once, and
//! each snapshot only when its type is asked for. Nothing here reads a file
//! or makes a network call.

mod price;
mod score;

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::data::{self, LazyFiles};
use crate::error::CostError;
use crate::js;

pub use price::{
    clean_frontier_rate, format_frontier_price, format_frontier_rate, frontier_price,
    FrontierPrice, FrontierPricedEndpoint, FrontierRatePrice,
};
pub use score::{format_frontier_score, FrontierMetric, FrontierMetricKey};

/// A task type the registry ranks models for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum FrontierType {
    #[serde(rename = "t2i")]
    T2i,
    #[serde(rename = "i2i")]
    I2i,
    #[serde(rename = "t2v")]
    T2v,
    #[serde(rename = "i2v")]
    I2v,
    #[serde(rename = "v2v")]
    V2v,
    #[serde(rename = "r2v")]
    R2v,
    #[serde(rename = "stt")]
    Stt,
    #[serde(rename = "stt-streaming")]
    SttStreaming,
    #[serde(rename = "tts")]
    Tts,
    #[serde(rename = "tts-clone")]
    TtsClone,
    #[serde(rename = "s2s")]
    S2s,
    #[serde(rename = "music-vocal")]
    MusicVocal,
    #[serde(rename = "music-instrumental")]
    MusicInstrumental,
}

impl FrontierType {
    /// Every task type, in the order the registry lists them.
    pub const ALL: [FrontierType; 13] = [
        Self::T2i,
        Self::I2i,
        Self::T2v,
        Self::I2v,
        Self::V2v,
        Self::R2v,
        Self::Stt,
        Self::SttStreaming,
        Self::Tts,
        Self::TtsClone,
        Self::S2s,
        Self::MusicVocal,
        Self::MusicInstrumental,
    ];

    /// The type's code, e.g. `t2i`.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::T2i => "t2i",
            Self::I2i => "i2i",
            Self::T2v => "t2v",
            Self::I2v => "i2v",
            Self::V2v => "v2v",
            Self::R2v => "r2v",
            Self::Stt => "stt",
            Self::SttStreaming => "stt-streaming",
            Self::Tts => "tts",
            Self::TtsClone => "tts-clone",
            Self::S2s => "s2s",
            Self::MusicVocal => "music-vocal",
            Self::MusicInstrumental => "music-instrumental",
        }
    }
}

/// The task-type codes, in the order the registry lists them.
pub const FRONTIER_TYPE_CODES: [&str; 13] = [
    "t2i",
    "i2i",
    "t2v",
    "i2v",
    "v2v",
    "r2v",
    "stt",
    "stt-streaming",
    "tts",
    "tts-clone",
    "s2s",
    "music-vocal",
    "music-instrumental",
];

/// How a mapped endpoint is reached. Absent means a plain HTTP call;
/// `Websocket` marks a call that opens a realtime session, and the row's
/// `note` says how.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FrontierTransport {
    Http,
    Websocket,
}

/// One provider endpoint that reaches a ranked model.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FrontierEndpoint {
    pub provider: String,
    pub dot_path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model_id: Option<String>,
    /// Key into the provider's rate table, or `"unpriced"`. Left out on a
    /// shared callable whose `model_id` is that key.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pricing_key: Option<String>,
    /// Upstream selector on a shared callable: the model id stays the wire
    /// model, and this names which adapter that call runs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub adapter: Option<String>,
    /// A limitation of this mapping. It is not a second price.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transport: Option<FrontierTransport>,
}

/// One ranked model and the endpoints that reach it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FrontierEntry {
    pub rank: f64,
    pub model: String,
    pub creator: String,
    /// The board's score in its metric: Elo, WER percentage, or index.
    pub score: f64,
    /// Set on Elo boards only, where it equals `score`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub elo: Option<f64>,
    pub endpoints: Vec<FrontierEndpoint>,
}

/// One task type's leaderboard as it was captured.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FrontierSnapshot {
    pub leaderboard_id: String,
    pub source_url: String,
    pub captured_on: String,
    pub methodology: String,
    pub metric: FrontierMetric,
    pub entries: Vec<FrontierEntry>,
}

/// What the registry says about one task type, without its entries.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FrontierTypeInfo {
    /// The type's code (`type` in the TypeScript).
    #[serde(rename = "type")]
    pub kind: FrontierType,
    /// The long name, e.g. `text-to-image`.
    pub name: String,
    pub aliases: Vec<String>,
    pub leaderboard_id: String,
    pub source_url: String,
    pub captured_on: String,
    pub methodology: String,
    /// Whether the ranking was derived from other boards.
    pub derived: bool,
    pub metric: FrontierMetric,
}

/// One mapped endpoint, in leaderboard order.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FrontierRow {
    /// The task type (`type` in the TypeScript).
    #[serde(rename = "type")]
    pub kind: FrontierType,
    pub rank: f64,
    pub model: String,
    pub creator: String,
    /// The board's score in its metric: Elo, WER percentage, or index.
    pub score: f64,
    /// Set on Elo boards only, where it equals `score`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub elo: Option<f64>,
    pub provider: String,
    pub dot_path: String,
    /// Set only for a shared callable.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub adapter: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transport: Option<FrontierTransport>,
    /// A bundled per-unit range, a dynamic price, or `None` (written `null`).
    pub price: Option<FrontierPrice>,
}

/// What [`frontier`] may narrow its rows by.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FrontierOptions {
    /// Keep only this provider's endpoints.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
}

/// `frontier/types.json`: the codes and the type table.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct TypesFile {
    /// `FRONTIER_TYPE_CODES` as the TypeScript lists them. The codes are a
    /// constant here, as there; a unit test holds the two together.
    #[cfg_attr(not(test), allow(dead_code))]
    codes: Vec<String>,
    types: Vec<FrontierTypeInfo>,
}

fn types_file() -> &'static TypesFile {
    static FILE: OnceLock<TypesFile> = OnceLock::new();
    FILE.get_or_init(|| data::parse("frontier/types.json"))
}

/// One file per task type, `frontier/<code>.json`, each parsed on first use.
static SNAPSHOTS: LazyFiles<FrontierSnapshot> = LazyFiles::new("frontier/");

/// `FRONTIER_TYPES`: every task type, in registry order.
pub fn frontier_types() -> &'static [FrontierTypeInfo] {
    &types_file().types
}

/// `FRONTIER[type]`: one task type's snapshot. Only that type's file is
/// parsed.
pub fn frontier_snapshot(kind: FrontierType) -> &'static FrontierSnapshot {
    SNAPSHOTS.get(kind.as_str()).unwrap_or_else(|| {
        panic!(
            "rust/spec/cost/frontier/{}.json is not embedded",
            kind.as_str()
        )
    })
}

/// `FRONTIER`: every snapshot with its type, in registry order. This parses
/// every type's file; a lookup for one type should call
/// [`frontier_snapshot`] instead.
pub fn frontier_snapshots() -> impl Iterator<Item = (FrontierType, &'static FrontierSnapshot)> {
    FrontierType::ALL
        .into_iter()
        .map(|kind| (kind, frontier_snapshot(kind)))
}

/// Whether a type goes by this name: its code, its long name or an alias.
fn answers_to(info: &FrontierTypeInfo, input: &str) -> bool {
    info.kind.as_str() == input
        || info.name == input
        || info.aliases.iter().any(|alias| alias == input)
}

/// The task type for a code, long name, or alias; `None` for anything else.
pub fn frontier_type(input: &str) -> Option<FrontierType> {
    frontier_types()
        .iter()
        .find(|info| answers_to(info, input))
        .map(|info| info.kind)
}

/// The row for one endpoint of one ranked model.
fn row_of(
    kind: FrontierType,
    entry: &FrontierEntry,
    endpoint: &FrontierEndpoint,
) -> Result<FrontierRow, CostError> {
    Ok(FrontierRow {
        kind,
        rank: entry.rank,
        model: entry.model.clone(),
        creator: entry.creator.clone(),
        score: entry.score,
        elo: entry.elo,
        provider: endpoint.provider.clone(),
        dot_path: endpoint.dot_path.clone(),
        model_id: endpoint.model_id.clone(),
        adapter: endpoint.adapter.clone(),
        note: endpoint.note.clone(),
        transport: endpoint.transport,
        price: frontier_price(endpoint.into())?,
    })
}

/// Whether the options keep this endpoint.
fn keeps(options: &FrontierOptions, endpoint: &FrontierEndpoint) -> bool {
    options
        .provider
        .as_deref()
        .is_none_or(|provider| provider == endpoint.provider)
}

/// What the TypeScript throws for a name no type goes by.
fn unknown_type(name: &str) -> CostError {
    CostError::range_error(format!(
        "unknown frontier type {}; expected one of {}",
        js::json_stringify(&Value::String(name.to_string())),
        FRONTIER_TYPE_CODES.join(", ")
    ))
}

/// Mapped endpoints for one task type, in rank order.
///
/// `name` is a type's code, long name or alias; anything else is an error
/// that names every code. Models with no endpoint are left out, so a type
/// with no snapshot yet has no rows. `elo` is set only on an Elo board,
/// `model_id` only for a shared callable, and `adapter`, `note` and
/// `transport` only when the endpoint carries them. `price` comes from the
/// bundled rate tables; an endpoint the tables cannot price as the registry
/// says they should is an error, as in the TypeScript.
pub fn frontier(name: &str, options: &FrontierOptions) -> Result<Vec<FrontierRow>, CostError> {
    let kind = frontier_type(name).ok_or_else(|| unknown_type(name))?;
    let snapshot = frontier_snapshot(kind);
    let mut rows: Vec<FrontierRow> = Vec::new();
    for entry in &snapshot.entries {
        for endpoint in entry
            .endpoints
            .iter()
            .filter(|endpoint| keeps(options, endpoint))
        {
            rows.push(row_of(kind, entry, endpoint)?);
        }
    }
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_codes_in_code_are_the_codes_in_the_data() {
        let codes: Vec<&str> = types_file().codes.iter().map(String::as_str).collect();
        assert_eq!(codes, FRONTIER_TYPE_CODES);
        let all: Vec<&str> = FrontierType::ALL.iter().map(|kind| kind.as_str()).collect();
        assert_eq!(all, FRONTIER_TYPE_CODES);
        let listed: Vec<FrontierType> = frontier_types().iter().map(|info| info.kind).collect();
        assert_eq!(listed, FrontierType::ALL);
    }
}
