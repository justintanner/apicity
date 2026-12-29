//! Section 5: the defaults a schema declares, held against what callers
//! sent, and the fields a provider package adds to a request.

use apicity_cost::js::round;
use apicity_har::js::json::{cmp_utf16, js_entries};
use indexmap::IndexMap;
use serde::Serialize;
use serde_json::{Map, Value};

use crate::har::corpus::Call;
use crate::har::report::bodies::{body_member, noted_input, Body};
use crate::har::report::schema::{defaults, SchemaDefault};
use crate::har::report::shape::{
    at_path, canonical, sanitize, value_list, Availability, CountedValue, Step, ValueList,
};
use crate::har::values::request_body;

/// A value that was sent, and how often the call worked.
#[derive(Debug, Clone, Serialize)]
pub struct SentValue {
    #[serde(flatten)]
    seen: CountedValue,
    succeeded: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultField {
    path: String,
    default: Value,
    observed: usize,
    absent: usize,
    equal: usize,
    overridden: usize,
    override_rate: Option<f64>,
    values: Vec<SentValue>,
    other_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct SchemaDefaults {
    #[serde(flatten)]
    availability: Availability,
    bodies: usize,
    fields: Vec<DefaultField>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FactoryField {
    path: String,
    count: usize,
    #[serde(flatten)]
    seen: ValueList,
}

#[derive(Debug, Clone, Serialize)]
pub struct FactoryDefaults {
    #[serde(flatten)]
    availability: Availability,
    calls: usize,
    fields: Vec<FactoryField>,
}

/// The value a request holds where the schema declares a default.
struct Sent<'a> {
    value: &'a Value,
    is_success: bool,
}

fn default_field(default: SchemaDefault, bodies: &[Body]) -> DefaultField {
    let steps: Vec<Step> = default.segments.iter().cloned().map(Step::Key).collect();
    let (last, parents) = steps.split_last().expect("a default sits under a key");
    let observed: Vec<&Body> = bodies
        .iter()
        .filter(|body| at_path(&body.value, parents).is_some_and(Value::is_object))
        .collect();
    let sent: Vec<Sent> = observed
        .iter()
        .filter_map(|body| {
            let parent = at_path(&body.value, parents)?;
            let value = at_path(parent, std::slice::from_ref(last))?;
            Some(Sent {
                value,
                is_success: body.is_success,
            })
        })
        .collect();
    let declared = canonical(default.value);
    let equal = sent
        .iter()
        .filter(|sent| canonical(sent.value) == declared)
        .count();
    let overridden = sent.len() - equal;
    let share = overridden as f64 / observed.len() as f64;
    let list = value_list(sent.iter().map(|sent| Some(sent.value)));
    DefaultField {
        path: default.path,
        default: sanitize(default.value),
        observed: observed.len(),
        absent: observed.len() - sent.len(),
        equal,
        overridden,
        override_rate: (!observed.is_empty()).then(|| round(share * 10_000.0) / 10_000.0),
        values: with_success(list.values, &sent),
        other_count: list.other_count,
    }
}

/// Say of each value how often the call that sent it worked.
fn with_success(values: Vec<CountedValue>, sent: &[Sent]) -> Vec<SentValue> {
    let printed: Vec<String> = sent
        .iter()
        .filter(|sent| sent.is_success)
        .map(|sent| canonical(&sanitize(sent.value)))
        .collect();
    let count = |seen: &CountedValue| {
        let text = seen.value.as_ref().map(canonical);
        printed
            .iter()
            .filter(|printed| Some(*printed) == text.as_ref())
            .count()
    };
    values
        .into_iter()
        .map(|seen| SentValue {
            succeeded: count(&seen),
            seen,
        })
        .collect()
}

/// `unavailable` says why the schema's defaults cannot be known.
pub fn schema_defaults(
    bodies: &[Body],
    node: Option<&Value>,
    unavailable: Option<&str>,
) -> SchemaDefaults {
    let node = node.filter(|_| unavailable.is_none());
    let declared = node.map(defaults).unwrap_or_default();
    SchemaDefaults {
        availability: Availability::unless(unavailable),
        bodies: bodies.len(),
        fields: declared
            .into_iter()
            .map(|default| default_field(default, bodies))
            .collect(),
    }
}

/// The request a captured call sent, beside what its caller passed.
struct SentAndPassed<'a> {
    sent: Map<String, Value>,
    passed: &'a Map<String, Value>,
}

fn sent_and_passed(call: &Call) -> Option<SentAndPassed<'_>> {
    let sent = call
        .primary
        .iter()
        .find_map(|sent| request_body(&sent.exchange.entry))?;
    let input = noted_input(call)?;
    let passed = match body_member(call.endpoint) {
        Some(member) => input.get(member)?,
        None => input,
    };
    let passed = passed.as_object()?;
    Some(SentAndPassed { sent, passed })
}

/// Every member of the request that its caller did not pass.
fn add_unpassed(
    sent: &Map<String, Value>,
    passed: &Map<String, Value>,
    prefix: &str,
    found: &mut IndexMap<String, Vec<Value>>,
) {
    for (key, value) in js_entries(sent) {
        let path = if prefix.is_empty() {
            key.clone()
        } else {
            format!("{prefix}.{key}")
        };
        match (passed.get(key), value) {
            (None, value) => found.entry(path).or_default().push(value.clone()),
            (Some(Value::Object(passed)), Value::Object(sent)) => {
                add_unpassed(sent, passed, &path, found);
            }
            _ => {}
        }
    }
}

/// What the provider package put into requests on its own. `unannotated`
/// says why callers' input cannot be known.
pub fn factory_defaults(captured: &[&Call], unannotated: Option<&str>) -> FactoryDefaults {
    let pairs: Vec<SentAndPassed> = captured
        .iter()
        .filter_map(|call| sent_and_passed(call))
        .collect();
    let no_bodies = pairs.is_empty().then_some("no JSON request bodies");
    let mut found = IndexMap::new();
    for SentAndPassed { sent, passed } in &pairs {
        add_unpassed(sent, passed, "", &mut found);
    }
    let mut found: Vec<(String, Vec<Value>)> = found.into_iter().collect();
    found.sort_by(|(left, _), (right, _)| cmp_utf16(left, right));
    let field = |(path, values): (String, Vec<Value>)| FactoryField {
        path,
        count: values.len(),
        seen: value_list(values.iter().map(Some)),
    };
    FactoryDefaults {
        availability: Availability::unless(unannotated.or(no_bodies)),
        calls: pairs.len(),
        fields: found.into_iter().map(field).collect(),
    }
}
