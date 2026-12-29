//! Price summary for one frontier endpoint, from the bundled rate tables
//! (`frontier/price.ts`).
//!
//! Reads no file and makes no network call. A missing rate is the explicit
//! pricing key `"unpriced"`, not a guessed number.

use std::collections::HashSet;
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::CostError;
use crate::js;
use crate::pricing::{self, PerUnitRow, PricingEntry};
use crate::types::CostUnit;

use super::FrontierEndpoint;

/// The lowest and highest rate of a per-unit table, and where the rates
/// came from.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FrontierRatePrice {
    pub unit: CostUnit,
    pub min: f64,
    pub max: f64,
    pub as_of: String,
    pub url: String,
}

/// What a frontier row says about its price.
///
/// `Dynamic` is `{ unit: "dynamic" }` in the TypeScript
/// (`FrontierDynamicPrice`): fal bills that endpoint from delivered units, so
/// no bundled rate describes it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(from = "PriceWire", into = "PriceWire")]
pub enum FrontierPrice {
    Rate(FrontierRatePrice),
    Dynamic,
}

/// The one value `unit` takes on a dynamic price.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
enum DynamicUnit {
    #[serde(rename = "dynamic")]
    Dynamic,
}

/// A price as JSON carries it: the rate fields, or `{"unit": "dynamic"}`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
enum PriceWire {
    Rate(FrontierRatePrice),
    Dynamic { unit: DynamicUnit },
}

impl From<PriceWire> for FrontierPrice {
    fn from(wire: PriceWire) -> Self {
        match wire {
            PriceWire::Rate(rate) => Self::Rate(rate),
            PriceWire::Dynamic { .. } => Self::Dynamic,
        }
    }
}

impl From<FrontierPrice> for PriceWire {
    fn from(price: FrontierPrice) -> Self {
        match price {
            FrontierPrice::Rate(rate) => Self::Rate(rate),
            FrontierPrice::Dynamic => Self::Dynamic {
                unit: DynamicUnit::Dynamic,
            },
        }
    }
}

/// The part of an endpoint the price lookup reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FrontierPricedEndpoint<'a> {
    pub provider: &'a str,
    pub dot_path: &'a str,
    pub model_id: Option<&'a str>,
    pub pricing_key: Option<&'a str>,
}

impl<'a> From<&'a FrontierEndpoint> for FrontierPricedEndpoint<'a> {
    fn from(endpoint: &'a FrontierEndpoint) -> Self {
        Self {
            provider: &endpoint.provider,
            dot_path: &endpoint.dot_path,
            model_id: endpoint.model_id.as_deref(),
            pricing_key: endpoint.pricing_key.as_deref(),
        }
    }
}

/// The singular a rate is quoted per: `USD/s`, `USD/image`.
fn unit_label(unit: CostUnit) -> &'static str {
    match unit {
        CostUnit::Segments => "segment",
        CostUnit::Seconds => "s",
        CostUnit::Images => "image",
        CostUnit::Generations => "generation",
        CostUnit::Megapixels => "megapixel",
        CostUnit::Songs => "song",
        CostUnit::Characters => "character",
        CostUnit::Bytes => "byte",
        CostUnit::Tokens => "token",
        CostUnit::Requests => "request",
        CostUnit::Resources => "resource",
        CostUnit::GibDownloaded => "GiB downloaded",
    }
}

/// Drop binary noise past the decimals the rate tables use:
/// `Number(value.toFixed(10))`.
pub fn clean_frontier_rate(value: f64) -> f64 {
    js::string_to_number(&js::to_fixed(value, 10))
}

/// A rate as text, with no trailing zeros: `0.04`, `12`, `0`.
///
/// The TypeScript strips zeros from the end of the `toFixed(10)` text
/// whatever that text is, so a value of 1e21 or more, which `toFixed` writes
/// with an exponent, loses the zeros of its exponent too (`1e+30` prints as
/// `1e+3`). No rate is near that; the rule is kept as it is written.
pub fn format_frontier_rate(value: f64) -> String {
    let fixed = js::to_fixed(clean_frontier_rate(value), 10);
    let text = fixed.trim_end_matches('0');
    let text = text.strip_suffix('.').unwrap_or(text);
    if text.is_empty() {
        return "0".to_string();
    }
    text.to_string()
}

/// A price as a table cell: `0.04-0.16 USD/s`, `0.08 USD/image`, `dynamic`,
/// or `-` for no price.
pub fn format_frontier_price(price: Option<&FrontierPrice>) -> String {
    let rate = match price {
        None => return "-".to_string(),
        Some(FrontierPrice::Dynamic) => return "dynamic".to_string(),
        Some(FrontierPrice::Rate(rate)) => rate,
    };
    let min = format_frontier_rate(rate.min);
    let max = format_frontier_rate(rate.max);
    let amount = if min == max {
        min
    } else {
        format!("{min}-{max}")
    };
    format!("{amount} USD/{}", unit_label(rate.unit))
}

/// The fal endpoint ids that fal prices from delivered units.
fn dynamic_endpoints() -> &'static HashSet<&'static str> {
    static DYNAMIC: OnceLock<HashSet<&'static str>> = OnceLock::new();
    DYNAMIC.get_or_init(|| {
        pricing::required_constant("fal", "FAL_DYNAMIC_PRICING_ENDPOINTS")
            .as_array()
            .expect("FAL_DYNAMIC_PRICING_ENDPOINTS is a list")
            .iter()
            .filter_map(Value::as_str)
            .collect()
    })
}

/// `JSON.stringify(key)` for an error message.
fn quoted(key: &str) -> String {
    js::json_stringify(&Value::String(key.to_string()))
}

/// Whether `candidate` comes before `held` as `Math.min` orders them: -0 is
/// below +0.
fn is_lower(candidate: f64, held: f64) -> bool {
    candidate < held || (candidate == 0.0 && held == 0.0 && candidate.is_sign_negative())
}

/// `Math.min(...values)` when `lowest`, else `Math.max(...values)`: NaN if
/// any value is NaN. `values` is not empty.
fn extreme(values: &[f64], lowest: bool) -> f64 {
    if values.iter().any(|value| value.is_nan()) {
        return f64::NAN;
    }
    values[1..].iter().fold(values[0], |held, value| {
        let replaces = if lowest {
            is_lower(*value, held)
        } else {
            is_lower(held, *value)
        };
        if replaces {
            *value
        } else {
            held
        }
    })
}

/// The lowest and highest rate of one per-unit row.
fn rate_range(row: PerUnitRow, describe: &str, key: &str) -> Result<FrontierRatePrice, CostError> {
    let values: Vec<f64> = row.pricing.rates.values().copied().collect();
    if values.is_empty() {
        return Err(CostError::new(format!(
            "frontier price: {describe} key {} has no rates",
            quoted(key)
        )));
    }
    Ok(FrontierRatePrice {
        unit: row.pricing.unit,
        min: clean_frontier_rate(extreme(&values, true)),
        max: clean_frontier_rate(extreme(&values, false)),
        as_of: row.pricing.source.as_of.clone(),
        url: row.pricing.source.url.clone(),
    })
}

/// `Object.values(undefined)`: the entry the lookup found has no `rates`.
const NO_RATES: &str = "Cannot convert undefined or null to object";

/// `null.kind`: the entry the lookup found is null.
const NULL_ENTRY: &str = "Cannot read properties of null (reading 'kind')";

/// Reading `caller` or `arguments` from a built-in function.
const RESTRICTED_MEMBER: &str = "'caller', 'callee', and 'arguments' properties may not be accessed on strict mode functions or the arguments objects for calls to them";

/// What a function answers to beyond what every object answers to, the two
/// restricted names aside.
const FUNCTION_KEYS: [&str; 5] = ["apply", "bind", "call", "length", "name"];

/// The names a built-in function refuses to be read by.
const RESTRICTED_FUNCTION_KEYS: [&str; 2] = ["arguments", "caller"];

/// The own properties of `Object`, the function the name `constructor`
/// finds, as Node 22 lists them. A later engine may add one; the vectors
/// ask for every name the engine that wrote them has, so they would show it.
const OBJECT_CONSTRUCTOR_KEYS: [&str; 24] = [
    "assign",
    "create",
    "defineProperties",
    "defineProperty",
    "entries",
    "freeze",
    "fromEntries",
    "getOwnPropertyDescriptor",
    "getOwnPropertyDescriptors",
    "getOwnPropertyNames",
    "getOwnPropertySymbols",
    "getPrototypeOf",
    "groupBy",
    "hasOwn",
    "is",
    "isExtensible",
    "isFrozen",
    "isSealed",
    "keys",
    "preventExtensions",
    "prototype",
    "seal",
    "setPrototypeOf",
    "values",
];

/// What reading `key` from `Object.prototype` trips over: its own
/// `__proto__` is null, and every other member is a function with no rates.
fn prototype_member_error(key: &str) -> Option<&'static str> {
    if key == "__proto__" {
        return Some(NULL_ENTRY);
    }
    pricing::is_object_prototype_key(key).then_some(NO_RATES)
}

/// What reading `key` from a built-in function trips over. `provider` is the
/// name that found the function; `constructor` finds `Object`, which has
/// more members than the others.
fn function_member_error(provider: &str, key: &str) -> Option<&'static str> {
    if RESTRICTED_FUNCTION_KEYS.contains(&key) {
        return Some(RESTRICTED_MEMBER);
    }
    let found = pricing::is_object_prototype_key(key)
        || FUNCTION_KEYS.contains(&key)
        || (provider == "constructor" && OBJECT_CONSTRUCTOR_KEYS.contains(&key));
    found.then_some(NO_RATES)
}

/// What the lookup trips over when `provider` is no rate table but a name
/// every JavaScript object answers to.
///
/// The TypeScript reads `PRICING[provider]?.[key]`: two plain lookups. For
/// `constructor`, `toString`, `__proto__` and the like, the first finds the
/// inherited member, a built-in function or `Object.prototype`, and the
/// second reads `key` from that. A key the member has finds a value with no
/// rates, a null, or a getter that throws: the `TypeError` message comes
/// back. A key it does not have is `None`, and the caller reports it as not
/// in the tables, like any unknown provider.
fn inherited_provider_error(provider: &str, key: &str) -> Option<&'static str> {
    if pricing::is_priced_provider(provider) || !pricing::is_object_prototype_key(provider) {
        return None;
    }
    if provider == "__proto__" {
        return prototype_member_error(key);
    }
    function_member_error(provider, key)
}

/// The price for one endpoint.
///
/// `pricing_key` wins. Otherwise a shared callable uses `model_id`. A
/// dedicated leaf with neither is an error. `"unpriced"` and a token-priced
/// model have no price (`None`). A fal id on the dynamic list is
/// [`FrontierPrice::Dynamic`].
///
/// Token rule: a token-billed row (a chat, realtime speech or token-billed
/// TTS model) never has a price here, modality rates included. Its bill
/// depends on the tokens one call uses, so no per-unit range describes it;
/// `compute_estimate` prices such a call. Every per-unit row, audio units
/// included, is a lowest-to-highest range.
///
/// An error is what the TypeScript throws, with the same message. A key or a
/// provider that names a member every JavaScript object inherits
/// (`constructor`) finds that member there and trips over it: the same
/// `TypeError` message comes back.
pub fn frontier_price(
    endpoint: FrontierPricedEndpoint<'_>,
) -> Result<Option<FrontierPrice>, CostError> {
    let describe = format!("{} {}", endpoint.provider, endpoint.dot_path);
    let Some(key) = endpoint.pricing_key.or(endpoint.model_id) else {
        return Err(CostError::new(format!(
            "frontier price: {describe} needs a pricingKey (dedicated leaf)"
        )));
    };
    if key == "unpriced" {
        return Ok(None);
    }
    if endpoint.provider == "fal" && dynamic_endpoints().contains(key) {
        return Ok(Some(FrontierPrice::Dynamic));
    }
    if let Some(message) = inherited_provider_error(endpoint.provider, key) {
        return Err(CostError::new(message));
    }
    match pricing::pricing_lookup(endpoint.provider, key) {
        None => Err(CostError::new(format!(
            "frontier price: {describe} key {} is not in PRICING or \"unpriced\"",
            quoted(key)
        ))),
        Some(PricingEntry::Tokens(_)) => Ok(None),
        Some(PricingEntry::PerUnit(row)) => {
            rate_range(row, &describe, key).map(|rate| Some(FrontierPrice::Rate(rate)))
        }
        // `Object.values(member.rates)`: the member has no rates.
        Some(PricingEntry::Inherited) => Err(CostError::new(NO_RATES)),
    }
}
