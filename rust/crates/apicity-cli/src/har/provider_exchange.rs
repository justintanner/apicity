//! One HAR entry as the exchange `apicity-cost` reads a charge from.

use apicity_cost::ProviderExchange;
use apicity_har::outcome::status_of;
use apicity_har::provider_exchange;
use indexmap::IndexMap;
use serde_json::{Map, Value};

pub use apicity_har::provider_exchange::NotAnExchange;

fn object(value: Value) -> Option<Map<String, Value>> {
    match value {
        Value::Object(map) => Some(map),
        _ => None,
    }
}

fn header_texts(headers: Value) -> IndexMap<String, String> {
    let headers = object(headers).unwrap_or_default().into_iter();
    headers
        .map(|(name, value)| (name, value.as_str().unwrap_or_default().to_string()))
        .collect()
}

/// The entry as an exchange with an endpoint of this provider.
pub fn provider_exchange(
    entry: &Value,
    provider: &str,
    dot_path: &str,
) -> Result<ProviderExchange, NotAnExchange> {
    let mut read = provider_exchange::provider_exchange(entry, Some(provider), Some(dot_path))?;
    let mut take = |name: &str| read.get_mut(name).map(Value::take).unwrap_or_default();
    let text = |value: Value| value.as_str().unwrap_or_default().to_string();
    Ok(ProviderExchange {
        provider: provider.to_string(),
        dot_path: Some(dot_path.to_string()),
        method: text(take("method")),
        url: text(take("url")),
        status: status_of(entry),
        request_body: object(take("requestBody")),
        response_headers: header_texts(take("responseHeaders")),
        response_body: Some(take("responseBody")),
        body_truncated: take("bodyTruncated").as_bool(),
        response_cut: take("responseCut").as_bool(),
        stream_incomplete: take("streamIncomplete").as_bool(),
    })
}
