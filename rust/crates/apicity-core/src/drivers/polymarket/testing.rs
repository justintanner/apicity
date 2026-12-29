//! What this driver's tests share: the inputs the oracle was pinned to, and
//! a call run to its end.
//!
//! The expected values in these tests were printed by the TypeScript
//! provider under the same options, clock and random bytes. The keys are
//! made up.

use std::sync::OnceLock;

use indexmap::IndexMap;
use k256::ecdsa::{RecoveryId, Signature, VerifyingKey};
use serde_json::{json, Map, Value};

use crate::call::{Call, Step};
use crate::error::Result;
use crate::request::{Context, Input, PreparedRequest};
use crate::response::{HttpResponse, Output};
use crate::spec::{EndpointSpec, ProviderSpec};

use super::address::{checksummed, from_public_key};
use super::bigint::Word;

/// The clock the oracle was pinned to.
pub const NOW_MS: i64 = 1_767_323_045_678;

/// The address of the probe's private key.
pub const PROBE_ADDRESS: &str = "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A";

/// The first bytes of the random stream the oracle was pinned to. They give
/// an order the salt 1564020097008.
const ENTROPY: [u8; 3] = [226, 141, 27];

/// The fields of a JSON object, to pass as factory options.
pub fn options(value: Value) -> Map<String, Value> {
    value.as_object().cloned().unwrap_or_default()
}

/// The factory options every oracle probe ran with. The API secret is
/// `probe-clob-secret-probe-clob-sec` in base64.
pub fn probe_options() -> Map<String, Value> {
    options(json!({
        "clobApiKey": "00000000-0000-4000-8000-0000000000aa",
        "clobApiSecret": "cHJvYmUtY2xvYi1zZWNyZXQtcHJvYmUtY2xvYi1zZWM=",
        "clobApiPassphrase": "probe-passphrase",
        "clobAddress": PROBE_ADDRESS,
        "clobPrivateKey": format!("0x{}", "11".repeat(32)),
        "clobFunderAddress": PROBE_ADDRESS,
        "clobSignatureType": 0,
    }))
}

/// The probe's options with some replaced.
pub fn probe_options_with(overrides: Value) -> Map<String, Value> {
    let mut merged = probe_options();
    merged.extend(options(overrides));
    merged
}

/// The probe's options without one.
pub fn probe_options_without(name: &str) -> Map<String, Value> {
    let mut remaining = probe_options();
    remaining.shift_remove(name);
    remaining
}

/// The context of a probe that ran with these options.
pub fn context(options: Map<String, Value>) -> Context {
    Context {
        options,
        now_ms: Some(NOW_MS),
        entropy: ENTROPY.to_vec(),
        ..Context::default()
    }
}

/// The generated spec of the provider.
const SPEC: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../spec/providers/polymarket.json"
));

pub fn provider() -> &'static ProviderSpec {
    static PROVIDER: OnceLock<ProviderSpec> = OnceLock::new();
    PROVIDER.get_or_init(|| serde_json::from_str(SPEC).unwrap())
}

/// An endpoint as the spec has it.
pub fn endpoint(method: &str, dot_path: &str) -> &'static EndpointSpec {
    provider()
        .endpoints
        .iter()
        .find(|endpoint| endpoint.method == method && endpoint.dot_path == dot_path)
        .unwrap_or_else(|| panic!("the spec has no {method} {dot_path}"))
}

/// The same endpoint, left to this driver. The generated spec may come to
/// bind one of them itself; these tests are about the driver either way.
fn driven(method: &str, dot_path: &str) -> EndpointSpec {
    EndpointSpec {
        transport: "polymarket".to_string(),
        http: None,
        ..endpoint(method, dot_path).clone()
    }
}

/// A call's input when its one argument is `argument`.
pub fn body(argument: Value) -> Input {
    Input {
        positional: IndexMap::new(),
        body: Some(argument),
    }
}

/// A JSON answer.
pub fn json_answer(status: u16, body: &str) -> HttpResponse {
    let headers = vec![("content-type".to_string(), "application/json".to_string())];
    HttpResponse::new(status, headers, body.as_bytes().to_vec())
}

/// What a call sent, and how it ended.
pub struct Run {
    pub requests: Vec<PreparedRequest>,
    pub result: Result<Output>,
}

impl Run {
    /// The error the call ended with, as `name: message`.
    pub fn error(&self) -> String {
        let error = self.result.as_ref().unwrap_err();
        let name = error.name.as_deref().unwrap_or("unnamed");
        format!("{name}: {}", error.message)
    }

    /// The one request of a call that sent one.
    pub fn only_request(&self) -> &PreparedRequest {
        assert_eq!(self.requests.len(), 1, "{:?}", self.result);
        &self.requests[0]
    }
}

/// Run one call to its end; `answer` answers each request.
pub fn run(
    (method, dot_path): (&str, &str),
    input: Input,
    context: Context,
    answer: impl Fn(&PreparedRequest) -> HttpResponse,
) -> Run {
    let mut requests: Vec<PreparedRequest> = Vec::new();
    let endpoint = driven(method, dot_path);
    let started = Call::start(provider(), &endpoint, input, context);
    let (mut call, mut request) = match started {
        Ok(started) => started,
        Err(error) => {
            return Run {
                requests,
                result: Err(error),
            }
        }
    };
    loop {
        let response = answer(&request);
        requests.push(request);
        request = match call.advance(response) {
            Ok(Step::Send(next)) => next,
            Ok(Step::Done(output)) => {
                return Run {
                    requests,
                    result: Ok(output),
                }
            }
            Err(error) => {
                return Run {
                    requests,
                    result: Err(error),
                }
            }
        };
    }
}

/// The value of a request's header.
pub fn header<'a>(request: &'a PreparedRequest, name: &str) -> Option<&'a str> {
    request
        .headers
        .iter()
        .find(|(key, _)| key == name)
        .map(|(_, value)| value.as_str())
}

/// The address whose key made this 65-byte signature over `digest`, as
/// `ecrecover` finds it.
pub fn recover(digest: &Word, signature: &[u8]) -> String {
    let parity = RecoveryId::from_byte(signature[64] - 27).unwrap();
    let signature = Signature::from_slice(&signature[..64]).unwrap();
    let key = VerifyingKey::recover_from_prehash(digest, &signature, parity).unwrap();
    checksummed(&from_public_key(
        &key.to_encoded_point(false).as_bytes()[1..],
    ))
}
