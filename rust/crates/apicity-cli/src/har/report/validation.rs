//! A request held against its endpoint's schema. Port of `flattenIssues`
//! and `validate` in `har-report-schema.ts`.

use apicity_core::EndpointSpec;
use apicity_spec::Issue;
use serde_json::Value;

use crate::har::report::schema::{selected_schema, SchemaInfo, Variant};
use crate::har::report::shape::{at_path, Step};
use crate::har::values::is_placeholder;

/// One thing wrong with a request, and where, seen from the request's root.
#[derive(Debug, Clone, PartialEq)]
pub struct FoundIssue {
    pub issue: Issue,
    pub path: Vec<Step>,
}

/// What the schema makes of one request.
#[derive(Debug, Clone, PartialEq)]
pub struct Validation {
    pub issues: Vec<FoundIssue>,
    /// Issues with a value the capture did not keep. They say nothing about
    /// the request that was sent.
    pub placeholders: usize,
}

impl Validation {
    pub fn is_accepted(&self) -> bool {
        self.issues.is_empty()
    }
}

/// Which alternative of the schema the request meant to be.
struct Choice {
    option: Option<usize>,
    option_count: usize,
    /// It named a variant the schema does not have.
    is_unknown: bool,
}

impl Choice {
    /// The alternative whose issues to report: the one the request chose, or
    /// the one with the fewest issues.
    fn branch(&self, path: &[Step], branches: &[Vec<Issue>]) -> usize {
        let chosen = self
            .option
            .filter(|_| path.is_empty() && branches.len() == self.option_count);
        let shortest = || {
            let lengths = branches.iter().map(Vec::len).enumerate();
            lengths
                .min_by_key(|(_, length)| *length)
                .map_or(0, |(index, _)| index)
        };
        chosen.unwrap_or_else(shortest)
    }
}

/// Replace a failed choice by the issues of one alternative. Their paths
/// start at the choice.
fn flatten(issues: Vec<Issue>, choice: &Choice, prefix: &[Step]) -> Vec<FoundIssue> {
    let mut found = Vec::new();
    for issue in issues {
        let own = issue.path().iter().filter_map(Step::read);
        let path: Vec<Step> = prefix.iter().cloned().chain(own).collect();
        let mut branches = issue.errors();
        let is_choice = issue.code() == "invalid_union" && !branches.is_empty();
        if !is_choice || (path.is_empty() && choice.is_unknown) {
            found.push(FoundIssue { issue, path });
            continue;
        }
        let branch = choice.branch(&path, &branches);
        found.extend(flatten(branches.swap_remove(branch), choice, &path));
    }
    found
}

/// Hold a request against its schema; `None` when that cannot be done.
pub fn validate(
    endpoint: &EndpointSpec,
    info: &SchemaInfo,
    body: &Value,
    variant: Option<&Variant>,
) -> Option<Validation> {
    let issues = apicity_spec::issues(endpoint, body)?;
    let option = selected_schema(info, variant).index;
    let choice = Choice {
        option,
        option_count: info.option_count(),
        is_unknown: variant.is_some() && option.is_none(),
    };
    Some(without_placeholders(body, flatten(issues, &choice, &[])))
}

fn without_placeholders(body: &Value, all: Vec<FoundIssue>) -> Validation {
    let is_about_the_request =
        |found: &FoundIssue| !at_path(body, &found.path).is_some_and(is_placeholder);
    let (issues, placeholders): (Vec<_>, Vec<_>) = all.into_iter().partition(is_about_the_request);
    Validation {
        issues,
        placeholders: placeholders.len(),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn issues(value: Value) -> Vec<Issue> {
        value
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Issue::from_value)
            .collect()
    }

    /// A choice between two: the first alternative has two issues, the
    /// second one.
    fn failed_choice(path: Value) -> Vec<Issue> {
        let missing = |key: &str| json!({"code": "invalid_type", "path": [key], "message": key});
        issues(json!([{
            "code": "invalid_union", "path": path, "message": "Invalid input",
            "errors": [[missing("a"), missing("b")], [missing("c")]],
        }]))
    }

    fn messages(issues: Vec<Issue>, choice: &Choice) -> Vec<String> {
        flatten(issues, choice, &[])
            .iter()
            .map(|found| found.issue.message().to_string())
            .collect()
    }

    #[test]
    fn the_chosen_alternative_speaks() {
        let chosen = Choice {
            option: Some(0),
            option_count: 2,
            is_unknown: false,
        };
        assert_eq!(messages(failed_choice(json!([])), &chosen), ["a", "b"]);
        let other_choice = Choice {
            option: Some(0),
            option_count: 3,
            is_unknown: false,
        };
        assert_eq!(messages(failed_choice(json!([])), &other_choice), ["c"]);
    }

    #[test]
    fn else_the_alternative_with_the_fewest_issues() {
        let unknown = Choice {
            option: None,
            option_count: 2,
            is_unknown: true,
        };
        assert_eq!(
            messages(failed_choice(json!([])), &unknown),
            ["Invalid input"]
        );
        let found = flatten(failed_choice(json!(["x", 0])), &unknown, &[]);
        let path = [Step::Key("x".into()), Step::Index(0), Step::Key("c".into())];
        assert_eq!(
            found
                .iter()
                .map(|found| found.path.clone())
                .collect::<Vec<_>>(),
            [path]
        );
    }

    #[test]
    fn a_value_that_was_not_kept_is_no_issue() {
        let body = json!({"image": {"_apicity_placeholder": {"bytes": 3}}, "size": 1});
        let found = flatten(
            issues(json!([
                {"code": "invalid_type", "path": ["image"], "message": "x"},
                {"code": "invalid_type", "path": ["size"], "message": "y"},
                {"code": "invalid_type", "path": ["gone"], "message": "z"},
            ])),
            &Choice {
                option: None,
                option_count: 0,
                is_unknown: false,
            },
            &[],
        );
        let validation = without_placeholders(&body, found);
        assert_eq!((validation.issues.len(), validation.placeholders), (2, 1));
        assert!(!validation.is_accepted());
    }
}
