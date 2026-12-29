//! Every provider spec, indexed for lookup.

use std::collections::HashMap;

use crate::error::{Error, ErrorKind, Result};
use crate::spec::{EndpointSpec, ProviderSpec};

/// The loaded spec: providers in name order and an index by endpoint key.
#[derive(Debug, Default)]
pub struct Catalog {
    providers: Vec<ProviderSpec>,
    by_provider: HashMap<String, usize>,
    by_key: HashMap<String, (usize, usize)>,
}

impl Catalog {
    /// Build a catalog from provider specs.
    pub fn new(mut providers: Vec<ProviderSpec>) -> Self {
        providers.sort_by(|a, b| a.provider.cmp(&b.provider));
        let mut by_provider = HashMap::new();
        let mut by_key = HashMap::new();
        for (provider_index, provider) in providers.iter().enumerate() {
            by_provider.insert(provider.provider.clone(), provider_index);
            for (endpoint_index, endpoint) in provider.callables().enumerate() {
                by_key.insert(endpoint.key(), (provider_index, endpoint_index));
            }
        }
        Self {
            providers,
            by_provider,
            by_key,
        }
    }

    /// Parse one JSON document per provider.
    pub fn from_json<'a>(documents: impl IntoIterator<Item = &'a str>) -> Result<Self> {
        let mut providers = Vec::new();
        for document in documents {
            let provider: ProviderSpec = serde_json::from_str(document)
                .map_err(|error| Error::new(ErrorKind::Spec, format!("spec: {error}")))?;
            providers.push(provider);
        }
        Ok(Self::new(providers))
    }

    pub fn providers(&self) -> &[ProviderSpec] {
        &self.providers
    }

    pub fn provider(&self, name: &str) -> Option<&ProviderSpec> {
        self.by_provider
            .get(name)
            .map(|&index| &self.providers[index])
    }

    /// Look an endpoint, or a function the catalog does not list, up by
    /// provider, HTTP method and dot path.
    pub fn endpoint(&self, provider: &str, method: &str, dot_path: &str) -> Option<&EndpointSpec> {
        let key = format!("{provider} {method} {dot_path}");
        self.by_key
            .get(&key)
            .and_then(|&(provider_index, index)| self.providers[provider_index].callable(index))
    }

    /// Every endpoint, provider by provider.
    pub fn endpoints(&self) -> impl Iterator<Item = &EndpointSpec> {
        self.providers
            .iter()
            .flat_map(|provider| provider.endpoints.iter())
    }
}
