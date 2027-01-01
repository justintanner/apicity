//! Replays the vectors of `vectors/endpoint.mjs`: `estimateEndpoint` for
//! every billing record, forecasts and batches, and the two resolvers that
//! ask a provider for a quote.
//!
//! A resolver takes the caller's network function. The vectors script its
//! answer and hold what it was asked, so each test checks the request as well
//! as the estimate.

mod common;

use std::cell::{Cell, RefCell};

use apicity_cost::fal_dynamic::{
    create_fal_estimate_cache, fal_estimate_cache_key, resolve_fal_dynamic_estimate,
    FalEstimateAnswer, FalEstimateCache, FalEstimateCacheOptions, FalEstimateRequest,
    ResolveFalDynamicEstimateOptions,
};
use apicity_cost::js::JsonObject;
use apicity_cost::js_value::JsValue;
use apicity_cost::machgen_quote::{
    resolve_machgen_upscale_estimate, ResolveMachGenUpscaleEstimateOptions,
};
use apicity_cost::{CostEstimate, CostHints};
use common::{
    by_name, decode_js, encode_js, number, plain_json, replay, result_out, text, Outcome,
};
use serde_json::{json, Map, Value};

fn payload(input: &Value) -> &JsonObject {
    input["payload"].as_object().expect("a payload")
}

fn hints(value: Option<&Value>) -> Option<CostHints> {
    Some(CostHints(value?.as_object().expect("hints").clone()))
}

/// The answer a vector scripts for the network function.
fn scripted(outcome: &Value) -> Result<JsValue, String> {
    match outcome.get("fails") {
        Some(message) => Err(message.as_str().expect("a message").to_string()),
        None => Ok(decode_js(&outcome["answer"])),
    }
}

// ---------------------------------------------------------------------------
// fal
// ---------------------------------------------------------------------------

/// The quantities and hints of one lookup.
struct Lookup {
    hints: Option<CostHints>,
    unit_quantity: Option<f64>,
    call_quantity: Option<f64>,
}

fn lookup(options: &Value) -> Lookup {
    Lookup {
        hints: hints(options.get("hints")),
        unit_quantity: number(options.get("unitQuantity")),
        call_quantity: number(options.get("callQuantity")),
    }
}

fn resolve_fal(input: &Value) -> Outcome {
    let asked: RefCell<Vec<Value>> = RefCell::default();
    let wanted = lookup(&input["options"]);
    let estimate = resolve_fal_dynamic_estimate(
        text(input, "endpoint"),
        payload(input),
        |request: &FalEstimateRequest| {
            asked.borrow_mut().push(request.to_json());
            scripted(&input["outcome"])
        },
        ResolveFalDynamicEstimateOptions {
            hints: wanted.hints.as_ref(),
            unit_quantity: wanted.unit_quantity,
            call_quantity: wanted.call_quantity,
            ..Default::default()
        },
    );
    result_out(estimate.map(|estimate| json!({ "estimate": estimate, "asked": asked.take() })))
}

/// A cache that keeps everything and notes the keys it was given.
#[derive(Default)]
struct NotingCache {
    entries: Map<String, Value>,
    kept: Vec<String>,
}

impl FalEstimateCache for NotingCache {
    fn get(&mut self, key: &str) -> Option<FalEstimateAnswer> {
        self.entries.get(key).map(JsValue::from_json)
    }

    fn set(&mut self, key: &str, value: FalEstimateAnswer) {
        self.kept.push(key.to_string());
        self.entries.insert(key.to_string(), encode_js(&value));
    }
}

fn resolve_fal_cached(input: &Value) -> Outcome {
    let asked: RefCell<Vec<Value>> = RefCell::default();
    let mut cache = NotingCache::default();
    let with_key = input["withKey"] == json!(true);
    let mut estimates: Vec<CostEstimate> = Vec::new();
    for step in input["lookups"].as_array().expect("lookups") {
        let wanted = lookup(&step["options"]);
        let estimate = resolve_fal_dynamic_estimate(
            text(input, "endpoint"),
            payload(step),
            |request: &FalEstimateRequest| {
                asked.borrow_mut().push(request.to_json());
                scripted(&step["outcome"])
            },
            ResolveFalDynamicEstimateOptions {
                hints: wanted.hints.as_ref(),
                unit_quantity: wanted.unit_quantity,
                call_quantity: wanted.call_quantity,
                cache: Some(&mut cache),
                key_for: with_key.then_some(&fal_estimate_cache_key),
            },
        );
        match estimate {
            Ok(estimate) => estimates.push(estimate),
            Err(error) => return Outcome::Error(error.to_string()),
        }
    }
    Outcome::Value(Some(json!({
        "estimates": estimates,
        "asked": asked.take(),
        "kept": cache.kept,
    })))
}

/// The bundled cache, with a clock that moves only when a step says so.
fn run_cache(input: &Value) -> Outcome {
    let options = FalEstimateCacheOptions {
        ttl_ms: number(input["options"].get("ttlMs")).expect("ttlMs"),
        max_entries: number(input["options"].get("maxEntries")),
    };
    let now: Cell<f64> = Cell::new(1000.0);
    let mut cache = match create_fal_estimate_cache(options, || now.get()) {
        Ok(cache) => cache,
        Err(error) => return Outcome::Error(error.to_string()),
    };
    let mut found: Vec<Value> = Vec::new();
    for step in input["steps"].as_array().expect("steps") {
        match step[0].as_str() {
            Some("wait") => now.set(now.get() + step[1].as_f64().expect("a wait")),
            Some("set") => cache.set(
                step[1].as_str().expect("a key"),
                JsValue::from_json(&step[2]),
            ),
            _ => found.push(
                cache
                    .get(step[1].as_str().expect("a key"))
                    .map_or(Value::Null, |value| encode_js(&value)),
            ),
        }
    }
    Outcome::Value(Some(Value::Array(found)))
}

// ---------------------------------------------------------------------------
// MachGen
// ---------------------------------------------------------------------------

fn resolve_machgen(input: &Value) -> Outcome {
    let asked: RefCell<Vec<Value>> = RefCell::default();
    let hints = hints(input.get("hints"));
    let estimate = resolve_machgen_upscale_estimate(
        payload(input),
        |request: &JsonObject| {
            asked.borrow_mut().push(Value::Object(request.clone()));
            scripted(&input["outcome"])
        },
        ResolveMachGenUpscaleEstimateOptions {
            hints: hints.as_ref(),
        },
    );
    result_out(estimate.map(|estimate| json!({ "estimate": estimate, "asked": asked.take() })))
}

fn run(name: &str, input: &Value) -> Outcome {
    match name {
        "resolveFalDynamicEstimate" => resolve_fal(input),
        "resolveFalDynamicEstimate.cached" => resolve_fal_cached(input),
        "createFalEstimateCache" => run_cache(input),
        "falEstimateCacheKey" => by_name("falEstimateCacheKey", &plain_json(input)),
        "resolveMachGenUpscaleEstimate" => resolve_machgen(input),
        exported => by_name(exported, input),
    }
}

#[test]
fn every_billing_record_is_estimated_as_the_typescript_estimates_it() {
    replay("endpoint-records", run);
}

#[test]
fn forecasts_and_batches_match_the_typescript() {
    replay("endpoint-forecast", run);
}

#[test]
fn the_quote_resolvers_ask_and_answer_as_the_typescript_does() {
    replay("endpoint-quotes", run);
}
