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

/// Refuse to call an endpoint without `--method DELETE` that deletes something
/// although its name does not say so.
pub fn assert_delete_is_named(entry: &EndpointSpec, method: Option<&str>) -> CliResult<()> {
    if method.is_some() || !entry.unsaid_delete {
        return Ok(());
    }
    let message = format!("{} {} only deletes", entry.provider, entry.dot_path);
    Err(CliError::new(CliErrorCode::Ambiguous, message)
        .with_hint("to do that, pass --method DELETE")
        .with_meta(methods_meta(&[entry])))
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
    fn a_delete_its_name_does_not_say_has_to_be_asked_for() {
        let entry = find_entries("fal", "v1.models.requests.payloads")[0];
        let error = assert_delete_is_named(entry, None).unwrap_err();
        assert_eq!(error.code, CliErrorCode::Ambiguous);
        assert_eq!(
            error.message,
            "fal v1.models.requests.payloads only deletes"
        );
        assert!(assert_delete_is_named(entry, Some("DELETE")).is_ok());
        let other = find_entries("xai", "v1.tokenizeText")[0];
        assert!(assert_delete_is_named(other, None).is_ok());
    }

    #[test]
    fn nothing_at_a_dot_path_is_not_found() {
        let error = select_entry(&find_entries("openai", "v1.nope"), None).unwrap_err();
        assert_eq!(error.message, "no such endpoint");
    }

    /// Replace every `{...}` placeholder in a URL (stripping `{query}`, query
    /// strings, and trailing slashes) with `{}` so declarative `http.url`
    /// templates can be compared structurally against catalog `fullUrl`s.
    fn url_shape(url: &str) -> String {
        let trimmed = url.replace("{query}", "");
        let without_query = trimmed.split('?').next().unwrap_or("");
        let without_slash = without_query.trim_end_matches('/');
        let mut out = String::with_capacity(without_slash.len());
        let mut rest = without_slash;
        while let Some(open) = rest.find('{') {
            let Some(close) = rest[open..].find('}') else {
                break;
            };
            out.push_str(&rest[..open]);
            out.push_str("{}");
            rest = &rest[open + close + 1..];
        }
        out.push_str(rest);
        out
    }

    fn url_path_only(shape: &str) -> &str {
        match shape.find("://") {
            Some(scheme_end) => {
                let rest = &shape[scheme_end + 3..];
                match rest.find('/') {
                    Some(slash) => &rest[slash..],
                    None => "",
                }
            }
            None => shape,
        }
    }

    #[test]
    fn every_catalog_row_reaches_its_own_address_and_method() {
        use std::collections::{BTreeMap, BTreeSet};

        use apicity_core::{Call, Context, HttpResponse, Input, Step};
        use indexmap::IndexMap;
        use serde_json::json;

        let endpoints = all_endpoints();
        let mut seen_keys: BTreeSet<(&str, &str, &str)> = BTreeSet::new();
        let mut seen_http_targets: BTreeMap<(&str, &str, &str), Vec<&str>> = BTreeMap::new();

        for ep in &endpoints {
            // 1. Every catalog row resolves uniquely through the CLI's own catalog lookup.
            assert!(
                seen_keys.insert((&ep.provider, &ep.method, &ep.dot_path)),
                "duplicate catalog triple: {} {} {}",
                ep.provider,
                ep.method,
                ep.dot_path
            );
            let found = find_entries(&ep.provider, &ep.dot_path);
            let selected = select_entry(&found, Some(&ep.method)).unwrap_or_else(|e| {
                panic!(
                    "catalog row failed to resolve: {} {} {}: {}",
                    ep.provider, ep.method, ep.dot_path, e.message
                )
            });
            assert!(
                std::ptr::eq(selected, *ep),
                "catalog row resolved to a different entry: {} {} {}",
                ep.provider,
                ep.method,
                ep.dot_path
            );

            if ep.method == "WS" {
                continue;
            }

            // 2. Every HTTP catalog row is carried by either a declarative binding or a driver.
            assert!(
                crate::invoke::is_carried(ep),
                "HTTP catalog row is not carried: {} {} {}",
                ep.provider,
                ep.method,
                ep.dot_path
            );

            if let Some(http) = &ep.http {
                // Method matches catalog row (except the two documented Fireworks wire verbs).
                let allowed_method_diff = matches!(
                    (
                        ep.provider.as_str(),
                        ep.method.as_str(),
                        http.method.as_str(),
                        ep.dot_path.as_str(),
                    ),
                    (
                        "fireworks",
                        "DELETE",
                        "POST",
                        "inference.v1.accounts.apiKeys"
                    ) | (
                        "fireworks",
                        "POST",
                        "PATCH",
                        "inference.v1.accounts.users.update"
                    )
                );
                assert!(
                    http.method == ep.method || allowed_method_diff,
                    "method mismatch on {} {} {}: http.method={}",
                    ep.provider,
                    ep.method,
                    ep.dot_path,
                    http.method
                );

                // Request URL template matches fullUrl (except Google regional `{host}` and
                // Fireworks audio subdomains whose paths match verbatim).
                let full_shape = url_shape(&ep.full_url);
                let http_shape = url_shape(&http.url);
                let allowed_host_shape = (ep.provider == "google"
                    && full_shape.starts_with("https://{}-aiplatform.googleapis.com/")
                    && http_shape.starts_with("https://{}/")
                    && url_path_only(&full_shape) == url_path_only(&http_shape))
                    || (ep.provider == "fireworks"
                        && ep.dot_path.starts_with("inference.v1.audio.")
                        && http_shape.starts_with("https://audio-")
                        && url_path_only(&full_shape).strip_prefix("/inference")
                            == Some(url_path_only(&http_shape)));
                assert!(
                    full_shape == http_shape || allowed_host_shape,
                    "URL mismatch on {} {} {}: fullUrl={} http.url={}",
                    ep.provider,
                    ep.method,
                    ep.dot_path,
                    ep.full_url,
                    http.url
                );

                seen_http_targets
                    .entry((&ep.provider, &http.method, &http.url))
                    .or_default()
                    .push(&ep.dot_path);
            }
        }

        // 3. No two declarative HTTP rows share (provider, method, url) except the
        // documented Binance `public.*` ping aliases and Fireworks `users.update` POST/PATCH.
        let mut unexpected_collisions = Vec::new();
        for ((provider, method, url), mut dots) in seen_http_targets {
            if dots.len() <= 1 {
                continue;
            }
            dots.sort();
            let allowed = (provider == "binance"
                && method == "GET"
                && dots.len() == 2
                && dots.iter().any(|d| d.starts_with("public.")))
                || (provider == "fireworks"
                    && method == "PATCH"
                    && dots == ["inference.v1.accounts.users.update"; 2]);
            if !allowed {
                unexpected_collisions.push(format!("{provider} {method} {url} -> {dots:?}"));
            }
        }
        assert!(
            unexpected_collisions.is_empty(),
            "duplicate (provider, method, http.url) targets: {unexpected_collisions:#?}"
        );

        // 4. Exercise `Call::start` directly through catalog resolution on all 12 rows
        // that have no request of their own in any CLI oracle recording, verifying each
        // builds the exact request address of its catalog row.
        let blob = json!({"$blob": {"base64": "eA==", "filename": "a.txt", "type": "text/plain"}});
        let run_start = |provider: &str,
                         method: &str,
                         dot_path: &str,
                         positional: &[(&str, &str)],
                         body: Option<Value>,
                         ctx: Context| {
            let entries = find_entries(provider, dot_path);
            let entry = select_entry(&entries, Some(method)).expect("catalog entry");
            let spec = provider_of(entry).expect("provider spec");
            let pos: IndexMap<String, String> = positional
                .iter()
                .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
                .collect();
            Call::start(spec, entry, Input::new(pos, body), ctx).unwrap_or_else(|e| {
                panic!("Call::start failed for {provider} {method} {dot_path}: {e}")
            })
        };

        // 4a. fal v1.serverless.files.uploadLocal
        let (_, req) = run_start(
            "fal",
            "POST",
            "v1.serverless.files.uploadLocal",
            &[],
            Some(json!({"target_path": "dir/a.txt", "file": blob})),
            Context::with_credential("test-key"),
        );
        assert_eq!(req.method, "POST");
        assert_eq!(
            req.url,
            "https://api.fal.ai/v1/serverless/files/file/local/dir/a.txt"
        );

        // 4b. google regional models.generateContent
        let (_, req) = run_start(
            "google",
            "POST",
            "v1.projects.locations.publishers.google.models.generateContent",
            &[
                ("project", "my-proj"),
                ("location", "us-central1"),
                ("model", "gemini-2.5-flash"),
            ],
            Some(json!({"contents": [{"role": "user", "parts": [{"text": "hi"}]}]})),
            Context::with_credential("test-key"),
        );
        assert_eq!(req.method, "POST");
        assert_eq!(
            req.url,
            "https://us-central1-aiplatform.googleapis.com/v1/projects/my-proj/locations/us-central1/publishers/google/models/gemini-2.5-flash:generateContent"
        );

        // 4c. All 7 free-media-upload upload rows (each must hit its own distinct URL).
        let fmu_rows = [
            ("catbox.upload", "https://catbox.moe/user/api.php"),
            ("gofile.upload", "https://upload.gofile.io/uploadfile"),
            (
                "litterbox.upload",
                "https://litterbox.catbox.moe/resources/internals/api.php",
            ),
            ("tempsh.upload", "https://temp.sh/upload"),
            ("tflink.upload", "https://tmpfile.link/api/upload"),
            (
                "tmpfiles.api.v1.upload",
                "https://tmpfiles.org/api/v1/upload",
            ),
            ("uguu.upload", "https://uguu.se/upload"),
        ];
        let mut fmu_urls = BTreeSet::new();
        for (dot_path, expected_url) in fmu_rows {
            let entries = find_entries("free-media-upload", dot_path);
            let entry = select_entry(&entries, Some("POST")).expect("fmu entry");
            assert_eq!(entry.full_url, expected_url, "{dot_path}");
            let (_, req) = run_start(
                "free-media-upload",
                "POST",
                dot_path,
                &[],
                Some(json!({"file": blob})),
                Context::default(),
            );
            assert_eq!(req.method, "POST", "{dot_path}");
            assert_eq!(req.url, entry.full_url, "{dot_path}");
            assert!(
                fmu_urls.insert(req.url.clone()),
                "duplicate free-media-upload target URL: {}",
                req.url
            );
        }

        // 4d. xai POST v1.customVoices
        let (_, req) = run_start(
            "xai",
            "POST",
            "v1.customVoices",
            &[],
            Some(json!({"file": blob, "name": "demo"})),
            Context::with_credential("test-key"),
        );
        assert_eq!(req.method, "POST");
        assert_eq!(req.url, "https://api.x.ai/v1/custom-voices");

        // 4e. dropbox POST oauth2.token
        let mut dropbox_ctx = Context::default();
        dropbox_ctx
            .options
            .insert("clientId".to_string(), json!("cid"));
        dropbox_ctx
            .options
            .insert("clientSecret".to_string(), json!("csec"));
        let (_, req) = run_start(
            "dropbox",
            "POST",
            "oauth2.token",
            &[],
            Some(json!({"grant_type": "refresh_token", "refresh_token": "tok"})),
            dropbox_ctx,
        );
        assert_eq!(req.method, "POST");
        assert_eq!(req.url, "https://api.dropboxapi.com/oauth2/token");

        // 4f. polymarket POST clob.placeOrder (two lookups, then POST /order).
        let mut poly_opts = Map::new();
        poly_opts.insert(
            "clobApiKey".to_string(),
            json!("00000000-0000-0000-0000-000000000001"),
        );
        poly_opts.insert(
            "clobApiSecret".to_string(),
            json!("c2VjcmV0LXNlY3JldC1zZWNyZXQ="),
        );
        poly_opts.insert("clobApiPassphrase".to_string(), json!("passphrase"));
        poly_opts.insert(
            "clobAddress".to_string(),
            json!("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"),
        );
        poly_opts.insert(
            "clobPrivateKey".to_string(),
            json!("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"),
        );
        poly_opts.insert("clobSignatureType".to_string(), json!(0));
        let poly_ctx = Context {
            options: poly_opts,
            now_ms: Some(1_767_323_045_678),
            entropy: vec![1; 32],
            ..Context::default()
        };
        let (mut call, tick_req) = run_start(
            "polymarket",
            "POST",
            "clob.placeOrder",
            &[],
            Some(json!({"tokenID": "1234567890", "side": "BUY", "price": 0.5, "size": 10})),
            poly_ctx,
        );
        assert_eq!(tick_req.method, "GET");
        assert!(tick_req
            .url
            .starts_with("https://clob.polymarket.com/tick-size"));
        let json_resp = |body: &str| {
            HttpResponse::new(
                200,
                vec![("content-type".to_string(), "application/json".to_string())],
                body.as_bytes().to_vec(),
            )
        };
        let Step::Send(risk_req) = call
            .advance(json_resp(r#"{"minimum_tick_size":0.01}"#))
            .expect("advance to neg-risk")
        else {
            panic!("expected neg-risk request");
        };
        assert_eq!(risk_req.method, "GET");
        assert!(risk_req
            .url
            .starts_with("https://clob.polymarket.com/neg-risk"));
        let Step::Send(order_req) = call
            .advance(json_resp(r#"{"neg_risk":false}"#))
            .expect("advance to POST /order")
        else {
            panic!("expected POST /order request");
        };
        assert_eq!(order_req.method, "POST");
        assert_eq!(order_req.url, "https://clob.polymarket.com/order");
    }
}
