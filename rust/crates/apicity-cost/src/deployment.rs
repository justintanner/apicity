//! Which Alibaba deployment scope a request runs in, the token row that
//! scope selects, and the check that a scoped token route is asked for text
//! only (`deployment.ts`).
//!
//! Alibaba publishes a different price per deployment scope (International,
//! Chinese mainland, ...). The scope comes from the `baseURL` the request is
//! sent to, from `costHints.alibabaDeploymentScope`, or, with neither, from
//! the provider factory's default host.

use std::sync::OnceLock;

use indexmap::IndexMap;
use serde::{Serialize, Serializer};
use serde_json::Value;

use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::js_value::JsValue;
use crate::pricing::{
    is_object_prototype_key, required_constant, ModalityRates, ModelPricing, PerUnitPricing,
    PerUnitRow, TokenPricing, TokenRate,
};
use crate::script;
use crate::types::{CostHints, RateSource};

/// A deployment scope Alibaba publishes prices for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum AlibabaScope {
    International,
    ChineseMainland,
    Global,
    Us,
    Eu,
    Japan,
    HongKong,
}

impl AlibabaScope {
    /// Every scope, in the order the TypeScript lists them.
    pub const ALL: [AlibabaScope; 7] = [
        AlibabaScope::International,
        AlibabaScope::ChineseMainland,
        AlibabaScope::Global,
        AlibabaScope::Us,
        AlibabaScope::Eu,
        AlibabaScope::Japan,
        AlibabaScope::HongKong,
    ];

    /// The name the TypeScript and the price tables use.
    pub fn as_str(self) -> &'static str {
        match self {
            AlibabaScope::International => "International",
            AlibabaScope::ChineseMainland => "Chinese mainland",
            AlibabaScope::Global => "Global",
            AlibabaScope::Us => "US",
            AlibabaScope::Eu => "EU",
            AlibabaScope::Japan => "Japan",
            AlibabaScope::HongKong => "Hong Kong",
        }
    }

    /// The scope with this name, or `None` for any other text.
    pub fn parse(name: &str) -> Option<AlibabaScope> {
        AlibabaScope::ALL
            .into_iter()
            .find(|scope| scope.as_str() == name)
    }
}

impl Serialize for AlibabaScope {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.as_str())
    }
}

/// Where a request runs: a priced scope, or the Token Plan, which meters
/// plan credits and has no per-call USD rate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum AlibabaDeployment {
    Scope(AlibabaScope),
    TokenPlan,
}

impl AlibabaDeployment {
    /// The scope's name, or `"Token Plan"`.
    pub fn as_str(self) -> &'static str {
        match self {
            AlibabaDeployment::Scope(scope) => scope.as_str(),
            AlibabaDeployment::TokenPlan => "Token Plan",
        }
    }
}

impl Serialize for AlibabaDeployment {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.as_str())
    }
}

/// What `alibaba_scope` found: the deployment, or the warning that says why
/// there is none, and the notes that explain an assumption.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AlibabaScopeResolution {
    pub scope: Result<AlibabaDeployment, String>,
    pub notes: Vec<String>,
}

/// The parts of a parsed `baseURL` the estimator reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct BaseUrl {
    /// `url.hostname`: empty for a URL without a host.
    pub(crate) hostname: String,
    /// `url.pathname`.
    pub(crate) pathname: String,
}

/// `new URL(text)`: the WHATWG parse the TypeScript runs on a `baseURL`.
/// `None` is the `TypeError` it catches.
pub(crate) fn parse_base_url(text: &str) -> Option<BaseUrl> {
    let url = url::Url::parse(text).ok()?;
    Some(BaseUrl {
        hostname: url.host_str().unwrap_or_default().to_string(),
        pathname: url.path().to_string(),
    })
}

const TOKEN_PLAN_HOST: &str = "token-plan.ap-southeast-1.maas.aliyuncs.com";

/// `/^[^.]+<suffix>$/`: a single workspace label in front of a regional
/// Model Studio suffix such as `.cn-beijing.maas.aliyuncs.com`.
fn is_workspace_host(host: &str, suffix: &str) -> bool {
    host.strip_suffix(suffix)
        .is_some_and(|label| !label.is_empty() && !label.contains('.'))
}

/// `alibabaMediaScope(model)`: the one scope a media row quotes, as the
/// pricing module says it. `None` when the answer is not a scope name.
///
/// The TypeScript reads a plain object by model name, so a model named after
/// a member every object inherits (`constructor`) finds that member, which is
/// no scope name and equals none.
pub(crate) fn alibaba_media_scope(model: &str) -> Result<Option<String>, CostError> {
    if is_object_prototype_key(model) {
        return Ok(None);
    }
    let scope = script::call_function(
        "pricing/alibaba",
        "alibabaMediaScope",
        &[JsValue::String(model.to_string())],
    )?;
    Ok(scope.as_str().map(str::to_string))
}

/// The scope a `baseURL` host names, if it names one. A Virginia workspace
/// host alone names no scope, but a model deployed only in the US scope does.
fn scope_of_host(host: &str, model: &str) -> Result<Option<AlibabaScope>, CostError> {
    let mut mapped: Option<AlibabaScope> = None;
    if host == "dashscope.aliyuncs.com" || is_workspace_host(host, ".cn-beijing.maas.aliyuncs.com")
    {
        mapped = Some(AlibabaScope::ChineseMainland);
    }
    if host == "dashscope-intl.aliyuncs.com"
        || is_workspace_host(host, ".ap-southeast-1.maas.aliyuncs.com")
    {
        mapped = Some(AlibabaScope::International);
    }
    // The host is tested first: it is the cheaper half, and the pricing
    // module's answer cannot fail, so the order changes no outcome.
    if is_workspace_host(host, ".us-east-1.maas.aliyuncs.com")
        && alibaba_media_scope(model)?.as_deref() == Some("US")
    {
        mapped = Some(AlibabaScope::Us);
    }
    Ok(mapped)
}

fn unresolved(warning: &str, notes: Vec<String>) -> AlibabaScopeResolution {
    AlibabaScopeResolution {
        scope: Err(warning.to_string()),
        notes,
    }
}

/// The deployment scope of a request: from the `baseURL` host, from
/// `costHints.alibabaDeploymentScope`, or the factory default when the
/// request names neither. `model` matters only for a host that names a scope
/// for some models.
///
/// An error is a pricing rule that failed, never a request that cannot be
/// resolved: that comes back as the warning.
pub fn alibaba_scope(
    base_url: Option<&str>,
    hints: Option<&CostHints>,
    model: &str,
) -> Result<AlibabaScopeResolution, CostError> {
    let hint = hints.and_then(|hints| hints.get("alibabaDeploymentScope"));
    let hinted: Option<AlibabaScope> = hint.and_then(Value::as_str).and_then(AlibabaScope::parse);
    if hint.is_some() && hinted.is_none() {
        return Ok(unresolved(
            "alibaba: invalid costHints.alibabaDeploymentScope",
            Vec::new(),
        ));
    }
    let mut notes: Vec<String> = Vec::new();
    let mapped: Option<AlibabaScope> = match base_url {
        None if hint.is_none() => {
            notes.push(
                "Alibaba assumes Chinese mainland, the provider factory default baseURL scope."
                    .to_string(),
            );
            Some(AlibabaScope::ChineseMainland)
        }
        None => None,
        Some(base_url) => {
            let Some(url) = parse_base_url(base_url) else {
                return Ok(unresolved(
                    "alibaba: invalid baseURL; supply a valid URL and costHints.alibabaDeploymentScope",
                    notes,
                ));
            };
            let host = url.hostname.as_str();
            // This plan shares the Singapore workspace DNS suffix but meters
            // credits.
            if host.strip_suffix('.').unwrap_or(host) == TOKEN_PLAN_HOST {
                return Ok(AlibabaScopeResolution {
                    scope: Ok(AlibabaDeployment::TokenPlan),
                    notes,
                });
            }
            scope_of_host(host, model)?
        }
    };
    if hinted.is_some() && mapped.is_some() && hinted != mapped {
        return Ok(unresolved(
            "alibaba: costHints.alibabaDeploymentScope conflicts with baseURL",
            notes,
        ));
    }
    Ok(match hinted.or(mapped) {
        Some(scope) => AlibabaScopeResolution {
            scope: Ok(AlibabaDeployment::Scope(scope)),
            notes,
        },
        None => unresolved(
            "alibaba: pass costHints.alibabaDeploymentScope for an ambiguous or unknown baseURL",
            notes,
        ),
    })
}

/// The media rates Alibaba bundles for a scope other than the one a model's
/// primary row quotes (`ALIBABA_SCOPED_MEDIA_RATES`): model, then scope name,
/// then variant key to USD per unit.
type ScopedMediaRates = IndexMap<String, IndexMap<String, IndexMap<String, f64>>>;

fn parse_scoped_media_rates() -> ScopedMediaRates {
    let constant = required_constant("alibaba", "ALIBABA_SCOPED_MEDIA_RATES");
    serde_json::from_value(constant.clone())
        .unwrap_or_else(|error| panic!("ALIBABA_SCOPED_MEDIA_RATES does not parse: {error}"))
}

fn scoped_media_rates() -> &'static ScopedMediaRates {
    static RATES: OnceLock<ScopedMediaRates> = OnceLock::new();
    RATES.get_or_init(parse_scoped_media_rates)
}

/// The media rows Alibaba bundles for a scope other than the one a model's
/// primary row quotes (`ALIBABA_SCOPED_MEDIA_ROWS`): model, then scope name.
type ScopedMediaRows = IndexMap<String, IndexMap<String, PerUnitPricing>>;

fn parse_scoped_media_rows() -> ScopedMediaRows {
    let constant = required_constant("alibaba", "ALIBABA_SCOPED_MEDIA_ROWS");
    let parsed: IndexMap<String, IndexMap<String, ModelPricing>> =
        serde_json::from_value(constant.clone())
            .unwrap_or_else(|error| panic!("ALIBABA_SCOPED_MEDIA_ROWS does not parse: {error}"));
    parsed
        .into_iter()
        .map(|(model, scopes)| {
            let rows: IndexMap<String, PerUnitPricing> = scopes
                .into_iter()
                .filter_map(|(scope, pricing)| match pricing {
                    ModelPricing::PerUnit(row) => Some((scope, row)),
                    ModelPricing::Tokens(_) => None,
                })
                .collect();
            (model, rows)
        })
        .collect()
}

fn scoped_media_rows() -> &'static ScopedMediaRows {
    static ROWS: OnceLock<ScopedMediaRows> = OnceLock::new();
    ROWS.get_or_init(parse_scoped_media_rows)
}

/// How an Alibaba media model is priced in a deployment scope.
#[derive(Debug, Clone, Copy)]
pub enum AlibabaMediaEntry {
    /// The model's primary row quotes this scope.
    Default,
    /// Another scope has a full per-unit row of its own.
    Row(PerUnitRow),
    /// Another scope overrides only the variant rate map.
    Rates(&'static IndexMap<String, f64>),
}

/// The per-unit entry for an Alibaba media model in `scope`, matching
/// `alibabaMediaEntry` in `deployment.ts`.
pub fn alibaba_media_entry(
    model: &str,
    scope: AlibabaScope,
) -> Result<Result<AlibabaMediaEntry, String>, CostError> {
    if alibaba_media_scope(model)?.as_deref() == Some(scope.as_str()) {
        return Ok(Ok(AlibabaMediaEntry::Default));
    }
    if let Some((_, model_key, scopes)) = scoped_media_rows().get_full(model) {
        if let Some((_, scope_key, pricing)) = scopes.get_full(scope.as_str()) {
            return Ok(Ok(AlibabaMediaEntry::Row(PerUnitRow::scoped(
                "alibaba",
                "ALIBABA_SCOPED_MEDIA_ROWS",
                model_key.as_str(),
                scope_key.as_str(),
                pricing,
            ))));
        }
    }
    Ok(scoped_media_rates()
        .get(model)
        .and_then(|scopes| scopes.get(scope.as_str()))
        .map(AlibabaMediaEntry::Rates)
        .ok_or_else(|| {
            format!(
                "alibaba '{model}': no bundled media rate for scope '{}'",
                scope.as_str()
            )
        }))
}

/// The per-unit rates for an Alibaba media model in `scope`: `Ok(None)` when
/// the row's own rates apply, `Ok(Some(rates))` when another scope's bundled
/// rates apply, or `Err(warning)` when no bundled media rate covers `scope`.
pub fn alibaba_media_rates(
    model: &str,
    scope: AlibabaScope,
) -> Result<Result<Option<&'static IndexMap<String, f64>>, String>, CostError> {
    if alibaba_media_scope(model)?.as_deref() == Some(scope.as_str()) {
        return Ok(Ok(None));
    }
    Ok(scoped_media_rates()
        .get(model)
        .and_then(|scopes| scopes.get(scope.as_str()))
        .map(Some)
        .ok_or_else(|| {
            format!(
                "alibaba '{model}': no bundled media rate for scope '{}'",
                scope.as_str()
            )
        }))
}

/// The token rows Alibaba prices per scope with one flat rate
/// (`ALIBABA_SCOPED_TOKEN_RATES`): model, then scope name.
type ScopedTokenRates = IndexMap<String, IndexMap<String, TokenPricing>>;

fn token_row(pricing: ModelPricing) -> Option<TokenPricing> {
    match pricing {
        ModelPricing::Tokens(row) => Some(row),
        ModelPricing::PerUnit(_) => None,
    }
}

fn parse_scoped_token_rates() -> ScopedTokenRates {
    let constant = required_constant("alibaba", "ALIBABA_SCOPED_TOKEN_RATES");
    let parsed: IndexMap<String, IndexMap<String, ModelPricing>> =
        serde_json::from_value(constant.clone())
            .unwrap_or_else(|error| panic!("ALIBABA_SCOPED_TOKEN_RATES does not parse: {error}"));
    parsed
        .into_iter()
        .map(|(model, scopes)| {
            let rows: IndexMap<String, TokenPricing> = scopes
                .into_iter()
                .filter_map(|(scope, pricing)| token_row(pricing).map(|row| (scope, row)))
                .collect();
            (model, rows)
        })
        .collect()
}

fn scoped_token_rates() -> &'static ScopedTokenRates {
    static RATES: OnceLock<ScopedTokenRates> = OnceLock::new();
    RATES.get_or_init(parse_scoped_token_rates)
}

/// One whole-request tier of a Qwen chat model in one scope (`AlibabaBand`).
#[derive(Debug, Clone, PartialEq)]
struct AlibabaBand {
    /// The tier starts above this many input tokens.
    above: f64,
    /// The tier runs through this many input tokens.
    through: f64,
    input: f64,
    output: f64,
    thinking_output: f64,
    /// `"thinking"` or `"non-thinking"` for a model with one fixed mode.
    mode: Option<String>,
}

fn band_number(band: &[Value], index: usize) -> f64 {
    band.get(index)
        .and_then(js::number_of)
        .unwrap_or_else(|| panic!("ALIBABA_CHAT: a band has no number at {index}"))
}

fn parse_band(band: &Value) -> AlibabaBand {
    let band: &[Value] = band
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or_else(|| panic!("ALIBABA_CHAT: a band is not an array"));
    AlibabaBand {
        above: band_number(band, 0),
        through: band_number(band, 1),
        input: band_number(band, 2),
        output: band_number(band, 3),
        thinking_output: band_number(band, 4),
        mode: band.get(5).and_then(Value::as_str).map(str::to_string),
    }
}

/// The Qwen chat tiers (`ALIBABA_CHAT`): model, then scope name.
type ChatBands = IndexMap<String, IndexMap<String, Vec<AlibabaBand>>>;

fn parse_scope_bands(scopes: &Value) -> IndexMap<String, Vec<AlibabaBand>> {
    scopes
        .as_object()
        .into_iter()
        .flatten()
        .map(|(scope, bands)| {
            let bands: Vec<AlibabaBand> = bands
                .as_array()
                .into_iter()
                .flatten()
                .map(parse_band)
                .collect();
            (scope.clone(), bands)
        })
        .collect()
}

fn parse_chat_bands() -> ChatBands {
    required_constant("alibaba-chat", "ALIBABA_CHAT")
        .as_object()
        .into_iter()
        .flatten()
        .map(|(model, scopes)| (model.clone(), parse_scope_bands(scopes)))
        .collect()
}

fn chat_bands() -> &'static ChatBands {
    static BANDS: OnceLock<ChatBands> = OnceLock::new();
    BANDS.get_or_init(parse_chat_bands)
}

const CHAT_SOURCE_URL: &str = "https://www.alibabacloud.com/help/en/model-studio/model-pricing";
const CHAT_SOURCE_AS_OF: &str = "2026-11-04";

/// `payload.enable_thinking`: absent, a flag, or the warning for any other
/// value.
fn thinking_flag(payload: &JsonObject) -> Result<Option<bool>, String> {
    match payload.get("enable_thinking") {
        None => Ok(None),
        Some(Value::Bool(flag)) => Ok(Some(*flag)),
        Some(_) => Err("alibaba: enable_thinking must be boolean".to_string()),
    }
}

/// The tier that holds `input` tokens: above its lower bound (a request of
/// zero tokens belongs to the tier that starts at zero) and within its upper.
fn band_holds(band: &AlibabaBand, input: f64) -> bool {
    (input > band.above || (input == 0.0 && band.above == 0.0)) && input <= band.through
}

/// The one tier a request of `input` tokens falls in, or the warning.
fn select_band<'a>(
    model: &str,
    scope: AlibabaScope,
    bands: &'a [AlibabaBand],
    input: f64,
) -> Result<&'a AlibabaBand, String> {
    let matches: Vec<&AlibabaBand> = bands
        .iter()
        .filter(|band| band_holds(band, input))
        .collect();
    if matches.len() > 1 {
        return Err(format!(
            "alibaba '{model}': published regional rates disagree within scope '{}'; no figure is quoted",
            scope.as_str()
        ));
    }
    matches.first().copied().ok_or_else(|| {
        format!(
            "alibaba '{model}': costHints.inputTokens exceeds the published tiers for '{}'",
            scope.as_str()
        )
    })
}

/// The rate of one tier, with the output rate the thinking mode selects.
fn band_pricing(band: &AlibabaBand, thinking: Option<bool>) -> Result<TokenPricing, String> {
    if band.output != band.thinking_output && thinking.is_none() {
        return Err(
            "alibaba: enable_thinking is required to select the published output rate".to_string(),
        );
    }
    let mode = band.mode.as_deref();
    if (mode == Some("thinking") && thinking == Some(false))
        || (mode == Some("non-thinking") && thinking == Some(true))
    {
        return Err("alibaba: enable_thinking conflicts with the published model mode".to_string());
    }
    let output = if thinking == Some(true) {
        band.thinking_output
    } else {
        band.output
    };
    Ok(TokenPricing {
        rate: TokenRate {
            input: band.input,
            output,
            cache_read: None,
            cache_write_5m: None,
            cache_write_1h: None,
            cache_write: None,
        },
        long_context: None,
        modality_rates: None,
        source: RateSource {
            url: CHAT_SOURCE_URL.to_string(),
            as_of: CHAT_SOURCE_AS_OF.to_string(),
        },
    })
}

/// `hints.inputTokens` when it is a non-negative safe integer.
fn whole_request_tokens(hints: Option<&CostHints>) -> Option<f64> {
    hints
        .and_then(|hints| hints.get("inputTokens"))
        .and_then(js::number_of)
        .filter(|input| js::is_safe_integer(*input) && *input >= 0.0)
}

/// The token row an Alibaba model is priced at in one scope, or the warning
/// that says why none is: a flat scoped rate, or the Qwen chat tier that
/// `costHints.inputTokens` and `payload.enable_thinking` select.
///
/// A model named after a member every JavaScript object inherits has no row
/// here either: the TypeScript finds that member, which holds no scope.
pub fn alibaba_token_entry(
    model: &str,
    scope: AlibabaScope,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<TokenPricing, String> {
    let no_rate = || {
        format!(
            "alibaba '{model}': no bundled rate for scope '{}'",
            scope.as_str()
        )
    };
    if let Some(scoped) = scoped_token_rates().get(model) {
        return scoped.get(scope.as_str()).cloned().ok_or_else(no_rate);
    }
    let bands: &[AlibabaBand] = chat_bands()
        .get(model)
        .and_then(|scopes| scopes.get(scope.as_str()))
        .ok_or_else(no_rate)?;
    let input = whole_request_tokens(hints).ok_or_else(|| {
        "alibaba: pass non-negative integer costHints.inputTokens to select the whole-request tier"
            .to_string()
    })?;
    let band = select_band(model, scope, bands, input)?;
    let thinking = thinking_flag(payload)?;
    band_pricing(band, thinking)
}

/// Which token modalities a scoped route prices apart from text.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct AllowedScopedModalities {
    pub image: bool,
    pub audio: bool,
    pub video: bool,
}

impl AllowedScopedModalities {
    /// The TypeScript's boolean form of the argument: on the google route it
    /// allows or forbids image, and on any other it allows nothing.
    pub fn from_flag(provider: &str, allowed: bool) -> AllowedScopedModalities {
        AllowedScopedModalities {
            image: provider == "google" && allowed,
            ..AllowedScopedModalities::default()
        }
    }
}

/// The non-text modalities a scoped Alibaba token model prices apart from
/// text, read across the model's scopes so that a scope without a row still
/// reports them. Every other Alibaba token row is text only.
pub fn alibaba_allowed_modalities(model: &str) -> AllowedScopedModalities {
    let rows = scoped_token_rates().get(model);
    let prices = |has: fn(&ModalityRates) -> bool| {
        rows.is_some_and(|rows| {
            rows.values()
                .any(|row| row.modality_rates.as_ref().is_some_and(has))
        })
    };
    AllowedScopedModalities {
        image: prices(|rates| rates.image.is_some()),
        audio: prices(|rates| rates.audio.is_some()),
        video: prices(|rates| rates.video.is_some()),
    }
}

/// The keys that carry media in a chat or Gemini request.
const MEDIA_KEYS: [&str; 11] = [
    "inlineData",
    "fileData",
    "inline_data",
    "file_data",
    "image_url",
    "video_url",
    "audio_url",
    "input_audio",
    "audio",
    "video",
    "image",
];

/// A Gemini `inlineData` / `fileData` part whose MIME type is a modality the
/// route prices.
fn is_allowed_media_part(key: &str, value: &Value, allowed: AllowedScopedModalities) -> bool {
    if key != "inlineData" && key != "fileData" {
        return false;
    }
    let mime_type = value
        .as_object()
        .and_then(|part| part.get("mimeType"))
        .and_then(Value::as_str);
    let Some(mime_type) = mime_type else {
        return false;
    };
    let lower = js::trim(mime_type).to_lowercase();
    (allowed.image && lower.starts_with("image/"))
        || (allowed.audio && lower.starts_with("audio/"))
        || (allowed.video && lower.starts_with("video/"))
}

/// A Gemini part typed as a modality the route does not price.
fn names_unpriced_modality(kind: Option<&Value>, allowed: AllowedScopedModalities) -> bool {
    match kind.and_then(Value::as_str) {
        Some("image") => !allowed.image,
        Some("video") => !allowed.video,
        Some("audio") => !allowed.audio,
        _ => false,
    }
}

/// Who asks, and what they may send besides text.
#[derive(Clone, Copy)]
struct TextOnlyRule {
    google: bool,
    allowed: AllowedScopedModalities,
}

fn object_is_text_only(object: &JsonObject, rule: TextOnlyRule) -> bool {
    if rule.google && names_unpriced_modality(object.get("type"), rule.allowed) {
        return false;
    }
    object.iter().all(|(key, child)| {
        is_allowed_media_part(key, child, rule.allowed)
            || (!MEDIA_KEYS.contains(&key.as_str()) && is_text_only(child, rule))
    })
}

/// Whether a value, at any depth, carries nothing but text and the media the
/// route prices.
fn is_text_only(value: &Value, rule: TextOnlyRule) -> bool {
    match value {
        Value::Array(items) => items.iter().all(|item| is_text_only(item, rule)),
        Value::Object(object) => object_is_text_only(object, rule),
        _ => true,
    }
}

/// `value !== undefined && value !== 0`: a declared count that is not zero.
fn is_declared_nonzero(value: Option<&Value>) -> bool {
    value.is_some_and(|value| js::number_of(value) != Some(0.0))
}

/// Whether the hints declare tokens of a modality the route does not price.
fn declares_unpriced_modality(hints: Option<&CostHints>, allowed: AllowedScopedModalities) -> bool {
    let declared = |fields: [&str; 2]| {
        fields
            .iter()
            .any(|field| is_declared_nonzero(hints.and_then(|hints| hints.get(field))))
    };
    (!allowed.audio && declared(["audioInputTokens", "audioOutputTokens"]))
        || (!allowed.image && declared(["imageInputTokens", "imageOutputTokens"]))
        || (!allowed.video && declared(["videoInputTokens", "videoOutputTokens"]))
}

/// `first ?? second`: `undefined` and `null` both fall through.
fn nullish_or<'a>(first: Option<&'a Value>, second: Option<&'a Value>) -> Option<&'a Value> {
    match first {
        None | Some(Value::Null) => second,
        value => value,
    }
}

/// One requested response modality that the route prices.
fn is_priced_response_modality(modality: &Value, allowed: AllowedScopedModalities) -> bool {
    match modality.as_str() {
        Some("TEXT" | "text") => true,
        Some("IMAGE" | "image") => allowed.image,
        Some("AUDIO" | "audio") => allowed.audio,
        Some("VIDEO" | "video") => allowed.video,
        _ => false,
    }
}

/// The response modalities a request asks for, under any of the three names
/// the providers use. `Some(null)` is a name that was set to `null`.
fn response_modalities(payload: &JsonObject) -> Option<&Value> {
    let config = payload.get("generationConfig").and_then(Value::as_object);
    let from_config = config.and_then(|config| config.get("responseModalities"));
    nullish_or(
        nullish_or(from_config, payload.get("response_modalities")),
        payload.get("modalities"),
    )
}

/// Why a scoped token route (Alibaba, Google) does not price this request,
/// if it does not: media or modality counts the route has no rate for, a
/// response modality other than text, or batch processing.
pub fn scoped_payload_problem(
    provider: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
    allowed: AllowedScopedModalities,
) -> Option<String> {
    let rule = TextOnlyRule {
        google: provider == "google",
        allowed,
    };
    if !object_is_text_only(payload, rule) || declares_unpriced_modality(hints, allowed) {
        return Some(format!(
            "{provider}: non-text modality pricing is not bundled for this route"
        ));
    }
    let unpriced_response = response_modalities(payload).is_some_and(|modalities| {
        !modalities.as_array().is_some_and(|items| {
            items
                .iter()
                .all(|item| is_priced_response_modality(item, allowed))
        })
    });
    if unpriced_response {
        return Some(format!(
            "{provider}: response modalities other than text are not bundled"
        ));
    }
    let batch = hints
        .and_then(|hints| hints.get("serviceTier"))
        .and_then(Value::as_str)
        == Some("batch");
    let deferred = payload.get("service_tier").and_then(Value::as_str) == Some("deferred");
    if batch || deferred {
        return Some(format!(
            "{provider}: batch pricing is not bundled for this route"
        ));
    }
    None
}
