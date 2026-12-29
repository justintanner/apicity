//! `apicity har report`: what recorded calls teach about the endpoints they
//! went to. Port of `har-report.ts`.

mod bodies;
mod defaults;
mod drift;
mod errors;
mod local;
mod record;
mod render;
mod schema;
mod shape;
mod too_loose;
mod too_strict;
mod validation;
mod volume;

use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::path::Path;

use apicity_har::js::json::cmp_utf16;
use indexmap::IndexMap;
use serde::Serialize;

use crate::catalog::all_endpoints;
use crate::envelope::Writer;
use crate::errors::{CliError, CliResult};
use crate::har::arguments::{read_arguments, HarArguments};
use crate::har::corpus::{
    load_corpus, row_key, Call, Corpus, Inputs, LoadOptions, Rows, Unmatched, Unresolved,
};
use crate::har::report::drift::successful_responses;
use crate::har::report::record::{record, variant_of, EndpointRecord};
use crate::har::report::render::render_report;
use crate::har::report::schema::{SchemaInfo, Variant};
use crate::har::report::volume::Outcomes;
use crate::har::reports::{
    keeps_provider, print_json, read_corpus, read_providers, read_since, report_json,
};
use crate::har::values::{compare_optional, sorted_unique};
use crate::session::Session;

const VALUE_FLAGS: [&str; 4] = ["provider", "endpoint", "since", "baseline"];
const SWITCHES: [&str; 2] = ["json", "no-baseline"];
/// The baseline inside a checkout of this repository, and the file that
/// tells such a checkout from any other folder.
const COMMITTED_RECORDINGS: &str = "tests/recordings";
const CATALOG_FILE: &str = "scripts/endpoint-docs.tsv";

#[derive(Debug, Clone, Serialize)]
struct Filters {
    providers: Option<Vec<String>>,
    endpoint: Option<String>,
    since: Option<String>,
}

impl Filters {
    fn has_provider(&self, provider: Option<&str>) -> bool {
        keeps_provider(self.providers.as_deref(), provider)
    }

    fn keeps(&self, call: &Call) -> bool {
        self.has_provider(Some(&call.endpoint.provider))
            && self
                .endpoint
                .as_ref()
                .is_none_or(|wanted| *wanted == call.endpoint.dot_path)
    }
}

/// The recordings answers are compared with.
#[derive(Debug, Clone, Serialize)]
struct BaselineSummary {
    source: &'static str,
    path: Option<String>,
    files: usize,
    responses: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Summary {
    endpoints: usize,
    records: usize,
    calls: usize,
    outcomes: Outcomes,
    primary_exchanges: usize,
    auxiliary_exchanges: usize,
    unmatched_exchanges: usize,
    unresolved_calls: usize,
}

/// The machine contract of `har report --json`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HarReport {
    schema_version: u32,
    filters: Filters,
    baseline: BaselineSummary,
    inputs: Inputs,
    summary: Summary,
    endpoints: Vec<EndpointRecord>,
    unmatched: Vec<Unmatched>,
    unresolved_calls: Vec<Unresolved>,
}

/// The committed calls of every endpoint, by its catalog row.
fn by_endpoint(calls: &[Call]) -> HashMap<String, Vec<&Call>> {
    let mut found: HashMap<String, Vec<&Call>> = HashMap::new();
    for call in calls {
        found.entry(row_key(call.endpoint)).or_default().push(call);
    }
    found
}

fn compare_records(left: &EndpointRecord, right: &EndpointRecord) -> Ordering {
    let value = |record: &EndpointRecord| {
        record
            .variant
            .as_ref()
            .map(|variant: &Variant| variant.value.clone())
    };
    cmp_utf16(&left.provider, &right.provider)
        .then_with(|| cmp_utf16(&left.dot_path, &right.dot_path))
        .then_with(|| cmp_utf16(&left.method, &right.method))
        .then_with(|| compare_optional(value(left).as_deref(), value(right).as_deref()))
}

/// One record for every endpoint that was called, and every variant of it.
fn records(
    corpus: &Corpus,
    baseline: Option<&Corpus>,
    filters: &Filters,
    rows: &Rows,
) -> Vec<EndpointRecord> {
    let committed = baseline.map(|baseline| by_endpoint(&baseline.calls));
    let mut groups: IndexMap<(String, Option<Variant>), Vec<&Call>> = IndexMap::new();
    for call in corpus.calls.iter().filter(|call| filters.keeps(call)) {
        let variant = variant_of(call, &SchemaInfo::of(call.endpoint));
        groups
            .entry((row_key(call.endpoint), variant))
            .or_default()
            .push(call);
    }
    let of_endpoint = |key: &String| {
        let committed = committed.as_ref()?;
        Some(committed.get(key).map_or(&[] as &[&Call], Vec::as_slice))
    };
    let mut records: Vec<EndpointRecord> = groups
        .iter()
        .map(|((key, _), calls)| record(calls, of_endpoint(key), rows))
        .collect();
    records.sort_by(compare_records);
    records
}

/// The exchanges no endpoint claims, the same ones counted together.
fn merged_unmatched(found: Vec<Unmatched>, filters: &Filters) -> Vec<Unmatched> {
    let mut merged: IndexMap<(String, String, String, Option<String>), Unmatched> = IndexMap::new();
    let is_wanted = |exchange: &Unmatched| {
        filters.endpoint.is_none() && filters.has_provider(exchange.provider_hint.as_deref())
    };
    for exchange in found.into_iter().filter(is_wanted) {
        let Unmatched {
            method,
            url,
            provider_hint,
            count,
        } = exchange.clone();
        let known = merged.entry((url.host, url.path, method, provider_hint));
        known
            .and_modify(|known| known.count += count)
            .or_insert(exchange);
    }
    let mut merged: Vec<Unmatched> = merged.into_values().collect();
    merged.sort_by(|left, right| {
        cmp_utf16(&left.url.host, &right.url.host)
            .then_with(|| cmp_utf16(&left.url.path, &right.url.path))
            .then_with(|| cmp_utf16(&left.method, &right.method))
            .then_with(|| {
                compare_optional(
                    left.provider_hint.as_deref(),
                    right.provider_hint.as_deref(),
                )
            })
    });
    merged
}

/// The captured calls no endpoint can be told for, the same counted together.
fn merged_unresolved(found: Vec<Unresolved>, filters: &Filters) -> Vec<Unresolved> {
    let mut merged: IndexMap<(String, String, &'static str), Unresolved> = IndexMap::new();
    let is_wanted = |call: &Unresolved| {
        filters.endpoint.is_none() && filters.has_provider(Some(&call.provider))
    };
    for call in found.into_iter().filter(is_wanted) {
        let known = merged
            .entry((call.provider.clone(), call.endpoint.clone(), call.reason))
            .or_insert_with(|| Unresolved {
                count: 0,
                files: Vec::new(),
                ..call.clone()
            });
        known.count += call.count;
        known.files = sorted_unique(known.files.iter().chain(&call.files).map(String::as_str));
    }
    let mut merged: Vec<Unresolved> = merged.into_values().collect();
    merged.sort_by(|left, right| {
        cmp_utf16(&left.provider, &right.provider)
            .then_with(|| cmp_utf16(&left.endpoint, &right.endpoint))
            .then_with(|| cmp_utf16(left.reason, right.reason))
    });
    merged
}

fn summary_of(
    endpoints: &[EndpointRecord],
    unmatched: &[Unmatched],
    unresolved: &[Unresolved],
) -> Summary {
    let rows: HashSet<(&str, &str, &str)> = endpoints
        .iter()
        .map(|record| (&*record.provider, &*record.method, &*record.dot_path))
        .collect();
    let volumes = || endpoints.iter().map(|record| &record.volume);
    Summary {
        endpoints: rows.len(),
        records: endpoints.len(),
        calls: volumes().map(|volume| volume.calls).sum(),
        outcomes: volumes()
            .map(|volume| volume.outcomes)
            .fold(Outcomes::default(), Outcomes::plus),
        primary_exchanges: volumes().map(|volume| volume.exchanges.primary).sum(),
        auxiliary_exchanges: volumes().map(|volume| volume.exchanges.auxiliary).sum(),
        unmatched_exchanges: unmatched.iter().map(|exchange| exchange.count).sum(),
        unresolved_calls: unresolved.iter().map(|call| call.count).sum(),
    }
}

/// Which recordings to compare with: `--baseline`, or the committed ones of
/// a checkout this runs in, or none.
fn baseline_choice(named: Option<&String>, is_refused: bool) -> (&'static str, Option<String>) {
    let is_checkout = || {
        [COMMITTED_RECORDINGS, CATALOG_FILE]
            .iter()
            .all(|path| Path::new(path).exists())
    };
    match named {
        Some(path) => ("flag", Some(path.clone())),
        None if !is_refused && is_checkout() => ("default", Some(COMMITTED_RECORDINGS.to_string())),
        None => ("none", None),
    }
}

/// The baseline, without the files the report itself is about.
fn load_baseline(path: Option<&String>, corpus: &Corpus, rows: &Rows) -> CliResult<Option<Corpus>> {
    let Some(path) = path else {
        return Ok(None);
    };
    let options = LoadOptions {
        since: None,
        is_scrubbed: true,
        exclude: corpus.real_paths.clone(),
    };
    load_corpus(std::slice::from_ref(path), rows, &options).map(Some)
}

fn build_report(
    corpus: Corpus,
    baseline: Option<Corpus>,
    choice: (&'static str, Option<String>),
    filters: Filters,
    rows: &Rows,
) -> HarReport {
    let endpoints = records(&corpus, baseline.as_ref(), &filters, rows);
    let unmatched = merged_unmatched(corpus.unmatched, &filters);
    let unresolved_calls = merged_unresolved(corpus.unresolved, &filters);
    let committed: Vec<&Call> = baseline
        .iter()
        .flat_map(|baseline| &baseline.calls)
        .collect();
    let (source, path) = choice;
    HarReport {
        schema_version: 1,
        filters,
        baseline: BaselineSummary {
            source,
            path,
            files: baseline
                .as_ref()
                .map_or(0, |baseline| baseline.inputs.files),
            responses: successful_responses(&committed).len(),
        },
        inputs: corpus.inputs,
        summary: summary_of(&endpoints, &unmatched, &unresolved_calls),
        endpoints,
        unmatched,
        unresolved_calls,
    }
}

/// `apicity har report <path>...`.
pub fn run_har_report(args: &[String], writer: &mut Writer, session: &Session) -> CliResult<i32> {
    let HarArguments {
        values,
        switches,
        paths,
    } = read_arguments(args, &VALUE_FLAGS, &SWITCHES)?;
    if paths.is_empty() {
        return Err(CliError::usage("har report needs one or more paths"));
    }
    let is_refused = switches.contains("no-baseline");
    if is_refused && values.contains_key("baseline") {
        return Err(CliError::usage(
            "--baseline and --no-baseline are mutually exclusive",
        ));
    }
    let since = read_since(values.get("since"))?;
    let rows = Rows::new(&all_endpoints());
    let filters = Filters {
        providers: read_providers(values.get("provider"), &rows)?,
        endpoint: values.get("endpoint").cloned(),
        since,
    };
    let corpus = read_corpus(&paths, &rows, filters.since.as_deref())?;
    let choice = baseline_choice(values.get("baseline"), is_refused);
    let baseline = load_baseline(choice.1.as_ref(), &corpus, &rows)?;
    let report = report_json(&build_report(corpus, baseline, choice, filters, &rows))?;
    if switches.contains("json") {
        return Ok(print_json(&report, writer, session));
    }
    writer.out(&render_report(&report));
    Ok(0)
}
