//! Token usage as providers report it (`actual/tokens.ts`): OpenAI's and
//! Anthropic's `usage` objects, Google's `usageMetadata`, and the test for a
//! stream that reached its final usage.

use indexmap::IndexMap;
use serde_json::Value;

use crate::js::{self, JsonObject};

use super::shared::{
    as_finite_number, as_text, frames_of, get, number_at, set_number, Extracted, UsageField,
};

/// Where a frame can carry a usage object, with the name evidence gives it.
const USAGE_PATHS: [(&str, &str); 4] = [
    ("usage", "usage"),
    ("response.usage", "response.usage"),
    ("message.usage", "message.usage"),
    ("choices.0.usage", "choices[].usage"),
];

/// The usage object one frame holds at one of the usage paths.
fn usage_of<'a>(frame: &'a Value, path: &str) -> Option<&'a Value> {
    if path != "choices.0.usage" {
        return get(Some(frame), path);
    }
    match get(Some(frame), "choices") {
        Some(Value::Array(choices)) => get(choices.first(), "usage"),
        _ => None,
    }
}

/// The usage across a body's frames.
#[derive(Debug, Clone, PartialEq)]
pub struct FoundUsage {
    pub usage: JsonObject,
    /// Which usage path each top-level usage key came from, for evidence.
    pub origins: IndexMap<String, &'static str>,
}

/// Fold one frame's usage objects into the usage found so far.
fn fold_frame(frame: &Value, found: &mut FoundUsage) {
    for (path, prefix) in USAGE_PATHS {
        let Some(Value::Object(object)) = usage_of(frame, path) else {
            continue;
        };
        for (key, value) in object {
            found.usage.insert(key.clone(), value.clone());
            found.origins.insert(key.clone(), prefix);
        }
    }
}

/// The usage across a body's frames. A later frame's field wins: Anthropic
/// streams input counts in `message_start` and output in `message_delta`,
/// and the other shapes send one final usage object.
pub fn find_usage(body: Option<&Value>) -> Option<FoundUsage> {
    let mut found = FoundUsage {
        usage: JsonObject::new(),
        origins: IndexMap::new(),
    };
    for frame in frames_of(body) {
        fold_frame(frame, &mut found);
    }
    (!found.usage.is_empty()).then_some(found)
}

/// The evidence text of a usage path: the place its top-level key came from,
/// then the path.
pub fn usage_evidence(found: &FoundUsage, path: &str) -> String {
    let top = path.split('.').next().unwrap_or(path);
    let origin = found.origins.get(top).copied().unwrap_or("usage");
    format!("{origin}.{path}")
}

/// A count and the evidence of the path it was read from.
struct Hit {
    value: f64,
    evidence: String,
}

fn usage_value(found: &FoundUsage) -> Value {
    Value::Object(found.usage.clone())
}

/// The first of several paths that holds a finite number.
fn first(usage: &Value, found: &FoundUsage, paths: &[&str]) -> Option<Hit> {
    paths.iter().find_map(|path| {
        number_at(Some(usage), path).map(|value| Hit {
            value,
            evidence: usage_evidence(found, path),
        })
    })
}

/// Read the first path that holds a number into one count, and say what
/// was read.
fn read(
    usage: &Value,
    found: &FoundUsage,
    out: &mut Extracted,
    field: UsageField,
    paths: &[&str],
) -> Option<f64> {
    let hit = first(usage, found, paths)?;
    set_number(out, field, Some(hit.value), &hit.evidence);
    Some(hit.value)
}

/// A token count: a safe integer that is not negative.
fn is_count(value: Option<f64>) -> bool {
    value.is_some_and(|n| js::is_safe_integer(n) && n >= 0.0)
}

const FIVE_MINUTE_PATH: &str = "cache_creation.ephemeral_5m_input_tokens";
const ONE_HOUR_PATH: &str = "cache_creation.ephemeral_1h_input_tokens";

/// Anthropic's cache-write split: the five-minute and one-hour counts and
/// their total, each as reported.
struct CacheSplit {
    five: Option<f64>,
    hour: Option<f64>,
    has_five: bool,
    has_hour: bool,
}

fn cache_split(usage: &Value) -> CacheSplit {
    CacheSplit {
        five: number_at(Some(usage), FIVE_MINUTE_PATH),
        hour: number_at(Some(usage), ONE_HOUR_PATH),
        has_five: get(Some(usage), FIVE_MINUTE_PATH).is_some(),
        has_hour: get(Some(usage), ONE_HOUR_PATH).is_some(),
    }
}

/// Whether any reported part of the split, or a reported total, is not a
/// token count.
fn split_is_invalid(split: &CacheSplit, usage: &Value, cache_write: Option<f64>) -> bool {
    (split.has_five && !is_count(split.five))
        || (split.has_hour && !is_count(split.hour))
        || (get(Some(usage), "cache_creation_input_tokens").is_some() && !is_count(cache_write))
}

/// `left ?? (total - other)`: a part as reported, else what the total and
/// the other part leave for it.
fn inferred_part(part: Option<f64>, total: Option<f64>, other: Option<f64>) -> Option<f64> {
    part.or_else(|| Some(total? - other?))
}

/// Check a valid split against the total and record the one-hour writes.
/// Returns the total, which a split with no stated total supplies.
fn reconcile_split(
    split: &CacheSplit,
    found: &FoundUsage,
    out: &mut Extracted,
    stated_total: Option<f64>,
) -> Option<f64> {
    let evidence = usage_evidence(found, "cache_creation");
    let mut cache_write = stated_total;
    if let (None, Some(five), Some(hour)) = (cache_write, split.five, split.hour) {
        cache_write = Some(five + hour);
        set_number(
            out,
            UsageField::CacheWriteInputTokens,
            cache_write,
            &evidence,
        );
    }
    let inferred_hour = inferred_part(split.hour, cache_write, split.five);
    let inferred_five = inferred_part(split.five, cache_write, split.hour);
    let consistent = is_count(cache_write)
        && is_count(inferred_hour)
        && is_count(inferred_five)
        && inferred_five
            .zip(inferred_hour)
            .map(|(five, hour)| five + hour)
            == cache_write;
    if consistent {
        set_number(
            out,
            UsageField::CacheWrite1hInputTokens,
            inferred_hour,
            &evidence,
        );
    } else {
        out.uncovered_charge = Some(
            "anthropic: inconsistent or incomplete cache_creation split/total; no figure is derived"
                .to_string(),
        );
    }
    cache_write
}

/// Anthropic's `cache_creation` split, when the response carries one.
/// Returns the cache-write total to count into the input.
fn read_anthropic_split(
    usage: &Value,
    found: &FoundUsage,
    out: &mut Extracted,
    cache_write: Option<f64>,
) -> Option<f64> {
    let split = cache_split(usage);
    if !split.has_five && !split.has_hour {
        return cache_write;
    }
    if split.has_five {
        out.evidence.push(usage_evidence(found, FIVE_MINUTE_PATH));
    }
    if split.has_hour {
        out.evidence.push(usage_evidence(found, ONE_HOUR_PATH));
    }
    if split_is_invalid(&split, usage, cache_write) {
        out.uncovered_charge =
            Some("anthropic: invalid cache_creation split; no figure is derived".to_string());
        return cache_write;
    }
    reconcile_split(&split, found, out, cache_write)
}

/// `Math.max(value, 0)`.
fn at_least_zero(value: f64) -> f64 {
    if value.is_nan() {
        return f64::NAN;
    }
    if value > 0.0 {
        value
    } else {
        0.0
    }
}

/// The output count. `total_tokens` decides what output holds: whatever the
/// total has beyond input and output is output too (reasoning an xAI compact
/// call adds to the total only, thoughts a KIE Gemini route reports nowhere
/// else).
fn read_output(usage: &Value, found: &FoundUsage, out: &mut Extracted, input_total: Option<f64>) {
    let Some(output) = first(usage, found, &["output_tokens", "completion_tokens"]) else {
        return;
    };
    let stated_total = as_finite_number(get(Some(usage), "total_tokens"));
    let hidden = match (stated_total, input_total) {
        (Some(total), Some(input)) => total - input - output.value,
        _ => 0.0,
    };
    set_number(
        out,
        UsageField::OutputTokens,
        Some(output.value + at_least_zero(hidden)),
        &output.evidence,
    );
}

/// The per-modality counts, each under whichever details object names it.
const MODALITY_READS: [(UsageField, &[&str]); 6] = [
    (
        UsageField::AudioInputTokens,
        &[
            "input_tokens_details.audio_tokens",
            "input_token_details.audio_tokens",
            "prompt_tokens_details.audio_tokens",
        ],
    ),
    (
        UsageField::ImageInputTokens,
        &[
            "input_tokens_details.image_tokens",
            "input_token_details.image_tokens",
            "prompt_tokens_details.image_tokens",
        ],
    ),
    (
        UsageField::AudioOutputTokens,
        &[
            "output_tokens_details.audio_tokens",
            "output_token_details.audio_tokens",
            "completion_tokens_details.audio_tokens",
        ],
    ),
    (
        UsageField::ImageOutputTokens,
        &[
            "output_tokens_details.image_tokens",
            "output_token_details.image_tokens",
        ],
    ),
    (
        UsageField::CacheReadAudioInputTokens,
        &[
            "input_tokens_details.cached_tokens_details.audio_tokens",
            "input_token_details.cached_tokens_details.audio_tokens",
            "prompt_tokens_details.cached_tokens_details.audio_tokens",
        ],
    ),
    (
        UsageField::CacheReadImageInputTokens,
        &[
            "input_tokens_details.cached_tokens_details.image_tokens",
            "input_token_details.cached_tokens_details.image_tokens",
            "prompt_tokens_details.cached_tokens_details.image_tokens",
        ],
    ),
];

/// A reported cached total of 0 has only one modality split, so filling it
/// is not an estimate: a positive total with no split stays unset, and
/// pricing then fails closed. Text-only usage has no modality counts, so it
/// does not gain these fields.
fn fill_zero_cache_split(out: &mut Extracted, cache_read: Option<f64>) {
    let usage = &mut out.usage;
    let has_modality = usage.audio_input_tokens.is_some()
        || usage.image_input_tokens.is_some()
        || usage.audio_output_tokens.is_some()
        || usage.image_output_tokens.is_some();
    if cache_read != Some(0.0) || !has_modality {
        return;
    }
    usage.cache_read_audio_input_tokens.get_or_insert(0.0);
    usage.cache_read_image_input_tokens.get_or_insert(0.0);
}

/// The evidence of a reported cache-write split, and the charge a one-hour
/// write leaves uncovered on a provider with no rate for it.
fn note_cache_creation(usage: &Value, found: &FoundUsage, out: &mut Extracted, anthropic: bool) {
    if let Some(one_hour) = number_at(Some(usage), ONE_HOUR_PATH) {
        out.evidence.push(usage_evidence(found, ONE_HOUR_PATH));
        if one_hour > 0.0 && !anthropic {
            out.uncovered_charge = Some(
                "1-hour cache writes have no bundled rate, so no figure is derived".to_string(),
            );
        }
    }
    if number_at(Some(usage), FIVE_MINUTE_PATH).is_some() {
        out.evidence.push(usage_evidence(found, FIVE_MINUTE_PATH));
    }
}

const OPENAI_CACHE_READ_PATHS: [&str; 4] = [
    "input_tokens_details.cached_tokens",
    "input_token_details.cached_tokens",
    "prompt_tokens_details.cached_tokens",
    "cached_tokens",
];

const OPENAI_CACHE_WRITE_PATHS: [&str; 2] = [
    "input_tokens_details.cache_write_tokens",
    "prompt_tokens_details.cache_write_tokens",
];

/// Read a usage object in OpenAI's or Anthropic's shape into `out`.
///
/// The two disagree on input. OpenAI-shaped totals include cached tokens, so
/// the details are subsets. Anthropic's `input_tokens` is the uncached
/// remainder, so the total is the three counts added.
pub fn read_token_usage(found: &FoundUsage, out: &mut Extracted, anthropic: bool) {
    let usage = usage_value(found);
    let has = |key: &str| found.usage.contains_key(key);
    let anthropic_shape = has("cache_read_input_tokens")
        || has("cache_creation_input_tokens")
        || (anthropic && has("cache_creation"));

    let cache_read_paths: &[&str] = if anthropic_shape {
        &["cache_read_input_tokens"]
    } else {
        &OPENAI_CACHE_READ_PATHS
    };
    let cache_read = read(
        &usage,
        found,
        out,
        UsageField::CacheReadInputTokens,
        cache_read_paths,
    );
    let cache_write_paths: &[&str] = if anthropic_shape {
        &["cache_creation_input_tokens"]
    } else {
        &OPENAI_CACHE_WRITE_PATHS
    };
    let mut cache_write = read(
        &usage,
        found,
        out,
        UsageField::CacheWriteInputTokens,
        cache_write_paths,
    );
    if anthropic {
        cache_write = read_anthropic_split(&usage, found, out, cache_write);
    }

    let input = first(&usage, found, &["input_tokens", "prompt_tokens"]);
    let input_total = input.as_ref().map(|input| {
        if anthropic_shape {
            input.value + cache_read.unwrap_or(0.0) + cache_write.unwrap_or(0.0)
        } else {
            input.value
        }
    });
    if let Some(input) = &input {
        set_number(out, UsageField::InputTokens, input_total, &input.evidence);
    }

    read(
        &usage,
        found,
        out,
        UsageField::ReasoningTokens,
        &[
            "output_tokens_details.reasoning_tokens",
            "completion_tokens_details.reasoning_tokens",
            "output_tokens_details.thinking_tokens",
        ],
    );
    read_output(&usage, found, out, input_total);
    for (field, paths) in MODALITY_READS {
        read(&usage, found, out, field, paths);
    }
    fill_zero_cache_split(out, cache_read);
    read(&usage, found, out, UsageField::Seconds, &["seconds"]);
    note_cache_creation(&usage, found, out, anthropic);
}

/// The last-wins union of every frame's `usageMetadata`.
fn merged_usage_metadata(body: Option<&Value>) -> JsonObject {
    let mut meta = JsonObject::new();
    for frame in frames_of(body) {
        if let Some(Value::Object(next)) = get(Some(frame), "usageMetadata") {
            meta.extend(next.iter().map(|(key, value)| (key.clone(), value.clone())));
        }
    }
    meta
}

/// Google's `usageMetadata`. `candidatesTokenCount` excludes thoughts, so the
/// output total adds them, and `thinkingTokenCount` is KIE's name for the
/// field. Returns whether there was any metadata to read.
pub fn read_usage_metadata(body: Option<&Value>, out: &mut Extracted) -> bool {
    let meta = merged_usage_metadata(body);
    if meta.is_empty() {
        return false;
    }
    let prompt = as_finite_number(meta.get("promptTokenCount"));
    let candidates = as_finite_number(meta.get("candidatesTokenCount"));
    let thoughts_field = if meta.contains_key("thoughtsTokenCount") {
        "thoughtsTokenCount"
    } else {
        "thinkingTokenCount"
    };
    let thoughts = as_finite_number(meta.get(thoughts_field));
    set_number(
        out,
        UsageField::InputTokens,
        prompt,
        "usageMetadata.promptTokenCount",
    );
    if candidates.is_some() || thoughts.is_some() {
        set_number(
            out,
            UsageField::OutputTokens,
            Some(candidates.unwrap_or(0.0) + thoughts.unwrap_or(0.0)),
            "usageMetadata.candidatesTokenCount",
        );
    }
    set_number(
        out,
        UsageField::ReasoningTokens,
        thoughts,
        &format!("usageMetadata.{thoughts_field}"),
    );
    set_number(
        out,
        UsageField::CacheReadInputTokens,
        as_finite_number(meta.get("cachedContentTokenCount")),
        "usageMetadata.cachedContentTokenCount",
    );
    true
}

/// Frames that carry a stream's whole usage. Anthropic's `message_start` has
/// usage too, but its output count is a placeholder, and `message_stop` has
/// none: a capture keeping a stream's two ends can hold it without the
/// `message_delta` before it.
const FINAL_FRAME_TYPES: [&str; 5] = [
    "message_delta",
    "response.completed",
    "response.incomplete",
    "response.failed",
    "response.done",
];

/// Whether a chunk with a usage object ends its choice. A chunk repeating a
/// running count still has an unfinished choice.
fn usage_chunk_is_final(frame: &Value) -> bool {
    match get(Some(frame), "choices") {
        Some(Value::Array(choices)) if !choices.is_empty() => {
            get(choices.first(), "finish_reason").is_some_and(|reason| !reason.is_null())
        }
        _ => true,
    }
}

/// Whether a Google chunk carries usage and a finished candidate.
fn metadata_chunk_is_final(frame: &Value) -> bool {
    let has_metadata = matches!(get(Some(frame), "usageMetadata"), Some(Value::Object(_)));
    let finished = match get(Some(frame), "candidates") {
        Some(Value::Array(candidates)) => get(candidates.first(), "finishReason").is_some(),
        _ => false,
    };
    has_metadata && finished
}

fn frame_has_final_usage(frame: &Value) -> bool {
    if let Some(kind) = as_text(get(Some(frame), "type")) {
        return FINAL_FRAME_TYPES.contains(&kind);
    }
    if matches!(get(Some(frame), "usage"), Some(Value::Object(_))) {
        return usage_chunk_is_final(frame);
    }
    if get(Some(frame), "credits_consumed").is_some() {
        return true;
    }
    metadata_chunk_is_final(frame)
}

/// Whether any frame of a stream carries its final usage.
pub fn stream_has_final_usage(frames: &[Value]) -> bool {
    frames.iter().any(frame_has_final_usage)
}
