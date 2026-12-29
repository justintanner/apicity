//! `har cost` for a reader: three Markdown tables.

use apicity_core::json::f64_to_js_string;

use crate::har::cost::corrections::Proposal;
use crate::har::cost::groups::CostGroup;
use crate::har::cost::numbers::significant;
use crate::har::cost::{tolerance_text, CostReport};
use crate::har::table::{table, Cell};

const ESTIMATE_COLUMNS: [&str; 13] = [
    "Endpoint",
    "Model",
    "Calls",
    "Settled",
    "Quoted USD",
    "Recomputed USD",
    "Paid USD",
    "List USD",
    "Basis",
    "Ratio p50",
    "Ratio p95",
    "Verdicts",
    "Captured before rate",
];

/// The columns of the usage table and the unit each one adds up.
const USAGE_COLUMNS: [(&str, &str); 10] = [
    ("Input tokens", "inputTokens"),
    ("Output tokens", "outputTokens"),
    ("Cache read", "cacheReadInputTokens"),
    ("Cache write", "cacheWriteInputTokens"),
    ("Cache write 1h", "cacheWrite1hInputTokens"),
    ("Reasoning", "reasoningTokens"),
    ("Characters", "characters"),
    ("Seconds", "seconds"),
    ("Credits", "credits"),
    ("Billable units", "billableUnits"),
];

const CORRECTION_COLUMNS: [&str; 8] = [
    "Provider",
    "Pricing key",
    "Field",
    "Current",
    "Implied",
    "Unit",
    "Calls",
    "Files",
];

const ESTIMATE_NOTE: &str = "Ratio and verdicts compare each call's quote, or the recomputed figure when no quote was stored, with its actual at list price. A recomputed token figure counts input at chars/4, so its ratio measures that heuristic, not a rate. Paid USD, list USD and usage read settled calls only. USD cells show (calls).";

fn label(group: &CostGroup) -> String {
    format!("{} {} {}", group.provider, group.method, group.endpoint)
}

fn model_cell(group: &CostGroup) -> Cell {
    group.model.as_deref().unwrap_or("—").into()
}

fn counts(named: &[(&str, usize)]) -> String {
    let present: Vec<String> = named
        .iter()
        .filter(|(_, count)| *count > 0)
        .map(|(name, count)| format!("{name} {count}"))
        .collect();
    match present.is_empty() {
        true => "—".to_string(),
        false => present.join(", "),
    }
}

/// A figure beside how many calls it covers, as columns can cover different
/// calls.
fn usd(calls: usize, value: f64) -> Cell {
    let text = || format!("{} ({calls})", f64_to_js_string(significant(value)));
    (calls > 0).then(text).into()
}

fn estimate_row(group: &CostGroup) -> Vec<Cell> {
    let actual = &group.actual;
    vec![
        label(group).into(),
        model_cell(group),
        group.calls.into(),
        group.settled_calls.into(),
        usd(group.quoted.calls, group.quoted.usd),
        usd(group.recomputed.calls, group.recomputed.usd),
        usd(actual.calls, actual.usd),
        usd(actual.calls, actual.list_usd),
        counts(&actual.basis.named()).into(),
        group.ratio.p50.into(),
        group.ratio.p95.into(),
        counts(&group.verdicts.named()).into(),
        group.captured_before_rate.into(),
    ]
}

fn usage_table(groups: &[CostGroup]) -> String {
    let mut headers = vec!["Endpoint", "Model"];
    headers.extend(USAGE_COLUMNS.iter().map(|(header, _)| *header));
    let row = |group: &CostGroup| {
        let mut cells = vec![label(group).into(), model_cell(group)];
        cells.extend(
            USAGE_COLUMNS
                .iter()
                .map(|(_, unit)| group.usage.get(*unit).copied().into()),
        );
        cells
    };
    let used = groups.iter().filter(|group| !group.usage.is_empty());
    table(&headers, &used.map(row).collect::<Vec<Vec<Cell>>>())
}

fn correction_row(proposal: &Proposal) -> Vec<Cell> {
    vec![
        proposal.provider.as_str().into(),
        proposal.pricing_key.as_str().into(),
        proposal.field.as_str().into(),
        proposal.current.into(),
        proposal.implied.into(),
        proposal.unit.as_str().into(),
        proposal.calls.into(),
        proposal.files.join(", ").into(),
    ]
}

fn corrections_text(corrections: &[Proposal]) -> String {
    if corrections.is_empty() {
        return "None.".to_string();
    }
    let rows: Vec<Vec<Cell>> = corrections.iter().map(correction_row).collect();
    table(&CORRECTION_COLUMNS, &rows)
}

/// The whole report as Markdown.
pub fn render_cost(report: &CostReport) -> String {
    let (inputs, summary) = (&report.inputs, &report.summary);
    let estimates: Vec<Vec<Cell>> = report.groups.iter().map(estimate_row).collect();
    let lines = [
        "# apicity har cost".to_string(),
        String::new(),
        format!(
            "Inputs: {} files ({} annotated, {} legacy), {} unreadable, {} entries.",
            inputs.files,
            inputs.annotated_files,
            inputs.legacy_files,
            inputs.unreadable.len(),
            inputs.entries
        ),
        format!(
            "Calls: {}, {} settled, {} skipped. Unmatched exchanges: {}. Unresolved calls: {}.",
            summary.calls,
            summary.settled_calls,
            summary.skipped_calls,
            summary.unmatched_exchanges,
            summary.unresolved_calls
        ),
        format!("Verdict tolerance: {}.", tolerance_text(&report.filters)),
        String::new(),
        "## Estimate against actual".to_string(),
        String::new(),
        ESTIMATE_NOTE.to_string(),
        String::new(),
        table(&ESTIMATE_COLUMNS, &estimates),
        String::new(),
        "## Usage".to_string(),
        String::new(),
        usage_table(&report.groups),
        String::new(),
        "## Corrections".to_string(),
        String::new(),
        corrections_text(&report.corrections),
    ];
    lines.join("\n")
}
