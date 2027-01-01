//! The shapes the cost library takes and returns (`types.ts`).
//!
//! Field names serialize as the TypeScript spells them, so a value written by
//! one side reads on the other. A TypeScript field typed `T | null` is an
//! `Option` that serializes as `null`; one typed `T?` is an `Option` that is
//! left out when absent.

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub use crate::js::JsonObject;

/// How an estimate got its figure.
///
/// - `TokensHeuristicTable`: token counts estimated from text (chars/4).
/// - `DeclaredTokensTable`: token counts the caller supplied through
///   [`CostHints`]; missing or invalid counts fail the estimate closed.
/// - `PerUnitTable`: units derived from the payload (seconds, images, ...).
/// - `Free`: no charge.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum CostSource {
    #[serde(rename = "tokens-heuristic+table")]
    TokensHeuristicTable,
    #[serde(rename = "declared-tokens+table")]
    DeclaredTokensTable,
    #[serde(rename = "per-unit-table")]
    PerUnitTable,
    #[serde(rename = "free")]
    Free,
}

impl CostSource {
    /// The name the TypeScript uses.
    pub fn as_str(self) -> &'static str {
        match self {
            CostSource::TokensHeuristicTable => "tokens-heuristic+table",
            CostSource::DeclaredTokensTable => "declared-tokens+table",
            CostSource::PerUnitTable => "per-unit-table",
            CostSource::Free => "free",
        }
    }
}

/// What a rate is charged per.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CostUnit {
    Segments,
    Tokens,
    Characters,
    Bytes,
    Seconds,
    Images,
    Songs,
    Generations,
    Megapixels,
    Requests,
    Resources,
    GibDownloaded,
}

impl CostUnit {
    /// The name the TypeScript uses.
    pub fn as_str(self) -> &'static str {
        match self {
            CostUnit::Segments => "segments",
            CostUnit::Tokens => "tokens",
            CostUnit::Characters => "characters",
            CostUnit::Bytes => "bytes",
            CostUnit::Seconds => "seconds",
            CostUnit::Images => "images",
            CostUnit::Songs => "songs",
            CostUnit::Generations => "generations",
            CostUnit::Megapixels => "megapixels",
            CostUnit::Requests => "requests",
            CostUnit::Resources => "resources",
            CostUnit::GibDownloaded => "gib-downloaded",
        }
    }
}

/// The only currency an estimate is quoted in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum Currency {
    #[default]
    #[serde(rename = "USD")]
    Usd,
}

/// Where a rate was read, and when.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RateSource {
    pub url: String,
    /// ISO date the rate was last read from `url`.
    pub as_of: String,
}

/// One token modality's share of a declared usage estimate: its input tokens,
/// cached subset included, its output tokens (absent for an input-only
/// modality) and the rates that priced them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CostModalityBreakdown {
    pub input_tokens: f64,
    pub cache_read_input_tokens: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output_tokens: Option<f64>,
    pub input_usd_per_million: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_usd_per_million: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output_usd_per_million: Option<f64>,
}

/// Each modality's counts and rates, for a row with per-modality rates.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CostModalities {
    pub text: CostModalityBreakdown,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio: Option<CostModalityBreakdown>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<CostModalityBreakdown>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub video: Option<CostModalityBreakdown>,
}

/// Anthropic's one-hour cache writes and the rate that priced them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CacheWrite1h {
    pub input_tokens: f64,
    pub usd_per_million: f64,
}

/// Which side of a long-context boundary a request fell on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ContextTier {
    Short,
    Long,
}

/// The quantities and rates behind an estimate's figure.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CostBreakdown {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub units: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<CostUnit>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_usd_per_million: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output_usd_per_million: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub per_unit_usd: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra_usd: Option<f64>,
    /// Declared usage: the cached-input subset of `input_tokens`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_input_tokens: Option<f64>,
    /// Declared usage: the cache-write subset of `input_tokens`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_write_input_tokens: Option<f64>,
    /// Anthropic: one-hour writes, a subset of `cache_write_input_tokens`.
    #[serde(
        default,
        rename = "cacheWrite1hInputTokens",
        skip_serializing_if = "Option::is_none"
    )]
    pub cache_write_1h_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_usd_per_million: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_write_usd_per_million: Option<f64>,
    #[serde(
        default,
        rename = "cacheWrite1h",
        skip_serializing_if = "Option::is_none"
    )]
    pub cache_write_1h: Option<CacheWrite1h>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context_tier: Option<ContextTier>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub modalities: Option<CostModalities>,
}

/// A local estimate of what one call costs.
///
/// `usd: 0` with warnings means the estimator failed closed, not that the
/// call is free; `zero_reason` or `source: Free` says a zero is real.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CostEstimate {
    pub usd: f64,
    #[serde(default)]
    pub currency: Currency,
    pub source: CostSource,
    pub breakdown: CostBreakdown,
    pub rate_as_of: Option<String>,
    pub warnings: Vec<String>,
    /// Informational only; warnings still signal incomplete estimates.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zero_reason: Option<String>,
}

/// Cost-only inputs that are not part of the upstream request body.
///
/// Some endpoints bill per second while their request carries no duration:
/// the output length follows a source asset the caller knows and upstream
/// infers. Hints tell the estimator without touching the body that is sent
/// or the bytes the pay gate signs.
///
/// The hints are held as the JSON object the caller wrote, not as typed
/// fields, because the estimator validates them itself: a count that is not
/// a non-negative integer, or a tier it does not know, fails the estimate
/// closed with a warning that names the field. Typed fields could not carry
/// such a value to that check. The setters below cover the documented fields.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct CostHints(pub JsonObject);

impl CostHints {
    /// No hints.
    pub fn new() -> Self {
        Self::default()
    }

    /// One hint, or `None` when the caller did not give it.
    pub fn get(&self, field: &str) -> Option<&Value> {
        self.0.get(field)
    }

    /// Whether the caller gave no hint at all.
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// Set one hint by its TypeScript name, e.g. `durationSeconds`.
    pub fn with(mut self, field: &str, value: impl Into<Value>) -> Self {
        self.0.insert(field.to_string(), value.into());
        self
    }

    /// The output length in seconds, for a request that carries none.
    pub fn duration_seconds(self, seconds: f64) -> Self {
        self.with("durationSeconds", seconds)
    }

    /// The total length in seconds of the request's video inputs.
    pub fn input_duration_seconds(self, seconds: f64) -> Self {
        self.with("inputDurationSeconds", seconds)
    }

    /// The part of `durationSeconds` a Qwen-Audio-Live session spent in standby.
    pub fn standby_seconds(self, seconds: f64) -> Self {
        self.with("standbySeconds", seconds)
    }

    /// The source video's resolution, e.g. `720p`.
    pub fn input_resolution(self, resolution: &str) -> Self {
        self.with("inputResolution", resolution)
    }

    /// The source image's width and height in pixels.
    pub fn input_size(self, width: f64, height: f64) -> Self {
        self.with("inputWidth", width).with("inputHeight", height)
    }

    /// Total input and output tokens, as a response's `usage` reports them.
    pub fn tokens(self, input: f64, output: f64) -> Self {
        self.with("inputTokens", input).with("outputTokens", output)
    }

    /// The cached-input and cache-write subsets of the input tokens.
    pub fn cache_tokens(self, read: f64, write: f64) -> Self {
        self.with("cacheReadInputTokens", read)
            .with("cacheWriteInputTokens", write)
    }

    /// The processing tier that billed the request.
    pub fn service_tier(self, tier: &str) -> Self {
        self.with("serviceTier", tier)
    }
}

impl From<JsonObject> for CostHints {
    fn from(object: JsonObject) -> Self {
        Self(object)
    }
}

/// A request to price.
///
/// `endpoint` is the pricing key for providers whose tables are keyed by
/// endpoint and not by `payload.model` (fal, wavespeed, Suno on kie, ...).
/// `provider: "free-media-upload"` needs no payload.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EstimateRequest {
    pub provider: String,
    #[serde(default)]
    pub payload: JsonObject,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    #[serde(default, rename = "baseURL", skip_serializing_if = "Option::is_none")]
    pub base_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost_hints: Option<CostHints>,
}

impl EstimateRequest {
    /// A request for one provider with this payload.
    pub fn new(provider: &str, payload: JsonObject) -> Self {
        Self {
            provider: provider.to_string(),
            payload,
            ..Self::default()
        }
    }
}

/// Read a field that is present, keeping a JSON `null` as `Value::Null`.
/// With `#[serde(default)]` beside it, only a field that was left out is
/// `None`; serde's own `Option` would read `null` as `None` too.
fn present_value<'de, D>(deserializer: D) -> Result<Option<Value>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Value::deserialize(deserializer).map(Some)
}

/// One HTTP exchange with a provider, as `extract_actual` reads it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderExchange {
    pub provider: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dot_path: Option<String>,
    pub method: String,
    pub url: String,
    pub status: f64,
    /// `None` when the body was captured as a placeholder.
    pub request_body: Option<JsonObject>,
    /// Lower-cased names.
    pub response_headers: indexmap::IndexMap<String, String>,
    /// Parsed JSON, or the array of SSE data frames. `Some(Value::Null)` is
    /// the TypeScript's `null`: a body that was not captured or did not
    /// parse, which is what a HAR adapter passes when it has none. `None` is
    /// the TypeScript's `undefined` (the field left out): it reads as no
    /// frames at all, and the two rules that look for a `null` body (the
    /// "not captured" warning and the cut-response rule) do not apply.
    #[serde(
        default,
        deserialize_with = "present_value",
        skip_serializing_if = "Option::is_none"
    )]
    pub response_body: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body_truncated: Option<bool>,
    /// The response's body failed mid-read, so it holds what arrived.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub response_cut: Option<bool>,
    /// Incomplete stream framing or final usage, or an unparseable response.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stream_incomplete: Option<bool>,
}

/// What a provider's answer reports was used.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ActualUsage {
    /// Total, cached and cache-write included.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_tokens: Option<f64>,
    /// Total, reasoning included.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_write_input_tokens: Option<f64>,
    /// Anthropic: one-hour writes, a subset of `cache_write_input_tokens`.
    #[serde(
        default,
        rename = "cacheWrite1hInputTokens",
        skip_serializing_if = "Option::is_none"
    )]
    pub cache_write_1h_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_audio_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_image_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio_output_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_output_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub video_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read_video_input_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub video_output_tokens: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub characters: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seconds: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub images: Option<f64>,
    /// In the provider's own unit (fal's header).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub billable_units: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credits: Option<f64>,
}

/// Where an actual figure came from.
///
/// `Stated`: the provider gave the charge, or a fixed conversion of it.
/// `Derived`: usage times a bundled rate. `UsageOnly`: usage with no rate.
/// `None`: nothing to read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ActualBasis {
    Stated,
    Derived,
    UsageOnly,
    None,
}

/// The per-unit rate an exchange's request selected, kept so a later poll's
/// units can be priced: the request is on the submit and the usage on the poll.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UnitRate {
    pub usd: f64,
    pub as_of: Option<String>,
}

/// What one exchange says a call cost.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CostActual {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<Vec<String>>,
    pub provider: String,
    pub dot_path: Option<String>,
    pub model: Option<String>,
    pub usage: ActualUsage,
    /// Where each figure came from, e.g. `header:x-fal-billable-units`.
    pub evidence: Vec<String>,
    /// What was paid: the provider's figure, or a fixed conversion.
    pub stated_usd: Option<f64>,
    /// Before credits or promotions, when the provider says so.
    pub stated_list_usd: Option<f64>,
    /// Usage times the bundled rate.
    pub derived_usd: Option<f64>,
    /// `stated_usd`, else `derived_usd`.
    pub usd: Option<f64>,
    pub basis: ActualBasis,
    /// False for a submit that reports no final usage.
    pub settled: bool,
    pub rate_as_of: Option<String>,
    pub warnings: Vec<String>,
    /// A charge on top of the usage that no bundled rate prices, in words.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uncovered_charge: Option<String>,
    /// The service tier the response names.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub service_tier: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit_rate: Option<UnitRate>,
    /// MachGen task IDs returned by a multi-task submit.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub task_ids: Option<Vec<String>>,
    /// MachGen task ID on a poll or a billing receipt.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub task_id: Option<String>,
}

/// How a quote compares with what a call cost.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Verdict {
    Match,
    Over,
    Under,
    NoEstimate,
    NoActual,
    Free,
}

/// A quoted estimate beside an actual.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CostComparison {
    pub estimate_usd: Option<f64>,
    pub actual_usd: Option<f64>,
    pub basis: ActualBasis,
    pub delta_usd: Option<f64>,
    pub ratio: Option<f64>,
    pub verdict: Verdict,
}

/// How an endpoint bills.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EndpointBillingKind {
    /// Bills per unit.
    Metered,
    /// Documented free call.
    Free,
    /// Poll or result; billed on the submit it follows.
    Followup,
    /// Flat plan, zero marginal USD.
    Subscription,
    /// Accrues while running, no per-call amount.
    Accrual,
    /// Metered with no rate yet; the fail-closed default.
    Unpriced,
}

impl EndpointBillingKind {
    /// The name the TypeScript uses.
    pub fn as_str(self) -> &'static str {
        match self {
            EndpointBillingKind::Metered => "metered",
            EndpointBillingKind::Free => "free",
            EndpointBillingKind::Followup => "followup",
            EndpointBillingKind::Subscription => "subscription",
            EndpointBillingKind::Accrual => "accrual",
            EndpointBillingKind::Unpriced => "unpriced",
        }
    }
}

/// The billing record of one endpoint.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EndpointBilling {
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    pub kind: EndpointBillingKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    /// Required for every kind but metered.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<RateSource>,
}

/// What `compare_cost` reads of an estimate: a [`CostEstimate`] fits, and so
/// does one read back from a capture, whose optional fields may be absent.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuotedEstimate {
    pub usd: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub warnings: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
}

impl From<&CostEstimate> for QuotedEstimate {
    fn from(estimate: &CostEstimate) -> Self {
        Self {
            usd: estimate.usd,
            source: Some(estimate.source.as_str().to_string()),
            warnings: Some(estimate.warnings.clone()),
            status: None,
        }
    }
}

impl From<&EndpointEstimate> for QuotedEstimate {
    fn from(estimate: &EndpointEstimate) -> Self {
        Self {
            status: Some(estimate.status.as_str().to_string()),
            ..Self::from(&estimate.estimate)
        }
    }
}

/// Whether an endpoint estimate is a figure, a real zero, or no answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EstimateStatus {
    Priced,
    Zero,
    Unavailable,
}

impl EstimateStatus {
    /// The name the TypeScript uses.
    pub fn as_str(self) -> &'static str {
        match self {
            EstimateStatus::Priced => "priced",
            EstimateStatus::Zero => "zero",
            EstimateStatus::Unavailable => "unavailable",
        }
    }
}

/// The low and high ends of a forecast.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EstimateRange {
    pub low: f64,
    pub high: f64,
}

/// An estimate for one endpoint, with its billing record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndpointEstimate {
    #[serde(flatten)]
    pub estimate: CostEstimate,
    pub status: EstimateStatus,
    pub billing: EndpointBilling,
    /// Forecast mode only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub range: Option<EstimateRange>,
}
