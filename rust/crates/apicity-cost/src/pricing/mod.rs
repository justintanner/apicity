//! The bundled rate tables: `PRICING` in the TypeScript.
//!
//! One table per provider, keyed by the upstream model or endpoint id. A row
//! is either token-billed (rates per million tokens) or per-unit (a unit, a
//! variant key built from the request, and a rate per variant).
//!
//! The rates are data (`rust/spec/cost/pricing/<provider>.json`), parsed one
//! provider at a time on first use. A per-unit row's functions (`units`, each
//! selector's `pick`, `warn`, `extra`) are the TypeScript's own code, run by
//! [`crate::script`]; a row here hands the call on.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::data::{self, LazyFiles};
use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::js_value::JsValue;
use crate::script::{self, RowSlot};
use crate::types::{CostHints, CostUnit, RateSource};

/// The date of an estimate that has no row to cite, such as an unknown model.
pub const PRICING_AS_OF: &str = "2026-04-30";

/// The providers with a rate table, in the order `PRICING` lists them.
pub const PRICED_PROVIDERS: [&str; 20] = [
    "agnes",
    "alibaba",
    "anthropic",
    "bach",
    "elevenlabs",
    "fal",
    "fireworks",
    "google",
    "googleflow",
    "kie",
    "kimicoding",
    "zaicoding",
    "quo",
    "machgen",
    "nunchux",
    "openai",
    "wavespeed",
    "s3",
    "x",
    "xai",
];

/// USD per million tokens for one pricing tier of a token-billed model.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenRate {
    pub input: f64,
    pub output: f64,
    /// Input tokens served from the provider's prompt cache.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read: Option<f64>,
    /// Anthropic's five-minute cache-write rate.
    #[serde(
        default,
        rename = "cacheWrite5m",
        skip_serializing_if = "Option::is_none"
    )]
    pub cache_write_5m: Option<f64>,
    /// Anthropic's one-hour cache-write rate.
    #[serde(
        default,
        rename = "cacheWrite1h",
        skip_serializing_if = "Option::is_none"
    )]
    pub cache_write_1h: Option<f64>,
    /// The cache-write rate of a provider that publishes a single one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_write: Option<f64>,
}

/// USD per million tokens of one non-text token modality.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModalityRate {
    pub input: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cache_read: Option<f64>,
    /// Absent for an input-only modality.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output: Option<f64>,
}

/// The rate that reprices a whole request above an input-token boundary.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LongContext {
    pub above_input_tokens: f64,
    pub rate: TokenRate,
}

/// Per-modality rates of a model that prices audio, image or video tokens
/// apart from text.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModalityRates {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio: Option<ModalityRate>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<ModalityRate>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub video: Option<ModalityRate>,
}

/// A token-billed row.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenPricing {
    pub rate: TokenRate,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub long_context: Option<LongContext>,
    /// When set, `rate` is the text rate.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub modality_rates: Option<ModalityRates>,
    pub source: RateSource,
}

/// One named part of a per-unit row's variant key.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Selector {
    pub name: String,
    /// A required selector fails the estimate when its `pick` finds nothing.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub required: bool,
}

/// A per-unit row's data. Its functions are reached through [`PerUnitRow`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PerUnitPricing {
    pub unit: CostUnit,
    pub select: Vec<Selector>,
    /// USD per unit for each variant key; a flat rate has the key `""`.
    pub rates: IndexMap<String, f64>,
    /// Whether the row has a `warn` function.
    #[serde(default, rename = "warn", skip_serializing_if = "std::ops::Not::not")]
    pub has_warn: bool,
    /// Whether the row has an `extra` function.
    #[serde(default, rename = "extra", skip_serializing_if = "std::ops::Not::not")]
    pub has_extra: bool,
    pub source: RateSource,
}

/// One row of a rate table.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum ModelPricing {
    #[serde(rename = "tokens")]
    Tokens(TokenPricing),
    #[serde(rename = "perUnit")]
    PerUnit(PerUnitPricing),
}

impl ModelPricing {
    /// `"tokens"` or `"perUnit"`, the row's `kind` in the TypeScript.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Tokens(_) => "tokens",
            Self::PerUnit(_) => "perUnit",
        }
    }

    /// Where and when the rate was read.
    pub fn source(&self) -> &RateSource {
        match self {
            Self::Tokens(row) => &row.source,
            Self::PerUnit(row) => &row.source,
        }
    }
}

type PricingTable = IndexMap<String, ModelPricing>;

static TABLES: LazyFiles<PricingTable> = LazyFiles::new("pricing/");

type ConstantFile = IndexMap<String, Value>;

static CONSTANTS: LazyFiles<ConstantFile> = LazyFiles::new("constants/");

/// The static name of a priced provider, or `None` for any other.
fn priced_provider(provider: &str) -> Option<&'static str> {
    PRICED_PROVIDERS
        .iter()
        .copied()
        .find(|candidate| *candidate == provider)
}

/// Whether `PRICING` has a table for this provider.
pub fn is_priced_provider(provider: &str) -> bool {
    priced_provider(provider).is_some()
}

/// One provider's whole table, in the order the TypeScript lists its rows.
pub fn pricing_table(provider: &str) -> Option<&'static IndexMap<String, ModelPricing>> {
    priced_provider(provider).and_then(|name| TABLES.get(name))
}

/// A per-unit row together with the name it is called by.
#[derive(Debug, Clone, Copy)]
pub struct PerUnitRow {
    pub provider: &'static str,
    pub key: &'static str,
    pub pricing: &'static PerUnitPricing,
    scoped: Option<(&'static str, &'static str)>,
}

impl std::ops::Deref for PerUnitRow {
    type Target = PerUnitPricing;

    fn deref(&self) -> &PerUnitPricing {
        self.pricing
    }
}

fn hints_object(hints: Option<&CostHints>) -> Option<&JsonObject> {
    hints.map(|hints| &hints.0)
}

impl PerUnitRow {
    /// A scoped per-unit row exported under `constant[key][scope]`.
    pub(crate) fn scoped(
        provider: &'static str,
        constant: &'static str,
        key: &'static str,
        scope: &'static str,
        pricing: &'static PerUnitPricing,
    ) -> Self {
        Self {
            provider,
            key,
            pricing,
            scoped: Some((constant, scope)),
        }
    }

    fn call(
        &self,
        slot: RowSlot,
        payload: &JsonObject,
        hints: Option<&CostHints>,
    ) -> Result<JsValue, CostError> {
        match self.scoped {
            Some((constant, scope)) => script::call_scoped_row(
                self.provider,
                constant,
                self.key,
                scope,
                slot,
                payload,
                hints_object(hints),
            ),
            None => script::call_row(self.provider, self.key, slot, payload, hints_object(hints)),
        }
    }

    /// `row.units(payload, hints)`: how many units the request bills, or
    /// `undefined` when the request does not say.
    pub fn units(
        &self,
        payload: &JsonObject,
        hints: Option<&CostHints>,
    ) -> Result<JsValue, CostError> {
        self.call(RowSlot::Units, payload, hints)
    }

    /// `row.select[index].pick(payload, hints)`: one part of the variant key.
    pub fn pick(
        &self,
        index: usize,
        payload: &JsonObject,
        hints: Option<&CostHints>,
    ) -> Result<JsValue, CostError> {
        self.call(RowSlot::Pick(index), payload, hints)
    }

    /// `row.warn?.(payload, hints)`: `undefined` when the row has no `warn`.
    pub fn warn(
        &self,
        payload: &JsonObject,
        hints: Option<&CostHints>,
    ) -> Result<JsValue, CostError> {
        if !self.has_warn {
            return Ok(JsValue::Undefined);
        }
        self.call(RowSlot::Warn, payload, hints)
    }

    /// `row.extra?.(payload, hints)`: `undefined` when the row has no `extra`.
    pub fn extra(
        &self,
        payload: &JsonObject,
        hints: Option<&CostHints>,
    ) -> Result<JsValue, CostError> {
        if !self.has_extra {
            return Ok(JsValue::Undefined);
        }
        self.call(RowSlot::Extra, payload, hints)
    }
}

/// What `PRICING[provider][key]` finds.
#[derive(Debug, Clone, Copy)]
pub enum PricingEntry {
    Tokens(&'static TokenPricing),
    PerUnit(PerUnitRow),
    /// The key names a member every JavaScript object inherits
    /// (`constructor`, `toString`, ...). The TypeScript looks a model up with
    /// a plain `PRICING[provider][key]`, which finds those members: a value
    /// that is truthy and is neither a token row nor a per-unit row. Code
    /// ported from such a lookup takes the same branch for this variant.
    Inherited,
}

impl PricingEntry {
    /// The row's `kind`, or `None` for an inherited member, which has none.
    pub fn kind(&self) -> Option<&'static str> {
        match self {
            Self::Tokens(_) => Some("tokens"),
            Self::PerUnit(_) => Some("perUnit"),
            Self::Inherited => None,
        }
    }

    /// The token row, when the entry is one.
    pub fn tokens(&self) -> Option<&'static TokenPricing> {
        match self {
            Self::Tokens(row) => Some(row),
            _ => None,
        }
    }

    /// The per-unit row, when the entry is one.
    pub fn per_unit(&self) -> Option<PerUnitRow> {
        match self {
            Self::PerUnit(row) => Some(*row),
            _ => None,
        }
    }

    /// Where and when the rate was read; `None` for an inherited member.
    pub fn source(&self) -> Option<&'static RateSource> {
        match self {
            Self::Tokens(row) => Some(&row.source),
            Self::PerUnit(row) => Some(&row.pricing.source),
            Self::Inherited => None,
        }
    }
}

/// Whether a plain object lookup finds `key` on `Object.prototype`.
pub fn is_object_prototype_key(key: &str) -> bool {
    js::object_prototype_member(key).is_some()
}

fn entry_of(
    provider: &'static str,
    key: &'static str,
    pricing: &'static ModelPricing,
) -> PricingEntry {
    match pricing {
        ModelPricing::Tokens(row) => PricingEntry::Tokens(row),
        ModelPricing::PerUnit(row) => PricingEntry::PerUnit(PerUnitRow {
            provider,
            key,
            pricing: row,
            scoped: None,
        }),
    }
}

/// The row a provider's table has under `key`: `Object.hasOwn` and then the
/// read. `None` for an unknown provider or key.
pub fn pricing_entry(provider: &str, key: &str) -> Option<PricingEntry> {
    let provider = priced_provider(provider)?;
    let (_, key, pricing) = TABLES.get(provider)?.get_full(key)?;
    Some(entry_of(provider, key.as_str(), pricing))
}

/// `PRICING[provider][key]` as JavaScript evaluates it for a priced
/// provider: the table's own row, else an inherited member
/// ([`PricingEntry::Inherited`]), else `None` (`undefined`).
pub fn pricing_lookup(provider: &str, key: &str) -> Option<PricingEntry> {
    if !is_priced_provider(provider) {
        return None;
    }
    pricing_entry(provider, key)
        .or_else(|| is_object_prototype_key(key).then_some(PricingEntry::Inherited))
}

/// A constant a pricing module exports, by the module's file name and the
/// constant's TypeScript name: `pricing_constant("fal",
/// "FAL_DYNAMIC_PRICING_ENDPOINTS")`.
pub fn pricing_constant(module: &str, name: &str) -> Option<&'static Value> {
    CONSTANTS.get(module)?.get(name)
}

/// The same, for a constant the crate cannot work without.
pub fn required_constant(module: &str, name: &str) -> &'static Value {
    pricing_constant(module, name)
        .unwrap_or_else(|| panic!("rust/spec/cost/constants/{module}.json has no {name}"))
}

/// The counts `export-cost.mjs` wrote beside the tables, for self-checks.
pub fn manifest() -> Value {
    data::parse("manifest.json")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_table_parses_and_has_the_rows_the_manifest_counts() {
        let manifest = manifest();
        let counts = manifest["pricingKeys"].as_object().expect("pricingKeys");
        assert_eq!(counts.len(), PRICED_PROVIDERS.len());
        for provider in PRICED_PROVIDERS {
            let table = pricing_table(provider).expect("a table");
            assert_eq!(
                Some(table.len() as u64),
                counts[provider].as_u64(),
                "{provider}"
            );
        }
        assert_eq!(manifest["pricingAsOf"].as_str(), Some(PRICING_AS_OF));
    }

    #[test]
    fn a_lookup_tells_own_rows_from_inherited_members() {
        assert!(pricing_entry("agnes", "agnes-video-3.0-preview")
            .and_then(|entry| entry.per_unit())
            .is_some());
        assert!(pricing_entry("openai", "constructor").is_none());
        assert!(matches!(
            pricing_lookup("openai", "constructor"),
            Some(PricingEntry::Inherited)
        ));
        assert!(pricing_lookup("openai", "no-such-model").is_none());
        assert!(pricing_lookup("no-such-provider", "constructor").is_none());
    }
}
