//! `har report` for a reader: Markdown drawn from the JSON report, so the
//! two cannot disagree.

use serde_json::{json, Value};

use crate::har::table::{table, Cell};
use crate::json_text::{compact, pretty};

/// How many files a list shows. The JSON report names them all.
const LISTED_FILES: usize = 5;

const SUMMARY_COLUMNS: [&str; 14] = [
    "Endpoint",
    "Variant",
    "Calls",
    "OK",
    "Provider errors",
    "Local errors",
    "Network errors",
    "p50 ms",
    "p95 ms",
    "Error groups",
    "Too loose",
    "Too strict",
    "Unknown keys",
    "Drift",
];

fn text<'a>(value: &'a Value, pointer: &str) -> &'a str {
    value
        .pointer(pointer)
        .and_then(Value::as_str)
        .unwrap_or_default()
}

fn number(value: &Value, pointer: &str) -> Option<f64> {
    value.pointer(pointer).and_then(Value::as_f64)
}

fn count(value: &Value, pointer: &str) -> usize {
    value
        .pointer(pointer)
        .and_then(Value::as_u64)
        .map_or(0, |count| count as usize)
}

fn list<'a>(value: &'a Value, pointer: &str) -> &'a [Value] {
    value
        .pointer(pointer)
        .and_then(Value::as_array)
        .map_or(&[], Vec::as_slice)
}

fn endpoint_name(record: &Value) -> String {
    let part = |pointer| text(record, pointer);
    format!(
        "{} {} {}",
        part("/provider"),
        part("/method"),
        part("/dotPath")
    )
}

fn variant_name(record: &Value) -> Option<String> {
    let variant = record
        .get("variant")
        .filter(|variant| variant.is_object())?;
    Some(format!(
        "{}={}",
        text(variant, "/key"),
        text(variant, "/value")
    ))
}

/// The three lists of section 6.
fn drift_size(record: &Value) -> usize {
    ["newKeys", "missingKeys", "typeChanges"]
        .iter()
        .map(|name| list(record, &format!("/responseDrift/{name}")).len())
        .sum()
}

fn summary_row(record: &Value) -> Vec<Cell> {
    let has_drift = record.pointer("/responseDrift/available") == Some(&Value::Bool(true));
    let too_loose = list(record, "/schemaTooLoose/groups").iter();
    vec![
        endpoint_name(record).into(),
        variant_name(record)
            .unwrap_or_else(|| "—".to_string())
            .into(),
        count(record, "/volume/calls").into(),
        count(record, "/volume/outcomes/ok").into(),
        count(record, "/volume/outcomes/provider_error").into(),
        count(record, "/volume/outcomes/local_error").into(),
        count(record, "/volume/outcomes/network_error").into(),
        number(record, "/volume/latencyMs/p50").into(),
        number(record, "/volume/latencyMs/p95").into(),
        list(record, "/providerErrors/groups").len().into(),
        too_loose
            .map(|group| count(group, "/count"))
            .sum::<usize>()
            .into(),
        count(record, "/schemaTooStrict/rejected").into(),
        list(record, "/schemaTooStrict/unknownKeys/keys")
            .len()
            .into(),
        has_drift.then(|| drift_size(record)).into(),
    ]
}

/// A value fit for prose: long file lists cut, the root path named.
fn shortened(value: &Value, key: &str) -> Value {
    match value {
        Value::String(text) if key == "path" && text.is_empty() => Value::from("(root)"),
        Value::Array(files) if key == "files" && files.len() > LISTED_FILES => {
            let more = Value::from(format!("and {} more", files.len() - LISTED_FILES));
            files
                .iter()
                .take(LISTED_FILES)
                .cloned()
                .chain([more])
                .collect()
        }
        Value::Array(items) => items.iter().map(|item| shortened(item, "")).collect(),
        Value::Object(map) => {
            let members = map
                .iter()
                .map(|(key, value)| (key.clone(), shortened(value, key)));
            Value::Object(members.collect())
        }
        other => other.clone(),
    }
}

/// A part of the report under a title of its own.
struct Section<'a> {
    title: &'a str,
    /// Why there is nothing to say, if so.
    reason: Option<&'a str>,
    /// Numbers that come before the findings.
    totals: Option<Value>,
    findings: &'a [Value],
}

/// Why a part of the report is missing.
fn reason(value: &Value) -> Option<&str> {
    let is_available = value.get("available") != Some(&Value::Bool(false));
    (!is_available).then(|| text(value, "/reason"))
}

#[derive(Default)]
struct Page {
    lines: Vec<String>,
}

impl Page {
    fn add(&mut self, lines: &[&str]) {
        self.lines.extend(lines.iter().map(|line| line.to_string()));
    }

    fn add_json(&mut self, value: &Value) {
        self.add(&["```json", &pretty(&shortened(value, "")), "```"]);
    }

    fn add_section(&mut self, section: Section) {
        self.add(&["", section.title, ""]);
        if let Some(reason) = section.reason {
            return self.add(&[&format!("not available ({reason})")]);
        }
        if let Some(totals) = &section.totals {
            self.add_json(totals);
        }
        match section.findings.is_empty() {
            true => self.add(&["none"]),
            false => self.add_json(&Value::from(section.findings.to_vec())),
        }
    }

    /// A list of the report as a section, `value` saying if there is one.
    fn add_list(&mut self, title: &str, value: &Value, name: &str) {
        let findings = list(value, name);
        self.add_section(Section {
            title,
            reason: reason(value),
            totals: None,
            findings,
        });
    }

    fn add_volume(&mut self, volume: &Value) {
        self.add(&["", "### 1. Volume", ""]);
        self.add_json(volume);
        if let Some(reason) = reason(&volume["polls"]) {
            self.add(&[&format!("Poll repeats: not available ({reason})")]);
        }
    }

    fn add_schema_fit(&mut self, record: &Value) {
        let loose = &record["schemaTooLoose"];
        self.add_section(Section {
            title: "### 3. Schema too loose",
            reason: reason(loose),
            totals: Some(json!({
                "checked": loose["checked"],
                "rejectedBySchema": loose["rejectedBySchema"],
            })),
            findings: list(loose, "/groups"),
        });
        let strict = &record["schemaTooStrict"];
        self.add_section(Section {
            title: "### 4. Schema too strict",
            reason: reason(strict),
            totals: Some(json!({
                "checked": strict["checked"],
                "rejected": strict["rejected"],
                "safeParseErrors": strict["safeParseErrors"],
                "placeholderIssues": strict["placeholderIssues"],
            })),
            findings: list(strict, "/issues"),
        });
        if reason(strict).is_none() {
            self.add_list("Unknown keys", &strict["unknownKeys"], "/keys");
            self.add_json(&json!({
                "valuesOutsideEnum": strict["valuesOutsideEnum"],
                "valuesOutsideRange": strict["valuesOutsideRange"],
            }));
        }
    }

    fn add_record(&mut self, record: &Value) {
        let variant = variant_name(record).map_or(String::new(), |name| format!(" [{name}]"));
        self.add(&["", &format!("## {}{variant}", endpoint_name(record))]);
        self.add_volume(&record["volume"]);
        self.add_list(
            "### 2. Provider errors",
            &record["providerErrors"],
            "/groups",
        );
        self.add_schema_fit(record);
        self.add(&["", "### 5. Defaults"]);
        let defaults = &record["defaults"];
        self.add_list("Schema defaults", &defaults["schemaDefaults"], "/fields");
        self.add_list(
            "Factory defaults sent",
            &defaults["factoryDefaults"],
            "/fields",
        );
        let drift = std::slice::from_ref(&record["responseDrift"]);
        self.add_section(Section {
            title: "### 6. Response drift",
            reason: reason(&drift[0]),
            totals: None,
            findings: if drift_size(record) > 0 { drift } else { &[] },
        });
        self.add_list("### 7. Local failures", &record["localFailures"], "/groups");
    }
}

fn inputs_line(report: &Value) -> String {
    let inputs = |name: &str| count(report, &format!("/inputs/{name}"));
    let baseline = report.pointer("/baseline/path").and_then(Value::as_str);
    format!(
        "Inputs: {} files ({} annotated, {} legacy), {} entries, {} unreadable. \
         Baseline: {}. Filters: {}.",
        inputs("files"),
        inputs("annotatedFiles"),
        inputs("legacyFiles"),
        inputs("entries"),
        list(report, "/inputs/unreadable").len(),
        baseline.unwrap_or("none"),
        compact(&report["filters"]),
    )
}

/// The report as Markdown.
pub fn render_report(report: &Value) -> String {
    let records = list(report, "/endpoints");
    let rows: Vec<Vec<Cell>> = records.iter().map(summary_row).collect();
    let mut page = Page::default();
    page.add(&[
        "# apicity har report",
        "",
        &inputs_line(report),
        "",
        "## Summary",
        "",
    ]);
    page.add(&[&table(&SUMMARY_COLUMNS, &rows)]);
    for record in records {
        page.add_record(record);
    }
    page.add_list("## Unmatched exchanges", report, "/unmatched");
    page.add_list("## Unresolved calls", report, "/unresolvedCalls");
    page.add_list("## Skipped files", report, "/inputs/unreadable");
    page.lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_file_list_is_cut_and_the_root_is_named() {
        let files: Vec<String> = (1..=7).map(|index| format!("{index}.har")).collect();
        let value = json!({"path": "", "files": files, "other": {"files": ["a"], "path": "x"}});
        let expected = json!({
            "path": "(root)",
            "files": ["1.har", "2.har", "3.har", "4.har", "5.har", "and 2 more"],
            "other": {"files": ["a"], "path": "x"},
        });
        assert_eq!(shortened(&value, ""), expected);
    }

    #[test]
    fn a_section_says_what_it_found_or_why_it_could_not_look() {
        let mut page = Page::default();
        let missing = json!({"available": false, "reason": "no baseline", "groups": []});
        page.add_list("## A", &missing, "/groups");
        page.add_list("## B", &json!({"groups": []}), "/groups");
        let expected = [
            "",
            "## A",
            "",
            "not available (no baseline)",
            "",
            "## B",
            "",
            "none",
        ];
        assert_eq!(page.lines, expected);
    }
}
