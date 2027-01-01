//! Section 4: requests that worked and the schema would have refused, or
//! that hold keys the schema does not name.

use apicity_core::json::js_coerce;
use apicity_har::js::json::cmp_utf16;
use indexmap::{IndexMap, IndexSet};
use serde::Serialize;
use serde_json::{json, Value};

use crate::har::report::bodies::Body;
use crate::har::report::schema::unknown_keys;
use crate::har::report::shape::{
    at_path, canonical, path_name, sanitize, value_list, Availability, Step, ValueList,
};
use crate::har::report::validation::FoundIssue;

/// How many allowed values are listed.
const LISTED_ALLOWED: usize = 50;

#[derive(Debug, Clone, Serialize)]
pub struct IssueCount {
    code: String,
    path: String,
    message: String,
    count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnknownKey {
    path: String,
    count: usize,
    accepted_by_schema: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct UnknownKeys {
    #[serde(flatten)]
    availability: Availability,
    keys: Vec<UnknownKey>,
}

/// Values a list of allowed ones does not have.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutsideEnum {
    path: String,
    allowed: Vec<Value>,
    allowed_count: usize,
    #[serde(flatten)]
    seen: ValueList,
}

/// Numbers beyond a limit.
#[derive(Debug, Clone, Serialize)]
pub struct OutsideRange {
    path: String,
    minimum: Option<Value>,
    maximum: Option<Value>,
    inclusive: bool,
    #[serde(flatten)]
    seen: ValueList,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TooStrict {
    #[serde(flatten)]
    pub availability: Availability,
    checked: usize,
    rejected: usize,
    safe_parse_errors: usize,
    placeholder_issues: usize,
    issues: Vec<IssueCount>,
    unknown_keys: UnknownKeys,
    values_outside_enum: Vec<OutsideEnum>,
    values_outside_range: Vec<OutsideRange>,
}

/// A rule and every value that broke it.
struct Broken<'a, Rule> {
    rule: Rule,
    values: Vec<Option<&'a Value>>,
}

type Rules<'a, Rule> = IndexMap<String, Broken<'a, Rule>>;

fn note<'a, Rule>(rules: &mut Rules<'a, Rule>, key: String, rule: Rule, value: Option<&'a Value>) {
    rules
        .entry(key)
        .or_insert_with(|| Broken {
            rule,
            values: Vec::new(),
        })
        .values
        .push(value);
}

struct EnumRule {
    path: String,
    allowed: Vec<Value>,
}

struct RangeRule {
    path: String,
    minimum: Option<Value>,
    maximum: Option<Value>,
    is_inclusive: bool,
}

/// What the successful requests add up to.
#[derive(Default)]
struct Tally<'a> {
    checked: usize,
    rejected: usize,
    /// Requests the check itself failed on.
    failed_checks: usize,
    placeholder_issues: usize,
    issues: IndexMap<String, IssueCount>,
    unknown: IndexMap<String, UnknownKey>,
    enums: Rules<'a, EnumRule>,
    ranges: Rules<'a, RangeRule>,
}

/// The keys an issue says the schema does not have, by their paths.
fn unrecognized(found: &FoundIssue) -> Vec<String> {
    if found.issue.code() != "unrecognized_keys" {
        return Vec::new();
    }
    let keys = found
        .issue
        .get("keys")
        .and_then(Value::as_array)
        .into_iter()
        .flatten();
    keys.map(|key| {
        let path: Vec<Step> = found
            .path
            .iter()
            .cloned()
            .chain([Step::Key(js_coerce(key))])
            .collect();
        path_name(&path)
    })
    .collect()
}

/// The list of allowed values an issue is about.
fn enum_rule(found: &FoundIssue) -> Option<EnumRule> {
    let allowed = found.issue.get("values")?.as_array()?.clone();
    (found.issue.code() == "invalid_value").then(|| EnumRule {
        path: path_name(&found.path),
        allowed,
    })
}

/// The limits of a number an issue is about.
fn range_rule(found: &FoundIssue) -> Option<RangeRule> {
    let issue = &found.issue;
    let is_limit = ["too_big", "too_small"].contains(&issue.code());
    let origin = issue.get("origin").and_then(Value::as_str)?;
    let limit = |name: &str| issue.get(name).filter(|limit| limit.is_number()).cloned();
    (is_limit && ["number", "int", "bigint"].contains(&origin)).then(|| RangeRule {
        path: path_name(&found.path),
        minimum: limit("minimum"),
        maximum: limit("maximum"),
        is_inclusive: issue.get("inclusive") != Some(&Value::Bool(false)),
    })
}

impl<'a> Tally<'a> {
    fn add_issue(&mut self, found: &FoundIssue, body: &'a Value) {
        let (code, message) = (found.issue.code(), found.issue.message());
        let path = path_name(&found.path);
        let key = canonical(&json!([code, path, message]));
        let issue = self.issues.entry(key).or_insert_with(|| IssueCount {
            code: code.to_string(),
            path,
            message: message.to_string(),
            count: 0,
        });
        issue.count += 1;
        let value = at_path(body, &found.path);
        if let Some(rule) = enum_rule(found) {
            let key = canonical(&json!([rule.path, rule.allowed]));
            note(&mut self.enums, key, rule, value);
        }
        if let Some(rule) = range_rule(found) {
            let limits = json!([rule.path, rule.minimum, rule.maximum, rule.is_inclusive]);
            note(&mut self.ranges, canonical(&limits), rule, value);
        }
    }

    fn add_unknown(&mut self, path: String, is_accepted: bool) {
        let key = self.unknown.entry(path.clone()).or_insert(UnknownKey {
            path,
            count: 0,
            accepted_by_schema: 0,
        });
        key.count += 1;
        key.accepted_by_schema += usize::from(is_accepted);
    }

    fn add(&mut self, body: &'a Body, node: Option<&Value>) {
        let Some(validation) = &body.validation else {
            self.failed_checks += 1;
            return;
        };
        self.checked += 1;
        self.placeholder_issues += validation.placeholders;
        self.rejected += usize::from(!validation.is_accepted());
        let named = node
            .map(|node| unknown_keys(&body.value, node))
            .unwrap_or_default();
        let mut unknown: IndexSet<String> = named.into_iter().collect();
        for found in &validation.issues {
            self.add_issue(found, &body.value);
            unknown.extend(unrecognized(found));
        }
        for path in unknown {
            self.add_unknown(path, validation.is_accepted());
        }
    }
}

fn sorted_by_path<Row>(mut rows: Vec<Row>, path: impl Fn(&Row) -> &str) -> Vec<Row> {
    rows.sort_by(|left, right| cmp_utf16(path(left), path(right)));
    rows
}

fn sorted_issues(issues: IndexMap<String, IssueCount>) -> Vec<IssueCount> {
    let mut issues: Vec<IssueCount> = issues.into_values().collect();
    issues.sort_by(|left, right| {
        right
            .count
            .cmp(&left.count)
            .then_with(|| cmp_utf16(&left.path, &right.path))
            .then_with(|| cmp_utf16(&left.code, &right.code))
            .then_with(|| cmp_utf16(&left.message, &right.message))
    });
    issues
}

fn outside_enum(Broken { rule, values }: Broken<EnumRule>) -> OutsideEnum {
    OutsideEnum {
        path: rule.path,
        allowed: rule
            .allowed
            .iter()
            .take(LISTED_ALLOWED)
            .map(sanitize)
            .collect(),
        allowed_count: rule.allowed.len(),
        seen: value_list(values),
    }
}

fn outside_range(Broken { rule, values }: Broken<RangeRule>) -> OutsideRange {
    OutsideRange {
        path: rule.path,
        minimum: rule.minimum,
        maximum: rule.maximum,
        inclusive: rule.is_inclusive,
        seen: value_list(values),
    }
}

/// `unavailable` says why nothing can be checked, `opaque` why the schema's
/// keys cannot be known.
pub fn too_strict(
    bodies: &[Body],
    node: Option<&Value>,
    unavailable: Option<&str>,
    opaque: Option<&str>,
) -> TooStrict {
    let mut tally = Tally::default();
    let is_checkable = unavailable.is_none();
    for body in bodies.iter().filter(|body| body.is_success && is_checkable) {
        tally.add(body, node);
    }
    let enums = tally.enums.into_values().map(outside_enum).collect();
    let ranges = tally.ranges.into_values().map(outside_range).collect();
    TooStrict {
        availability: Availability::unless(unavailable),
        checked: tally.checked,
        rejected: tally.rejected,
        safe_parse_errors: tally.failed_checks,
        placeholder_issues: tally.placeholder_issues,
        issues: sorted_issues(tally.issues),
        unknown_keys: UnknownKeys {
            availability: Availability::unless(opaque),
            keys: sorted_by_path(tally.unknown.into_values().collect(), |key| &key.path),
        },
        values_outside_enum: sorted_by_path(enums, |row: &OutsideEnum| &row.path),
        values_outside_range: sorted_by_path(ranges, |row: &OutsideRange| &row.path),
    }
}
