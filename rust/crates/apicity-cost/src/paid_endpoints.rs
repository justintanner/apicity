//! The endpoints a provider package gates itself (`paid-endpoints.ts`).
//!
//! A listed endpoint goes through the pay gate for every caller. An unlisted
//! endpoint is not gated by the provider package; the CLI gates it when its
//! billing record bills. Matching is exact: provider, method and dot path,
//! with no prefix, wildcard or fallback.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::data;

/// The endpoint a registry entry names.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PaidEndpointKey {
    pub provider: String,
    pub method: String,
    pub dot_path: String,
}

/// Why an endpoint is gated, and what is known about its cost.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PaidEndpointInfo {
    /// Why the SDK gates this endpoint.
    pub reason: String,
    /// The estimator that prices it, when one is named.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub estimator_id: Option<String>,
    /// Known cost notes, e.g. per-unit billing details.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost_notes: Option<String>,
}

/// One gated endpoint.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PaidEndpointEntry {
    pub key: PaidEndpointKey,
    pub info: PaidEndpointInfo,
}

/// The gated endpoints, in the order the source lists them (`PAID_ENDPOINTS`).
pub fn paid_endpoints() -> &'static [PaidEndpointEntry] {
    static ENTRIES: OnceLock<Vec<PaidEndpointEntry>> = OnceLock::new();
    ENTRIES.get_or_init(|| data::parse("paid-endpoints.json"))
}

/// The entry for an endpoint, when provider, method and dot path all match
/// one exactly.
pub fn lookup_paid_endpoint(
    provider: &str,
    method: &str,
    dot_path: &str,
) -> Option<&'static PaidEndpointInfo> {
    paid_endpoints()
        .iter()
        .find(|entry| {
            entry.key.provider == provider
                && entry.key.method == method
                && entry.key.dot_path == dot_path
        })
        .map(|entry| &entry.info)
}

/// Whether the provider package gates this exact endpoint itself.
pub fn is_paid_endpoint(provider: &str, method: &str, dot_path: &str) -> bool {
    lookup_paid_endpoint(provider, method, dot_path).is_some()
}
