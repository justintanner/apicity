//! The Apicity spec, compiled in.
//!
//! One document per provider, parsed the first time that provider is asked
//! for. Examples live in a second document per provider, and the tables
//! requests are validated with, which their JSON Schemas are written from, in
//! a third, so listing every command never pays for them.

use std::collections::HashMap;
use std::sync::OnceLock;

use apicity_check::SchemaSource;
pub use apicity_check::{Issue, Schemas};
use apicity_core::{EndpointSpec, ProviderSpec};
use serde_json::Value;

/// One provider's embedded documents.
pub struct Embedded {
    pub name: &'static str,
    /// How many endpoints the provider has, known without parsing.
    pub endpoints: usize,
    spec: &'static str,
    examples: &'static str,
    schemas: &'static str,
}

include!(concat!(env!("OUT_DIR"), "/embedded.rs"));

/// The recorded examples of one provider, by `"METHOD dotPath"`.
type ExampleMap = HashMap<String, Value>;

/// Its request schemas as JSON Schema, each written when it is asked for.
type DocumentMap = HashMap<&'static str, OnceLock<Value>>;

fn spec_cells() -> &'static [OnceLock<ProviderSpec>] {
    static CELLS: OnceLock<Vec<OnceLock<ProviderSpec>>> = OnceLock::new();
    CELLS.get_or_init(|| EMBEDDED.iter().map(|_| OnceLock::new()).collect())
}

fn example_cells() -> &'static [OnceLock<ExampleMap>] {
    static CELLS: OnceLock<Vec<OnceLock<ExampleMap>>> = OnceLock::new();
    CELLS.get_or_init(|| EMBEDDED.iter().map(|_| OnceLock::new()).collect())
}

fn document_cells() -> &'static [OnceLock<DocumentMap>] {
    static CELLS: OnceLock<Vec<OnceLock<DocumentMap>>> = OnceLock::new();
    CELLS.get_or_init(|| EMBEDDED.iter().map(|_| OnceLock::new()).collect())
}

fn schema_sources() -> &'static [SchemaSource] {
    static SOURCES: OnceLock<Vec<SchemaSource>> = OnceLock::new();
    SOURCES.get_or_init(|| {
        let texts = EMBEDDED.iter().map(|embedded| embedded.schemas);
        texts.map(SchemaSource::new).collect()
    })
}

fn index_of(name: &str) -> Option<usize> {
    EMBEDDED
        .binary_search_by(|embedded| embedded.name.cmp(name))
        .ok()
}

/// Every provider name, sorted.
pub fn provider_names() -> impl Iterator<Item = &'static str> {
    EMBEDDED.iter().map(|embedded| embedded.name)
}

/// How many endpoints every provider has together, without parsing any.
pub fn endpoint_count() -> usize {
    EMBEDDED.iter().map(|embedded| embedded.endpoints).sum()
}

/// One provider's spec.
pub fn provider(name: &str) -> Option<&'static ProviderSpec> {
    let index = index_of(name)?;
    Some(spec_cells()[index].get_or_init(|| {
        let spec: ProviderSpec =
            serde_json::from_str(EMBEDDED[index].spec).expect("the embedded spec parses");
        ProviderSpec {
            schemas: Some(&schema_sources()[index]),
            ..spec
        }
    }))
}

/// Every provider's spec, in name order. Parses whatever is not parsed yet.
pub fn providers() -> impl Iterator<Item = &'static ProviderSpec> {
    provider_names().filter_map(provider)
}

/// One endpoint, by provider, HTTP method and dot path.
pub fn endpoint(
    provider_name: &str,
    method: &str,
    dot_path: &str,
) -> Option<(&'static ProviderSpec, &'static EndpointSpec)> {
    let spec = provider(provider_name)?;
    let endpoint = spec
        .endpoints
        .iter()
        .find(|endpoint| endpoint.method == method && endpoint.dot_path == dot_path)?;
    Some((spec, endpoint))
}

/// `"METHOD dotPath"`: what the examples and schemas go by.
fn key_of(endpoint: &EndpointSpec) -> String {
    format!("{} {}", endpoint.method, endpoint.dot_path)
}

/// The request schema of `endpoint`, as JSON Schema.
pub fn schema(endpoint: &EndpointSpec) -> Option<&'static Value> {
    let index = index_of(&endpoint.provider)?;
    let schemas = schemas(&endpoint.provider)?;
    let documents = document_cells()[index].get_or_init(|| {
        let keys = schemas.endpoints().map(String::as_str);
        keys.map(|key| (key, OnceLock::new())).collect()
    });
    let key = key_of(endpoint);
    let schema = schemas.endpoint(&key)?;
    let write = || {
        schemas
            .document(schema)
            .expect("an embedded schema has a document")
    };
    Some(documents.get(key.as_str())?.get_or_init(write))
}

/// The recorded example of `endpoint`.
pub fn example(endpoint: &EndpointSpec) -> Option<&'static Value> {
    let index = index_of(&endpoint.provider)?;
    let examples = example_cells()[index].get_or_init(|| {
        serde_json::from_str(EMBEDDED[index].examples).expect("the embedded examples parse")
    });
    examples.get(&key_of(endpoint))
}

/// The schemas a provider validates requests with.
pub fn schemas(provider: &str) -> Option<&'static Schemas> {
    let source = &schema_sources()[index_of(provider)?];
    Some(source.schemas().expect("the embedded schemas parse"))
}

/// What the endpoint's `.schema.safeParse(body)` finds wrong, nothing when it
/// accepts the body. `None` when the endpoint has no schema, and when the
/// schema's own code throws on the body instead of judging it.
pub fn issues(endpoint: &EndpointSpec, body: &Value) -> Option<Vec<Issue>> {
    let schemas = schemas(&endpoint.provider)?;
    let schema = schemas.endpoint(&key_of(endpoint))?;
    let verdict = schemas.judge(schema, Some(body)).ok()?;
    Some(verdict.err().unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_provider_parses_and_counts_match() {
        let mut total = 0;
        for embedded in EMBEDDED {
            let spec = provider(embedded.name).expect("provider");
            assert_eq!(spec.provider, embedded.name);
            assert_eq!(spec.endpoints.len(), embedded.endpoints);
            total += spec.endpoints.len();
        }
        assert_eq!(total, endpoint_count());
        assert!(total > 2000);
    }

    #[test]
    fn schemas_are_split_off_and_found() {
        let (_, endpoint) = endpoint("openai", "POST", "v1.chat.completions").expect("endpoint");
        assert!(endpoint.schema.is_none());
        assert!(schema(endpoint).is_some());
    }

    /// `describe` has a document for every endpoint with a request schema.
    #[test]
    fn what_has_a_validator_has_a_document() {
        let lacking: Vec<String> = providers()
            .flat_map(|spec| &spec.endpoints)
            .filter(|endpoint| {
                let key = format!("{} {}", endpoint.method, endpoint.dot_path);
                let schemas = schemas(&endpoint.provider).expect("schemas");
                schemas.endpoint(&key).is_some() && schema(endpoint).is_none()
            })
            .map(EndpointSpec::key)
            .collect();
        assert!(lacking.is_empty(), "no document: {lacking:?}");
    }
}
