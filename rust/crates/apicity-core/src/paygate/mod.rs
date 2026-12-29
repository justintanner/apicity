//! The pay gate: no paid call leaves without a one-time password that a
//! person, or code they trust, made for exactly this request.
//!
//! The gate is armed with a secret the caller of the endpoint does not see.
//! Armed, it refuses a paid call whose password is missing, malformed,
//! forged, expired, made for another call, or spent. Unarmed it lets every
//! call through, but refuses one that brings a password: whoever has one
//! believes there is a gate.

mod canonical;
mod grant;
mod host;
mod otp;
mod token;

use std::collections::HashSet;
use std::fmt;

use serde_json::{Map, Value};

use crate::error::{Error, ErrorKind};
use crate::spec::EndpointSpec;

pub use canonical::{canonical_hash, canonical_text_hash, canonicalize_json};
pub use grant::{
    grant_file_name, is_provider_name, mint_grant, verify_grant, GrantPayload, GrantRefused,
    GRANT_CLOCK_SKEW_SECONDS, GRANT_DEFAULT_TTL_SECONDS, GRANT_MAX_TTL_SECONDS, GRANT_TOKEN_PREFIX,
};
pub use host::verdict;
pub use otp::{mint_otp, parse_otp, split_otp, verify_otp, OtpPayload, DEFAULT_TTL_SECONDS};
pub(crate) use token::constant_time_equal;
pub use token::{parse_ttl, Minted, ID_BYTES};

/// The endpoint a decision is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct GateKey<'a> {
    pub provider: &'a str,
    pub method: &'a str,
    pub dot_path: &'a str,
}

impl fmt::Display for GateKey<'_> {
    fn fmt(&self, out: &mut fmt::Formatter) -> fmt::Result {
        write!(out, "{} {} {}", self.provider, self.method, self.dot_path)
    }
}

impl<'a> GateKey<'a> {
    pub fn of(endpoint: &'a EndpointSpec) -> Self {
        GateKey {
            provider: &endpoint.provider,
            method: &endpoint.method,
            dot_path: &endpoint.dot_path,
        }
    }

    pub fn refuse(&self, code: &str, message: impl Into<String>) -> PayGateError {
        PayGateError {
            provider: self.provider.to_string(),
            method: self.method.to_string(),
            dot_path: self.dot_path.to_string(),
            code: code.to_string(),
            message: message.into(),
        }
    }
}

/// A refusal by the gate, with the endpoint it was raised for and a code from
/// a fixed set (`otp-missing`, `otp-expired`, …).
#[derive(Debug, Clone, PartialEq)]
pub struct PayGateError {
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    pub code: String,
    pub message: String,
}

impl From<PayGateError> for Error {
    fn from(refusal: PayGateError) -> Self {
        let place = [
            ("provider", refusal.provider),
            ("method", refusal.method),
            ("dotPath", refusal.dot_path),
        ];
        let extra = place.map(|(name, text)| (name.to_string(), Value::from(text)));
        Error {
            extra: extra.into_iter().collect::<Map<_, _>>(),
            ..Error::new(ErrorKind::PayGate, refusal.message)
                .with_name("PayGateError")
                .with_code(Value::from(refusal.code))
        }
    }
}

/// Remembers which one-time passwords were spent. Either call can refuse
/// with an error of its own: a ledger it cannot read or write.
pub trait ReplayStore {
    fn has(&mut self, jti: &str) -> Result<bool, PayGateError>;
    fn add(&mut self, jti: &str) -> Result<(), PayGateError>;
}

/// The passwords spent since it was made: a store for one process.
#[derive(Debug, Default)]
pub struct SpentPasswords(HashSet<String>);

impl ReplayStore for SpentPasswords {
    fn has(&mut self, jti: &str) -> Result<bool, PayGateError> {
        Ok(self.0.contains(jti))
    }

    fn add(&mut self, jti: &str) -> Result<(), PayGateError> {
        self.0.insert(jti.to_string());
        Ok(())
    }
}

/// What an armed gate holds: the shared secret, the ledger and the clock.
pub struct GateConfig<'a> {
    pub secret: &'a str,
    pub replay_store: &'a mut dyn ReplayStore,
    pub now_ms: i64,
}

/// The id of the password that approves a call of `key` whose request has the
/// hash `request_hash`, which nobody looked up among the spent ones yet.
pub fn approved(
    key: &GateKey,
    request_hash: impl FnOnce() -> String,
    otp: Option<&str>,
    secret: &str,
    now_ms: i64,
) -> Result<String, PayGateError> {
    if secret.is_empty() {
        return Err(key.refuse(
            "paygate-not-configured",
            format!(
                "Paid endpoint {key}: the pay gate was configured with an empty secret. \
                 Pass a non-empty {{ paygate: {{ secret }} }}."
            ),
        ));
    }
    let Some(otp) = otp.filter(|otp| !otp.is_empty()) else {
        return Err(key.refuse(
            "otp-missing",
            "Paid endpoint requires an OTP approval. Pass { otp: '...' }.",
        ));
    };
    let now = now_ms.div_euclid(1000) as f64;
    verify_otp(key, &request_hash(), otp, secret, now)
}

/// The refusal of a password that was used before.
pub fn replayed(key: &GateKey, jti: &str) -> PayGateError {
    key.refuse(
        "otp-replayed",
        format!("OTP jti {jti} has already been consumed"),
    )
}

/// The refusal of a password where no gate is armed.
pub fn not_armed(key: &GateKey) -> PayGateError {
    key.refuse(
        "paygate-not-configured",
        format!(
            "Paid endpoint {key} was given an OTP, but the provider was built without a pay \
             gate. Construct it with {{ paygate: {{ secret }} }} to verify OTPs."
        ),
    )
}

/// Decide whether a paid call may leave. A password that approves it is
/// spent first: should the call then fail, the next try needs another.
pub fn dispatch_gated(
    key: &GateKey,
    request: &Value,
    otp: Option<&str>,
    config: Option<GateConfig>,
) -> Result<(), PayGateError> {
    let Some(config) = config else {
        return match otp {
            Some(otp) if !otp.is_empty() => Err(not_armed(key)),
            _ => Ok(()),
        };
    };
    let hash = || canonical_hash(request);
    let jti = approved(key, hash, otp, config.secret, config.now_ms)?;
    if config.replay_store.has(&jti)? {
        return Err(replayed(key, &jti));
    }
    config.replay_store.add(&jti)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const KEY: GateKey = GateKey {
        provider: "openai",
        method: "POST",
        dot_path: "v1.images.generations",
    };

    fn mint(secret: &str, request: &Value) -> String {
        let minted = Minted {
            now_ms: 1_000_000,
            entropy: [1; ID_BYTES],
        };
        mint_otp(secret, &KEY, &canonical_hash(request), 1000.0, minted).expect("a password")
    }

    #[test]
    fn an_unarmed_gate_lets_a_call_through_but_refuses_a_password() {
        assert_eq!(dispatch_gated(&KEY, &json!({}), None, None), Ok(()));
        assert_eq!(dispatch_gated(&KEY, &json!({}), Some(""), None), Ok(()));
        let error = dispatch_gated(&KEY, &json!({}), Some("x.y"), None).unwrap_err();
        assert_eq!(error.code, "paygate-not-configured");
    }

    #[test]
    fn an_armed_gate_spends_a_good_password_once() {
        let request = json!({ "prompt": "x" });
        let otp = mint("secret", &request);
        let mut store = SpentPasswords::default();
        let mut run = |otp: Option<&str>, now_ms: i64, request: &Value| {
            let config = GateConfig {
                secret: "secret",
                replay_store: &mut store,
                now_ms,
            };
            let verdict = dispatch_gated(&KEY, request, otp, Some(config));
            verdict.map_err(|error| error.code)
        };
        let refused = |code: &str| Err(code.to_string());
        assert_eq!(run(None, 1_500_000, &request), refused("otp-missing"));
        assert_eq!(
            run(Some("nodot"), 1_500_000, &request),
            refused("otp-malformed")
        );
        let other = json!({ "prompt": "y" });
        assert_eq!(
            run(Some(&otp), 1_500_000, &other),
            refused("otp-mismatched-request")
        );
        assert_eq!(run(Some(&otp), 2_001_000, &request), refused("otp-expired"));
        assert_eq!(run(Some(&otp), 1_500_000, &request), Ok(()));
        assert_eq!(
            run(Some(&otp), 1_500_000, &request),
            refused("otp-replayed")
        );
        let forged = mint("other", &request);
        assert_eq!(
            run(Some(&forged), 1_500_000, &request),
            refused("otp-invalid-signature")
        );
    }

    #[test]
    fn a_refusal_is_an_error_like_any_other() {
        let error = Error::from(KEY.refuse("otp-missing", "no password"));
        assert_eq!(error.name.as_deref(), Some("PayGateError"));
        assert_eq!(error.code, Some(json!("otp-missing")));
        assert_eq!(error.extra["dotPath"], json!("v1.images.generations"));
    }
}
