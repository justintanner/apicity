//! Cross-check the inventories the cost tables must cover.
use super::{keys, price};
use apicity_cost::pricing::pricing_table;
use apicity_cost::slugs::{model_display_names, model_slugs};
use apicity_cost::types::EndpointBillingKind;
use apicity_cost::{
    create_fal_estimate_cache, endpoint_billing_policies, endpoint_cost_policies, paid_endpoints,
    EndpointCostPolicyMatch, FalEstimateCacheOptions,
};
use serde_json::Value;
use std::collections::{BTreeSet, HashSet};
use std::path::Path;

#[test]
fn cost_and_har_stay_independent() {
    let cost = include_str!("../../Cargo.toml");
    let har = include_str!("../../../apicity-har/Cargo.toml");
    assert!(cost.contains("apicity-cost"));
    assert!(har.contains("apicity-har"));
    assert!(!cost.contains("apicity-har"), "cost must not depend on har");
    assert!(!har.contains("apicity-cost"), "har must not depend on cost");
}

fn spec(path: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../spec")
        .join(path);
    serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap()
}

#[test]
fn actual_field_survey_providers() {
    let rows = include_str!("../../../../../tests/fixtures/cost-actual-fields.tsv");
    let providers: BTreeSet<_> = rows
        .trim()
        .lines()
        .skip(1)
        .map(|row| row.split_once('\t').unwrap().0)
        .collect();
    assert_eq!(
        providers,
        BTreeSet::from([
            "alibaba",
            "anthropic",
            "elevenlabs",
            "fal",
            "firecrawl",
            "fireworks",
            "google",
            "kie",
            "kimicoding",
            "machgen",
            "openai",
            "wavespeed",
            "xai",
            "zaicoding"
        ])
    );
}

#[test]
fn gemini_four_interactions_have_prices_slugs_and_names() {
    let google = spec("surface/google.json");
    let models = google["constants"]["GOOGLE_INTERACTION_MODELS"]
        .as_array()
        .unwrap();
    let mut found = 0;
    for id in models
        .iter()
        .map(|m| m.as_str().unwrap())
        .filter(|id| id.starts_with("gemini-4-"))
    {
        assert!(pricing_table("google").unwrap().contains_key(id), "{id}");
        assert!(model_slugs()["google"].contains_key(id), "{id}");
        assert!(model_display_names()["google"].contains_key(id), "{id}");
        found += 1;
    }
    assert!(found > 0);
}

#[test]
fn veo_extension_rates_match_the_model_enum() {
    let schemas = spec("schemas/kie.json");
    let node = |id: &Value| &schemas["nodes"][id.as_u64().unwrap() as usize]["kind"];
    let object = node(&schemas["named"]["VeoExtendRequestSchema"]);
    let model = object["object"]["shape"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row[0] == "model")
        .unwrap();
    let inner = node(&node(&model[1])["optional"]);
    let mut values: Vec<_> = inner["one_of"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| s.as_str().unwrap())
        .collect();
    let row = price("kie", "veo/extend");
    assert_eq!(row["kind"], "perUnit");
    let mut rates = keys(&row["rates"]);
    rates.sort_unstable();
    values.sort_unstable();
    assert!(!values.is_empty());
    assert_eq!(rates, values);
}

#[test]
fn fal_schema_registry_and_display_names() {
    let provider = spec("providers/fal.json");
    let paths: BTreeSet<_> = provider["endpoints"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|e| matches!(e["method"].as_str(), Some("POST" | "DELETE" | "PUT")))
        .filter_map(|e| {
            e["fullUrl"]
                .as_str()
                .unwrap()
                .strip_prefix("https://fal.run/")
        })
        .collect();
    let schemas = spec("schemas/fal.json");
    let registry: BTreeSet<_> = keys(&schemas["maps"]["FAL_ENDPOINT_REQUEST_SCHEMAS"])
        .into_iter()
        .collect();
    assert!(paths.len() >= 48);
    assert_eq!(paths, registry);
    let display = &model_display_names()["fal"];
    let pricing = pricing_table("fal").unwrap();
    for id in &registry {
        assert!(!display[*id].is_empty(), "{id}");
    }
    for id in display.keys() {
        assert!(
            registry.contains(id.as_str()) || pricing.contains_key(id),
            "{id}"
        );
    }
    assert!(display.keys().any(|id| !pricing.contains_key(id)));
}

#[test]
fn fal_cache_requires_positive_limits() {
    let create = |ttl_ms, max_entries| {
        create_fal_estimate_cache(
            FalEstimateCacheOptions {
                ttl_ms,
                max_entries,
            },
            || 0.0,
        )
    };
    for (ttl, limit, field) in [
        (0.0, None, "ttlMs"),
        (-1.0, None, "ttlMs"),
        (1000.0, Some(0.0), "maxEntries"),
    ] {
        let Err(error) = create(ttl, limit) else {
            panic!("accepted invalid {field}")
        };
        assert!(error.to_string().contains(field));
    }
    assert!(create(1000.0, Some(1.0)).is_ok());
}

type Endpoint<'a> = (&'a str, &'a str, &'a str);

fn surface() -> Vec<Endpoint<'static>> {
    include_str!("../../../../../scripts/endpoint-docs.tsv")
        .lines()
        .skip(1)
        .filter(|s| !s.is_empty())
        .map(|row| {
            let mut fields = row.split('\t');
            (
                fields.next().unwrap(),
                fields.next().unwrap(),
                fields.next().unwrap(),
            )
        })
        .collect()
}

fn matches(m: &EndpointCostPolicyMatch, (provider, path, method): Endpoint<'_>) -> bool {
    m.provider == provider
        && m.method.as_deref().is_none_or(|v| v == method)
        && m.dot_path.as_deref().is_none_or(|v| v == path)
}

#[test]
fn billing_records_are_exact_unique_and_current() {
    let mut rows = surface();
    assert!(rows.len() > 1800);
    let mut seen = HashSet::new();
    let mut exact = HashSet::new();
    let mut metered = 0;
    for (i, policy) in endpoint_billing_policies().iter().enumerate() {
        let m = &policy.matcher;
        assert!(
            rows.iter().any(|&row| matches(m, row)),
            "no endpoint for billing row {i}"
        );
        assert!(
            seen.insert((&m.provider, &m.method, &m.dot_path)),
            "duplicate billing row {i}"
        );
        if let (Some(path), Some(method)) = (&m.dot_path, &m.method) {
            exact.insert((m.provider.as_str(), path.as_str(), method.as_str()));
        }
        if policy.billing.kind != EndpointBillingKind::Metered {
            assert!(
                policy
                    .billing
                    .reason
                    .as_ref()
                    .is_some_and(|s| !s.is_empty()),
                "missing reason on billing row {i}"
            );
        } else {
            metered += 1;
        }
    }
    assert!(metered > 0 && metered < seen.len());
    let missing = |rows: &[Endpoint<'static>], keys: &HashSet<_>| {
        rows.iter()
            .copied()
            .filter(|row| !keys.contains(row))
            .collect::<Vec<_>>()
    };
    assert!(missing(&rows, &exact).is_empty());
    let removed = rows[0];
    assert!(exact.remove(&removed));
    assert!(missing(&rows, &exact).contains(&removed));
    exact.insert(removed);
    let added = ("telegram", "newPaidCall", "POST");
    rows.push(added);
    assert_eq!(missing(&rows, &exact), [added]);
}

#[test]
fn cost_policies_paid_endpoints_and_tiers_cover_the_surface() {
    let rows = surface();
    assert!(rows.len() > 1000);
    let providers: HashSet<_> = rows.iter().map(|row| row.0).collect();
    let policies = endpoint_cost_policies();
    for provider in providers {
        assert!(
            policies.iter().any(|p| p.matcher.provider == provider),
            "{provider}"
        );
    }
    assert!(!paid_endpoints().is_empty());
    for entry in paid_endpoints() {
        let key = &entry.key;
        assert!(
            rows.contains(&(&key.provider, &key.dot_path, &key.method)),
            "{key:?}"
        );
    }
    for policy in policies {
        assert!(
            rows.iter().any(|&row| matches(&policy.matcher, row)),
            "{policy:?}"
        );
    }
    let tiers = include_str!("../../../../../scripts/endpoint-cost-tiers.tsv");
    assert_eq!(
        tiers.lines().filter(|l| !l.is_empty()).skip(1).count(),
        rows.len()
    );
}
