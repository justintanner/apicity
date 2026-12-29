//! Replays the vectors of `vectors/estimate.mjs`: `computeEstimate` for every
//! pricing row and every route, random requests, and the exported rules
//! beneath it, each compared with what the TypeScript returned or threw.

mod common;

use apicity_cost::anthropic_cache::anthropic_cache_ttl;
use apicity_cost::compute::evaluate_declared_usage;
use apicity_cost::cost::create_cost;
use apicity_cost::deployment::{
    alibaba_allowed_modalities, alibaba_scope, alibaba_token_entry, scoped_payload_problem,
    AlibabaScope, AllowedScopedModalities,
};
use apicity_cost::extract::{
    extract_anthropic, extract_chat, extract_openai, extract_xai, flatten_messages,
    pick_max_output_tokens, TextExtract,
};
use apicity_cost::js::JsonObject;
use apicity_cost::openai_cache::openai_cache_problem;
use apicity_cost::pricing::TokenPricing;
use apicity_cost::{CostHints, EstimateRequest};
use common::{by_name, json_out, optional_out, replay, result_out, text, Outcome};
use serde_json::{json, Value};

fn payload(input: &Value) -> &JsonObject {
    input["payload"].as_object().expect("a payload")
}

fn hints(input: &Value) -> Option<CostHints> {
    let object = input.get("hints")?.as_object().expect("hints");
    Some(CostHints(object.clone()))
}

fn request(input: &Value) -> EstimateRequest {
    serde_json::from_value(input.clone()).expect("an estimate request")
}

fn declared_usage(input: &Value) -> Outcome {
    let entry: Option<TokenPricing> = input
        .get("entry")
        .map(|entry| serde_json::from_value(entry.clone()).expect("a token row"));
    result_out(evaluate_declared_usage(
        text(input, "provider"),
        text(input, "model"),
        payload(input),
        hints(input).as_ref(),
        entry.as_ref(),
    ))
}

/// The scope and the notes, or the warning and the notes.
fn scope(input: &Value) -> Outcome {
    let resolved = alibaba_scope(
        input.get("baseURL").and_then(Value::as_str),
        hints(input).as_ref(),
        input.get("model").and_then(Value::as_str).unwrap_or(""),
    );
    let resolved = match resolved {
        Ok(resolved) => resolved,
        Err(error) => return Outcome::Error(error.to_string()),
    };
    Outcome::Value(Some(match resolved.scope {
        Ok(scope) => json!({ "scope": scope.as_str(), "notes": resolved.notes }),
        Err(warning) => json!({ "warning": warning, "notes": resolved.notes }),
    }))
}

fn token_entry(input: &Value) -> Outcome {
    let scope = AlibabaScope::parse(text(input, "scope")).expect("a scope");
    let found = alibaba_token_entry(
        text(input, "model"),
        scope,
        payload(input),
        hints(input).as_ref(),
    );
    Outcome::Value(Some(match found {
        Ok(entry) => {
            let mut row = serde_json::to_value(&entry).expect("a row");
            row["kind"] = json!("tokens");
            json!({ "entry": row })
        }
        Err(warning) => json!({ "warning": warning }),
    }))
}

/// The `allowed` argument: left out, a flag, or a set of modalities.
fn allowed(input: &Value) -> AllowedScopedModalities {
    let provider = text(input, "provider");
    match input.get("allowed") {
        None => AllowedScopedModalities::from_flag(provider, false),
        Some(Value::Bool(flag)) => AllowedScopedModalities::from_flag(provider, *flag),
        Some(set) => AllowedScopedModalities {
            image: set["image"] == json!(true),
            audio: set["audio"] == json!(true),
            video: set["video"] == json!(true),
        },
    }
}

fn payload_problem(input: &Value) -> Outcome {
    optional_out(scoped_payload_problem(
        text(input, "provider"),
        payload(input),
        None,
        allowed(input),
    ))
}

/// An extraction as the TypeScript shapes it: `ok` beside the data or the
/// warnings.
fn extracted(result: Result<TextExtract, Vec<String>>) -> Outcome {
    Outcome::Value(Some(match result {
        Ok(found) => {
            let mut data = json!({ "model": found.model, "text": found.text });
            if let Some(limit) = found.max_output_tokens {
                data["maxOutputTokens"] = json!(limit);
            }
            json!({ "ok": true, "data": data })
        }
        Err(warnings) => json!({ "ok": false, "warnings": warnings }),
    }))
}

fn run(name: &str, input: &Value) -> Outcome {
    match name {
        "createCost().estimate" => result_out(create_cost().estimate(&request(input))),
        "evaluateDeclaredUsage" => declared_usage(input),
        "openaiCacheProblem" => optional_out(openai_cache_problem(payload(input))),
        "anthropicCacheTtl" => json_out(&anthropic_cache_ttl(&input["value"]).as_str()),
        "alibabaScope" => scope(input),
        "alibabaTokenEntry" => token_entry(input),
        "alibabaAllowedModalities" => json_out(&alibaba_allowed_modalities(text(input, "model"))),
        "scopedPayloadProblem" => payload_problem(input),
        "flattenMessages" => json_out(&flatten_messages(input.get("messages"))),
        "pickMaxOutputTokens" => {
            Outcome::Value(pick_max_output_tokens(payload(input)).map(|limit| json!(limit)))
        }
        "extractChat" => extracted(extract_chat(text(input, "provider"), payload(input))),
        "extractOpenAi" => extracted(extract_openai(payload(input))),
        "extractXai" => extracted(extract_xai(payload(input))),
        "extractAnthropic" => extracted(extract_anthropic(payload(input))),
        exported => by_name(exported, input),
    }
}

#[test]
fn every_per_unit_row_is_priced_as_the_typescript_prices_it() {
    replay("estimate-rows", run);
}

#[test]
fn every_token_row_is_priced_as_the_typescript_prices_it() {
    replay("estimate-tokens", run);
}

#[test]
fn every_route_decides_as_the_typescript_decides() {
    replay("estimate-routes", run);
}

#[test]
fn random_requests_are_priced_as_the_typescript_prices_them() {
    replay("estimate-mixed", run);
}

#[test]
fn the_exported_rules_give_what_the_typescript_gives() {
    replay("estimate-parts", run);
}
