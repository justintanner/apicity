//! The endpoint catalog: every endpoint the spec holds, in the order the
//! TypeScript CLI lists them, and the two-step selection of one to call.

use apicity_core::{EndpointSpec, ProviderSpec};
use serde_json::{Map, Value};

use crate::errors::{CliError, CliErrorCode, CliResult};

/// Every endpoint of every provider, in catalog order. Parses every spec.
pub fn all_endpoints() -> Vec<&'static EndpointSpec> {
    let mut cursors: Vec<(&str, usize)> = Vec::new();
    let mut out = Vec::with_capacity(apicity_spec::endpoint_count());
    for (provider, count) in apicity_spec::CATALOG_RUNS {
        let Some(spec) = apicity_spec::provider(provider) else {
            continue;
        };
        let position = cursors.iter().position(|(name, _)| name == provider);
        let start = position.map(|index| cursors[index].1).unwrap_or(0);
        let end = (start + count).min(spec.endpoints.len());
        out.extend(spec.endpoints[start..end].iter());
        match position {
            Some(index) => cursors[index].1 = end,
            None => cursors.push((provider, end)),
        }
    }
    out
}

/// One provider's endpoints, in catalog order; empty for an unknown name.
pub fn provider_endpoints(provider: &str) -> &'static [EndpointSpec] {
    apicity_spec::provider(provider)
        .map(|spec| spec.endpoints.as_slice())
        .unwrap_or(&[])
}

/// Every entry at one `provider` + `dotPath`. Up to six methods can share a
/// dotPath, which is why selection is two steps.
pub fn find_entries(provider: &str, dot_path: &str) -> Vec<&'static EndpointSpec> {
    provider_endpoints(provider)
        .iter()
        .filter(|endpoint| endpoint.dot_path == dot_path)
        .collect()
}

/// The provider spec an endpoint belongs to.
pub fn provider_of(endpoint: &EndpointSpec) -> Option<&'static ProviderSpec> {
    apicity_spec::provider(&endpoint.provider)
}

fn methods_of(entries: &[&EndpointSpec]) -> Vec<String> {
    entries.iter().map(|entry| entry.method.clone()).collect()
}

fn methods_meta(entries: &[&EndpointSpec]) -> Map<String, Value> {
    let mut meta = Map::new();
    meta.insert(
        "methods".to_string(),
        Value::Array(methods_of(entries).into_iter().map(Value::String).collect()),
    );
    meta
}

/// `text.toUpperCase()` for a method name.
fn upper(text: &str) -> String {
    text.to_uppercase()
}

/// Paths whose only method erases something for good, although their name
/// does not say so.
const UNSAID_DELETES: &[&str] = &["fal v1.models.requests.payloads"];

/// Refuse to call one of those paths without `--method DELETE`.
pub fn assert_delete_is_named(entry: &EndpointSpec, method: Option<&str>) -> CliResult<()> {
    if method.is_some() {
        return Ok(());
    }
    let name = format!("{} {}", entry.provider, entry.dot_path);
    if !UNSAID_DELETES.contains(&name.as_str()) {
        return Ok(());
    }
    Err(
        CliError::new(CliErrorCode::Ambiguous, format!("{name} erases data for good"))
            .with_hint("to do that, pass --method DELETE")
            .with_meta(methods_meta(&[entry])),
    )
}

/// Narrow a dotPath's entries to the one to call.
///
/// No `(provider, dotPath, method)` triple repeats, so `--method` always
/// resolves an ambiguity; without it, a `WS` entry is chosen only when the
/// dotPath has no other entry, while two HTTP methods remain `ambiguous`
/// rather than a silent pick.
pub fn select_entry(
    entries: &[&'static EndpointSpec],
    method: Option<&str>,
) -> CliResult<&'static EndpointSpec> {
    let Some(first) = entries.first() else {
        return Err(CliError::not_found("no such endpoint")
            .with_hint("run: apicity commands --provider <provider>"));
    };
    if let Some(method) = method {
        let wanted = upper(method);
        return entries
            .iter()
            .copied()
            .find(|entry| entry.method == wanted)
            .ok_or_else(|| {
                CliError::not_found(format!(
                    "no {wanted} endpoint at {} {}",
                    first.provider, first.dot_path
                ))
                .with_hint(format!("available: {}", methods_of(entries).join(", ")))
                .with_meta(methods_meta(entries))
            });
    }
    let non_ws: Vec<&'static EndpointSpec> = entries
        .iter()
        .copied()
        .filter(|entry| entry.method != "WS")
        .collect();
    let candidates = if non_ws.is_empty() { entries } else { &non_ws };
    if candidates.len() > 1 {
        return Err(CliError::new(
            CliErrorCode::Ambiguous,
            format!(
                "{} {} has {} methods",
                first.provider,
                first.dot_path,
                entries.len()
            ),
        )
        .with_hint(format!("pass --method: {}", methods_of(entries).join(", ")))
        .with_meta(methods_meta(entries)));
    }
    Ok(candidates[0])
}

/// The catalog entry of `endpoint` as `commands` and `describe` print it:
/// the fields in their fixed order, with `configured` last.
pub fn entry_json(endpoint: &EndpointSpec, configured: bool) -> Map<String, Value> {
    let strings =
        |items: &[String]| Value::Array(items.iter().cloned().map(Value::String).collect());
    let mut entry = Map::new();
    entry.insert(
        "provider".to_string(),
        Value::String(endpoint.provider.clone()),
    );
    entry.insert(
        "dotPath".to_string(),
        Value::String(endpoint.dot_path.clone()),
    );
    entry.insert("method".to_string(), Value::String(endpoint.method.clone()));
    entry.insert(
        "fullUrl".to_string(),
        Value::String(endpoint.full_url.clone()),
    );
    entry.insert(
        "docsUrl".to_string(),
        Value::String(endpoint.docs_url.clone()),
    );
    entry.insert("pathParams".to_string(), strings(&endpoint.path_params));
    entry.insert(
        "requestParams".to_string(),
        strings(&endpoint.request_params),
    );
    if let Some(data_params) = &endpoint.data_params {
        entry.insert("dataParams".to_string(), strings(data_params));
    }
    entry.insert("paid".to_string(), Value::Bool(endpoint.paid));
    entry.insert("gated".to_string(), Value::Bool(endpoint.gated));
    entry.insert("gate".to_string(), Value::String(endpoint.gate.clone()));
    if let Some(reason) = &endpoint.gate_reason {
        entry.insert("gateReason".to_string(), Value::String(reason.clone()));
    }
    entry.insert(
        "billing".to_string(),
        Value::String(endpoint.billing.clone()),
    );
    entry.insert("configured".to_string(), Value::Bool(configured));
    entry
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_runs_cover_every_endpoint_of_every_provider() {
        let mut totals: Vec<(&str, usize)> = Vec::new();
        for (provider, count) in apicity_spec::CATALOG_RUNS {
            match totals.iter_mut().find(|(name, _)| name == provider) {
                Some((_, total)) => *total += count,
                None => totals.push((provider, *count)),
            }
        }
        for embedded in apicity_spec::EMBEDDED {
            let total = totals
                .iter()
                .find(|(name, _)| *name == embedded.name)
                .map(|(_, total)| *total);
            assert_eq!(total, Some(embedded.endpoints), "{}", embedded.name);
        }
        assert_eq!(totals.len(), apicity_spec::EMBEDDED.len());
        assert_eq!(all_endpoints().len(), apicity_spec::endpoint_count());
    }

    #[test]
    fn a_method_resolves_an_ambiguous_dot_path() {
        let entries = find_entries("openai", "v1.chat.completions");
        assert!(entries.len() > 1);
        let error = select_entry(&entries, None).unwrap_err();
        assert_eq!(error.code, CliErrorCode::Ambiguous);
        let post = select_entry(&entries, Some("post")).unwrap();
        assert_eq!(post.method, "POST");
        let missing = select_entry(&entries, Some("HEAD")).unwrap_err();
        assert_eq!(
            missing.message,
            "no HEAD endpoint at openai v1.chat.completions"
        );
    }

    #[test]
    fn nothing_at_a_dot_path_is_not_found() {
        let error = select_entry(&find_entries("openai", "v1.nope"), None).unwrap_err();
        assert_eq!(error.message, "no such endpoint");
    }

    #[test]
    fn an_unsaid_delete_requires_an_explicit_method() {
        let entries = find_entries("fal", "v1.models.requests.payloads");
        assert_eq!(entries.len(), 1);
        let entry = select_entry(&entries, None).unwrap();
        assert_eq!(entry.method, "DELETE");
        let error = assert_delete_is_named(entry, None).unwrap_err();
        assert_eq!(error.code, CliErrorCode::Ambiguous);
        assert_eq!(
            error.message,
            "fal v1.models.requests.payloads erases data for good"
        );
        assert_eq!(error.hint.as_deref(), Some("to do that, pass --method DELETE"));
        assert!(assert_delete_is_named(entry, Some("DELETE")).is_ok());
    }
}
