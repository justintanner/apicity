//! Apicity cost library, the Rust port of `@apicity/cost`.
//!
//! Three things, each behind a cargo feature that is on by default:
//!
//! - `estimate`: local USD estimates from bundled rate tables
//!   ([`compute_estimate`], [`estimate_endpoint()`]), with no network. It
//!   turns on `script`: the rate tables and the evaluator that runs the
//!   pricing rows' own rules.
//! - `actual`: what a provider's answer says a call really cost.
//! - `frontier`: the committed frontier-model registry.
//!
//! The endpoint tables (billing records, cost tiers, pricing keys, gated
//! endpoints) are always present. A fourth feature, `paygate`, is off by
//! default: the tokens of the pay gate, by the names of the TypeScript
//! functions that make and check them.
//!
//! The rate tables are data exported from the TypeScript package by
//! `rust/migrate/export-cost.mjs` into `rust/spec/cost`, compiled in as text
//! and parsed on first use, one provider at a time.

#[cfg(feature = "actual")]
pub mod actual;
#[cfg(feature = "estimate")]
pub mod anthropic_cache;
pub mod compare;
#[cfg(feature = "estimate")]
pub mod compute;
#[cfg(feature = "estimate")]
pub mod cost;
pub mod cost_tier;
mod data;
#[cfg(feature = "estimate")]
pub mod deployment;
pub mod endpoint_billing;
pub mod endpoint_cost_policy;
pub mod endpoint_pricing_keys;
pub mod error;
#[cfg(feature = "estimate")]
pub mod estimate_endpoint;
#[cfg(feature = "estimate")]
pub mod extract;
#[cfg(feature = "estimate")]
pub mod fal_dynamic;
#[cfg(feature = "frontier")]
pub mod frontier;
#[cfg(feature = "estimate")]
pub mod machgen_quote;
#[cfg(all(feature = "actual", feature = "frontier"))]
pub mod named;
#[cfg(feature = "estimate")]
pub mod openai_cache;
pub mod paid_endpoints;
#[cfg(feature = "paygate")]
pub mod paygate;
#[cfg(feature = "script")]
pub mod pricing;
#[cfg(feature = "script")]
pub mod script;
#[cfg(feature = "estimate")]
pub mod slugs;
pub mod types;

pub use apicity_script::{date, js, js_value};

#[cfg(feature = "actual")]
pub use actual::{extract_actual, merge_actuals};
pub use compare::{compare_cost, DEFAULT_TOLERANCE};
#[cfg(feature = "estimate")]
pub use compute::compute_estimate;
#[cfg(feature = "estimate")]
pub use cost::{create_cost, Cost};
pub use cost_tier::{
    classify_cost_usd, classify_estimate, is_cost_policy_known, CostTier, TierEstimate,
    CHEAP_MAX_USD, COST_TIERS, EXPENSIVE_MAX_USD,
};
pub use endpoint_billing::{
    endpoint_billing, endpoint_billing_policies, endpoint_billing_providers,
    resolve_endpoint_billing_policy, BillingTerms, EndpointBillingPolicy,
};
pub use endpoint_cost_policy::{
    classify_endpoint, endpoint_cost_policies, is_endpoint_explicitly_classified,
    resolve_endpoint_cost_policy, should_run_endpoint_by_default, EndpointCostPolicy,
    EndpointCostPolicyMatch, EndpointCostTier, GATED_COST_TIERS,
};
pub use endpoint_pricing_keys::{endpoint_pricing_key, endpoint_pricing_keys};
pub use error::CostError;
#[cfg(feature = "estimate")]
pub use estimate_endpoint::{estimate_endpoint, EndpointEstimateRequest};
#[cfg(feature = "estimate")]
pub use fal_dynamic::{
    create_fal_estimate_cache, fal_estimate_cache_key, is_fal_dynamic_pricing_endpoint,
    resolve_fal_dynamic_estimate, FalEstimateAnswer, FalEstimateCache, FalEstimateCacheOptions,
    FalEstimateRequest, ResolveFalDynamicEstimateOptions,
};
#[cfg(feature = "frontier")]
pub use frontier::{
    format_frontier_price, format_frontier_score, frontier, frontier_snapshot, frontier_type,
    frontier_types, FrontierEndpoint, FrontierEntry, FrontierMetric, FrontierMetricKey,
    FrontierOptions, FrontierPrice, FrontierRatePrice, FrontierRow, FrontierSnapshot,
    FrontierTransport, FrontierType, FrontierTypeInfo, FRONTIER_TYPE_CODES,
};
pub use js_value::JsValue;
#[cfg(feature = "estimate")]
pub use machgen_quote::{
    is_machgen_quote_priced, resolve_machgen_upscale_estimate, ResolveMachGenUpscaleEstimateOptions,
};
pub use paid_endpoints::{
    is_paid_endpoint, lookup_paid_endpoint, paid_endpoints, PaidEndpointEntry, PaidEndpointInfo,
    PaidEndpointKey,
};
#[cfg(feature = "script")]
pub use pricing::{
    pricing_entry, pricing_table, ModalityRate, ModelPricing, PerUnitPricing, PerUnitRow,
    PricingEntry, TokenPricing, TokenRate, PRICED_PROVIDERS, PRICING_AS_OF,
};
#[cfg(feature = "estimate")]
pub use slugs::{model_display, model_display_names, model_slug, model_slugs};
pub use types::*;
