//! The CLI's error codes, their exit statuses, and how anything raised on the
//! call path becomes one of them.

use apicity_core::paygate::PayGateError;
use serde_json::{Map, Number, Value};

/// Every code an error envelope can carry. Codes, not exit numbers, are the
/// stable contract: several share a status.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CliErrorCode {
    Usage,
    SkillUnmanaged,
    NotFound,
    Auth,
    Forbidden,
    Paygate,
    RateLimit,
    Network,
    Api,
    SetupIncomplete,
    Ambiguous,
}

impl CliErrorCode {
    /// Every code, in the order `apicity help exit-codes` lists them.
    pub const ALL: [CliErrorCode; 11] = [
        CliErrorCode::Usage,
        CliErrorCode::SkillUnmanaged,
        CliErrorCode::NotFound,
        CliErrorCode::Auth,
        CliErrorCode::Forbidden,
        CliErrorCode::Paygate,
        CliErrorCode::RateLimit,
        CliErrorCode::Network,
        CliErrorCode::Api,
        CliErrorCode::SetupIncomplete,
        CliErrorCode::Ambiguous,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            CliErrorCode::Usage => "usage",
            CliErrorCode::SkillUnmanaged => "skill_unmanaged",
            CliErrorCode::NotFound => "not_found",
            CliErrorCode::Auth => "auth",
            CliErrorCode::Forbidden => "forbidden",
            CliErrorCode::Paygate => "paygate",
            CliErrorCode::RateLimit => "rate_limit",
            CliErrorCode::Network => "network",
            CliErrorCode::Api => "api",
            CliErrorCode::SetupIncomplete => "setup_incomplete",
            CliErrorCode::Ambiguous => "ambiguous",
        }
    }

    /// The process exit status of this code.
    pub fn exit(self) -> i32 {
        match self {
            CliErrorCode::Usage | CliErrorCode::SkillUnmanaged => 1,
            CliErrorCode::NotFound => 2,
            CliErrorCode::Auth => 3,
            CliErrorCode::Forbidden | CliErrorCode::Paygate => 4,
            CliErrorCode::RateLimit => 5,
            CliErrorCode::Network => 6,
            CliErrorCode::Api | CliErrorCode::SetupIncomplete => 7,
            CliErrorCode::Ambiguous => 8,
        }
    }
}

/// An error the CLI reports: the code and exit status the envelope carries,
/// one line of what to do next, and any extra facts.
#[derive(Debug, Clone, PartialEq)]
pub struct CliError {
    pub code: CliErrorCode,
    pub message: String,
    pub hint: Option<String>,
    pub meta: Option<Map<String, Value>>,
}

impl CliError {
    pub fn new(code: CliErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            hint: None,
            meta: None,
        }
    }

    pub fn usage(message: impl Into<String>) -> Self {
        Self::new(CliErrorCode::Usage, message)
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(CliErrorCode::NotFound, message)
    }

    pub fn with_hint(mut self, hint: impl Into<String>) -> Self {
        self.hint = Some(hint.into());
        self
    }

    pub fn with_meta(mut self, meta: Map<String, Value>) -> Self {
        self.meta = Some(meta);
        self
    }

    pub fn exit(&self) -> i32 {
        self.code.exit()
    }
}

/// What every command returns: an exit status, or the error to report.
pub type CliResult<T> = Result<T, CliError>;

/// The code an HTTP status maps to.
pub fn code_for_status(status: u16) -> CliErrorCode {
    match status {
        401 => CliErrorCode::Auth,
        403 => CliErrorCode::Forbidden,
        404 => CliErrorCode::NotFound,
        429 => CliErrorCode::RateLimit,
        _ => CliErrorCode::Api,
    }
}

/// The fixed hint of an HTTP status, when it has one.
pub fn hint_for_status(status: u16) -> Option<&'static str> {
    match status {
        401 => Some("run: apicity providers — the credential was rejected"),
        403 => Some("the credential is valid but not allowed this call"),
        404 => Some("run: apicity describe <provider> <dotPath>"),
        429 => Some("slow down, or retry after the provider's window"),
        _ => None,
    }
}

/// The hint of a transport failure.
pub const NETWORK_HINT: &str = "check connectivity, the base URL and --timeout";

/// The envelope fields of a provider error that carries a status: the code an
/// HTTP status maps to, the provider's own hint before the fixed one, and the
/// status under `meta`. A provider can answer with a code of its own in place
/// of one, which can be any number.
pub fn status_error(
    message: impl Into<String>,
    status: Number,
    provider_hint: Option<&str>,
) -> CliError {
    let http = status
        .as_u64()
        .and_then(|status| u16::try_from(status).ok());
    let fixed_hint = || http.and_then(hint_for_status);
    CliError {
        code: http.map_or(CliErrorCode::Api, code_for_status),
        message: message.into(),
        hint: provider_hint.or_else(fixed_hint).map(str::to_string),
        meta: Some(Map::from_iter([(
            "status".to_string(),
            Value::Number(status),
        )])),
    }
}

/// Everything classification needs that an error does not carry itself: the
/// files and the endpoint a pay-gate hint names, so the caller can copy the
/// minting command instead of rebuilding it.
#[derive(Debug, Clone, Default)]
pub struct ClassifyContext {
    pub paygate_secret_file: Option<String>,
    pub provider: Option<String>,
    pub method: Option<String>,
    pub dot_path: Option<String>,
    pub request_hash: Option<String>,
    pub gate: Option<String>,
    pub grant_dir: Option<String>,
}

/// `a || b || placeholder` for the names a hint spells out.
fn first_filled<'a>(own: &'a str, context: Option<&'a String>, placeholder: &'a str) -> &'a str {
    if !own.is_empty() {
        return own;
    }
    context
        .map(String::as_str)
        .filter(|text| !text.is_empty())
        .unwrap_or(placeholder)
}

/// The envelope for a pay-gate refusal: code `paygate`, and a hint that says
/// how to get the approval that is missing.
pub fn classify_paygate(error: &PayGateError, context: &ClassifyContext) -> CliError {
    let refusal = CliError::new(CliErrorCode::Paygate, error.message.clone());
    // A password reached a gate nobody armed: the repair is the secret, not
    // a fresh password, so this hint names no minting command.
    if error.code == "paygate-not-configured" {
        return refusal.with_hint(
            "paygate-not-configured; an OTP was passed but no pay-gate secret is \
             configured: set --paygate-secret-file or APICITY_PAYGATE_SECRET_FILE",
        );
    }
    if error.code == "paygate-ledger-unwritable" {
        return refusal.with_hint(
            "paygate-ledger-unwritable; ensure the pay-gate ledger directory is writable \
             (or set APICITY_PAYGATE_LEDGER_DIR)",
        );
    }
    let provider = first_filled(&error.provider, context.provider.as_ref(), "<provider>");
    let method = first_filled(&error.method, context.method.as_ref(), "<method>");
    let dot_path = first_filled(&error.dot_path, context.dot_path.as_ref(), "<dotPath>");
    let secret_file = context.paygate_secret_file.as_deref().unwrap_or("<path>");
    let request_hash = context.request_hash.as_deref().unwrap_or("<sha256:...>");
    let tail = match context.gate.as_deref() {
        Some("sdk") => {
            "; no grant covers this endpoint: the provider package checks it".to_string()
        }
        Some("cli") => format!(
            "; or grant {provider} for a time window with: apicity-paygate grant mint \
             --secret-file {secret_file} --provider {provider} --grant-dir {}",
            context.grant_dir.as_deref().unwrap_or("<grant-dir>")
        ),
        _ => String::new(),
    };
    let hinted = refusal.with_hint(format!(
        "{}; mint with: apicity-paygate otp mint --secret-file {secret_file} \
         --provider {provider} --method {method} --dot-path {dot_path} \
         --request-hash {request_hash}{tail}",
        error.code
    ));
    match &context.request_hash {
        Some(hash) => {
            let mut meta = Map::new();
            meta.insert("requestHash".to_string(), Value::String(hash.clone()));
            hinted.with_meta(meta)
        }
        None => hinted,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exit_statuses_match_the_table() {
        let exits: Vec<i32> = CliErrorCode::ALL.iter().map(|code| code.exit()).collect();
        assert_eq!(exits, vec![1, 1, 2, 3, 4, 4, 5, 6, 7, 7, 8]);
    }

    #[test]
    fn a_status_error_prefers_the_providers_hint() {
        let error = status_error("x", 404.into(), Some("try again"));
        assert_eq!(error.code, CliErrorCode::NotFound);
        assert_eq!(error.hint.as_deref(), Some("try again"));
        assert_eq!(status_error("x", 500.into(), None).hint, None);
    }

    #[test]
    fn a_status_can_be_any_number() {
        for status in [
            Number::from(-1),
            Number::from(70_000),
            Number::from_f64(401.5).unwrap(),
        ] {
            let error = status_error("x", status.clone(), None);
            assert_eq!((error.code, error.hint), (CliErrorCode::Api, None));
            assert_eq!(error.meta.unwrap()["status"], Value::Number(status));
        }
    }
}
