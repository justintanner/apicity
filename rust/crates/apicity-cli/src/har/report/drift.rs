//! Section 6: what the answers hold now, beside what the committed
//! recordings of the endpoint hold.

use std::collections::HashMap;

use apicity_har::outcome::{exchange_succeeded, response_object};
use serde::Serialize;
use serde_json::Value;

use crate::har::corpus::Call;
use crate::har::report::shape::{shape_union, Availability, Seen};
use crate::har::values::is_placeholder;

#[derive(Debug, Clone, Serialize)]
pub struct NewKey {
    path: String,
    types: Vec<&'static str>,
    count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MissingKey {
    path: String,
    types: Vec<&'static str>,
    baseline_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TypeChange {
    path: String,
    baseline_types: Vec<&'static str>,
    corpus_types: Vec<&'static str>,
    new_types: Vec<&'static str>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Drift {
    #[serde(flatten)]
    availability: Availability,
    baseline_responses: usize,
    corpus_responses: usize,
    new_keys: Vec<NewKey>,
    missing_keys: Vec<MissingKey>,
    type_changes: Vec<TypeChange>,
}

/// The JSON objects these calls were answered with when they worked.
pub fn successful_responses(calls: &[&Call]) -> Vec<Value> {
    calls
        .iter()
        .flat_map(|call| {
            call.primary
                .iter()
                .map(|sent| (*call, &sent.exchange.entry))
        })
        .filter(|(call, entry)| exchange_succeeded(&call.endpoint.provider, entry))
        .filter_map(|(_, entry)| response_object(entry).map(Value::Object))
        .filter(|answer| !is_placeholder(answer))
        .collect()
}

/// The types a path has now and did not have before.
fn type_change(path: &str, now: &Seen, before: &Seen) -> Option<TypeChange> {
    let mut new_types = now.sorted_types();
    new_types.retain(|name| !before.types.contains(name));
    (!new_types.is_empty()).then(|| TypeChange {
        path: path.to_string(),
        baseline_types: before.sorted_types(),
        corpus_types: now.sorted_types(),
        new_types,
    })
}

/// `baseline` is `None` when there is nothing to compare with.
pub fn response_drift(calls: &[&Call], baseline: Option<&[&Call]>) -> Drift {
    let answers = successful_responses(calls);
    let committed = baseline.map(successful_responses);
    let reason = match &committed {
        None => Some("no baseline"),
        Some(_) if answers.is_empty() => Some("no successful JSON response"),
        Some(committed) if committed.is_empty() => Some("no successful baseline response"),
        Some(_) => None,
    };
    let committed = committed.unwrap_or_default();
    let mut drift = Drift {
        availability: Availability::unless(reason),
        baseline_responses: committed.len(),
        corpus_responses: answers.len(),
        ..Drift::default()
    };
    if reason.is_some() {
        return drift;
    }
    let (now, before) = (shape_union(&answers), shape_union(&committed));
    let known: HashMap<&str, &Seen> = before
        .iter()
        .map(|(path, seen)| (path.as_str(), seen))
        .collect();
    for (path, seen) in &now {
        match known.get(path.as_str()) {
            Some(before) => drift.type_changes.extend(type_change(path, seen, before)),
            None => drift.new_keys.push(NewKey {
                path: path.clone(),
                types: seen.sorted_types(),
                count: seen.count,
            }),
        }
    }
    let current: HashMap<&str, &Seen> = now
        .iter()
        .map(|(path, seen)| (path.as_str(), seen))
        .collect();
    let is_gone = |(path, seen): &&(String, Seen)| {
        !current.contains_key(path.as_str()) && seen.count == committed.len()
    };
    drift.missing_keys = before
        .iter()
        .filter(is_gone)
        .map(|(path, seen)| MissingKey {
            path: path.clone(),
            types: seen.sorted_types(),
            baseline_count: seen.count,
        })
        .collect();
    drift
}
