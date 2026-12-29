//! Replays the table vectors of `vectors/tables.mjs`: the billing records,
//! the cost tiers and policies, the gated endpoints, the pricing keys, the
//! data of the rate tables, the slugs, and `compareCost`.

mod common;

use apicity_cost::{
    endpoint_billing_policies, endpoint_billing_providers, endpoint_cost_policies,
    endpoint_pricing_key, endpoint_pricing_keys, paid_endpoints, CHEAP_MAX_USD, COST_TIERS,
    EXPENSIVE_MAX_USD, GATED_COST_TIERS,
};
use common::{by_name, json_out, optional_out, replay, text, Outcome};
use serde_json::Value;

/// The rows a vector asks for: `table.slice(start, end)`.
fn slice<'a, T>(rows: &'a [T], input: &Value) -> &'a [T] {
    let at = |key: &str| input[key].as_u64().expect("a row number") as usize;
    &rows[at("start")..at("end")]
}

fn billing(name: &str, input: &Value) -> Outcome {
    match name {
        "ENDPOINT_BILLING.length" => json_out(&endpoint_billing_policies().len()),
        "ENDPOINT_BILLING" => json_out(&slice(endpoint_billing_policies(), input)),
        "ENDPOINT_BILLING.providers" => {
            json_out(&endpoint_billing_providers().collect::<Vec<&str>>())
        }
        exported => by_name(exported, input),
    }
}

fn policy(name: &str, input: &Value) -> Outcome {
    match name {
        "ENDPOINT_COST_POLICIES.length" => json_out(&endpoint_cost_policies().len()),
        "ENDPOINT_COST_POLICIES" => json_out(&slice(endpoint_cost_policies(), input)),
        "GATED_COST_TIERS" => json_out(&GATED_COST_TIERS),
        "COST_TIERS" => json_out(&COST_TIERS),
        "CHEAP_MAX_USD" => json_out(&CHEAP_MAX_USD),
        "EXPENSIVE_MAX_USD" => json_out(&EXPENSIVE_MAX_USD),
        exported => by_name(exported, input),
    }
}

fn paid(name: &str, input: &Value) -> Outcome {
    match name {
        "PAID_ENDPOINTS.length" => json_out(&paid_endpoints().len()),
        "PAID_ENDPOINTS" => json_out(&slice(paid_endpoints(), input)),
        "ENDPOINT_PRICING_KEYS" => json_out(
            &endpoint_pricing_keys()
                .iter()
                .collect::<Vec<(&String, &String)>>(),
        ),
        "ENDPOINT_PRICING_KEYS.lookup" => optional_out(endpoint_pricing_key(
            text(input, "provider"),
            text(input, "method"),
            text(input, "dotPath"),
        )),
        exported => by_name(exported, input),
    }
}

fn pricing(name: &str, input: &Value) -> Outcome {
    use apicity_cost::pricing::{pricing_table, ModelPricing, PRICED_PROVIDERS, PRICING_AS_OF};
    match name {
        "PRICING_AS_OF" => json_out(&PRICING_AS_OF),
        "PRICING.providers" => json_out(&PRICED_PROVIDERS),
        "PRICING" => {
            let table = pricing_table(text(input, "provider")).expect("a table");
            json_out(&table.iter().collect::<Vec<(&String, &ModelPricing)>>())
        }
        other => panic!("no Rust function for {other}"),
    }
}

fn slugs(name: &str, input: &Value) -> Outcome {
    use apicity_cost::slugs::{model_display_names, model_slugs};
    match name {
        "MODEL_SLUGS.providers" => json_out(&model_slugs().keys().collect::<Vec<&String>>()),
        "MODEL_DISPLAY.providers" => {
            json_out(&model_display_names().keys().collect::<Vec<&String>>())
        }
        "MODEL_SLUGS" => json_out(
            &model_slugs()[text(input, "provider")]
                .iter()
                .collect::<Vec<(&String, &String)>>(),
        ),
        "MODEL_DISPLAY" => json_out(
            &model_display_names()[text(input, "provider")]
                .iter()
                .collect::<Vec<(&String, &String)>>(),
        ),
        exported => by_name(exported, input),
    }
}

#[test]
fn billing_records_match_the_typescript() {
    replay("tables-billing", billing);
}

#[test]
fn cost_tiers_and_policies_match_the_typescript() {
    replay("tables-policy", policy);
}

#[test]
fn comparisons_match_the_typescript() {
    replay("tables-compare", by_name);
}

#[test]
fn gated_endpoints_and_pricing_keys_match_the_typescript() {
    replay("tables-paid", paid);
}

#[test]
fn every_row_of_the_rate_tables_matches_the_typescript() {
    replay("tables-pricing", pricing);
}

#[test]
fn slugs_and_display_names_match_the_typescript() {
    replay("tables-slugs", slugs);
}
