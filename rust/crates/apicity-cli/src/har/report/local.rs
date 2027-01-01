//! Section 7: calls that failed before anything was sent.

use apicity_core::json::js_coerce;
use apicity_har::js::json::cmp_utf16;
use indexmap::IndexMap;
use serde::Serialize;
use serde_json::json;

use crate::har::corpus::{Call, Outcome};
use crate::har::masked_url::normalized_message;
use crate::har::report::shape::{canonical, shape_union, Availability};
use crate::har::values::{compare_optional, sorted_unique};

#[derive(Debug, Clone, Serialize)]
pub struct InputPath {
    path: String,
    types: Vec<&'static str>,
}

/// Failures that say the same.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalGroup {
    code: Option<String>,
    message: String,
    count: usize,
    first_seen: Option<String>,
    last_seen: Option<String>,
    files: Vec<String>,
    /// What the callers passed.
    input_shape: Vec<InputPath>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LocalFailures {
    #[serde(flatten)]
    availability: Availability,
    groups: Vec<LocalGroup>,
}

/// The code and the words a capture noted for a failure.
fn code_and_message(call: &Call) -> (Option<String>, String) {
    let noted = |name: &str| call.meta.as_ref()?.get("error")?.get(name);
    let message = noted("message").filter(|message| !message.is_null());
    let message = message.map_or("Local error".to_string(), js_coerce);
    (noted("code").map(js_coerce), normalized_message(&message))
}

fn local_group(code: Option<String>, message: String, calls: &[&Call]) -> LocalGroup {
    let mut times: Vec<&String> = calls.iter().filter_map(|call| call.time.as_ref()).collect();
    times.sort();
    let inputs = calls
        .iter()
        .filter_map(|call| call.meta.as_ref()?.get("input"));
    LocalGroup {
        code,
        message,
        count: calls.len(),
        first_seen: times.first().map(|time| (*time).clone()),
        last_seen: times.last().map(|time| (*time).clone()),
        files: sorted_unique(calls.iter().map(|call| call.file.as_str())),
        input_shape: shape_union(inputs)
            .into_iter()
            .map(|(path, seen)| InputPath {
                path,
                types: seen.sorted_types(),
            })
            .collect(),
    }
}

/// `unannotated` says why local failures cannot be known.
pub fn local_failures(captured: &[&Call], unannotated: Option<&str>) -> LocalFailures {
    type Alike<'a> = ((Option<String>, String), Vec<&'a Call>);
    let mut found: IndexMap<String, Alike> = IndexMap::new();
    for call in captured
        .iter()
        .filter(|call| call.outcome == Outcome::LocalError)
    {
        let words = code_and_message(call);
        let key = canonical(&json!([words.0, words.1]));
        found.entry(key).or_insert((words, Vec::new())).1.push(call);
    }
    let mut groups: Vec<LocalGroup> = found
        .into_values()
        .map(|((code, message), calls)| local_group(code, message, &calls))
        .collect();
    groups.sort_by(|left, right| {
        right
            .count
            .cmp(&left.count)
            .then_with(|| compare_optional(left.code.as_deref(), right.code.as_deref()))
            .then_with(|| cmp_utf16(&left.message, &right.message))
    });
    LocalFailures {
        availability: Availability::unless(unannotated),
        groups,
    }
}
