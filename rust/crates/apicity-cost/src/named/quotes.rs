//! Estimates a provider is asked for. The host does the asking: a call
//! without an answer gives back either the estimate, when nobody had to be
//! asked, or what to ask; a second call brings the answer.

use std::cell::{Cell, RefCell};

use serde_json::Value;

use super::tags::{decode, number};
use super::{fields, hints, object, plain, text, Answer};
use crate::fal_dynamic::{
    fal_estimate_cache_key, is_fal_dynamic_pricing_endpoint, resolve_fal_dynamic_estimate,
    FalEstimateAnswer, FalEstimateCache, FalEstimateRequest, ResolveFalDynamicEstimateOptions,
};
use crate::js_value::JsValue;
use crate::machgen_quote::{
    is_machgen_quote_priced, resolve_machgen_upscale_estimate, ResolveMachGenUpscaleEstimateOptions,
};

/// What the host brought: the answer, the failure's message, or nothing yet.
fn brought(input: &Value) -> Option<Result<JsValue, String>> {
    if let Some(message) = input.get("failure") {
        return Some(Err(message.as_str().unwrap_or_default().to_string()));
    }
    input.get("answer").map(|answer| Ok(decode(answer)))
}

/// Stands where the host's own cache does: never has an answer, and notes
/// what it was asked for and whether the answer was worth keeping.
#[derive(Default)]
struct HostCache {
    key: String,
    was_kept: bool,
}

impl FalEstimateCache for HostCache {
    fn get(&mut self, key: &str) -> Option<FalEstimateAnswer> {
        self.key = key.to_string();
        None
    }

    fn set(&mut self, _: &str, _: FalEstimateAnswer) {
        self.was_kept = true;
    }
}

/// `{endpoint, payload, hints?, unitQuantity?, callQuantity?, answer? |
/// failure?}`: `{estimate, isUsable}`, or `{ask, key}` with the request to
/// make and the end of the key its answer is cached under.
fn fal_quote(input: &Value) -> Answer {
    let brought = brought(input);
    let is_answered = brought.is_some();
    let asked: RefCell<Option<Value>> = RefCell::default();
    let mut cache = HostCache::default();
    let hints = hints(input);
    let estimate = resolve_fal_dynamic_estimate(
        text(input, "endpoint")?,
        object(input, "payload")?,
        |request: &FalEstimateRequest| {
            asked.replace(Some(request.to_json()));
            brought.unwrap_or_else(|| Err(String::new()))
        },
        ResolveFalDynamicEstimateOptions {
            hints: hints.as_ref(),
            unit_quantity: number(input.get("unitQuantity")),
            call_quantity: number(input.get("callQuantity")),
            cache: Some(&mut cache),
            key_for: Some(&|_, _| String::new()),
        },
    )?;
    Ok(Some(match asked.take().filter(|_| !is_answered) {
        Some(request) => fields([("ask", request), ("key", Value::from(cache.key))]),
        None => fields([
            ("estimate", plain(&estimate)?.unwrap_or_default()),
            ("isUsable", Value::from(cache.was_kept)),
        ]),
    }))
}

/// `{payload, hints?, answer? | failure?}`: `{estimate}`, or `{ask: true}`
/// when MachGen has to quote the payload first.
fn machgen_quote(input: &Value) -> Answer {
    let brought = brought(input);
    let is_answered = brought.is_some();
    let was_asked = Cell::new(false);
    let hints = hints(input);
    let estimate = resolve_machgen_upscale_estimate(
        object(input, "payload")?,
        |_| {
            was_asked.set(true);
            brought.unwrap_or_else(|| Err(String::new()))
        },
        ResolveMachGenUpscaleEstimateOptions {
            hints: hints.as_ref(),
        },
    )?;
    if was_asked.get() && !is_answered {
        return Ok(Some(fields([("ask", Value::from(true))])));
    }
    let estimate = plain(&estimate)?.unwrap_or_default();
    Ok(Some(fields([("estimate", estimate)])))
}

pub fn call(name: &str, input: &Value) -> Option<Answer> {
    Some(match name {
        "falQuote" => fal_quote(input),
        "machgenQuote" => machgen_quote(input),
        "isFalDynamicPricingEndpoint" => {
            text(input, "endpoint").and_then(|id| plain(&is_fal_dynamic_pricing_endpoint(id)))
        }
        "falEstimateCacheKey" => cache_key(input),
        "isMachGenQuotePriced" => {
            object(input, "payload").and_then(|payload| plain(&is_machgen_quote_priced(payload)))
        }
        _ => return None,
    })
}

fn cache_key(input: &Value) -> Answer {
    let key = fal_estimate_cache_key(text(input, "endpoint")?, object(input, "payload")?);
    plain(&key)
}
