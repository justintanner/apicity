//! Every provider the CLI knows: which variables hold its credential and
//! what its factory options are called.
//!
//! The table is static so the commands that only list providers (`providers`,
//! `doctor`, `help environment`) parse no spec. Its order is the order the
//! TypeScript CLI lists providers in, which the spec does not record; a unit
//! test holds every other column to the spec.

use apicity_core::Context;
use serde_json::{Map, Value};

use crate::session::Env;

/// One provider's credential wiring.
#[derive(Debug, Clone, Copy)]
pub struct ProviderInfo {
    pub name: &'static str,
    /// The primary credential variable; empty when the provider needs none.
    pub env_var: &'static str,
    /// The factory option the primary credential is passed as.
    pub option_key: &'static str,
    /// Secret-backed variables beyond `env_var` the provider needs resolved.
    pub extra_env_vars: &'static [&'static str],
    /// Factory settings resolved only when given as `op://` references.
    pub settings_env_vars: &'static [&'static str],
}

const fn simple(
    name: &'static str,
    env_var: &'static str,
    option_key: &'static str,
) -> ProviderInfo {
    ProviderInfo {
        name,
        env_var,
        option_key,
        extra_env_vars: &[],
        settings_env_vars: &[],
    }
}

/// Polymarket's CLOB trading bundle: six secrets, no single key.
pub const POLYMARKET_ENV_VARS: &[&str] = &[
    "POLYMARKET_CLOB_API_KEY",
    "POLYMARKET_CLOB_API_SECRET",
    "POLYMARKET_CLOB_API_PASSPHRASE",
    "POLYMARKET_ADDRESS",
    "POLYMARKET_PRIVATE_KEY",
    "POLYMARKET_FUNDER_ADDRESS",
];

pub const PROVIDERS: &[ProviderInfo] = &[
    simple("openai", "OPENAI_API_KEY", "apiKey"),
    simple("xai", "XAI_API_KEY", "apiKey"),
    simple("anthropic", "ANTHROPIC_API_KEY", "apiKey"),
    simple("fireworks", "FIREWORKS_API_KEY", "apiKey"),
    simple("fal", "FAL_API_KEY", "apiKey"),
    simple("google", "GOOGLE_API_KEY", "apiKey"),
    simple("googleflow", "GOOGLE_FLOW_API_KEY", "apiKey"),
    simple("dolthub", "DOLTHUB_API_KEY", "apiToken"),
    simple("dropbox", "DROPBOX_OAUTH_TOKEN", "oauthToken"),
    simple("simplefunctions", "SIMPLEFUNCTIONS_API_KEY", "apiKey"),
    simple("kie", "KIE_API_KEY", "apiKey"),
    simple("kimicoding", "KIMI_CODING_API_KEY", "apiKey"),
    simple("alibaba", "DASHSCOPE_API_KEY", "apiKey"),
    simple("zaicoding", "ZAI_CODING_PLAN_API_KEY", "apiKey"),
    simple("binance", "", "apiKey"),
    simple("openligadb", "", "apiKey"),
    simple("openf1", "", "apiKey"),
    simple("endless", "", "apiKey"),
    simple("tiktok-creative-center", "", "apiKey"),
    simple("elevenlabs", "ELEVENLABS_API_KEY", "apiKey"),
    ProviderInfo {
        name: "s3",
        env_var: "S3_ACCESS_KEY_ID",
        option_key: "accessKeyId",
        extra_env_vars: &["S3_SECRET_ACCESS_KEY"],
        settings_env_vars: &["S3_REGION", "S3_ENDPOINT"],
    },
    ProviderInfo {
        name: "b2",
        env_var: "B2_ACCESS_KEY_ID",
        option_key: "accessKeyId",
        extra_env_vars: &["B2_SECRET_ACCESS_KEY", "B2_REGION"],
        settings_env_vars: &["B2_ENDPOINT"],
    },
    simple("x", "X_ACCESS_TOKEN", "accessToken"),
    simple("meta", "IG_ACCESS_TOKEN", "accessToken"),
    ProviderInfo {
        name: "polymarket",
        env_var: "",
        option_key: "apiKey",
        extra_env_vars: POLYMARKET_ENV_VARS,
        settings_env_vars: &["POLYMARKET_SIGNATURE_TYPE"],
    },
    simple("free-media-upload", "", "apiKey"),
    simple("youtube", "YOUTUBE_ACCESS_TOKEN", "accessToken"),
    simple("telegram", "TELEGRAM_BOT_KEY", "botToken"),
    simple("machgen", "MACHGEN_API_KEY", "apiKey"),
    simple("quo", "QUO_API_KEY", "apiKey"),
    simple("omkar", "OMKAR_API_KEY", "apiKey"),
    simple("nunchux", "NUNCHUX_API_KEY", "apiKey"),
    simple("wavespeed", "WAVESPEED_API_KEY", "apiKey"),
    simple("agnes", "AGNES_AI_API_KEY", "apiKey"),
    simple("bach", "BACH_API_KEY", "apiKey"),
    simple("firecrawl", "FIRECRAWL_API_KEY", "apiKey"),
    ProviderInfo {
        name: "flow2api",
        env_var: "FLOW2API_API_KEY",
        option_key: "apiKey",
        extra_env_vars: &[],
        settings_env_vars: &["FLOW2API_BASE_URL"],
    },
    simple("thesportsdb", "THESPORTSDB_API_KEY", "apiKey"),
];

/// Providers whose factory answers without a credential even though one is
/// named: their keyless endpoints keep working and the rest fail at call
/// time with the provider's own error.
const CREDENTIAL_OPTIONAL: &[&str] = &["youtube", "simplefunctions", "thesportsdb"];

/// The provider called `name`, when the CLI knows it.
pub fn provider_info(name: &str) -> Option<&'static ProviderInfo> {
    PROVIDERS.iter().find(|info| info.name == name)
}

pub fn is_provider(name: &str) -> bool {
    provider_info(name).is_some()
}

/// Does this provider build without any of its variables? True for the three
/// above and for every provider that names no primary variable.
pub fn is_credential_optional(name: &str) -> bool {
    match provider_info(name) {
        None => false,
        Some(info) => info.env_var.is_empty() || CREDENTIAL_OPTIONAL.contains(&name),
    }
}

/// What `--base-url` and `--timeout` carry into a call.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ProviderOverrides {
    pub base_url: Option<String>,
    /// Milliseconds.
    pub timeout: Option<f64>,
}

const POLYMARKET_SIGNATURE_TYPES: &[&str] = &["0", "1", "2", "3"];

/// Why a provider could not be built from the environment.
#[derive(Debug, Clone, PartialEq)]
pub enum InstantiateError {
    /// A required variable is missing: the factory was never called.
    MissingCredential,
    /// The options themselves are wrong; the message is the factory's.
    Invalid(String),
}

fn set_text(options: &mut Map<String, Value>, key: &str, value: Option<&str>) {
    if let Some(value) = value {
        options.insert(key.to_string(), Value::String(value.to_string()));
    }
}

/// The Polymarket factory's options: the CLOB bundle as the environment
/// holds it, and a signature type that must be set once any of it is.
fn polymarket_options(env: &Env) -> Result<Map<String, Value>, InstantiateError> {
    let signature_type = env.truthy("POLYMARKET_SIGNATURE_TYPE");
    let has_credentials = POLYMARKET_ENV_VARS.iter().any(|name| env.is_set(name));
    match signature_type {
        None if has_credentials => {
            return Err(InstantiateError::Invalid(
                "POLYMARKET_SIGNATURE_TYPE is required when Polymarket credentials are configured."
                    .to_string(),
            ));
        }
        Some(value) if !POLYMARKET_SIGNATURE_TYPES.contains(&value) => {
            return Err(InstantiateError::Invalid(
                "POLYMARKET_SIGNATURE_TYPE must be one of 0, 1, 2, or 3.".to_string(),
            ));
        }
        _ => {}
    }
    let mut options = Map::new();
    set_text(
        &mut options,
        "clobApiKey",
        env.get("POLYMARKET_CLOB_API_KEY"),
    );
    set_text(
        &mut options,
        "clobApiSecret",
        env.get("POLYMARKET_CLOB_API_SECRET"),
    );
    set_text(
        &mut options,
        "clobApiPassphrase",
        env.get("POLYMARKET_CLOB_API_PASSPHRASE"),
    );
    set_text(&mut options, "clobAddress", env.get("POLYMARKET_ADDRESS"));
    set_text(
        &mut options,
        "clobPrivateKey",
        env.get("POLYMARKET_PRIVATE_KEY"),
    );
    set_text(
        &mut options,
        "clobFunderAddress",
        env.get("POLYMARKET_FUNDER_ADDRESS"),
    );
    if let Some(value) = signature_type {
        let number: i64 = value.parse().unwrap_or(0);
        options.insert("clobSignatureType".to_string(), Value::from(number));
    }
    Ok(options)
}

/// The S3-style options: key id, secret, region and an optional endpoint.
fn storage_options(
    env: &Env,
    key_var: &str,
    secret_var: &str,
    region: Option<&str>,
    endpoint_var: &str,
) -> Result<(String, Map<String, Value>), InstantiateError> {
    let access_key_id = env.truthy(key_var);
    let secret = env.truthy(secret_var);
    let (Some(access_key_id), Some(secret), Some(region)) = (access_key_id, secret, region) else {
        return Err(InstantiateError::MissingCredential);
    };
    let mut options = Map::new();
    set_text(&mut options, "accessKeyId", Some(access_key_id));
    set_text(&mut options, "secretAccessKey", Some(secret));
    set_text(&mut options, "region", Some(region));
    set_text(&mut options, "endpoint", env.get(endpoint_var));
    Ok((access_key_id.to_string(), options))
}

fn apply_overrides(name: &str, context: &mut Context, overrides: &ProviderOverrides) {
    if let Some(base_url) = &overrides.base_url {
        context.base_url = Some(base_url.clone());
        // The option every factory that reads a base URL calls `baseURL`,
        // except zaicoding's `baseUrl`.
        let key = if name == "zaicoding" {
            "baseUrl"
        } else {
            "baseURL"
        };
        context
            .options
            .insert(key.to_string(), Value::String(base_url.clone()));
    }
    if let Some(timeout) = overrides.timeout {
        if let Some(number) = serde_json::Number::from_f64(timeout) {
            context
                .options
                .insert("timeout".to_string(), Value::Number(number));
        }
    }
}

/// Build what a call carries for `name` from the environment: the primary
/// credential, every other factory option by its JavaScript name, and the
/// overrides.
///
/// Mirrors the TypeScript `instantiateProvider`, including when it answers
/// "no credential": s3 and b2 need every one of their variables, a provider
/// that names a primary variable needs it unless its credential is optional.
pub fn instantiate_provider(
    info: &ProviderInfo,
    env: &Env,
    overrides: &ProviderOverrides,
) -> Result<Context, InstantiateError> {
    let name = info.name;
    let mut context = Context::default();
    if name == "polymarket" {
        context.options = polymarket_options(env)?;
    } else if name == "s3" {
        let region = env.get("S3_REGION").unwrap_or("us-east-1");
        let (key, options) = storage_options(
            env,
            "S3_ACCESS_KEY_ID",
            "S3_SECRET_ACCESS_KEY",
            Some(region),
            "S3_ENDPOINT",
        )?;
        context.credential = Some(key);
        context.options = options;
    } else if name == "b2" {
        let (key, options) = storage_options(
            env,
            "B2_ACCESS_KEY_ID",
            "B2_SECRET_ACCESS_KEY",
            env.truthy("B2_REGION"),
            "B2_ENDPOINT",
        )?;
        context.credential = Some(key);
        context.options = options;
    } else if name != "free-media-upload" {
        let credential = if info.env_var.is_empty() {
            None
        } else {
            env.truthy(info.env_var)
        };
        if credential.is_none() && !info.env_var.is_empty() && !is_credential_optional(name) {
            return Err(InstantiateError::MissingCredential);
        }
        if let Some(credential) = credential {
            context.credential = Some(credential.to_string());
            set_text(&mut context.options, info.option_key, Some(credential));
        }
        if name == "google" {
            set_text(
                &mut context.options,
                "oauthToken",
                env.truthy("GOOGLE_OAUTH_TOKEN"),
            );
        }
        // Flow2API is self-hosted; without the setting the factory falls
        // back to upstream's default origin.
        if name == "flow2api" {
            if let Some(base_url) = env.truthy("FLOW2API_BASE_URL") {
                context.base_url = Some(base_url.to_string());
                set_text(&mut context.options, "baseURL", Some(base_url));
            }
        }
    }
    apply_overrides(name, &mut context, overrides);
    Ok(context)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_table_agrees_with_the_spec() {
        let mut names: Vec<&str> = PROVIDERS.iter().map(|info| info.name).collect();
        names.sort_unstable();
        let spec_names: Vec<&str> = apicity_spec::provider_names().collect();
        assert_eq!(names, spec_names);
        for info in PROVIDERS {
            let spec = apicity_spec::provider(info.name).expect("provider spec");
            assert_eq!(spec.env_var, info.env_var, "{}", info.name);
            assert_eq!(spec.option_key, info.option_key, "{}", info.name);
            assert_eq!(spec.extra_env_vars, info.extra_env_vars, "{}", info.name);
            assert_eq!(
                spec.settings_env_vars, info.settings_env_vars,
                "{}",
                info.name
            );
            assert_eq!(
                spec.credential_optional,
                is_credential_optional(info.name),
                "{}",
                info.name
            );
        }
    }

    #[test]
    fn a_missing_key_is_reported_before_the_factory_runs() {
        let env = Env::default();
        let info = provider_info("openai").unwrap();
        let built = instantiate_provider(info, &env, &ProviderOverrides::default());
        assert_eq!(built.unwrap_err(), InstantiateError::MissingCredential);
        let keyless = provider_info("binance").unwrap();
        assert!(instantiate_provider(keyless, &env, &ProviderOverrides::default()).is_ok());
    }

    #[test]
    fn polymarket_needs_a_signature_type_once_it_has_credentials() {
        let env = Env::from_pairs([("POLYMARKET_ADDRESS", "0xabc")]);
        let info = provider_info("polymarket").unwrap();
        let built = instantiate_provider(info, &env, &ProviderOverrides::default());
        assert!(matches!(built, Err(InstantiateError::Invalid(_))));
    }
}
