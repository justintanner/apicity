//! What an answer's usage is worth at the bundled rates (`derive` and its
//! helpers in `actual.ts`).
//!
//! The usage is what the response reported; the request only selects the
//! rate. Nothing is derived from the request alone, because such a figure
//! would only repeat the estimate it is compared with.

use url::Url;

use crate::compute::{compute_estimate, evaluate_declared_usage};
use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::pricing::{
    is_priced_provider, pricing_lookup, ModalityRate, ModalityRates, PricingEntry, TokenPricing,
};
use crate::types::{
    ActualUsage, CostEstimate, CostHints, EstimateRequest, ProviderExchange, UnitRate,
};

use super::shared::{as_text, requested_model, Extracted, UsageField};

/// A derived figure, or the reasons there is none. The default is "not
/// derived", with no reason.
#[derive(Debug, Clone, Default)]
pub(super) struct Derived {
    pub notes: Option<Vec<String>>,
    pub usd: Option<f64>,
    pub rate_as_of: Option<String>,
    pub warnings: Vec<String>,
    /// The rate the request selected, for a response that reports no units.
    pub unit_rate: Option<UnitRate>,
    pub uncovered_charge: Option<String>,
}

impl Derived {
    /// No figure, and why.
    fn refused(warning: String) -> Self {
        Self {
            warnings: vec![warning],
            ..Self::default()
        }
    }
}

/// Providers whose reported token usage prices through
/// `evaluate_declared_usage`. KIE prices through its own `compute_estimate`
/// route, which already reads hints.
const DECLARED_USAGE_PROVIDERS: [&str; 6] = [
    "openai",
    "xai",
    "anthropic",
    "alibaba",
    "fireworks",
    "kimicoding",
];

/// Providers whose rates also depend on the request that was sent.
const REQUEST_PRICED_PROVIDERS: [&str; 4] = ["openai", "xai", "fireworks", "anthropic"];

/// `compute_estimate` keys these per-unit tables by endpoint, not by
/// `payload.model`.
const PER_UNIT_KEYED_BY_ENDPOINT: [&str; 5] =
    ["kie", "elevenlabs", "fal", "googleflow", "wavespeed"];

/// The counts every token hint set has, zero when the usage has none.
const COUNTS_ALWAYS_GIVEN: [(&str, UsageField); 4] = [
    ("inputTokens", UsageField::InputTokens),
    ("outputTokens", UsageField::OutputTokens),
    ("cacheReadInputTokens", UsageField::CacheReadInputTokens),
    ("cacheWriteInputTokens", UsageField::CacheWriteInputTokens),
];

/// The counts given only when the usage has them.
const COUNTS_WHEN_REPORTED: [(&str, UsageField); 10] = [
    (
        "cacheWrite1hInputTokens",
        UsageField::CacheWrite1hInputTokens,
    ),
    ("audioInputTokens", UsageField::AudioInputTokens),
    ("imageInputTokens", UsageField::ImageInputTokens),
    (
        "cacheReadAudioInputTokens",
        UsageField::CacheReadAudioInputTokens,
    ),
    (
        "cacheReadImageInputTokens",
        UsageField::CacheReadImageInputTokens,
    ),
    ("audioOutputTokens", UsageField::AudioOutputTokens),
    ("imageOutputTokens", UsageField::ImageOutputTokens),
    ("videoInputTokens", UsageField::VideoInputTokens),
    (
        "cacheReadVideoInputTokens",
        UsageField::CacheReadVideoInputTokens,
    ),
    ("videoOutputTokens", UsageField::VideoOutputTokens),
];

fn set_count(hints: &mut CostHints, name: &str, count: f64) {
    hints.0.insert(name.to_string(), js::number_value(count));
}

/// The usage as the hints a declared-usage estimate reads.
fn token_hints(usage: &ActualUsage, service_tier: Option<&str>) -> CostHints {
    let mut hints = CostHints::new();
    for (name, field) in COUNTS_ALWAYS_GIVEN {
        set_count(&mut hints, name, field.read(usage).unwrap_or(0.0));
    }
    for (name, field) in COUNTS_WHEN_REPORTED {
        if let Some(count) = field.read(usage) {
            set_count(&mut hints, name, count);
        }
    }
    match service_tier {
        Some(tier) => hints.with("serviceTier", tier),
        None => hints,
    }
}

/// One modality's counts, filled with zero where the usage has none: a
/// Google row with image or audio rates wants every count declared. A cached
/// count is filled only when nothing was cached at all.
fn fill_modality(
    hints: &mut CostHints,
    usage: &ActualUsage,
    rate: &ModalityRate,
    counts: [(&str, UsageField); 3],
) {
    let [input, output, cached] = counts;
    let nothing_cached = usage.cache_read_input_tokens.unwrap_or(0.0) == 0.0;
    let wanted = [
        (input, true),
        (output, rate.output.is_some()),
        (cached, nothing_cached),
    ];
    for ((name, field), is_wanted) in wanted {
        if is_wanted {
            set_count(hints, name, field.read(usage).unwrap_or(0.0));
        }
    }
}

fn add_google_modality_defaults(
    hints: &mut CostHints,
    usage: &ActualUsage,
    rates: Option<&ModalityRates>,
) {
    let Some(rates) = rates else {
        return;
    };
    if let Some(image) = &rates.image {
        fill_modality(
            hints,
            usage,
            image,
            [
                ("imageInputTokens", UsageField::ImageInputTokens),
                ("imageOutputTokens", UsageField::ImageOutputTokens),
                (
                    "cacheReadImageInputTokens",
                    UsageField::CacheReadImageInputTokens,
                ),
            ],
        );
    }
    if let Some(audio) = &rates.audio {
        fill_modality(
            hints,
            usage,
            audio,
            [
                ("audioInputTokens", UsageField::AudioInputTokens),
                ("audioOutputTokens", UsageField::AudioOutputTokens),
                (
                    "cacheReadAudioInputTokens",
                    UsageField::CacheReadAudioInputTokens,
                ),
            ],
        );
    }
}

/// Whether the usage counts a kind of token the row has no rate for.
fn modality_is_uncovered(
    usage: &ActualUsage,
    rate: Option<&ModalityRate>,
    [input, output, cached]: [UsageField; 3],
) -> bool {
    let counted = |field: UsageField| field.read(usage).unwrap_or(0.0) > 0.0;
    (counted(input) && rate.is_none())
        || (counted(output) && rate.and_then(|rate| rate.output).is_none())
        || (counted(cached) && rate.and_then(|rate| rate.cache_read).is_none())
}

/// The reason a Google answer's usage cannot be priced: it counts image,
/// audio or video tokens and the row has no rate for them.
fn google_uncovered_modality(row: Option<&TokenPricing>, usage: &ActualUsage) -> Option<String> {
    let rates = row.and_then(|row| row.modality_rates.as_ref());
    let audio = modality_is_uncovered(
        usage,
        rates.and_then(|rates| rates.audio.as_ref()),
        [
            UsageField::AudioInputTokens,
            UsageField::AudioOutputTokens,
            UsageField::CacheReadAudioInputTokens,
        ],
    );
    let image = modality_is_uncovered(
        usage,
        rates.and_then(|rates| rates.image.as_ref()),
        [
            UsageField::ImageInputTokens,
            UsageField::ImageOutputTokens,
            UsageField::CacheReadImageInputTokens,
        ],
    );
    let video = modality_is_uncovered(
        usage,
        rates.and_then(|rates| rates.video.as_ref()),
        [
            UsageField::VideoInputTokens,
            UsageField::VideoOutputTokens,
            UsageField::CacheReadVideoInputTokens,
        ],
    );
    (audio || image || video)
        .then(|| "google: non-text usageMetadata modality rates are not bundled".to_string())
}

/// A usable figure, or the reasons there is none. The estimator says why
/// through warnings, so an unpriced model carries its reason into the actual
/// and does not read as zero.
fn from_estimate(estimate: CostEstimate) -> Derived {
    if !estimate.warnings.is_empty() {
        return Derived {
            warnings: estimate.warnings,
            notes: estimate.notes,
            ..Derived::default()
        };
    }
    Derived {
        usd: Some(estimate.usd),
        rate_as_of: estimate.rate_as_of,
        notes: estimate.notes,
        ..Derived::default()
    }
}

/// The tier to price by. Anthropic and Kimi call their Standard tier
/// "standard", which OpenAI's declared usage rightly refuses, and Fireworks
/// calls it "default". An OpenAI answer's own word stands.
fn pricing_tier<'a>(provider: &str, reported: Option<&'a str>) -> Option<&'a str> {
    match (provider, reported) {
        ("fireworks", Some("standard")) => Some("default"),
        ("openai", tier) => tier,
        (_, Some("standard")) => None,
        (_, tier) => tier,
    }
}

/// Whether the call went to the provider's own US host, which bills an
/// uplift.
fn is_us_host(exchange: &ProviderExchange) -> Result<bool, CostError> {
    let host = match exchange.provider.as_str() {
        "xai" => "us.api.x.ai",
        "fireworks" => "us.api.fireworks.ai",
        _ => return Ok(false),
    };
    let url = Url::parse(&exchange.url).map_err(|_| CostError::invalid_url())?;
    Ok(url.host_str() == Some(host))
}

fn request_payload(exchange: &ProviderExchange) -> JsonObject {
    exchange.request_body.clone().unwrap_or_default()
}

/// The request as xAI's rates read it: the tier that ran replaces the one
/// that was asked for, and no tier removes it.
fn with_service_tier(mut payload: JsonObject, tier: Option<&str>) -> JsonObject {
    match tier {
        Some(tier) => payload.insert("service_tier".to_string(), tier.into()),
        None => payload.shift_remove("service_tier"),
    };
    payload
}

fn derive_google_or_alibaba(
    exchange: &ProviderExchange,
    key: &str,
    usage: &ActualUsage,
    mut hints: CostHints,
) -> Result<Derived, CostError> {
    let is_google = exchange.provider == "google";
    let mut payload = request_payload(exchange);
    if is_google {
        let row = pricing_lookup("google", key).and_then(|entry| entry.tokens());
        let rates = row.and_then(|row| row.modality_rates.as_ref());
        add_google_modality_defaults(&mut hints, usage, rates);
    } else {
        payload.insert("model".to_string(), key.into());
    }
    let estimate = compute_estimate(&EstimateRequest {
        provider: exchange.provider.clone(),
        payload,
        endpoint: is_google.then(|| key.to_string()),
        base_url: Some(exchange.url.clone()),
        cost_hints: Some(hints),
    })?;
    Ok(from_estimate(estimate))
}

/// Whether KIE publishes no rate for tokens this usage has cached.
fn kie_cache_is_unpriced(entry: Option<&PricingEntry>, usage: &ActualUsage) -> bool {
    let Some(row) = entry.and_then(PricingEntry::tokens) else {
        return false;
    };
    let read = usage.cache_read_input_tokens.unwrap_or(0.0) > 0.0;
    let written = usage.cache_write_input_tokens.unwrap_or(0.0) > 0.0;
    (read && row.rate.cache_read.is_none()) || (written && row.rate.cache_write.is_none())
}

fn derive_kie(key: &str, usage: &ActualUsage, hints: CostHints) -> Result<Derived, CostError> {
    if kie_cache_is_unpriced(pricing_lookup("kie", key).as_ref(), usage) {
        return Ok(Derived::refused(format!(
            "kie '{key}' publishes no rate for its cached tokens, so no figure is derived"
        )));
    }
    let mut payload = JsonObject::new();
    payload.insert("model".to_string(), key.into());
    let estimate = compute_estimate(&EstimateRequest {
        cost_hints: Some(hints),
        ..EstimateRequest::new("kie", payload)
    })?;
    Ok(from_estimate(estimate))
}

fn derive_from_tokens(
    exchange: &ProviderExchange,
    key: &str,
    extracted: &Extracted,
) -> Result<Derived, CostError> {
    let provider = exchange.provider.as_str();
    let usage = &extracted.usage;
    let tier = pricing_tier(provider, extracted.service_tier.as_deref());
    let mut hints = token_hints(usage, tier);
    if is_us_host(exchange)? {
        hints = hints.with("regionalProcessing", true);
    }
    if provider == "google" || provider == "alibaba" {
        return derive_google_or_alibaba(exchange, key, usage, hints);
    }
    if DECLARED_USAGE_PROVIDERS.contains(&provider) {
        let payload = match provider {
            "xai" => with_service_tier(request_payload(exchange), tier),
            other if REQUEST_PRICED_PROVIDERS.contains(&other) => request_payload(exchange),
            _ => JsonObject::new(),
        };
        let estimate = evaluate_declared_usage(provider, key, &payload, Some(&hints), None)?;
        return Ok(from_estimate(estimate));
    }
    if provider != "kie" {
        return Ok(Derived::default());
    }
    derive_kie(key, usage, hints)
}

/// The hints a per-unit row's rate is read with. Only the rate is read here,
/// unless the row has an extra. An Alibaba edit quotes only with its source's
/// length, which `usage.duration` already counts and a submit does not know,
/// so any positive length serves.
fn unit_hints(provider: &str, seconds: Option<f64>) -> CostHints {
    let mut hints = CostHints::new();
    if let Some(seconds) = seconds {
        set_count(&mut hints, "durationSeconds", seconds);
    }
    if provider == "alibaba" {
        set_count(&mut hints, "inputDurationSeconds", seconds.unwrap_or(1.0));
    }
    hints
}

/// The units a usage reports: seconds, else images, else characters.
pub(super) fn units_of(usage: &ActualUsage) -> Option<f64> {
    usage.seconds.or(usage.images).or(usage.characters)
}

/// A per-unit row prices the units the response reported, at the rate the
/// request selects. A row whose response reports no units derives nothing,
/// because an estimate from the request alone would match itself; it keeps
/// the rate for `merge_actuals`. A band or an input charge depends on the
/// request's own length, so such a row takes the estimate's total.
fn derive_from_units(
    exchange: &ProviderExchange,
    key: &str,
    usage: &ActualUsage,
) -> Result<Derived, CostError> {
    let provider = exchange.provider.as_str();
    let units = units_of(usage);
    let estimate = compute_estimate(&EstimateRequest {
        provider: provider.to_string(),
        payload: request_payload(exchange),
        base_url: Some(exchange.url.clone()),
        endpoint: PER_UNIT_KEYED_BY_ENDPOINT
            .contains(&provider)
            .then(|| key.to_string()),
        cost_hints: Some(unit_hints(provider, usage.seconds)),
    })?;
    let per_unit = estimate.breakdown.per_unit_usd;
    let has_extra = estimate
        .breakdown
        .extra_usd
        .is_some_and(|extra| extra != 0.0 && !extra.is_nan());
    let not_derived = Derived {
        notes: estimate.notes.clone(),
        ..Derived::default()
    };
    let Some(per_unit) = per_unit.filter(|_| estimate.warnings.is_empty()) else {
        // Without units there was nothing to price, so the refusal is no news,
        // except on Alibaba, where it names the scope the rate needs.
        let is_news = units.is_some() || provider == "alibaba";
        return Ok(Derived {
            warnings: if is_news {
                estimate.warnings
            } else {
                Vec::new()
            },
            ..not_derived
        });
    };
    let Some(units) = units else {
        return Ok(Derived {
            unit_rate: (!has_extra).then_some(UnitRate {
                usd: per_unit,
                as_of: estimate.rate_as_of,
            }),
            ..not_derived
        });
    };
    Ok(Derived {
        usd: Some(if has_extra {
            estimate.usd
        } else {
            per_unit * units
        }),
        rate_as_of: estimate.rate_as_of,
        ..not_derived
    })
}

/// The pricing key of an exchange. The tables key on what the caller sent,
/// and a response may answer with an alias; Google names the model in the URL.
fn pricing_key<'a>(exchange: &'a ProviderExchange, model: Option<&'a str>) -> Option<&'a str> {
    let requested = as_text(requested_model(exchange));
    let key = if exchange.provider == "google" {
        model
    } else {
        requested.or(model)
    };
    key.filter(|key| !key.is_empty())
}

fn derive_priced(
    exchange: &ProviderExchange,
    key: &str,
    extracted: &Extracted,
) -> Result<Derived, CostError> {
    let provider = exchange.provider.as_str();
    let usage = &extracted.usage;
    let entry = pricing_lookup(provider, key);
    if let Some(PricingEntry::PerUnit(_)) = entry {
        // fal's unit header often differs from the table's unit, so fal
        // reports billable units and no derived figure.
        if provider == "fal" || exchange.request_body.is_none() {
            return Ok(Derived::default());
        }
        return derive_from_units(exchange, key, usage);
    }
    if usage.input_tokens.is_none() && usage.output_tokens.is_none() {
        return Ok(Derived::default());
    }
    if let Some(charge) = extracted
        .uncovered_charge
        .as_ref()
        .filter(|charge| !charge.is_empty())
    {
        return Ok(Derived::refused(charge.clone()));
    }
    let uncovered = (provider == "google")
        .then(|| google_uncovered_modality(entry.and_then(|entry| entry.tokens()), usage))
        .flatten();
    if let Some(charge) = uncovered {
        return Ok(Derived {
            uncovered_charge: Some(charge.clone()),
            ..Derived::refused(charge)
        });
    }
    derive_from_tokens(exchange, key, extracted)
}

/// Price an exchange's reported usage. An error becomes a warning, so that
/// what the provider said is never lost to a rate table's trouble with it.
pub(super) fn derive(exchange: &ProviderExchange, extracted: &Extracted) -> Derived {
    let provider = exchange.provider.as_str();
    if provider == "kimicoding" || provider == "zaicoding" || !is_priced_provider(provider) {
        return Derived::default();
    }
    let Some(key) = pricing_key(exchange, extracted.model.as_deref()) else {
        return Derived::default();
    };
    derive_priced(exchange, key, extracted).unwrap_or_else(|error| {
        Derived::refused(format!("no figure derived: {}", error.to_js_string()))
    })
}
