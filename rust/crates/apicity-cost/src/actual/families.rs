//! One reader per provider family (`actual/families.ts`): what each
//! provider's answer says was used and charged, and whether the answer is
//! final.

use serde_json::Value;
use url::Url;

use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::types::ProviderExchange;

use super::shared::{
    as_finite_number, as_text, frames_of, get, header_number, model_from, nullish_or, number_at,
    path_of, set_number, Extracted, UsageField, SUBMIT_PENDING,
};
use super::tokens::{
    find_usage, read_token_usage, read_usage_metadata, usage_evidence, FoundUsage,
};

const USD_PER_KIE_CREDIT: f64 = 0.005;
const XAI_TICKS_PER_USD: f64 = 1e10;
const MICROS_PER_USD: f64 = 1e6;

/// A reader's answer: what it read, or what the TypeScript reader throws.
pub type FamilyResult = Result<Extracted, CostError>;

fn blank(exchange: &ProviderExchange) -> Extracted {
    Extracted {
        model: model_from(exchange),
        ..Extracted::default()
    }
}

fn warn(out: &mut Extracted, warning: &str) {
    out.warnings.push(warning.to_string());
}

fn mark_pending(out: &mut Extracted) {
    out.settled = Some(false);
    warn(out, SUBMIT_PENDING);
}

fn body_of(exchange: &ProviderExchange) -> Option<&Value> {
    exchange.response_body.as_ref()
}

/// The status one frame names, as a background response does.
fn frame_status(frame: &Value) -> Option<&str> {
    as_text(nullish_or(
        get(Some(frame), "status"),
        get(Some(frame), "response.status"),
    ))
}

/// A background response that is still queued or running has no final usage.
fn settle_background_response(exchange: &ProviderExchange, out: &mut Extracted) {
    let status = frames_of(body_of(exchange))
        .iter()
        .filter_map(frame_status)
        .next_back();
    if matches!(status, Some("queued" | "in_progress")) {
        mark_pending(out);
    }
}

const BILLED_TOOL_CALLS: [&str; 4] = [
    "web_search_call",
    "file_search_call",
    "code_interpreter_call",
    "image_generation_call",
];

/// The first output item of one frame that is a tool call billed per call.
fn billed_tool_call(frame: &Value) -> Option<&str> {
    let output = nullish_or(
        get(Some(frame), "output"),
        get(Some(frame), "response.output"),
    );
    let Some(Value::Array(items)) = output else {
        return None;
    };
    items
        .iter()
        .filter_map(|item| as_text(get(Some(item), "type")))
        .find(|kind| BILLED_TOOL_CALLS.contains(kind))
}

const INVALID_CACHE_WRITE_DETAILS: &str =
    "openai: invalid cache_write_tokens_details; no figure is derived";

/// What one entry of `cache_write_tokens_details` leaves uncovered.
fn cache_write_detail_charge(key: &str, value: &Value) -> Option<&'static str> {
    if value.is_null() {
        return None;
    }
    let count = js::number_of(value).filter(|n| js::is_safe_integer(*n) && *n >= 0.0);
    let Some(count) = count else {
        return Some(INVALID_CACHE_WRITE_DETAILS);
    };
    (key != "ttl_30m_tokens" && count > 0.0).then_some(
        "openai: extended cache writes (12h/24h) are not bundled; the table stores the 30m write rate",
    )
}

/// What a `cache_write_tokens_details` value leaves uncovered: a malformed
/// one, or a write the 30-minute rate does not price.
fn cache_write_details_charge(details: Option<&Value>) -> Option<&'static str> {
    match details {
        None | Some(Value::Null) => None,
        Some(Value::Object(entries)) => js::object_entries(entries)
            .into_iter()
            .find_map(|(key, value)| cache_write_detail_charge(key, value)),
        Some(_) => Some(INVALID_CACHE_WRITE_DETAILS),
    }
}

const CACHE_WRITE_DETAILS_PATHS: [&str; 2] = [
    "input_tokens_details.cache_write_tokens_details",
    "prompt_tokens_details.cache_write_tokens_details",
];

/// A number that JavaScript reads as true: present and not zero.
fn truthy_number(value: Option<f64>) -> bool {
    value.is_some_and(|n| n != 0.0)
}

/// The charge a usage object names that the token rates do not price.
fn usage_uncovered_charge(usage: &JsonObject) -> Option<&'static str> {
    let server_tools = usage.get("server_tool_use");
    if truthy_number(number_at(server_tools, "web_search_requests"))
        || truthy_number(number_at(server_tools, "code_execution_requests"))
    {
        return Some("this call used a server tool, whose per-call fee has no bundled rate");
    }
    if truthy_number(as_finite_number(usage.get("num_server_side_tools_used"))) {
        return Some("this call used a server-side tool, whose fee has no bundled rate");
    }
    if as_text(usage.get("inference_geo")) == Some("us") {
        return Some("US-only inference bills a multiplier that is not bundled");
    }
    if as_text(usage.get("speed")) == Some("fast") {
        return Some("fast mode bills rates that are not bundled");
    }
    let usage_value = Value::Object(usage.clone());
    CACHE_WRITE_DETAILS_PATHS
        .iter()
        .find_map(|path| cache_write_details_charge(get(Some(&usage_value), path)))
}

/// `/^https?:\/\/[a-z]{2}\.api\.(openai\.com|x\.ai)\//`: a two-letter
/// regional host of OpenAI or xAI.
fn is_regional_api_url(url: &str) -> bool {
    let Some(rest) = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
    else {
        return false;
    };
    let region = rest.as_bytes();
    if region.len() < 2 || !region[..2].iter().all(u8::is_ascii_lowercase) {
        return false;
    }
    let Some(host) = rest[2..].strip_prefix(".api.") else {
        return false;
    };
    host.starts_with("openai.com/") || host.starts_with("x.ai/")
}

/// xAI's documented US models are validated and repriced by the token
/// derivation. Every other regional host still has no bundled uplift.
fn regional_uplift_is_uncovered(exchange: &ProviderExchange) -> bool {
    let xai_us = exchange.provider == "xai" && exchange.url.starts_with("https://us.api.x.ai/");
    is_regional_api_url(&exchange.url) && !xai_us
}

/// Charges on top of the token rate, which a usage object does not price.
/// Each one fails the derived figure closed: a token-only figure can
/// understate by orders of magnitude (one web search call is 0.01 USD, far
/// above its tokens).
fn uncovered_charge_of(exchange: &ProviderExchange, usage: Option<&JsonObject>) -> Option<String> {
    let tool_call = frames_of(body_of(exchange))
        .iter()
        .find_map(billed_tool_call);
    if let Some(kind) = tool_call {
        return Some(format!(
            "this call used {kind}, whose per-call fee has no bundled rate"
        ));
    }
    if let Some(charge) = usage.and_then(usage_uncovered_charge) {
        return Some(charge.to_string());
    }
    let request_speed = exchange
        .request_body
        .as_ref()
        .and_then(|body| body.get("speed"));
    if as_text(request_speed) == Some("fast") {
        return Some("fast mode bills rates that are not bundled".to_string());
    }
    regional_uplift_is_uncovered(exchange)
        .then(|| "a regional endpoint bills an uplift that is not bundled".to_string())
}

/// The service tier one frame names.
fn frame_service_tier(frame: &Value) -> Option<&str> {
    [
        "service_tier",
        "response.service_tier",
        "usage.service_tier",
    ]
    .iter()
    .find_map(|path| as_text(get(Some(frame), path)))
}

/// The service tier the last frame that names one says billed the call.
fn service_tier_of(exchange: &ProviderExchange) -> Option<String> {
    frames_of(body_of(exchange))
        .iter()
        .rev()
        .find_map(frame_service_tier)
        .map(str::to_string)
}

/// The reader for providers that answer with a token usage object.
fn token_family(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    let found = find_usage(body_of(exchange));
    if let Some(found) = &found {
        read_token_usage(found, &mut out, exchange.provider == "anthropic");
    }
    out.service_tier = service_tier_of(exchange);
    if out.uncovered_charge.is_none() {
        out.uncovered_charge = uncovered_charge_of(exchange, found.as_ref().map(|f| &f.usage));
    }
    settle_background_response(exchange, &mut out);
    out
}

fn found_number(found: &FoundUsage, key: &str) -> Option<f64> {
    as_finite_number(found.usage.get(key))
}

fn xai(exchange: &ProviderExchange) -> Extracted {
    let mut out = token_family(exchange);
    let found = find_usage(body_of(exchange));
    let ticks = found
        .as_ref()
        .and_then(|found| Some((found, found_number(found, "cost_in_usd_ticks")?)));
    if let Some((found, ticks)) = ticks {
        out.stated_usd = Some(ticks / XAI_TICKS_PER_USD);
        out.evidence
            .push(usage_evidence(found, "cost_in_usd_ticks"));
    }
    let is_video = path_of(&exchange.url).contains("/v1/videos/");
    if is_video && exchange.method == "GET" {
        let body = body_of(exchange);
        set_number(
            &mut out,
            UsageField::Seconds,
            number_at(body, "video.duration"),
            "video.duration",
        );
        if as_text(get(body, "status")) == Some("pending") {
            mark_pending(&mut out);
        }
    } else if is_video && exchange.method == "POST" {
        mark_pending(&mut out);
    }
    out
}

/// Words KIE's poll routes use for a task that is not over. Anything else is
/// final, including a sync route's "成功" and each route's own failure
/// wording. The TypeScript pattern is
/// `/^(pending|wait.*|queu.*|generating|running|processing|processing_validate|text_success|first_success)$/i`.
const KIE_UNFINISHED_WORDS: [&str; 7] = [
    "pending",
    "generating",
    "running",
    "processing",
    "processing_validate",
    "text_success",
    "first_success",
];

/// The characters `.` does not match in a JavaScript pattern.
fn is_line_terminator(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// Whether `word` is `prefix` in any ASCII case followed by one line of
/// anything: the pattern `prefix.*` anchored at both ends.
fn starts_one_line(word: &str, prefix: &str) -> bool {
    let Some(head) = word.get(..prefix.len()) else {
        return false;
    };
    head.eq_ignore_ascii_case(prefix) && !word[prefix.len()..].chars().any(is_line_terminator)
}

fn kie_unfinished(word: &str) -> bool {
    KIE_UNFINISHED_WORDS
        .iter()
        .any(|unfinished| word.eq_ignore_ascii_case(unfinished))
        || starts_one_line(word, "wait")
        || starts_one_line(word, "queu")
}

/// A poll's own answer to "is this task over", or `None` when the response
/// is not a poll. Market routes report `state`. Older routes report
/// `successFlag`: a number (0 generating, 1 success, 2 and 3 failed), except
/// on Suno cover, where 2 is generating; or a word on the wav, mp4 and
/// vocal-removal routes. Other Suno routes report `status`.
fn kie_task_finished(exchange: &ProviderExchange) -> Option<bool> {
    let body = body_of(exchange);
    if let Some(state) = as_text(get(body, "data.state")) {
        return Some(matches!(state, "success" | "fail" | "failed"));
    }
    let flag = get(body, "data.successFlag");
    if let Some(number) = flag.and_then(js::number_of) {
        let is_cover = path_of(&exchange.url).contains("/suno/cover/");
        return Some(number != 0.0 && !(is_cover && number == 2.0));
    }
    let word = nullish_or(flag, get(body, "data.status"));
    as_text(word).map(|word| !kie_unfinished(word))
}

/// The credits the last frame that states any says a KIE chat call used.
fn kie_chat_credits(body: Option<&Value>) -> Option<f64> {
    frames_of(body)
        .iter()
        .filter_map(|frame| as_finite_number(get(Some(frame), "credits_consumed")))
        .next_back()
}

/// How long the audio is that a KIE task was given, and where the answer
/// says it: in its response, or in the JSON text of its result.
fn kie_result_seconds(body: Option<&Value>) -> Option<(f64, &'static str)> {
    const IN_RESPONSE: &str = "data.response.resultObject.duration";
    let longer_than_none = |seconds: &f64| *seconds > 0.0;
    if let Some(seconds) = number_at(body, IN_RESPONSE).filter(longer_than_none) {
        return Some((seconds, IN_RESPONSE));
    }
    let text = as_text(get(body, "data.resultJson"))?;
    let result: Value = serde_json::from_str(text).ok()?;
    let seconds = number_at(Some(&result), "resultObject.duration").filter(longer_than_none)?;
    Some((seconds, "data.resultJson.resultObject.duration"))
}

fn kie(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    let body = body_of(exchange);
    if let Some(found) = find_usage(body) {
        read_token_usage(&found, &mut out, false);
    }
    read_usage_metadata(body, &mut out);
    // A pass-through usage.cost_in_usd_ticks on the grok routes is xAI's
    // figure, not KIE's bill, so it is not read.
    if let Some(credits) = kie_chat_credits(body) {
        set_number(
            &mut out,
            UsageField::Credits,
            Some(credits),
            "credits_consumed",
        );
        out.stated_usd = Some(credits * USD_PER_KIE_CREDIT);
    }
    let tool_usage = get(body, "tool_usage");
    set_number(
        &mut out,
        UsageField::ImageOutputTokens,
        number_at(tool_usage, "image_gen.output_tokens_details.image_tokens"),
        "tool_usage.image_gen.output_tokens_details.image_tokens",
    );
    set_number(
        &mut out,
        UsageField::ImageInputTokens,
        number_at(tool_usage, "image_gen.input_tokens_details.image_tokens"),
        "tool_usage.image_gen.input_tokens_details.image_tokens",
    );

    if let Some(credits) = number_at(body, "data.creditsConsumed") {
        set_number(
            &mut out,
            UsageField::Credits,
            Some(credits),
            "data.creditsConsumed",
        );
        out.stated_usd = Some(credits * USD_PER_KIE_CREDIT);
    }
    if let Some((seconds, path)) = kie_result_seconds(body) {
        set_number(&mut out, UsageField::Seconds, Some(seconds), path);
    }
    if let (None, Some(model)) = (&out.model, as_text(get(body, "data.model"))) {
        out.model = Some(model.to_string());
    }

    match kie_task_finished(exchange) {
        Some(finished) => {
            out.settled = Some(finished);
            if !finished {
                warn(&mut out, SUBMIT_PENDING);
            }
        }
        None if exchange.method == "POST" && get(body, "data.taskId").is_some() => {
            mark_pending(&mut out);
        }
        None => {}
    }
    out
}

const MACHGEN_RUNNING: [&str; 4] = ["PENDING", "QUEUED", "RUNNING", "PROCESSING"];

/// What follows each `prefix` in a path, first to last. Two may overlap: a
/// JavaScript pattern that fails at one place is tried again at the next
/// character, and the slash that ends one prefix can start another.
fn after_each<'a>(path: &'a str, prefix: &'static str) -> impl Iterator<Item = &'a str> {
    (0..path.len())
        .filter(move |at| path.as_bytes()[*at..].starts_with(prefix.as_bytes()))
        .map(move |at| &path[at + prefix.len()..])
}

/// The path segment after the first `prefix` that one follows, when
/// `suffix` comes right after it: the capture of the pattern
/// `prefix([^/]+)suffix`.
fn segment_between<'a>(path: &'a str, prefix: &'static str, suffix: &str) -> Option<&'a str> {
    after_each(path, prefix).find_map(|rest| {
        let end = rest.find('/').unwrap_or(rest.len());
        (end > 0 && rest[end..].starts_with(suffix)).then(|| &rest[..end])
    })
}

/// The task ID a MachGen response names, else the one in the URL.
fn machgen_task_id(body: Option<&Value>, from_path: &str) -> String {
    as_text(get(body, "task_id"))
        .filter(|id| !id.is_empty())
        .unwrap_or(from_path)
        .to_string()
}

/// A billing receipt: what the task cost at list and after credits. The
/// receipt answers 409 until the task ends.
fn machgen_receipt(exchange: &ProviderExchange, out: &mut Extracted) {
    if exchange.status >= 400.0 {
        out.settled = Some(false);
        out.still_pending = true;
        warn(out, SUBMIT_PENDING);
        return;
    }
    let body = body_of(exchange);
    if let Some(list) = number_at(body, "generation_cost_micros") {
        out.stated_list_usd = Some(list / MICROS_PER_USD);
        out.evidence.push("generation_cost_micros".to_string());
    }
    if let Some(net) = number_at(body, "net_cost_micros") {
        out.stated_usd = Some(net / MICROS_PER_USD);
        out.evidence.push("net_cost_micros".to_string());
    }
}

/// A submit: no final usage yet, and the child task IDs when it started more
/// than one task.
fn machgen_submit(body: Option<&Value>, out: &mut Extracted) {
    if let Some(Value::Array(raw_ids)) = get(body, "task_ids") {
        let task_ids: Vec<String> = raw_ids
            .iter()
            .filter_map(Value::as_str)
            .filter(|id| !id.is_empty())
            .map(str::to_string)
            .collect();
        if task_ids.len() > 1 {
            out.task_ids = Some(task_ids);
        }
    }
    mark_pending(out);
}

/// A task poll: settled once the status is a word that is not a running one.
fn machgen_poll(body: Option<&Value>, from_path: &str, out: &mut Extracted) {
    out.task_id = Some(machgen_task_id(body, from_path));
    let settled =
        as_text(get(body, "status")).is_some_and(|status| !MACHGEN_RUNNING.contains(&status));
    out.settled = Some(settled);
    if !settled {
        warn(out, SUBMIT_PENDING);
    }
}

fn machgen(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    let body = body_of(exchange);
    let path = path_of(&exchange.url);
    // A response may name an alias of the model the caller sent, which stays
    // the pricing key.
    if let (None, Some(model)) = (&out.model, as_text(get(body, "metadata.model"))) {
        out.model = Some(model.to_string());
    }
    if let Some(task) = segment_between(&path, "/api/v0/tasks/", "/billing") {
        out.task_id = Some(machgen_task_id(body, task));
        machgen_receipt(exchange, &mut out);
        return out;
    }
    // -1 means the length follows the source clip, which this field does not
    // say.
    let seconds = number_at(body, "metadata.duration_secs").filter(|seconds| *seconds > 0.0);
    set_number(
        &mut out,
        UsageField::Seconds,
        seconds,
        "metadata.duration_secs",
    );
    if path.contains("/api/v0/upscale/quote") {
        warn(
            &mut out,
            "a quote states a price before the call; it is not a charge",
        );
        return out;
    }
    if path.contains("/api/v0/generate") {
        machgen_submit(body, &mut out);
    } else if let Some(task) = segment_between(&path, "/api/v0/tasks/", "") {
        machgen_poll(body, task, &mut out);
    }
    out
}

/// `url.host`: the host name, with the port when it is not the scheme's own.
fn host_with_port(url: &Url) -> String {
    let host = url.host_str().unwrap_or_default();
    match url.port() {
        Some(port) => format!("{host}:{port}"),
        None => host.to_string(),
    }
}

const FAL_DURATION_PATHS: [&str; 4] = [
    "video.duration",
    "audio.duration",
    "audio_duration",
    "output_duration",
];

/// A fal answer's token usage and the charge it states, when it has one.
fn read_fal_usage(body: Option<&Value>, out: &mut Extracted) {
    let Some(found) = find_usage(body) else {
        return;
    };
    read_token_usage(&found, out, false);
    if let Some(cost) = found_number(&found, "cost") {
        out.stated_usd = Some(cost);
        out.evidence.push(usage_evidence(&found, "cost"));
    }
}

fn fal(exchange: &ProviderExchange) -> FamilyResult {
    let mut out = blank(exchange);
    let body = body_of(exchange);
    let base = Url::parse("https://fal.run").map_err(|_| CostError::invalid_url())?;
    let url = base
        .join(&exchange.url)
        .map_err(|_| CostError::invalid_url())?;
    let is_queue = host_with_port(&url) == "queue.fal.run";
    // fal payloads name no model: the endpoint id on a submit is the pricing
    // key.
    if exchange.method == "POST" {
        let path = url.path();
        out.model = Some(path.strip_prefix('/').unwrap_or(path).to_string());
    }

    set_number(
        &mut out,
        UsageField::BillableUnits,
        header_number(exchange, "x-fal-billable-units"),
        "header:x-fal-billable-units",
    );
    read_fal_usage(body, &mut out);
    for path in FAL_DURATION_PATHS {
        if out.usage.seconds.is_none() {
            set_number(&mut out, UsageField::Seconds, number_at(body, path), path);
        }
    }
    // A queue submit or status read says nothing about the bill. Only the
    // finished result carries the unit header.
    let finished = !is_queue || exchange.status == 200.0;
    let is_status_read = is_queue && (url.path().ends_with("/status") || exchange.method == "POST");
    if is_status_read || !finished {
        mark_pending(&mut out);
    } else if out.stated_usd.is_none() {
        let warning = if out.usage.billable_units.is_none() {
            "no x-fal-billable-units header on this response"
        } else {
            "x-fal-billable-units is in fal's own unit, so no USD figure is derived"
        };
        warn(&mut out, warning);
    }
    Ok(out)
}

/// Conversation records report agent usage after the call.
fn read_elevenlabs_metadata(metadata: Option<&Value>, out: &mut Extracted) {
    if metadata.is_none() {
        return;
    }
    set_number(
        out,
        UsageField::Credits,
        number_at(metadata, "cost"),
        "metadata.cost",
    );
    set_number(
        out,
        UsageField::Seconds,
        number_at(metadata, "call_duration_secs"),
        "metadata.call_duration_secs",
    );
    set_number(
        out,
        UsageField::Characters,
        number_at(metadata, "charging.tts_usage.total_characters"),
        "metadata.charging.tts_usage.total_characters",
    );
}

fn elevenlabs(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    let body = body_of(exchange);
    set_number(
        &mut out,
        UsageField::Credits,
        header_number(exchange, "character-cost"),
        "header:character-cost",
    );
    // Inside a plan's quota this reads 0, which says no overage was billed,
    // not that the call was free, so 0 is not a stated charge.
    if let Some(fiat) = header_number(exchange, "fiat-cost-before-overages") {
        out.evidence
            .push("header:fiat-cost-before-overages".to_string());
        if fiat > 0.0 {
            out.stated_usd = Some(fiat);
        } else {
            warn(
                &mut out,
                "fiat-cost-before-overages reads 0 inside a plan's quota",
            );
        }
    }
    set_number(
        &mut out,
        UsageField::Seconds,
        number_at(body, "audio_duration_secs"),
        "audio_duration_secs",
    );
    read_elevenlabs_metadata(get(body, "metadata"), &mut out);
    if out.usage.credits.is_some() && out.stated_usd.is_none() {
        warn(
            &mut out,
            "character-cost is credits, whose USD value depends on the plan, so it is not a stated charge",
        );
    }
    out
}

/// Firecrawl states an Alexandria answer's charge as `data.creditsCost`, the
/// sum over its successful calls. Credits have no single USD value: a
/// free-plan credit costs nothing, a paid plan's costs a share of its
/// subscription.
fn firecrawl(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    set_number(
        &mut out,
        UsageField::Credits,
        number_at(body_of(exchange), "data.creditsCost"),
        "data.creditsCost",
    );
    if out.usage.credits.is_some() {
        warn(
            &mut out,
            "data.creditsCost is Firecrawl credits, whose USD value depends on the plan, so it is not a stated charge",
        );
    }
    out
}

fn alibaba(exchange: &ProviderExchange) -> Extracted {
    let mut out = token_family(exchange);
    let body = body_of(exchange);
    let found = find_usage(body);
    if let Some(found) = &found {
        set_number(
            &mut out,
            UsageField::Seconds,
            found_number(found, "duration"),
            "usage.duration",
        );
        set_number(
            &mut out,
            UsageField::Images,
            found_number(found, "image_count"),
            "usage.image_count",
        );
        set_number(
            &mut out,
            UsageField::Characters,
            found_number(found, "characters"),
            "usage.characters",
        );
    }
    if path_of(&exchange.url).contains("/api/v1/tasks/") {
        let status = as_text(get(body, "output.task_status"));
        let settled = !matches!(status, Some("PENDING" | "RUNNING"));
        out.settled = Some(settled);
        if !settled {
            warn(&mut out, SUBMIT_PENDING);
        }
    } else if exchange.method == "POST" && get(body, "output.task_id").is_some() && found.is_none()
    {
        mark_pending(&mut out);
    }
    out
}

const FIREWORKS_JOB_DONE: [&str; 5] = [
    "JOB_STATE_COMPLETED",
    "JOB_STATE_FAILED",
    "JOB_STATE_CANCELLED",
    "JOB_STATE_EXPIRED",
    "JOB_STATE_EARLY_STOPPED",
];

/// A count Fireworks also states in a header: the header fills a count the
/// body did not give, and is evidence beside one it did.
fn read_fireworks_header(
    exchange: &ProviderExchange,
    out: &mut Extracted,
    field: UsageField,
    header: &str,
) {
    let evidence = format!("header:{header}");
    if field.read(&out.usage).is_none() {
        set_number(out, field, header_number(exchange, header), &evidence);
    } else if exchange.response_headers.contains_key(header) {
        out.evidence.push(evidence);
    }
}

/// A batch job's own progress counts, for a job whose body has no usage.
fn read_fireworks_job_progress(body: Option<&Value>, out: &mut Extracted) {
    const COUNTS: [(UsageField, &str); 3] = [
        (UsageField::InputTokens, "jobProgress.inputTokens"),
        (UsageField::OutputTokens, "jobProgress.outputTokens"),
        (
            UsageField::CacheReadInputTokens,
            "jobProgress.cachedInputTokenCount",
        ),
    ];
    for (field, path) in COUNTS {
        set_number(out, field, number_at(body, path), path);
    }
}

fn fireworks(exchange: &ProviderExchange) -> Extracted {
    let mut out = token_family(exchange);
    read_fireworks_header(
        exchange,
        &mut out,
        UsageField::InputTokens,
        "fireworks-prompt-tokens",
    );
    read_fireworks_header(
        exchange,
        &mut out,
        UsageField::CacheReadInputTokens,
        "fireworks-cached-prompt-tokens",
    );
    let body = body_of(exchange);
    let running = as_text(get(body, "state")).is_some_and(|state| {
        state.starts_with("JOB_STATE_") && !FIREWORKS_JOB_DONE.contains(&state)
    });
    if running {
        mark_pending(&mut out);
    }
    set_number(
        &mut out,
        UsageField::Seconds,
        number_at(body, "acceleratorSeconds"),
        "acceleratorSeconds",
    );
    if out.usage.input_tokens.is_none() {
        read_fireworks_job_progress(body, &mut out);
    }
    out
}

/// Token counts per modality, as one `usageMetadata` details list gives them.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
struct GoogleModalityCounts {
    seen_image: bool,
    image: f64,
    seen_audio: bool,
    audio: f64,
    text: f64,
    present: bool,
    unsupported: bool,
}

/// The last value any frame gives for one `usageMetadata` list.
fn last_usage_metadata_list<'a>(frames: &'a [Value], key: &str) -> Option<&'a Value> {
    let path = format!("usageMetadata.{key}");
    frames
        .iter()
        .filter_map(|frame| get(Some(frame), &path))
        .next_back()
}

/// A token count of a details item: a number that is not negative.
fn modality_count(item: &JsonObject) -> Option<f64> {
    as_finite_number(item.get("tokenCount")).filter(|count| *count >= 0.0)
}

/// Add one details item to the counts.
fn add_google_modality(counts: &mut GoogleModalityCounts, item: &JsonObject) {
    let Some(modality) = item.get("modality") else {
        return;
    };
    let count = modality_count(item);
    match (modality.as_str(), count) {
        (Some("TEXT"), Some(count)) => {
            counts.present = true;
            counts.text += count;
        }
        (Some("TEXT"), None) => {}
        (Some("IMAGE"), Some(count)) => {
            counts.present = true;
            counts.seen_image = true;
            counts.image += count;
        }
        (Some("AUDIO"), Some(count)) => {
            counts.present = true;
            counts.seen_audio = true;
            counts.audio += count;
        }
        _ => counts.unsupported = true,
    }
}

fn sum_google_modality_tokens(list: Option<&Value>) -> GoogleModalityCounts {
    let mut counts = GoogleModalityCounts::default();
    let Some(Value::Array(items)) = list else {
        return counts;
    };
    for item in items.iter().filter_map(Value::as_object) {
        add_google_modality(&mut counts, item);
    }
    counts
}

/// Token counts per modality, as the Interactions API's usage gives them.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
struct InteractionModalities {
    text: f64,
    image: f64,
    audio: f64,
    video: f64,
    unsupported: bool,
    present: bool,
}

impl InteractionModalities {
    fn has_media(&self) -> bool {
        self.image > 0.0 || self.audio > 0.0 || self.video > 0.0
    }
}

/// Add one modality item to the counts. An item with no count, or a count
/// of zero, says nothing.
fn add_interaction_modality(counts: &mut InteractionModalities, item: &JsonObject) {
    let Some(count) = as_finite_number(item.get("tokens")).filter(|count| *count != 0.0) else {
        return;
    };
    counts.present = true;
    let modality = as_text(item.get("modality"))
        .map(js_lower_case)
        .unwrap_or_default();
    match modality.as_str() {
        "text" => counts.text += count,
        "image" => counts.image += count,
        "audio" => counts.audio += count,
        "video" => counts.video += count,
        _ => counts.unsupported = true,
    }
}

/// `text.toLowerCase()`.
fn js_lower_case(text: &str) -> String {
    text.to_lowercase()
}

fn sum_interaction_modalities(list: Option<&Value>) -> InteractionModalities {
    let mut counts = InteractionModalities::default();
    let Some(Value::Array(items)) = list else {
        return counts;
    };
    for item in items.iter().filter_map(Value::as_object) {
        add_interaction_modality(&mut counts, item);
    }
    counts
}

/// The totals of an Interactions usage object.
struct InteractionTotals {
    input: Option<f64>,
    output: Option<f64>,
    cached: Option<f64>,
    thought: Option<f64>,
    all: Option<f64>,
}

/// The thought tokens to add to the output total. Output may or may not hold
/// them: when the per-modality output counts add up to the output total,
/// thoughts are apart; with no such counts, the grand total decides.
fn interaction_thought_addition(totals: &InteractionTotals, output: &InteractionModalities) -> f64 {
    let (Some(thought), Some(total_out)) = (totals.thought, totals.output) else {
        return 0.0;
    };
    let apart = if output.present {
        total_out == output.text + output.image + output.audio + output.video
    } else {
        match (totals.all, totals.input) {
            (Some(all), Some(input)) => input + total_out + thought <= all,
            _ => false,
        }
    };
    if apart {
        thought
    } else {
        0.0
    }
}

/// Google's Interactions usage: `total_*_tokens` and per-modality lists.
/// Returns whether the body had such usage.
fn read_google_interaction_usage(exchange: &ProviderExchange, out: &mut Extracted) -> bool {
    let Some(found) = find_usage(body_of(exchange)) else {
        return false;
    };
    let totals = InteractionTotals {
        input: found_number(&found, "total_input_tokens"),
        output: found_number(&found, "total_output_tokens"),
        cached: found_number(&found, "total_cached_tokens"),
        thought: found_number(&found, "total_thought_tokens"),
        all: found_number(&found, "total_tokens"),
    };
    if totals.input.is_none() && totals.output.is_none() && totals.thought.is_none() {
        return false;
    }
    set_number(
        out,
        UsageField::InputTokens,
        totals.input,
        &usage_evidence(&found, "total_input_tokens"),
    );
    set_number(
        out,
        UsageField::CacheReadInputTokens,
        totals.cached,
        &usage_evidence(&found, "total_cached_tokens"),
    );
    set_number(
        out,
        UsageField::ReasoningTokens,
        totals.thought,
        &usage_evidence(&found, "total_thought_tokens"),
    );
    let input = sum_interaction_modalities(found.usage.get("input_tokens_by_modality"));
    let output = sum_interaction_modalities(found.usage.get("output_tokens_by_modality"));
    let cached = sum_interaction_modalities(found.usage.get("cached_tokens_by_modality"));
    if input.unsupported || output.unsupported || cached.unsupported {
        out.uncovered_charge =
            Some("google: unsupported Interactions usage modality is not bundled".to_string());
    }
    let thought_addition = interaction_thought_addition(&totals, &output);
    if totals.output.is_some() || totals.thought.is_some() {
        set_number(
            out,
            UsageField::OutputTokens,
            Some(totals.output.unwrap_or(0.0) + thought_addition),
            &usage_evidence(&found, "total_output_tokens"),
        );
    }
    if input.has_media() || output.has_media() || input.present || output.present {
        out.usage.image_input_tokens = Some(input.image);
        out.usage.audio_input_tokens = Some(input.audio);
        out.usage.video_input_tokens = Some(input.video);
        if output.image > 0.0 {
            out.usage.image_output_tokens = Some(output.image);
        }
        if output.audio > 0.0 {
            out.usage.audio_output_tokens = Some(output.audio);
        }
        out.usage.video_output_tokens = Some(output.video);
    }
    true
}

/// The per-modality counts of a `usageMetadata` answer, for a model that
/// prices image or audio tokens apart from text.
fn read_google_metadata_modalities(frames: &[Value], out: &mut Extracted) {
    let prompt =
        sum_google_modality_tokens(last_usage_metadata_list(frames, "promptTokensDetails"));
    let candidates =
        sum_google_modality_tokens(last_usage_metadata_list(frames, "candidatesTokensDetails"));
    let cache = sum_google_modality_tokens(last_usage_metadata_list(frames, "cacheTokensDetails"));
    if prompt.unsupported || candidates.unsupported || cache.unsupported {
        out.uncovered_charge =
            Some("google: non-text usageMetadata modality rates are not bundled".to_string());
        return;
    }
    let cache_total = out.usage.cache_read_input_tokens.unwrap_or(0.0);
    let cache_accounted = cache_total == 0.0
        || (cache.present && cache.text + cache.image + cache.audio == cache_total);
    if prompt.seen_image || candidates.seen_image || cache.seen_image {
        out.usage.image_input_tokens = Some(prompt.image);
        out.usage.image_output_tokens = Some(candidates.image);
        if cache.seen_image {
            out.usage.cache_read_image_input_tokens = Some(cache.image);
        } else if cache_accounted {
            out.usage.cache_read_image_input_tokens = Some(0.0);
        }
    }
    if prompt.seen_audio || candidates.seen_audio || cache.seen_audio {
        out.usage.audio_input_tokens = Some(prompt.audio);
        out.usage.audio_output_tokens = Some(candidates.audio);
        if cache.seen_audio {
            out.usage.cache_read_audio_input_tokens = Some(cache.audio);
        } else if cache_accounted {
            out.usage.cache_read_audio_input_tokens = Some(0.0);
        }
    }
}

/// The model a Google URL names: the capture of `/\/models\/([^/:]+):/`.
fn google_model_from_path(path: &str) -> Option<&str> {
    after_each(path, "/models/").find_map(|rest| {
        let end = rest.find(['/', ':']).unwrap_or(rest.len());
        (end > 0 && rest[end..].starts_with(':')).then(|| &rest[..end])
    })
}

fn google(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    let body = body_of(exchange);
    if read_usage_metadata(body, &mut out) {
        read_google_metadata_modalities(frames_of(body), &mut out);
    } else {
        settle_background_response(exchange, &mut out);
        read_google_interaction_usage(exchange, &mut out);
    }
    set_number(
        &mut out,
        UsageField::Characters,
        number_at(body, "totalBillableCharacters"),
        "totalBillableCharacters",
    );
    let path = path_of(&exchange.url);
    if let Some(model) = google_model_from_path(&path).filter(|model| !model.is_empty()) {
        out.model = Some(model.to_string());
    }
    out
}

fn wavespeed(exchange: &ProviderExchange) -> Extracted {
    let mut out = blank(exchange);
    let body = body_of(exchange);
    if let Some(model) = as_text(get(body, "data.model")) {
        out.model = Some(model.to_string());
    }
    match get(body, "data.status") {
        Some(Value::String(status)) if status == "completed" || status == "failed" => {
            out.settled = Some(true);
        }
        Some(_) => mark_pending(&mut out),
        None => {}
    }
    if get(body, "data.timings.inference").is_some() {
        out.evidence.push("data.timings.inference".to_string());
    }
    warn(
        &mut out,
        "wavespeed states no charge in its responses; POST /api/v3/billings/search has it",
    );
    out
}

/// A provider whose answers state nothing to read: say why.
fn nothing_to_read(exchange: &ProviderExchange, why: &str) -> Extracted {
    let mut out = blank(exchange);
    warn(&mut out, why);
    out
}

/// Flat plans report usage but bill nothing per call.
fn plan_family(exchange: &ProviderExchange, plan: &str) -> Extracted {
    let mut out = token_family(exchange);
    warn(
        &mut out,
        &format!("{plan} is a flat plan, so usage carries no per-call charge"),
    );
    out
}

/// Read one exchange with its provider's reader:
/// `extractorFor(exchange.provider)(exchange)`.
///
/// A provider with no reader gets a warning that says so. Only the fal
/// reader can fail, on a URL that does not parse.
///
/// Not mirrored: the TypeScript looks the reader up on a plain object, so a
/// provider named after an `Object.prototype` member (`constructor`,
/// `toString`, ...) finds that member there and fails in its own way. Here
/// such a name is an unknown provider like any other.
pub fn extract_family(exchange: &ProviderExchange) -> FamilyResult {
    let out = match exchange.provider.as_str() {
        "alibaba" => alibaba(exchange),
        "anthropic" | "openai" => token_family(exchange),
        "elevenlabs" => elevenlabs(exchange),
        "fal" => return fal(exchange),
        "firecrawl" => firecrawl(exchange),
        "fireworks" => fireworks(exchange),
        "google" => google(exchange),
        "kie" => kie(exchange),
        "kimicoding" => plan_family(exchange, "the Kimi Code plan"),
        "machgen" => machgen(exchange),
        "quo" => nothing_to_read(
            exchange,
            "quo states no charge in its response; one segment is the unit",
        ),
        "s3" => nothing_to_read(
            exchange,
            "s3 states no charge in its response; one request is the unit",
        ),
        "wavespeed" => wavespeed(exchange),
        "x" => nothing_to_read(
            exchange,
            "x states no charge in its response; one request or returned resource is the unit",
        ),
        "xai" => xai(exchange),
        "zaicoding" => plan_family(exchange, "the GLM Coding Plan"),
        provider => nothing_to_read(
            exchange,
            &format!("no billing fields are known for provider '{provider}'"),
        ),
    };
    Ok(out)
}
