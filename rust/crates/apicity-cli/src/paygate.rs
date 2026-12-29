//! The CLI's pay gate: what a one-time password is bound to, the provider
//! grant that can stand in for one, and the decision itself.
//!
//! Port of `paygate.ts`. In the TypeScript CLI a `gate: "cli"` row is checked
//! here and a `gate: "sdk"` row inside its provider package. The rules are
//! `apicity_core::paygate`, which gates no call by itself, so both kinds of
//! row are decided here, by the same rules and with the same messages.

use std::fs;
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};

use apicity_core::paygate::{
    canonical_hash, dispatch_gated, grant_file_name, verify_grant, GateConfig, GateKey,
    PayGateError, ReplayStore, SpentPasswords,
};
use apicity_core::EndpointSpec;
use indexmap::IndexMap;
use serde_json::{Map, Value};

use crate::clock::iso_string;
use crate::json_text::compact;
use crate::jstext::{js_trim, node_join};

pub const GRANT_USES_FILE: &str = "uses.jsonl";

/// The value hashed and bound into a one-time password for one call.
///
/// A `cli`-gated endpoint with URL path parameters hashes `{path, body}`, so
/// two target ids never share a token. Every other row hashes the request
/// object alone, which is what the provider packages hash for `sdk` rows. A
/// request of `null` is an empty one.
pub fn gate_request(
    endpoint: &EndpointSpec,
    positional: &IndexMap<String, String>,
    body: Option<&Value>,
) -> Value {
    let given = body.filter(|body| !body.is_null()).cloned();
    let request_body = given.unwrap_or_else(|| Value::Object(Map::new()));
    if endpoint.gate != "cli" || endpoint.path_params.is_empty() {
        return request_body;
    }
    let mut path = Map::new();
    for param in &endpoint.path_params {
        if let Some(value) = positional.get(param) {
            path.insert(param.clone(), Value::String(value.clone()));
        }
    }
    let mut out = Map::new();
    out.insert("path".to_string(), Value::Object(path));
    out.insert("body".to_string(), request_body);
    Value::Object(out)
}

/// Everything the gate needs for one call.
pub struct GatedCall<'a> {
    pub endpoint: &'a EndpointSpec,
    /// What `gate_request` built: the value a one-time password is bound to.
    pub request: &'a Value,
    pub otp: Option<&'a str>,
    pub secret: Option<&'a str>,
    pub grant_dir: Option<&'a str>,
    pub request_hash: Option<&'a str>,
    pub cwd: &'a str,
    pub replay_store: Option<&'a mut dyn ReplayStore>,
    pub now_ms: i64,
}

/// The grant token on disk; no file is no grant, any other failure refuses.
fn read_grant_file(key: &GateKey, grant_path: &str) -> Result<Option<String>, PayGateError> {
    match fs::read(grant_path) {
        Ok(bytes) => Ok(Some(js_trim(&String::from_utf8_lossy(&bytes)).to_string())),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(_) => Err(key.refuse(
            "grant-unreadable",
            format!("Pay-gate grant file {grant_path} could not be read"),
        )),
    }
}

fn try_append(grant_dir: &str, uses_path: &str, line: &str) -> std::io::Result<()> {
    fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(grant_dir)?;
    let mut file = fs::OpenOptions::new()
        .append(true)
        .create(true)
        .mode(0o600)
        .open(uses_path)?;
    file.write_all(format!("{line}\n").as_bytes())
}

/// Record one use of a grant. A grant whose use cannot be recorded does not
/// approve the call.
fn append_grant_use(key: &GateKey, grant_dir: &str, line: &str) -> Result<(), PayGateError> {
    let uses_path = node_join(&[grant_dir, GRANT_USES_FILE]);
    try_append(grant_dir, &uses_path, line).map_err(|_| {
        key.refuse(
            "grant-unrecorded",
            format!("Cannot record grant use in {uses_path}"),
        )
    })
}

fn text(value: &str) -> Value {
    Value::String(value.to_string())
}

/// Try the provider grant. `Ok(true)` means a valid grant approved the call
/// and its use is on record; `Ok(false)` means there is no grant file.
fn pass_by_grant(call: &GatedCall, secret: &str, grant_dir: &str) -> Result<bool, PayGateError> {
    let endpoint = call.endpoint;
    let key = GateKey::of(endpoint);
    let grant_path = node_join(&[grant_dir, &grant_file_name(&endpoint.provider)]);
    let Some(token) = read_grant_file(&key, &grant_path)? else {
        return Ok(false);
    };
    let now = call.now_ms.div_euclid(1000) as f64;
    let verified = verify_grant(&token, secret, &endpoint.provider, now).map_err(|refused| {
        key.refuse(refused.code, format!("{} ({grant_path})", refused.message))
    })?;
    let request_hash = match call.request_hash {
        Some(hash) => hash.to_string(),
        None => canonical_hash(call.request),
    };
    let mut record = Map::new();
    record.insert("ts".to_string(), text(&iso_string(call.now_ms)));
    record.insert("grant".to_string(), text(&verified.jti));
    record.insert("provider".to_string(), text(&endpoint.provider));
    record.insert("method".to_string(), text(&endpoint.method));
    record.insert("dotPath".to_string(), text(&endpoint.dot_path));
    record.insert("requestHash".to_string(), text(&request_hash));
    record.insert(
        "expires".to_string(),
        text(&iso_string((verified.exp * 1000.0) as i64)),
    );
    record.insert("cwd".to_string(), text(call.cwd));
    append_grant_use(&key, grant_dir, &compact(&Value::Object(record)))?;
    Ok(true)
}

/// Apply the pay gate just before the call is sent. `Ok` means send it.
///
/// A row that is not gated passes. A `cli` row with a secret, no one-time
/// password and a grant on file is approved by the grant, which is recorded
/// first. Every other gated call is decided by its one-time password.
pub fn pass_gate(mut call: GatedCall) -> Result<(), PayGateError> {
    let gate = call.endpoint.gate.as_str();
    if gate != "cli" && gate != "sdk" {
        return Ok(());
    }
    let secret = call.secret.filter(|secret| !secret.is_empty());
    if gate == "cli" && call.otp.is_none() {
        if let (Some(secret), Some(grant_dir)) = (secret, call.grant_dir) {
            if pass_by_grant(&call, secret, grant_dir)? {
                return Ok(());
            }
        }
    }
    let key = GateKey::of(call.endpoint);
    // For a gate that was armed without a ledger: it forgets at exit.
    let mut memory = SpentPasswords::default();
    let config = call.secret.map(|secret| GateConfig {
        secret,
        replay_store: match call.replay_store.take() {
            Some(store) => store,
            None => &mut memory,
        },
        now_ms: call.now_ms,
    });
    dispatch_gated(&key, call.request, call.otp, config)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn endpoint(provider: &str, method: &str, dot_path: &str) -> &'static EndpointSpec {
        apicity_spec::endpoint(provider, method, dot_path)
            .expect("the endpoint is in the spec")
            .1
    }

    #[test]
    fn a_cli_row_with_path_parameters_hashes_them_too() {
        let gated = apicity_spec::providers()
            .flat_map(|provider| provider.endpoints.iter())
            .find(|endpoint| endpoint.gate == "cli" && !endpoint.path_params.is_empty())
            .expect("a cli-gated endpoint with a path parameter exists");
        let mut positional = IndexMap::new();
        positional.insert(gated.path_params[0].clone(), "id-1".to_string());
        let hashed = gate_request(gated, &positional, Some(&json!({"a": 1})));
        assert_eq!(hashed["body"], json!({"a": 1}));
        assert_eq!(hashed["path"][&gated.path_params[0]], json!("id-1"));
    }

    #[test]
    fn other_rows_hash_the_request_alone() {
        let models = endpoint("openai", "GET", "v1.models");
        for empty in [None, Some(&Value::Null), Some(&json!({}))] {
            assert_eq!(gate_request(models, &IndexMap::new(), empty), json!({}));
        }
        assert_eq!(
            gate_request(models, &IndexMap::new(), Some(&json!({"a": 1}))),
            json!({"a": 1})
        );
    }

    #[test]
    fn an_ungated_row_passes_without_a_secret_or_a_password() {
        let models = endpoint("openai", "GET", "v1.models");
        let request = json!({});
        let call = GatedCall {
            endpoint: models,
            request: &request,
            otp: Some("anything"),
            secret: Some("secret"),
            grant_dir: None,
            request_hash: None,
            cwd: "/",
            replay_store: None,
            now_ms: 0,
        };
        assert!(pass_gate(call).is_ok());
    }
}
