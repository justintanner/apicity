//! `apicity har cost`: what recorded calls cost, beside what this build
//! would have said they cost. Port of `har-cost.ts`.

mod calls;
mod corrections;
mod groups;
mod numbers;
mod render;

use apicity_core::json::f64_to_js_string;
use apicity_cost::DEFAULT_TOLERANCE;
use serde::Serialize;

use crate::catalog::all_endpoints;
use crate::envelope::Writer;
use crate::errors::{CliError, CliResult};
use crate::har::arguments::{read_arguments, HarArguments};
use crate::har::corpus::{Corpus, Inputs, Rows};
use crate::har::cost::calls::{assemble_calls, cost_of, AssembledCall, CallCost};
use crate::har::cost::corrections::{proposals_from, Proposal};
use crate::har::cost::groups::{group_costs, CostGroup};
use crate::har::cost::render::render_cost;
use crate::har::reports::{
    keeps_provider, print_json, read_corpus, read_providers, read_since, report_json,
};
use crate::jstext::js_number_from_str;
use crate::session::Session;

const VALUE_FLAGS: [&str; 5] = ["provider", "endpoint", "model", "since", "tolerance"];

#[derive(Debug, Clone, Serialize)]
pub struct Filters {
    providers: Option<Vec<String>>,
    endpoint: Option<String>,
    model: Option<String>,
    since: Option<String>,
    tolerance: f64,
}

impl Filters {
    fn has_provider(&self, provider: Option<&str>) -> bool {
        keeps_provider(self.providers.as_deref(), provider)
    }

    fn keeps(&self, call: &AssembledCall) -> bool {
        self.has_provider(Some(&call.endpoint.provider))
            && self
                .endpoint
                .as_ref()
                .is_none_or(|wanted| *wanted == call.endpoint.dot_path)
    }

    fn keeps_model(&self, cost: &CallCost) -> bool {
        self.model.is_none() || self.model == cost.model
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Summary {
    groups: usize,
    calls: usize,
    settled_calls: usize,
    skipped_calls: usize,
    corrections: usize,
    unmatched_exchanges: usize,
    unresolved_calls: usize,
}

/// The machine contract of `har cost --json`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CostReport {
    schema_version: u32,
    filters: Filters,
    inputs: Inputs,
    summary: Summary,
    groups: Vec<CostGroup>,
    corrections: Vec<Proposal>,
}

/// `Number(text)` as a share, or a refusal.
fn read_tolerance(text: Option<&String>) -> CliResult<f64> {
    let tolerance = text.map_or(DEFAULT_TOLERANCE, |text| js_number_from_str(text));
    if !tolerance.is_finite() || tolerance < 0.0 {
        return Err(CliError::usage("--tolerance needs a non-negative number"));
    }
    Ok(tolerance)
}

/// How much of the corpus no call accounts for, filtered as `har report`
/// filters it so the two agree on one corpus.
fn left_over(corpus: &Corpus, filters: &Filters) -> (usize, usize) {
    if filters.endpoint.is_some() {
        return (0, 0);
    }
    let unmatched = corpus
        .unmatched
        .iter()
        .filter(|exchange| filters.has_provider(exchange.provider_hint.as_deref()))
        .count();
    let unresolved = corpus
        .unresolved
        .iter()
        .filter(|call| filters.has_provider(Some(&call.provider)))
        .count();
    (unmatched, unresolved)
}

fn build_report(corpus: Corpus, filters: Filters) -> CostReport {
    let (unmatched_exchanges, unresolved_calls) = left_over(&corpus, &filters);
    let Corpus { calls, inputs, .. } = corpus;
    let mut costs: Vec<CallCost> = Vec::new();
    let mut skipped_calls = 0;
    for call in assemble_calls(calls) {
        if !filters.keeps(&call) {
            continue;
        }
        match cost_of(call, filters.tolerance) {
            Ok(cost) if filters.keeps_model(&cost) => costs.push(cost),
            Ok(_) => {}
            Err(_) => skipped_calls += 1,
        }
    }
    let calls = costs.len();
    let (groups, votes) = group_costs(costs);
    let corrections = proposals_from(votes);
    CostReport {
        schema_version: 1,
        filters,
        inputs,
        summary: Summary {
            groups: groups.len(),
            calls,
            settled_calls: groups.iter().map(|group| group.settled_calls).sum(),
            skipped_calls,
            corrections: corrections.len(),
            unmatched_exchanges,
            unresolved_calls,
        },
        groups,
        corrections,
    }
}

/// `apicity har cost <path>...`.
pub fn run_har_cost(args: &[String], writer: &mut Writer, session: &Session) -> CliResult<i32> {
    let HarArguments {
        values,
        switches,
        paths,
    } = read_arguments(args, &VALUE_FLAGS, &["json"])?;
    if paths.is_empty() {
        return Err(CliError::usage("har cost needs one or more paths"));
    }
    let since = read_since(values.get("since"))?;
    let tolerance = read_tolerance(values.get("tolerance"))?;
    let rows = Rows::new(&all_endpoints());
    let filters = Filters {
        providers: read_providers(values.get("provider"), &rows)?,
        endpoint: values.get("endpoint").cloned(),
        model: values.get("model").cloned(),
        since,
        tolerance,
    };
    let corpus = read_corpus(&paths, &rows, filters.since.as_deref())?;
    let report = build_report(corpus, filters);
    if switches.contains("json") {
        return Ok(print_json(&report_json(&report)?, writer, session));
    }
    writer.out(&render_cost(&report));
    Ok(0)
}

/// The share a verdict allows, as the report prints it.
fn tolerance_text(filters: &Filters) -> String {
    f64_to_js_string(filters.tolerance)
}
