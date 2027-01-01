//! `estimateEndpoint`: an estimate for one endpoint, its billing record first.
//!
//! [`crate::compute::compute_estimate`] prices a request from the payload
//! alone. This adds what only the endpoint knows: its reviewed billing record
//! (a free call, a poll and a flat plan are a real zero; an endpoint with no
//! record has no answer), the pricing key bound to the endpoint when the
//! payload names no model, and a forecast for text routes that write a prompt
//! cache, where no single figure can be exact before the call.
//!
//! The answer always says which of the three it is: `priced`, `zero` or
//! `unavailable`.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::anthropic_cache::{anthropic_cache_ttl, AnthropicCacheTtl};
use crate::compute::{compute_estimate, evaluate_declared_usage};
use crate::cost_tier::estimate_policy_known;
use crate::endpoint_billing::endpoint_billing;
use crate::endpoint_pricing_keys::endpoint_pricing_key;
use crate::error::CostError;
use crate::extract::{
    extract_anthropic, extract_chat, extract_openai, extract_xai, ExtractResult, TextExtract,
};
use crate::js::{self, JsonObject};
use crate::pricing::{self, TokenPricing};
use crate::types::{
    CostBreakdown, CostEstimate, CostHints, CostSource, Currency, EndpointBilling,
    EndpointBillingKind, EndpointEstimate, EstimateRange, EstimateRequest, EstimateStatus,
};

/// Whether the estimate must be exact or may be a forecast.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EstimateMode {
    /// Price only what the request and the hints pin down.
    #[default]
    Strict,
    /// Give a low-to-high range for a text route that writes a prompt cache.
    Forecast,
}

/// One endpoint call to estimate.
///
/// `endpoint` overrides the pricing key bound to the endpoint; `payload`
/// absent is an empty payload.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndpointEstimateRequest {
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub payload: Option<JsonObject>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    #[serde(default, rename = "baseURL", skip_serializing_if = "Option::is_none")]
    pub base_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost_hints: Option<CostHints>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mode: Option<EstimateMode>,
}

/// The date of the Anthropic batch discount this module applies.
const BATCH_RATE_AS_OF: &str = "2026-11-04";

/// The share of an item's rate a batch bills.
const BATCH_DISCOUNT: f64 = 0.5;

const ANTHROPIC_TOKENIZER_WARNING: &str = "Anthropic newer tokenizers can produce approximately 30% more tokens for the same text; use model-specific token counting for precision.";

const FORECAST_WARNING: &str = "Forecast: input tokens use chars/4; low assumes all input is cached and no output, high assumes all input is cache-written and the full output limit. This is not measured usage or a guaranteed bound.";

/// Endpoints whose upstream picks a model when the payload names none: the
/// endpoint estimate prices that default, while `compute_estimate` keeps
/// requiring a model or an endpoint. googleflow `POST /videos` runs
/// veo-3.1-lite when `model` is omitted.
const DEFAULT_MODEL_KEYS: [(&str, &str); 1] = [("googleflow POST v1.videos", "veo-3.1-lite")];

/// The key the tables use for an endpoint: `"<provider> <METHOD> <dotPath>"`.
fn endpoint_key(request: &EndpointEstimateRequest) -> String {
    format!(
        "{} {} {}",
        request.provider, request.method, request.dot_path
    )
}

/// The model upstream runs when the payload names none. A payload that has a
/// `model` at all, even a null one, gets no default.
fn default_model_key(request: &EndpointEstimateRequest) -> Option<&'static str> {
    let names_model = request
        .payload
        .as_ref()
        .is_some_and(|payload| payload.contains_key("model"));
    if names_model {
        return None;
    }
    let key = endpoint_key(request);
    DEFAULT_MODEL_KEYS
        .iter()
        .find(|(endpoint, _)| *endpoint == key)
        .map(|(_, model)| *model)
}

/// The content types a text forecast can count.
const TEXT_PART_TYPES: [&str; 4] = ["message", "text", "input_text", "output_text"];

/// The fields that carry input a text forecast cannot count.
const NON_TEXT_KEYS: [&str; 7] = [
    "image_url",
    "input_audio",
    "audio",
    "file_id",
    "file_data",
    "tools",
    "attachments",
];

/// Whether one property of a record is, or holds, input that is not text.
/// A `cache_control` block is a setting, not input, and is not walked.
fn property_has_non_text(key: &str, child: &Value) -> bool {
    key != "cache_control" && (NON_TEXT_KEYS.contains(&key) || has_non_text_input(child))
}

fn record_has_non_text(record: &JsonObject) -> bool {
    let typed_non_text = record
        .get("type")
        .and_then(Value::as_str)
        .is_some_and(|kind| !TEXT_PART_TYPES.contains(&kind));
    typed_non_text
        || record
            .iter()
            .any(|(key, child)| property_has_non_text(key, child))
}

/// Whether a request value carries images, audio, files or tools anywhere.
fn has_non_text_input(value: &Value) -> bool {
    match value {
        Value::Array(items) => items.iter().any(has_non_text_input),
        Value::Object(record) => record_has_non_text(record),
        _ => false,
    }
}

fn field_has_non_text(payload: &JsonObject, field: &str) -> bool {
    payload.get(field).is_some_and(has_non_text_input)
}

/// Whether the payload asks for anything chars/4 cannot bound.
fn payload_has_non_text(payload: &JsonObject) -> bool {
    field_has_non_text(payload, "input")
        || field_has_non_text(payload, "messages")
        || field_has_non_text(payload, "system")
        || payload.contains_key("tools")
        || payload.contains_key("audio")
        || payload.contains_key("modalities")
}

/// The request reader of a provider whose text routes can be forecast.
fn forecast_extract(provider: &str, payload: &JsonObject) -> Option<ExtractResult> {
    match provider {
        "openai" => Some(extract_openai(payload)),
        "anthropic" => Some(extract_anthropic(payload)),
        "xai" => Some(extract_xai(payload)),
        "alibaba" | "fireworks" | "kimicoding" => Some(extract_chat(provider, payload)),
        _ => None,
    }
}

/// The token row of a model that prices cache writes and has one rate for
/// every modality: the only rows a forecast covers.
fn cache_writing_row(provider: &str, model: &str) -> Option<&'static TokenPricing> {
    let row = pricing::pricing_entry(provider, model)?.tokens()?;
    let writes_cache = row.rate.cache_write.is_some() || row.rate.cache_write_5m.is_some();
    (writes_cache && row.modality_rates.is_none()).then_some(row)
}

/// The output cap, when it is a positive whole number of tokens.
fn usable_output_limit(extract: &TextExtract) -> Option<f64> {
    extract
        .max_output_tokens
        .filter(|limit| js::is_safe_integer(*limit) && *limit > 0.0)
}

/// What the two ends of a forecast declare as usage.
struct ForecastUsage {
    input_tokens: f64,
    output_tokens: f64,
    cache_read_input_tokens: f64,
    cache_write_input_tokens: f64,
    /// Anthropic only: the one-hour subset of the cache writes.
    cache_write_1h_input_tokens: Option<f64>,
}

fn usage_hints(usage: &ForecastUsage) -> CostHints {
    let hints = CostHints::new()
        .with("inputTokens", js::number_value(usage.input_tokens))
        .with("outputTokens", js::number_value(usage.output_tokens))
        .with(
            "cacheReadInputTokens",
            js::number_value(usage.cache_read_input_tokens),
        )
        .with(
            "cacheWriteInputTokens",
            js::number_value(usage.cache_write_input_tokens),
        );
    match usage.cache_write_1h_input_tokens {
        Some(tokens) => hints.with("cacheWrite1hInputTokens", js::number_value(tokens)),
        None => hints,
    }
}

/// The low end: every input token read from the cache, no output.
fn low_usage(provider: &str, input: f64) -> ForecastUsage {
    ForecastUsage {
        input_tokens: input,
        output_tokens: 0.0,
        cache_read_input_tokens: input,
        cache_write_input_tokens: 0.0,
        cache_write_1h_input_tokens: (provider == "anthropic").then_some(0.0),
    }
}

/// How many of the cache-written tokens Anthropic bills at its one-hour
/// rate: all of them when the request asks for one-hour retention.
fn one_hour_writes(payload: &JsonObject, input: f64) -> f64 {
    let ttl = anthropic_cache_ttl(&Value::Object(payload.clone()));
    if ttl == AnthropicCacheTtl::OneHour {
        input
    } else {
        0.0
    }
}

/// The high end: every input token written to the cache, at the retention
/// the request asks for, and the full output limit.
fn high_usage(provider: &str, payload: &JsonObject, input: f64, output: f64) -> ForecastUsage {
    ForecastUsage {
        input_tokens: input,
        output_tokens: output,
        cache_read_input_tokens: 0.0,
        cache_write_input_tokens: input,
        cache_write_1h_input_tokens: (provider == "anthropic")
            .then(|| one_hour_writes(payload, input)),
    }
}

/// A forecast: the high end's estimate, relabelled, and the range.
struct Forecast {
    estimate: CostEstimate,
    range: EstimateRange,
}

fn forecast_warnings(provider: &str, high: &CostEstimate) -> Vec<String> {
    let mut warnings = high.warnings.clone();
    if provider == "anthropic" {
        warnings.push(ANTHROPIC_TOKENIZER_WARNING.to_string());
    }
    warnings.push(FORECAST_WARNING.to_string());
    warnings
}

/// Forecast a cache-writing text route from its payload: input tokens by
/// chars/4, between all-cached with no output and all-written with the full
/// output limit. `None` when the route, the model or the payload is not one
/// a forecast can bound; the caller then falls back to the strict estimate.
///
/// The caller has already checked that the request carries no cost hints:
/// declared usage, service tiers and regional uplifts keep strict validation.
fn forecast(provider: &str, payload: &JsonObject) -> Result<Option<Forecast>, CostError> {
    let Some(Ok(extract)) = forecast_extract(provider, payload) else {
        return Ok(None);
    };
    if cache_writing_row(provider, &extract.model).is_none() {
        return Ok(None);
    }
    let input = (js::utf16_len(&extract.text) as f64 / 4.0).ceil();
    let Some(output) = usable_output_limit(&extract).filter(|_| input != 0.0) else {
        return Ok(None);
    };
    if payload_has_non_text(payload) {
        return Ok(None);
    }
    let low_hints = usage_hints(&low_usage(provider, input));
    let high_hints = usage_hints(&high_usage(provider, payload, input, output));
    let low = evaluate_declared_usage(provider, &extract.model, payload, Some(&low_hints), None)?;
    let high = evaluate_declared_usage(provider, &extract.model, payload, Some(&high_hints), None)?;
    if !estimate_policy_known(&low) || !estimate_policy_known(&high) {
        return Ok(None);
    }
    let range = EstimateRange {
        low: low.usd,
        high: high.usd,
    };
    let estimate = CostEstimate {
        source: CostSource::TokensHeuristicTable,
        warnings: forecast_warnings(provider, &high),
        ..high
    };
    Ok(Some(Forecast { estimate, range }))
}

/// An estimate that carries a figure of zero and no breakdown.
fn bare_estimate(
    source: CostSource,
    rate_as_of: Option<String>,
    warnings: Vec<String>,
) -> CostEstimate {
    CostEstimate {
        usd: 0.0,
        currency: Currency::Usd,
        source,
        breakdown: CostBreakdown::default(),
        rate_as_of,
        warnings,
        notes: None,
        zero_reason: None,
    }
}

/// The answer for a batch this module cannot price, with the reason.
fn batch_unavailable(billing: &EndpointBilling, warning: String) -> EndpointEstimate {
    EndpointEstimate {
        estimate: bare_estimate(
            CostSource::TokensHeuristicTable,
            Some(BATCH_RATE_AS_OF.to_string()),
            vec![warning],
        ),
        status: EstimateStatus::Unavailable,
        billing: billing.clone(),
        range: None,
    }
}

/// The `/v1/messages` payload of one batch item, when the item has one.
fn batch_item_params(item: &Value) -> Option<&JsonObject> {
    item.as_object()?.get("params")?.as_object()
}

/// Whether the item names a model the Anthropic table has a row for.
fn names_bundled_model(params: &JsonObject) -> bool {
    params
        .get("model")
        .and_then(Value::as_str)
        .is_some_and(|model| pricing::pricing_entry("anthropic", model).is_some())
}

/// The running total of a batch forecast.
#[derive(Default)]
struct BatchTotal {
    low: f64,
    high: f64,
    /// Each distinct warning once, in the order first seen.
    warnings: Vec<String>,
}

impl BatchTotal {
    fn add(&mut self, forecast: Forecast) {
        self.low += forecast.range.low * BATCH_DISCOUNT;
        self.high += forecast.range.high * BATCH_DISCOUNT;
        for warning in forecast.estimate.warnings {
            if !self.warnings.contains(&warning) {
                self.warnings.push(warning);
            }
        }
    }
}

/// Forecast one batch item, or say in words why it cannot be.
fn batch_item_forecast(
    provider: &str,
    index: usize,
    item: &Value,
) -> Result<Result<Forecast, String>, CostError> {
    let Some(params) = batch_item_params(item) else {
        return Ok(Err(format!(
            "anthropic batch: requests[{index}].params is required"
        )));
    };
    if !names_bundled_model(params) {
        return Ok(Err(format!(
            "anthropic batch: requests[{index}].params.model is missing or not bundled"
        )));
    }
    Ok(forecast(provider, params)?.ok_or_else(|| {
        format!(
            "anthropic batch: requests[{index}] cannot be forecast; check model, messages, max_tokens, cache_control.ttl, tier and modalities"
        )
    }))
}

fn batch_priced(billing: &EndpointBilling, total: BatchTotal) -> EndpointEstimate {
    let note = format!(
        "Batch forecast: 50% of each item's model/TTL rate; range USD {}\u{2013}{}. Failed, canceled and expired items are not billed.",
        js::number_to_string(total.low),
        js::number_to_string(total.high)
    );
    let estimate = CostEstimate {
        usd: total.high,
        notes: Some(vec![note]),
        ..bare_estimate(
            CostSource::TokensHeuristicTable,
            Some(BATCH_RATE_AS_OF.to_string()),
            total.warnings,
        )
    };
    EndpointEstimate {
        estimate,
        status: EstimateStatus::Priced,
        billing: billing.clone(),
        range: Some(EstimateRange {
            low: total.low,
            high: total.high,
        }),
    }
}

/// The items of a batch request, when it has at least one.
fn batch_items(request: &EndpointEstimateRequest) -> Option<&Vec<Value>> {
    request
        .payload
        .as_ref()?
        .get("requests")?
        .as_array()
        .filter(|items| !items.is_empty())
}

/// An Anthropic message batch: each item forecast as a `/v1/messages` call
/// and billed at half its rate. A batch has per-item usage, so one set of
/// cost hints cannot price it: only forecast mode without hints answers.
fn anthropic_batch(
    request: &EndpointEstimateRequest,
    billing: &EndpointBilling,
) -> Result<EndpointEstimate, CostError> {
    if request.mode != Some(EstimateMode::Forecast) || request.cost_hints.is_some() {
        return Ok(batch_unavailable(
            billing,
            "anthropic batch: per-item usage is required in strict mode; global costHints cannot price a batch. Use forecast mode without hints.".to_string(),
        ));
    }
    let Some(items) = batch_items(request) else {
        return Ok(batch_unavailable(
            billing,
            "anthropic batch: requests must be a non-empty array".to_string(),
        ));
    };
    let mut total = BatchTotal::default();
    for (index, item) in items.iter().enumerate() {
        match batch_item_forecast(&request.provider, index, item)? {
            Ok(forecast) => total.add(forecast),
            Err(warning) => return Ok(batch_unavailable(billing, warning)),
        }
    }
    Ok(batch_priced(billing, total))
}

/// The answer for an endpoint that does not bill per call: a real zero for a
/// free call, a poll or a flat plan, and no answer for the rest.
fn unmetered_estimate(billing: EndpointBilling) -> EndpointEstimate {
    let zero = matches!(
        billing.kind,
        EndpointBillingKind::Free
            | EndpointBillingKind::Followup
            | EndpointBillingKind::Subscription
    );
    let reason = billing
        .reason
        .clone()
        .unwrap_or_else(|| "No per-call USD estimate is available".to_string());
    let rate_as_of = billing.source.as_ref().map(|source| source.as_of.clone());
    let estimate = if zero {
        CostEstimate {
            zero_reason: Some(reason),
            ..bare_estimate(CostSource::Free, rate_as_of, Vec::new())
        }
    } else {
        bare_estimate(CostSource::PerUnitTable, rate_as_of, vec![reason])
    };
    EndpointEstimate {
        estimate,
        status: if zero {
            EstimateStatus::Zero
        } else {
            EstimateStatus::Unavailable
        },
        billing,
        range: None,
    }
}

/// The answer for a metered endpoint of a provider with no rate table.
fn unrouted_estimate(provider: &str, billing: EndpointBilling) -> EndpointEstimate {
    EndpointEstimate {
        estimate: bare_estimate(
            CostSource::PerUnitTable,
            None,
            vec![format!("No estimator route for provider '{provider}'")],
        ),
        status: EstimateStatus::Unavailable,
        billing,
        range: None,
    }
}

fn is_anthropic_batch(request: &EndpointEstimateRequest) -> bool {
    request.provider == "anthropic"
        && request.method == "POST"
        && request.dot_path == "v1.messages.batches"
}

/// The forecast for a request in forecast mode, when one applies.
fn requested_forecast(request: &EndpointEstimateRequest) -> Result<Option<Forecast>, CostError> {
    if request.mode != Some(EstimateMode::Forecast) || request.cost_hints.is_some() {
        return Ok(None);
    }
    let empty = JsonObject::new();
    forecast(
        &request.provider,
        request.payload.as_ref().unwrap_or(&empty),
    )
}

/// The pricing key of the call: the caller's, else the one bound to the
/// endpoint, else the model upstream defaults to.
fn pricing_key(request: &EndpointEstimateRequest) -> Option<String> {
    request
        .endpoint
        .clone()
        .or_else(|| {
            endpoint_pricing_key(&request.provider, &request.method, &request.dot_path)
                .map(str::to_string)
        })
        .or_else(|| default_model_key(request).map(str::to_string))
}

/// The strict estimate. Anthropic is priced only from declared usage; every
/// other provider goes through `compute_estimate` with the endpoint's key.
fn strict_estimate(request: &EndpointEstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = request.payload.clone().unwrap_or_default();
    if request.provider == "anthropic" {
        let model = payload.get("model").and_then(Value::as_str).unwrap_or("");
        return evaluate_declared_usage(
            "anthropic",
            model,
            &payload,
            request.cost_hints.as_ref(),
            None,
        );
    }
    compute_estimate(&EstimateRequest {
        provider: request.provider.clone(),
        payload,
        endpoint: pricing_key(request),
        base_url: request.base_url.clone(),
        cost_hints: request.cost_hints.clone(),
    })
}

/// Whether a strict estimate is a real zero, a figure, or no answer.
fn status_of(estimate: &CostEstimate) -> EstimateStatus {
    let has_zero_reason = estimate
        .zero_reason
        .as_deref()
        .is_some_and(|reason| !reason.is_empty());
    if has_zero_reason {
        return EstimateStatus::Zero;
    }
    if estimate_policy_known(estimate) && estimate.usd.is_finite() && estimate.usd >= 0.0 {
        return EstimateStatus::Priced;
    }
    EstimateStatus::Unavailable
}

/// Endpoint-aware estimation; `compute_estimate` and the pay gate are
/// unchanged by it.
fn estimate_endpoint_internal(
    request: &EndpointEstimateRequest,
) -> Result<EndpointEstimate, CostError> {
    let billing = endpoint_billing(&request.provider, &request.method, &request.dot_path);
    if billing.kind != EndpointBillingKind::Metered {
        return Ok(unmetered_estimate(billing));
    }
    if !pricing::is_priced_provider(&request.provider) {
        return Ok(unrouted_estimate(&request.provider, billing));
    }
    if is_anthropic_batch(request) {
        return anthropic_batch(request, &billing);
    }
    if let Some(forecast) = requested_forecast(request)? {
        return Ok(EndpointEstimate {
            estimate: forecast.estimate,
            status: EstimateStatus::Priced,
            billing,
            range: Some(forecast.range),
        });
    }
    let estimate = strict_estimate(request)?;
    let status = status_of(&estimate);
    Ok(EndpointEstimate {
        estimate,
        status,
        billing,
        range: None,
    })
}

/// What an S3 estimate leaves out, said on every S3 answer.
fn s3_exclusions() -> &'static str {
    pricing::required_constant("s3", "S3_EXCLUSIONS")
        .as_str()
        .expect("S3_EXCLUSIONS is text")
}

/// An estimate for one endpoint call. No network.
///
/// The billing record decides first: an endpoint that is free, a follow-up
/// poll or part of a flat plan is `zero` with the record's reason; one with
/// no per-call amount, or no reviewed record at all, is `unavailable`. A
/// metered endpoint is priced from the rate tables, `priced` only when a
/// rate was applied and the figure is a finite amount of at least zero.
///
/// Every S3 answer, free and unavailable ones included, names what the S3
/// estimate leaves out.
///
/// An error is what the TypeScript throws: a pricing rule that tripped over
/// the payload.
pub fn estimate_endpoint(request: &EndpointEstimateRequest) -> Result<EndpointEstimate, CostError> {
    let mut result = estimate_endpoint_internal(request)?;
    if request.provider == "s3" {
        let exclusions = s3_exclusions();
        if !result
            .estimate
            .warnings
            .iter()
            .any(|warning| warning == exclusions)
        {
            result.estimate.warnings.push(exclusions.to_string());
        }
    }
    Ok(result)
}
