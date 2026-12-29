//! What `har cost` and `har report` have in common: their filters, the
//! corpus they read and how they print what they found.

use serde::Serialize;
use serde_json::Value;

use crate::envelope::{success, OutputRule, SuccessExtras, Writer};
use crate::errors::{CliError, CliErrorCode, CliResult};
use crate::har::corpus::{load_corpus, Corpus, LoadOptions, Rows};
use crate::har::values::{sorted_unique, timestamp_of};
use crate::session::Session;

/// `--since` as a timestamp, or a refusal.
pub fn read_since(text: Option<&String>) -> CliResult<Option<String>> {
    match text {
        None => Ok(None),
        Some(text) => match timestamp_of(text) {
            Some(since) => Ok(Some(since)),
            None => Err(CliError::usage("--since needs an ISO date")),
        },
    }
}

/// `--provider a,b`: every name must be in the catalog.
pub fn read_providers(text: Option<&String>, rows: &Rows) -> CliResult<Option<Vec<String>>> {
    let providers = text.map(|text| sorted_unique(text.split(',')));
    let is_unknown = |name: &String| !rows.has_provider(name);
    if providers.iter().flatten().any(is_unknown) {
        return Err(CliError::usage("--provider names an unknown provider"));
    }
    Ok(providers)
}

/// Whether a `--provider` filter keeps something of this provider. One that
/// nobody knows passes only without a filter.
pub fn keeps_provider(wanted: Option<&[String]>, provider: Option<&str>) -> bool {
    wanted.is_none_or(|wanted| {
        provider.is_some_and(|provider| wanted.iter().any(|name| name == provider))
    })
}

/// The corpus of a report, which must hold at least one recording.
pub fn read_corpus(paths: &[String], rows: &Rows, since: Option<&str>) -> CliResult<Corpus> {
    let options = LoadOptions {
        since,
        ..LoadOptions::default()
    };
    let corpus = load_corpus(paths, rows, &options)?;
    if corpus.inputs.files == 0 {
        return Err(
            CliError::not_found("no readable HAR files").with_hint("extract archives first")
        );
    }
    Ok(corpus)
}

/// A report as JSON.
pub fn report_json(report: &impl Serialize) -> CliResult<Value> {
    serde_json::to_value(report)
        .map_err(|error| CliError::new(CliErrorCode::Api, error.to_string()))
}

/// The answer to `--json`. Without it a report is Markdown, piped or not.
pub fn print_json(report: &Value, writer: &mut Writer, session: &Session) -> i32 {
    let rule = OutputRule::new(true, false, session.stdout_is_tty);
    success(writer, &rule, Some(report), &SuccessExtras::default())
}
