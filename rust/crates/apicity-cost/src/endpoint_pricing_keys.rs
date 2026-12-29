//! Which pricing key an endpoint's estimate uses when the payload names no
//! model (`endpoint-pricing-keys.ts`, generated upstream).

use std::sync::OnceLock;

use indexmap::IndexMap;

use crate::data;

/// Every binding, keyed `"<provider> <METHOD> <dotPath>"`, in source order
/// (`ENDPOINT_PRICING_KEYS`).
pub fn endpoint_pricing_keys() -> &'static IndexMap<String, String> {
    static KEYS: OnceLock<IndexMap<String, String>> = OnceLock::new();
    KEYS.get_or_init(|| data::parse("endpoint-pricing-keys.json"))
}

/// The pricing key bound to one endpoint, if any.
pub fn endpoint_pricing_key(provider: &str, method: &str, dot_path: &str) -> Option<&'static str> {
    endpoint_pricing_keys()
        .get(&format!("{provider} {method} {dot_path}"))
        .map(String::as_str)
}
