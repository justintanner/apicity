//! What every family reader shares (`actual/shared.ts`): the shape a reader
//! fills, the fixed warning texts, and the small accessors that walk a
//! provider's JSON without trusting its shape.

use serde::Serialize;
use serde_json::Value;
use url::Url;

use crate::js;
use crate::types::{ActualUsage, ProviderExchange};

/// What a family reader takes from one exchange. `extract_actual` adds the
/// rate-derived figure and the basis.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Extracted {
    pub usage: ActualUsage,
    /// Where each figure came from, in the order it was read.
    pub evidence: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stated_usd: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stated_list_usd: Option<f64>,
    /// `None` reads as settled: a response with no later read has nothing
    /// more to say.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub settled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    pub warnings: Vec<String>,
    /// The tier the response says billed this call.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service_tier: Option<String>,
    /// A charge the token rates cannot see: the reason, so no figure is
    /// derived.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uncovered_charge: Option<String>,
    /// A 4xx that means "not yet" rather than "this call failed for good".
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub still_pending: bool,
    /// MachGen: the IDs a multi-task submit returned.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub task_ids: Option<Vec<String>>,
    /// MachGen: the ID a poll or a receipt is about.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub task_id: Option<String>,
}

pub const SUBMIT_PENDING: &str = "this response reports no final usage; read the terminal response";

pub const NOTHING_REPORTED: &str = "this response reports no usage or charge";

pub const NO_RATE_FOR_USAGE: &str = "no USD figure is derived: no bundled rate applies, or the request that selects one is not in this exchange";

pub const TRUNCATED_STREAM: &str =
    "the captured response stops before complete usage, so usage is incomplete";

pub const RESPONSE_NOT_CAPTURED: &str =
    "the response body was not captured, so any usage in it is lost";

/// One count of [`ActualUsage`], named so a reader can say which to set.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UsageField {
    InputTokens,
    OutputTokens,
    CacheReadInputTokens,
    CacheWriteInputTokens,
    CacheWrite1hInputTokens,
    ReasoningTokens,
    AudioInputTokens,
    ImageInputTokens,
    CacheReadAudioInputTokens,
    CacheReadImageInputTokens,
    AudioOutputTokens,
    ImageOutputTokens,
    VideoInputTokens,
    CacheReadVideoInputTokens,
    VideoOutputTokens,
    Characters,
    Seconds,
    Images,
    BillableUnits,
    Credits,
}

impl UsageField {
    /// Every count, for code that treats the usage as a set of keys.
    pub const ALL: [UsageField; 20] = [
        UsageField::InputTokens,
        UsageField::OutputTokens,
        UsageField::CacheReadInputTokens,
        UsageField::CacheWriteInputTokens,
        UsageField::CacheWrite1hInputTokens,
        UsageField::ReasoningTokens,
        UsageField::AudioInputTokens,
        UsageField::ImageInputTokens,
        UsageField::CacheReadAudioInputTokens,
        UsageField::CacheReadImageInputTokens,
        UsageField::AudioOutputTokens,
        UsageField::ImageOutputTokens,
        UsageField::VideoInputTokens,
        UsageField::CacheReadVideoInputTokens,
        UsageField::VideoOutputTokens,
        UsageField::Characters,
        UsageField::Seconds,
        UsageField::Images,
        UsageField::BillableUnits,
        UsageField::Credits,
    ];

    /// The count's place in a usage, to set it.
    pub fn slot(self, usage: &mut ActualUsage) -> &mut Option<f64> {
        match self {
            UsageField::InputTokens => &mut usage.input_tokens,
            UsageField::OutputTokens => &mut usage.output_tokens,
            UsageField::CacheReadInputTokens => &mut usage.cache_read_input_tokens,
            UsageField::CacheWriteInputTokens => &mut usage.cache_write_input_tokens,
            UsageField::CacheWrite1hInputTokens => &mut usage.cache_write_1h_input_tokens,
            UsageField::ReasoningTokens => &mut usage.reasoning_tokens,
            UsageField::AudioInputTokens => &mut usage.audio_input_tokens,
            UsageField::ImageInputTokens => &mut usage.image_input_tokens,
            UsageField::CacheReadAudioInputTokens => &mut usage.cache_read_audio_input_tokens,
            UsageField::CacheReadImageInputTokens => &mut usage.cache_read_image_input_tokens,
            UsageField::AudioOutputTokens => &mut usage.audio_output_tokens,
            UsageField::ImageOutputTokens => &mut usage.image_output_tokens,
            UsageField::VideoInputTokens => &mut usage.video_input_tokens,
            UsageField::CacheReadVideoInputTokens => &mut usage.cache_read_video_input_tokens,
            UsageField::VideoOutputTokens => &mut usage.video_output_tokens,
            UsageField::Characters => &mut usage.characters,
            UsageField::Seconds => &mut usage.seconds,
            UsageField::Images => &mut usage.images,
            UsageField::BillableUnits => &mut usage.billable_units,
            UsageField::Credits => &mut usage.credits,
        }
    }

    /// The count's value in a usage.
    pub fn read(self, usage: &ActualUsage) -> Option<f64> {
        match self {
            UsageField::InputTokens => usage.input_tokens,
            UsageField::OutputTokens => usage.output_tokens,
            UsageField::CacheReadInputTokens => usage.cache_read_input_tokens,
            UsageField::CacheWriteInputTokens => usage.cache_write_input_tokens,
            UsageField::CacheWrite1hInputTokens => usage.cache_write_1h_input_tokens,
            UsageField::ReasoningTokens => usage.reasoning_tokens,
            UsageField::AudioInputTokens => usage.audio_input_tokens,
            UsageField::ImageInputTokens => usage.image_input_tokens,
            UsageField::CacheReadAudioInputTokens => usage.cache_read_audio_input_tokens,
            UsageField::CacheReadImageInputTokens => usage.cache_read_image_input_tokens,
            UsageField::AudioOutputTokens => usage.audio_output_tokens,
            UsageField::ImageOutputTokens => usage.image_output_tokens,
            UsageField::VideoInputTokens => usage.video_input_tokens,
            UsageField::CacheReadVideoInputTokens => usage.cache_read_video_input_tokens,
            UsageField::VideoOutputTokens => usage.video_output_tokens,
            UsageField::Characters => usage.characters,
            UsageField::Seconds => usage.seconds,
            UsageField::Images => usage.images,
            UsageField::BillableUnits => usage.billable_units,
            UsageField::Credits => usage.credits,
        }
    }
}

/// Whether a usage reports nothing: `Object.keys(usage).length === 0`.
pub fn usage_is_empty(usage: &ActualUsage) -> bool {
    UsageField::ALL
        .iter()
        .all(|field| field.read(usage).is_none())
}

/// `Object.assign(target, source)`: every count the source reports replaces
/// the target's.
pub fn assign_usage(target: &mut ActualUsage, source: &ActualUsage) {
    for field in UsageField::ALL {
        if let Some(value) = field.read(source) {
            *field.slot(target) = Some(value);
        }
    }
}

/// The number, when the value is one. A JSON number is always finite.
pub fn as_finite_number(value: Option<&Value>) -> Option<f64> {
    value.and_then(js::number_of).filter(|x| x.is_finite())
}

/// The text, when the value is a string.
pub fn as_text(value: Option<&Value>) -> Option<&str> {
    value.and_then(Value::as_str)
}

/// Walk a dotted path through nested objects. `None` is JavaScript's
/// `undefined`: a step that is missing, or a value on the way that is not a
/// plain object (an array is not one).
pub fn get<'a>(value: Option<&'a Value>, path: &str) -> Option<&'a Value> {
    let mut current = value;
    for key in path.split('.') {
        current = current
            .and_then(Value::as_object)
            .and_then(|object| object.get(key));
    }
    current
}

/// The finite number at a dotted path.
pub fn number_at(value: Option<&Value>, path: &str) -> Option<f64> {
    as_finite_number(get(value, path))
}

/// `left ?? right`: the first of two reads that is neither missing nor null.
pub fn nullish_or<'a>(left: Option<&'a Value>, right: Option<&'a Value>) -> Option<&'a Value> {
    match left {
        Some(value) if !value.is_null() => left,
        _ => right,
    }
}

/// One JSON body as a single frame, or the SSE data frames in order. A body
/// that is `undefined` has no frame; a `null` body is one `null` frame.
pub fn frames_of(body: Option<&Value>) -> &[Value] {
    match body {
        None => &[],
        Some(Value::Array(frames)) => frames,
        Some(single) => std::slice::from_ref(single),
    }
}

/// A response header as a number: `Number(text)`, unless the header is
/// absent, blank or not a finite number.
pub fn header_number(exchange: &ProviderExchange, name: &str) -> Option<f64> {
    let raw = exchange.response_headers.get(name)?;
    if js::trim(raw).is_empty() {
        return None;
    }
    Some(js::string_to_number(raw)).filter(|value| value.is_finite())
}

/// `requestBody.model ?? requestBody.model_id`: what the caller named.
pub fn requested_model(exchange: &ProviderExchange) -> Option<&Value> {
    let body = exchange.request_body.as_ref()?;
    nullish_or(body.get("model"), body.get("model_id"))
}

const RESPONSE_MODEL_PATHS: [&str; 3] = ["model", "response.model", "message.model"];

/// The model one frame names, under any of the shapes that name one.
fn frame_model(frame: &Value) -> Option<&str> {
    RESPONSE_MODEL_PATHS
        .iter()
        .find_map(|path| as_text(get(Some(frame), path)))
}

/// The model of an exchange: the one the request names, else the one the
/// last frame that names any says.
pub fn model_from(exchange: &ProviderExchange) -> Option<String> {
    if let Some(Value::String(model)) = requested_model(exchange) {
        return Some(model.clone());
    }
    frames_of(exchange.response_body.as_ref())
        .iter()
        .rev()
        .find_map(frame_model)
        .map(str::to_string)
}

/// The path of a URL; for text that is not a URL, what comes before `?`.
pub fn path_of(url: &str) -> String {
    match Url::parse(url) {
        Ok(parsed) => parsed.path().to_string(),
        Err(_) => url.split('?').next().unwrap_or(url).to_string(),
    }
}

/// Record a count and where it was read, unless there is no count.
pub fn set_number(out: &mut Extracted, field: UsageField, value: Option<f64>, evidence: &str) {
    let Some(value) = value else {
        return;
    };
    *field.slot(&mut out.usage) = Some(value);
    out.evidence.push(evidence.to_string());
}
