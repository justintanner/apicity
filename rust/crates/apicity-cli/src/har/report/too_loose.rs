//! Section 3: requests the provider refused and the schema would have let
//! through.

use indexmap::IndexMap;
use serde::Serialize;

use crate::har::report::bodies::Body;
use crate::har::report::errors::{compare_errors, error_key, ErrorGroup, Failure};
use crate::har::report::shape::Availability;
use crate::har::values::sorted_unique;

/// Refusals that say the same.
#[derive(Debug, Clone, Serialize)]
pub struct LooseGroup {
    status: f64,
    code: Option<String>,
    message: String,
    count: usize,
    files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TooLoose {
    #[serde(flatten)]
    pub availability: Availability,
    checked: usize,
    rejected_by_schema: usize,
    groups: Vec<LooseGroup>,
}

/// The request a refusal answered.
fn body_of<'a>(failure: &Failure, bodies: &'a [Body]) -> Option<&'a Body<'a>> {
    let exchange = failure.exchange?;
    bodies
        .iter()
        .find(|body| std::ptr::eq(body.exchange, exchange))
}

fn add(groups: &mut IndexMap<String, (ErrorGroup, LooseGroup)>, failure: &Failure) {
    let error = &failure.group;
    let (_, group) = groups.entry(error_key(error)).or_insert_with(|| {
        let group = LooseGroup {
            status: error.status,
            code: error.code.clone(),
            message: error.message.clone(),
            count: 0,
            files: Vec::new(),
        };
        (error.clone(), group)
    });
    group.count += 1;
    let files = group.files.iter().chain([&failure.call.file]);
    group.files = sorted_unique(files.map(String::as_str));
}

pub fn too_loose(failures: &[Failure], bodies: &[Body], unavailable: Option<&str>) -> TooLoose {
    let mut groups = IndexMap::new();
    let (mut checked, mut rejected_by_schema) = (0, 0);
    for failure in failures
        .iter()
        .filter(|failure| failure.group.payload_relevant)
    {
        let validation = body_of(failure, bodies).and_then(|body| body.validation.as_ref());
        let Some(validation) = validation else {
            continue;
        };
        checked += 1;
        match validation.is_accepted() {
            true => add(&mut groups, failure),
            false => rejected_by_schema += 1,
        }
    }
    let mut groups: Vec<(ErrorGroup, LooseGroup)> = groups.into_values().collect();
    groups.sort_by(|(left_error, left), (right_error, right)| {
        right
            .count
            .cmp(&left.count)
            .then_with(|| compare_errors(left_error, right_error))
    });
    TooLoose {
        availability: Availability::unless(unavailable),
        checked,
        rejected_by_schema,
        groups: groups.into_iter().map(|(_, group)| group).collect(),
    }
}
