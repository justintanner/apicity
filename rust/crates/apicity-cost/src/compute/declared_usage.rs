//! Caller-declared token usage priced at a token row's rates
//! (`evaluateDeclaredUsage`), typically a response's reported `usage`.
//!
//! `inputTokens` is the total input and the two cache counts are disjoint
//! subsets of it, so the uncached remainder is the total minus both and no
//! token is billed twice. The audio, image and video counts partition the
//! totals in the same way; text is what remains. Every gap (a missing or
//! invalid count, subsets larger than the total, a count with no bundled
//! rate, a tier other than Standard, regional processing) fails closed with
//! no rate in the breakdown, so a reader sees the estimate as unknown and is
//! not quoted Standard rates for a bill the provider computes differently.

use serde_json::Value;

use crate::anthropic_cache::{anthropic_cache_ttl_of_payload, AnthropicCacheTtl};
use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::openai_cache::openai_cache_problem;
use crate::pricing::{
    is_priced_provider, pricing_constant, pricing_lookup, ModalityRate, PricingEntry, TokenPricing,
    TokenRate,
};
use crate::types::{
    CacheWrite1h, ContextTier, CostBreakdown, CostEstimate, CostHints, CostModalities,
    CostModalityBreakdown, CostSource, CostUnit,
};

use super::common::{
    count_or_zero, estimate, failed_with, has_tools, hint, is_bool, is_set_flag, is_text,
    is_token_count, model_not_found, service_tier, unknown_tokens,
};
use super::script_calls::{fireworks_entry, fireworks_pricing_problem, ScriptEntry};

/// The token counts a caller can declare. Declaring any of them on the
/// openai or xai route switches it from the chars/4 heuristic to this path.
pub(crate) const DECLARED_USAGE_FIELDS: [&str; 13] = [
    "inputTokens",
    "outputTokens",
    "cacheReadInputTokens",
    "cacheWriteInputTokens",
    "audioInputTokens",
    "imageInputTokens",
    "videoInputTokens",
    "cacheReadAudioInputTokens",
    "cacheReadImageInputTokens",
    "cacheReadVideoInputTokens",
    "audioOutputTokens",
    "imageOutputTokens",
    "videoOutputTokens",
];

const SOURCE: CostSource = CostSource::DeclaredTokensTable;

/// Whether the caller declared any token count.
pub(crate) fn has_declared_usage(hints: Option<&CostHints>) -> bool {
    DECLARED_USAGE_FIELDS
        .iter()
        .any(|field| hint(hints, field).is_some())
}

/// Cache writes, a long-context tier and per-modality rates all depend on
/// billed counts a chars/4 estimate cannot see, so such a row has no
/// heuristic path.
pub(crate) fn requires_declared_usage(entry: &TokenPricing) -> bool {
    entry.rate.cache_write.is_some()
        || entry.long_context.is_some()
        || entry.modality_rates.is_some()
}

/// A rate sets at most one write field: `rate.cacheWrite ?? rate.cacheWrite5m`.
fn write_rate_of(rate: &TokenRate) -> Option<f64> {
    rate.cache_write.or(rate.cache_write_5m)
}

/// `JSON.stringify(tier)` for a tier that is present.
fn tier_text(tier: &Value) -> String {
    js::json_stringify(tier)
}

/// Why OpenAI's bundled Standard rates do not price this request, if they
/// do not: a tier, a speed, regional processing or an extended cache write.
pub(crate) fn openai_pricing_problem(
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Option<String> {
    let tier = service_tier(payload, hints).filter(|tier| !tier.is_null());
    if let Some(tier) = tier.filter(|tier| !is_standard_tier(tier)) {
        return Some(format!(
            "openai: service tier {} is not bundled; only Standard processing is priced",
            tier_text(tier)
        ));
    }
    let speed = payload.get("speed");
    if speed.is_some() && !is_text(speed, "standard") {
        return Some("openai: non-Standard speed is not bundled".to_string());
    }
    if is_set_flag(hint(hints, "regionalProcessing")) {
        return Some(
            "openai: regional processing (data residency) and FedRAMP uplift is not bundled"
                .to_string(),
        );
    }
    openai_cache_problem(payload)
}

/// The tiers billed at the bundled Standard rates. A response reports
/// Standard processing as "default"; a request's "auto" runs on the
/// project's default tier.
fn is_standard_tier(tier: &Value) -> bool {
    matches!(tier.as_str(), Some("default" | "auto"))
}

const XAI_TIERS: [&str; 3] = ["default", "auto", "priority"];
const XAI_REGIONAL_MODELS: [&str; 2] = ["grok-4.6", "grok-4.7"];

/// Why xAI's bundled rates do not price this request, if they do not.
pub(crate) fn xai_pricing_problem(
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Option<String> {
    let tier = service_tier(payload, hints);
    let known_tier = |tier: &Value| tier.as_str().is_some_and(|name| XAI_TIERS.contains(&name));
    if tier.is_some_and(|tier| !known_tier(tier)) {
        return Some(
            "xai: costHints.serviceTier / service_tier is not bundled (including batch); no estimate is quoted"
                .to_string(),
        );
    }
    let regional = hint(hints, "regionalProcessing");
    let us_processing = is_bool(regional, true) && XAI_REGIONAL_MODELS.contains(&model);
    if is_set_flag(regional) && !us_processing {
        return Some(
            "xai: costHints.regionalProcessing supports only US processing on grok-4.6 and grok-4.7; no estimate is quoted"
                .to_string(),
        );
    }
    None
}

/// What xAI multiplies its token rates by: 2 for priority processing, 1.1
/// for US regional processing.
pub(crate) fn xai_multiplier(payload: &JsonObject, hints: Option<&CostHints>) -> f64 {
    let priority = if is_text(service_tier(payload, hints), "priority") {
        2.0
    } else {
        1.0
    };
    let regional = if is_bool(hint(hints, "regionalProcessing"), true) {
        1.1
    } else {
        1.0
    };
    priority * regional
}

/// The warning for an xAI request with tools, whose fees are not tokens.
pub(crate) fn xai_warnings(payload: &JsonObject) -> Vec<String> {
    if has_tools(payload) {
        return vec![
            "xai: server-side tool fees are not included in this token estimate".to_string(),
        ];
    }
    Vec::new()
}

/// The warning for an OpenAI request with tools, whose fees are not tokens.
pub(crate) fn openai_warnings(payload: &JsonObject) -> Vec<String> {
    if has_tools(payload) {
        return vec![
            "openai: tool call fees (web/file search and containers) are not included in this token estimate"
                .to_string(),
        ];
    }
    Vec::new()
}

/// The tool warning of the providers that have one generic wording.
fn tool_warnings(provider: &str, payload: &JsonObject) -> Vec<String> {
    match provider {
        "openai" => openai_warnings(payload),
        "xai" => xai_warnings(payload),
        "fireworks" | "anthropic" | "alibaba" | "google" if has_tools(payload) => vec![format!(
            "{provider}: tool charges are not included in this token estimate"
        )],
        _ => Vec::new(),
    }
}

/// The declared counts, each absent one read as zero.
struct Counts {
    input: f64,
    output: f64,
    cache_read: f64,
    cache_write: f64,
    one_hour: f64,
    audio_in: f64,
    image_in: f64,
    video_in: f64,
    audio_cached: f64,
    image_cached: f64,
    video_cached: f64,
    audio_out: f64,
    image_out: f64,
    video_out: f64,
}

fn read_counts(hints: Option<&CostHints>, one_hour: f64) -> Counts {
    let count = |field: &str| count_or_zero(hint(hints, field));
    Counts {
        input: count("inputTokens"),
        output: count("outputTokens"),
        cache_read: count("cacheReadInputTokens"),
        cache_write: count("cacheWriteInputTokens"),
        one_hour,
        audio_in: count("audioInputTokens"),
        image_in: count("imageInputTokens"),
        video_in: count("videoInputTokens"),
        audio_cached: count("cacheReadAudioInputTokens"),
        image_cached: count("cacheReadImageInputTokens"),
        video_cached: count("cacheReadVideoInputTokens"),
        audio_out: count("audioOutputTokens"),
        image_out: count("imageOutputTokens"),
        video_out: count("videoOutputTokens"),
    }
}

fn text(x: f64) -> String {
    js::number_to_string(x)
}

/// The first bound the modality counts break, if any: they partition the
/// totals, and text is what remains.
fn modality_partition_problem(c: &Counts) -> Option<String> {
    if c.audio_in + c.image_in + c.video_in > c.input {
        return Some(format!(
            "costHints.audioInputTokens + costHints.imageInputTokens + costHints.videoInputTokens ({}) exceed costHints.inputTokens ({})",
            text(c.audio_in + c.image_in + c.video_in),
            text(c.input)
        ));
    }
    if c.audio_cached > c.audio_in {
        return Some(format!(
            "costHints.cacheReadAudioInputTokens ({}) exceeds costHints.audioInputTokens ({})",
            text(c.audio_cached),
            text(c.audio_in)
        ));
    }
    if c.image_cached > c.image_in {
        return Some(format!(
            "costHints.cacheReadImageInputTokens ({}) exceeds costHints.imageInputTokens ({})",
            text(c.image_cached),
            text(c.image_in)
        ));
    }
    if c.video_cached > c.video_in {
        return Some(format!(
            "costHints.cacheReadVideoInputTokens ({}) exceeds costHints.videoInputTokens ({})",
            text(c.video_cached),
            text(c.video_in)
        ));
    }
    if c.audio_cached + c.image_cached + c.video_cached > c.cache_read {
        return Some(format!(
            "costHints.cacheReadAudioInputTokens + costHints.cacheReadImageInputTokens + costHints.cacheReadVideoInputTokens ({}) exceed costHints.cacheReadInputTokens ({})",
            text(c.audio_cached + c.image_cached + c.video_cached),
            text(c.cache_read)
        ));
    }
    let text_cached = c.cache_read - c.audio_cached - c.image_cached - c.video_cached;
    let text_in = c.input - c.audio_in - c.image_in - c.video_in;
    if text_cached > text_in {
        return Some(format!(
            "the cached text tokens ({}) exceed the text input tokens ({})",
            text(text_cached),
            text(text_in)
        ));
    }
    if c.audio_out > c.output {
        return Some(format!(
            "costHints.audioOutputTokens ({}) exceeds costHints.outputTokens ({})",
            text(c.audio_out),
            text(c.output)
        ));
    }
    if c.audio_out + c.image_out + c.video_out > c.output {
        return Some(format!(
            "costHints.audioOutputTokens + costHints.imageOutputTokens + costHints.videoOutputTokens ({}) exceeds costHints.outputTokens ({})",
            text(c.audio_out + c.image_out + c.video_out),
            text(c.output)
        ));
    }
    None
}

/// The row's three non-text modality rates.
struct Modalities<'a> {
    audio: Option<&'a ModalityRate>,
    image: Option<&'a ModalityRate>,
    video: Option<&'a ModalityRate>,
}

fn modalities_of(entry: &TokenPricing) -> Modalities<'_> {
    let rates = entry.modality_rates.as_ref();
    Modalities {
        audio: rates.and_then(|rates| rates.audio.as_ref()),
        image: rates.and_then(|rates| rates.image.as_ref()),
        video: rates.and_then(|rates| rates.video.as_ref()),
    }
}

/// The counts a row needs before it can be priced, in the order the
/// TypeScript names them in its warning.
fn required_fields(entry: &TokenPricing, modalities: &Modalities<'_>) -> Vec<&'static str> {
    let mut required: Vec<&'static str> = vec!["inputTokens", "outputTokens"];
    if entry.rate.cache_read.is_some() {
        required.push("cacheReadInputTokens");
    }
    if write_rate_of(&entry.rate).is_some() {
        required.push("cacheWriteInputTokens");
    }
    if let Some(audio) = modalities.audio {
        required.push("audioInputTokens");
        if audio.cache_read.is_some() {
            required.push("cacheReadAudioInputTokens");
        }
        if audio.output.is_some() {
            required.push("audioOutputTokens");
        }
    }
    if let Some(image) = modalities.image {
        required.push("imageInputTokens");
        if image.output.is_some() {
            required.push("imageOutputTokens");
        }
        if image.cache_read.is_some() {
            required.push("cacheReadImageInputTokens");
        }
    }
    if let Some(video) = modalities.video {
        required.push("videoInputTokens");
        if video.output.is_some() {
            required.push("videoOutputTokens");
        }
        if video.cache_read.is_some() {
            required.push("cacheReadVideoInputTokens");
        }
    }
    required
}

/// `costHints.a, costHints.b`.
fn named(fields: &[&str]) -> String {
    fields
        .iter()
        .map(|field| format!("costHints.{field}"))
        .collect::<Vec<String>>()
        .join(", ")
}

/// The warning for counts that are required and absent, or present and not
/// a non-negative safe integer; `None` when every count is usable.
fn count_problem(
    provider: &str,
    model: &str,
    required: &[&'static str],
    hints: Option<&CostHints>,
) -> Option<String> {
    let missing: Vec<&str> = required
        .iter()
        .copied()
        .filter(|field| hint(hints, field).is_none())
        .collect();
    let invalid: Vec<&str> = DECLARED_USAGE_FIELDS
        .iter()
        .copied()
        .filter(|field| {
            let value = hint(hints, field);
            value.is_some() && !is_token_count(value)
        })
        .collect();
    if missing.is_empty() && invalid.is_empty() {
        return None;
    }
    let mut problems: Vec<String> = Vec::new();
    if !missing.is_empty() {
        problems.push(format!("pass {}", named(&missing)));
    }
    if !invalid.is_empty() {
        problems.push(format!(
            "{} must be a non-negative integer",
            named(&invalid)
        ));
    }
    Some(format!(
        "{provider} '{model}' is priced from declared token usage; {}. No estimate is quoted.",
        problems.join("; ")
    ))
}

/// Anthropic's one-hour cache writes: the count, or the warning that says
/// why the request cannot be priced. Other providers have none.
fn anthropic_one_hour(
    payload: &JsonObject,
    hints: Option<&CostHints>,
    ttl: AnthropicCacheTtl,
) -> Result<f64, &'static str> {
    let declared = hint(hints, "cacheWrite1hInputTokens");
    let cache_write = count_or_zero(hint(hints, "cacheWriteInputTokens"));
    let one_hour = match declared {
        None => 0.0,
        Some(value) if is_token_count(Some(value)) => count_or_zero(Some(value)),
        Some(_) => return Err(ONE_HOUR_SUBSET),
    };
    if one_hour > cache_write {
        return Err(ONE_HOUR_SUBSET);
    }
    if ttl == AnthropicCacheTtl::OneHour && cache_write > 0.0 && declared.is_none() {
        return Err(
            "anthropic: pass costHints.cacheWrite1hInputTokens for the declared 1h cache TTL",
        );
    }
    let geo = payload.get("inference_geo");
    let speed = payload.get("speed");
    if (geo.is_some() && !is_text(geo, "global"))
        || (speed.is_some() && !is_text(speed, "standard"))
    {
        return Err(
            "anthropic: inference_geo or speed pricing is not bundled; no estimate is quoted",
        );
    }
    Ok(one_hour)
}

const ONE_HOUR_SUBSET: &str = "anthropic: costHints.cacheWrite1hInputTokens must be a non-negative integer subset of costHints.cacheWriteInputTokens";

/// The warning for a tier or a regional uplift the Standard rates do not
/// price. xAI and Fireworks have their own rules and are not judged here.
fn processing_problem(
    provider: &str,
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Option<String> {
    if provider == "xai" || provider == "fireworks" {
        return None;
    }
    let tier = service_tier(payload, hints).filter(|tier| !tier.is_null());
    if let Some(tier) = tier.filter(|tier| !is_standard_tier(tier)) {
        return Some(format!(
            "{provider} '{model}': service tier {} is not bundled; only Standard processing (service_tier \"default\" or \"auto\") is priced. No estimate is quoted.",
            tier_text(tier)
        ));
    }
    if is_set_flag(hint(hints, "regionalProcessing")) {
        return Some(format!(
            "{provider} '{model}': regional processing (data residency) and FedRAMP endpoints bill an uplift that is not bundled. No estimate is quoted."
        ));
    }
    None
}

/// The rates one request is priced at: the long-context tier when the input
/// is above its boundary, and xAI's multiplier on input, output and cached
/// input. The write rates are never multiplied.
struct EffectiveRate {
    input: f64,
    output: f64,
    cache_read: Option<f64>,
    /// `cacheWrite ?? cacheWrite5m`.
    write: Option<f64>,
    cache_write_1h: Option<f64>,
}

fn effective_rate(base: &TokenRate, multiplier: f64) -> EffectiveRate {
    EffectiveRate {
        input: base.input * multiplier,
        output: base.output * multiplier,
        cache_read: base.cache_read.map(|rate| rate * multiplier),
        write: write_rate_of(base),
        cache_write_1h: base.cache_write_1h,
    }
}

/// The warning for a declared count the row has no rate for.
fn unpriced_count_problem(
    provider: &str,
    model: &str,
    c: &Counts,
    rate: &EffectiveRate,
    modalities: &Modalities<'_>,
) -> Option<String> {
    if c.cache_read > 0.0 && rate.cache_read.is_none() {
        return Some(format!(
            "{provider} '{model}' has no bundled cached-input rate, so costHints.cacheReadInputTokens must be 0. No estimate is quoted."
        ));
    }
    if c.one_hour > 0.0 && rate.cache_write_1h.is_none() {
        return Some("anthropic: no bundled one-hour cache-write rate".to_string());
    }
    if c.cache_write > 0.0 && rate.write.is_none() {
        return Some(format!(
            "{provider} '{model}' has no bundled cache-write rate, so costHints.cacheWriteInputTokens must be 0. No estimate is quoted."
        ));
    }
    if (c.audio_in > 0.0 || c.audio_out > 0.0) && modalities.audio.is_none() {
        return Some(format!(
            "{provider} '{model}' has no bundled audio-token rate, so costHints.audioInputTokens and costHints.audioOutputTokens must be 0. No estimate is quoted."
        ));
    }
    if (c.image_in > 0.0 || c.image_out > 0.0) && modalities.image.is_none() {
        return Some(format!(
            "{provider} '{model}' has no bundled image-token rate, so costHints.imageInputTokens and costHints.imageOutputTokens must be 0. No estimate is quoted."
        ));
    }
    if (c.video_in > 0.0 || c.video_out > 0.0) && modalities.video.is_none() {
        return Some(format!(
            "{provider} '{model}' has no bundled video-token rate, so costHints.videoInputTokens and costHints.videoOutputTokens must be 0. No estimate is quoted."
        ));
    }
    let cache_read_of = |rate: Option<&ModalityRate>| rate.and_then(|rate| rate.cache_read);
    let output_of = |rate: Option<&ModalityRate>| rate.and_then(|rate| rate.output);
    let unpriced = (c.audio_cached > 0.0 && cache_read_of(modalities.audio).is_none())
        || (c.image_cached > 0.0 && cache_read_of(modalities.image).is_none())
        || (c.video_cached > 0.0 && cache_read_of(modalities.video).is_none())
        || (c.audio_out > 0.0 && output_of(modalities.audio).is_none())
        || (c.image_out > 0.0 && output_of(modalities.image).is_none())
        || (c.video_out > 0.0 && output_of(modalities.video).is_none());
    unpriced.then(|| {
        format!(
            "{provider} '{model}' has no bundled rate for a declared modality count. No estimate is quoted."
        )
    })
}

/// One modality's share of the breakdown.
fn modality_breakdown(
    input: f64,
    cached: f64,
    output: f64,
    input_rate: f64,
    cache_read_rate: Option<f64>,
    output_rate: Option<f64>,
) -> CostModalityBreakdown {
    CostModalityBreakdown {
        input_tokens: input,
        cache_read_input_tokens: cached,
        output_tokens: output_rate.map(|_| output),
        input_usd_per_million: input_rate,
        cache_read_usd_per_million: cache_read_rate,
        output_usd_per_million: output_rate,
    }
}

fn rated_modality(
    rate: Option<&ModalityRate>,
    input: f64,
    cached: f64,
    output: f64,
) -> Option<CostModalityBreakdown> {
    rate.map(|rate| {
        modality_breakdown(
            input,
            cached,
            output,
            rate.input,
            rate.cache_read,
            rate.output,
        )
    })
}

/// The text counts: what remains of each total once audio, image and video
/// are taken out. Without modality rates every count stays text.
struct TextCounts {
    input: f64,
    cached: f64,
    output: f64,
}

fn text_counts(c: &Counts) -> TextCounts {
    TextCounts {
        input: c.input - c.audio_in - c.image_in - c.video_in,
        cached: c.cache_read - c.audio_cached - c.image_cached - c.video_cached,
        output: c.output - c.audio_out - c.image_out - c.video_out,
    }
}

/// The figure, summed in the order the TypeScript sums it.
fn usd_of(c: &Counts, text: &TextCounts, rate: &EffectiveRate, modalities: &Modalities<'_>) -> f64 {
    let input_of = |rate: Option<&ModalityRate>| rate.map_or(0.0, |rate| rate.input);
    let cached_of =
        |rate: Option<&ModalityRate>| rate.and_then(|rate| rate.cache_read).unwrap_or(0.0);
    let output_of = |rate: Option<&ModalityRate>| rate.and_then(|rate| rate.output).unwrap_or(0.0);
    let uncached = text.input - text.cached - c.cache_write;
    (uncached * rate.input
        + text.cached * rate.cache_read.unwrap_or(0.0)
        + (c.cache_write - c.one_hour) * rate.write.unwrap_or(0.0)
        + c.one_hour * rate.cache_write_1h.unwrap_or(0.0)
        + text.output * rate.output
        + (c.audio_in - c.audio_cached) * input_of(modalities.audio)
        + c.audio_cached * cached_of(modalities.audio)
        + c.audio_out * output_of(modalities.audio)
        + (c.image_in - c.image_cached) * input_of(modalities.image)
        + c.image_cached * cached_of(modalities.image)
        + c.image_out * output_of(modalities.image)
        + (c.video_in - c.video_cached) * input_of(modalities.video)
        + c.video_cached * cached_of(modalities.video)
        + c.video_out * output_of(modalities.video))
        / 1_000_000.0
}

fn modalities_breakdown(
    c: &Counts,
    text: &TextCounts,
    rate: &EffectiveRate,
    modalities: &Modalities<'_>,
) -> CostModalities {
    CostModalities {
        text: modality_breakdown(
            text.input,
            text.cached,
            text.output,
            rate.input,
            rate.cache_read,
            Some(rate.output),
        ),
        audio: rated_modality(modalities.audio, c.audio_in, c.audio_cached, c.audio_out),
        image: rated_modality(modalities.image, c.image_in, c.image_cached, c.image_out),
        video: rated_modality(modalities.video, c.video_in, c.video_cached, c.video_out),
    }
}

/// What the request's pricing depends on besides its counts.
struct Tiering {
    anthropic: bool,
    /// `None` for a row with no long-context tier.
    context_tier: Option<ContextTier>,
}

fn breakdown_of(
    entry: &TokenPricing,
    c: &Counts,
    rate: &EffectiveRate,
    modalities: &Modalities<'_>,
    tiering: &Tiering,
) -> CostBreakdown {
    let text = text_counts(c);
    let one_hour_rate = rate.cache_write_1h.filter(|_| tiering.anthropic);
    CostBreakdown {
        input_tokens: Some(c.input),
        output_tokens: Some(c.output),
        unit: Some(CostUnit::Tokens),
        input_usd_per_million: Some(rate.input),
        output_usd_per_million: Some(rate.output),
        cache_read_input_tokens: rate.cache_read.map(|_| c.cache_read),
        cache_read_usd_per_million: rate.cache_read,
        cache_write_input_tokens: rate.write.map(|_| c.cache_write),
        cache_write_usd_per_million: rate.write,
        cache_write_1h_input_tokens: one_hour_rate.map(|_| c.one_hour),
        cache_write_1h: one_hour_rate.map(|usd_per_million| CacheWrite1h {
            input_tokens: c.one_hour,
            usd_per_million,
        }),
        context_tier: tiering.context_tier,
        modalities: entry
            .modality_rates
            .as_ref()
            .map(|_| modalities_breakdown(c, &text, rate, modalities)),
        ..CostBreakdown::default()
    }
}

const FIREWORKS_SIZE_NOTE: &str = "Fireworks size-band rate from pinned model metadata; cached input has the same rate as other input and output.";

/// The note on a Fireworks model priced by its size band.
fn fireworks_notes(provider: &str, model: &str) -> Option<Vec<String>> {
    if provider != "fireworks" {
        return None;
    }
    let sizes = pricing_constant("fireworks", "FIREWORKS_MODEL_SIZES")?.as_object()?;
    sizes
        .contains_key(model)
        .then(|| vec![FIREWORKS_SIZE_NOTE.to_string()])
}

/// The row to price, as the TypeScript finds it.
enum Resolved<'a> {
    /// No row: `undefined`.
    Missing,
    /// A per-unit row, or a member every JavaScript object inherits.
    NotTokens,
    Borrowed(&'a TokenPricing),
    Owned(Box<TokenPricing>),
}

fn resolve_entry<'a>(
    provider: &str,
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
    selected_entry: Option<&'a TokenPricing>,
) -> Result<Resolved<'a>, CostError> {
    if let Some(entry) = selected_entry {
        return Ok(Resolved::Borrowed(entry));
    }
    if provider == "fireworks" {
        return Ok(match fireworks_entry(model, payload, hints)? {
            ScriptEntry::Missing => Resolved::Missing,
            ScriptEntry::NotTokens => Resolved::NotTokens,
            ScriptEntry::Tokens(entry) => Resolved::Owned(entry),
        });
    }
    if !is_priced_provider(provider) {
        // `PRICING[provider]` is undefined and the TypeScript reads a
        // property of it.
        return Err(CostError::new(format!(
            "Cannot read properties of undefined (reading '{model}')"
        )));
    }
    Ok(match pricing_lookup(provider, model) {
        None => Resolved::Missing,
        Some(PricingEntry::Tokens(entry)) => Resolved::Borrowed(entry),
        Some(_) => Resolved::NotTokens,
    })
}

/// The provider's own reason not to price the request, checked before the
/// row is looked up.
fn provider_problem(
    provider: &str,
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<Option<String>, CostError> {
    match provider {
        "openai" => Ok(openai_pricing_problem(payload, hints)),
        "xai" => Ok(xai_pricing_problem(model, payload, hints)),
        "fireworks" => fireworks_pricing_problem(model, payload, hints),
        _ => Ok(None),
    }
}

/// Price a token row from declared usage, once the row is known.
fn evaluate_entry(
    provider: &str,
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
    entry: &TokenPricing,
) -> CostEstimate {
    let rate_as_of = entry.source.as_of.as_str();
    let unknown = |warning: String| unknown_tokens(rate_as_of, vec![warning]);
    let anthropic = provider == "anthropic";
    let ttl = if anthropic {
        anthropic_cache_ttl_of_payload(payload)
    } else {
        AnthropicCacheTtl::FiveMinutes
    };
    if ttl == AnthropicCacheTtl::Invalid {
        return unknown("anthropic: cache_control.ttl must be 5m or 1h".to_string());
    }
    let modalities = modalities_of(entry);
    let required = required_fields(entry, &modalities);
    if !has_declared_usage(hints) {
        return unknown(format!(
            "{provider} '{model}' bills cache writes, a long-context tier or per-modality rates that a chars/4 estimate cannot see; pass the response's usage as {}. No estimate is quoted.",
            named(&required)
        ));
    }
    if let Some(problem) = count_problem(provider, model, &required, hints) {
        return unknown(problem);
    }
    let one_hour = if anthropic {
        match anthropic_one_hour(payload, hints, ttl) {
            Ok(one_hour) => one_hour,
            Err(warning) => return unknown(warning.to_string()),
        }
    } else {
        0.0
    };
    let counts = read_counts(hints, one_hour);
    if counts.cache_read + counts.cache_write > counts.input {
        return unknown(format!(
            "{provider} '{model}': costHints.cacheReadInputTokens + costHints.cacheWriteInputTokens ({}) exceed costHints.inputTokens ({}). inputTokens is the total input, cached and cache-write tokens included (usage.input_tokens or usage.prompt_tokens). No estimate is quoted.",
            text(counts.cache_read + counts.cache_write),
            text(counts.input)
        ));
    }
    if let Some(problem) = modality_partition_problem(&counts) {
        return unknown(format!(
            "{provider} '{model}': {problem}. The audio, image and video counts are subsets of the totals and text is what remains. No estimate is quoted."
        ));
    }
    if let Some(problem) = processing_problem(provider, model, payload, hints) {
        return unknown(problem);
    }
    let long_context = entry.long_context.as_ref();
    let long = long_context.is_some_and(|tier| counts.input > tier.above_input_tokens);
    let base_rate = match long_context {
        Some(tier) if long => &tier.rate,
        _ => &entry.rate,
    };
    let multiplier = if provider == "xai" {
        xai_multiplier(payload, hints)
    } else {
        1.0
    };
    let rate = effective_rate(base_rate, multiplier);
    if let Some(problem) = unpriced_count_problem(provider, model, &counts, &rate, &modalities) {
        return unknown(problem);
    }
    let tiering = Tiering {
        anthropic,
        context_tier: long_context.map(|_| {
            if long {
                ContextTier::Long
            } else {
                ContextTier::Short
            }
        }),
    };
    let usd = usd_of(&counts, &text_counts(&counts), &rate, &modalities);
    let breakdown = breakdown_of(entry, &counts, &rate, &modalities, &tiering);
    let mut priced = estimate(
        SOURCE,
        usd,
        breakdown,
        rate_as_of,
        tool_warnings(provider, payload),
    );
    priced.notes = fireworks_notes(provider, model);
    priced
}

/// Price caller-declared token usage at the model's token row.
///
/// `selected_entry` overrides the table row, for a caller that has already
/// picked a scoped rate. `compute_estimate` reaches this on the token
/// routes; the "actual" side calls it directly to price a response's
/// reported usage, which is why it reads either cache-write field:
/// Anthropic's rows publish `cacheWrite5m`.
///
/// An error is what the TypeScript throws: a provider with no rate table, or
/// a Fireworks pricing rule that tripped over the payload.
pub fn evaluate_declared_usage(
    provider: &str,
    model: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
    selected_entry: Option<&TokenPricing>,
) -> Result<CostEstimate, CostError> {
    if let Some(problem) = provider_problem(provider, model, payload, hints)? {
        return Ok(failed_with(SOURCE, problem));
    }
    let resolved = resolve_entry(provider, model, payload, hints, selected_entry)?;
    let entry: &TokenPricing = match &resolved {
        Resolved::Missing => {
            return Ok(failed_with(SOURCE, model_not_found(provider, model)));
        }
        Resolved::NotTokens => {
            return Ok(failed_with(
                SOURCE,
                format!("{provider} '{model}' is per-unit billed, not token-billed"),
            ));
        }
        Resolved::Borrowed(entry) => entry,
        Resolved::Owned(entry) => entry,
    };
    Ok(evaluate_entry(provider, model, payload, hints, entry))
}
