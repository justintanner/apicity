//! Persist whatever an endpoint returned.
//!
//! Port of `persistResult` in `main.ts`: bytes become a file plus
//! `{savedTo, bytes}`, and a JSON result carrying media gets sibling
//! `_savedTo` fields. An output directory always resolves, so this runs for
//! every call rather than only when one was asked for.

use std::sync::Mutex;

use apicity_core::EndpointSpec;
use serde_json::{Map, Value};

use crate::clock::{file_stamp, now_ms};
use crate::envelope::Writer;
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::invoke::CallResult;
use crate::output::{
    download_urls_in_result, ext_from_output_format, guess_extension, write_binary,
    DownloadOptions, DOWNLOAD_STALL_TIMEOUT_MS,
};
use crate::session::{Env, Session};
use crate::verbose::{CallOutcome, VerboseLog};

/// Providers whose `url` fields link to web pages, never to media. Each row
/// of an Endless trends answer links to a TikTok video page or an X search;
/// the media walk would save none of them, but would still request each one.
const LINK_URL_PROVIDERS: [&str; 1] = ["endless"];

/// The `output_format` a request object asks for, when it is a string.
fn request_output_format(request: Option<&Value>) -> Option<&str> {
    request?.as_object()?.get("output_format")?.as_str()
}

/// Write a binary result into the output directory and answer where.
fn persist_binary(
    endpoint: &EndpointSpec,
    bytes: &[u8],
    output_dir: &str,
    output_format: Option<&str>,
    cwd: &str,
) -> CliResult<Value> {
    let stamp = file_stamp(now_ms());
    let requested = output_format.map(|format| Value::String(format.to_string()));
    let ext = ext_from_output_format(requested.as_ref())
        .unwrap_or_else(|| guess_extension(&endpoint.dot_path).to_string());
    let base_name = format!(
        "{}__{}__{stamp}.{ext}",
        endpoint.provider, endpoint.dot_path
    );
    let saved = write_binary(bytes, &base_name, output_dir, cwd)
        .map_err(|message| CliError::new(CliErrorCode::Api, message))?;
    let mut out = Map::new();
    out.insert("savedTo".to_string(), Value::String(saved.saved_to));
    out.insert("bytes".to_string(), Value::from(saved.bytes as u64));
    Ok(Value::Object(out))
}

/// Where and how one call's result is saved.
pub struct PersistOptions<'a> {
    pub output_dir: &'a str,
    pub session: &'a Session,
    pub request: Option<&'a Value>,
    /// Set by `--verbose`: a line for every download too.
    pub verbose: Option<VerboseLog>,
}

/// The token a `gs://` link in a result is fetched with: Google's own, and
/// for no other provider.
fn gcs_auth_token(provider: &str, env: &Env) -> Option<String> {
    let token = (provider == "google").then(|| env.truthy("GOOGLE_OAUTH_TOKEN"));
    token.flatten().map(str::to_string)
}

/// Save what the call returned and answer the data to print; `None` is a
/// call that returned nothing.
pub fn persist_result(
    endpoint: &EndpointSpec,
    result: CallResult,
    persist: &PersistOptions,
    writer: &mut Writer,
) -> CliResult<Option<Value>> {
    let (output_dir, session, request) = (persist.output_dir, persist.session, persist.request);
    let output_format = request_output_format(request);
    let value = match result {
        CallResult::Undefined => return Ok(None),
        CallResult::Binary(bytes) => {
            return persist_binary(endpoint, &bytes, output_dir, output_format, &session.cwd)
                .map(Some);
        }
        CallResult::Value(value) => value,
    };
    let walkable = value.is_object() || value.is_array();
    if !walkable || LINK_URL_PROVIDERS.contains(&endpoint.provider.as_str()) {
        return Ok(Some(value));
    }
    let options = DownloadOptions {
        stall_timeout_ms: DOWNLOAD_STALL_TIMEOUT_MS,
        gcs_auth_token: gcs_auth_token(&endpoint.provider, &session.env),
        output_format: output_format
            .filter(|format| !format.is_empty())
            .map(str::to_string),
        cwd: session.cwd.clone(),
    };
    let base_hint = format!("{}__{}", endpoint.provider, endpoint.dot_path);
    // The downloads run at once; their lines take turns.
    let lines = Mutex::new(writer);
    let log = |url: &str, outcome: CallOutcome, elapsed_ms: u128| {
        if let (Some(verbose), Ok(mut writer)) = (persist.verbose, lines.lock()) {
            writer.err(&verbose.line("GET", url, outcome, elapsed_ms));
        }
    };
    Ok(Some(download_urls_in_result(
        value, output_dir, &base_hint, &options, &log,
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_google_is_sent_its_token() {
        let env = Env::from_pairs([("GOOGLE_OAUTH_TOKEN", "test-token")]);
        assert_eq!(
            gcs_auth_token("google", &env).as_deref(),
            Some("test-token")
        );
        assert_eq!(gcs_auth_token("flow2api", &env), None);
        let empty = Env::from_pairs([("GOOGLE_OAUTH_TOKEN", "")]);
        assert_eq!(gcs_auth_token("google", &empty), None);
        assert_eq!(gcs_auth_token("google", &Env::default()), None);
    }
}
