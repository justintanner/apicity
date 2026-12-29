//! Puts the exchanges of one call together (`mergeActuals`): a submit, its
//! polls and any receipt.

use crate::types::{ActualBasis, ActualUsage, CostActual};

use super::basis_of;
use super::derive::units_of;
use super::shared::{assign_usage, NOTHING_REPORTED, NO_RATE_FOR_USAGE, SUBMIT_PENDING};

/// The texts with every repeat left out, in the order first seen.
fn unique<'a>(texts: impl Iterator<Item = &'a String>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for text in texts {
        if !out.contains(text) {
            out.push(text.clone());
        }
    }
    out
}

/// The last part's value that is there: a later figure replaces an earlier
/// one, because the terminal read holds the final bill.
fn last<'a, T>(
    parts: impl DoubleEndedIterator<Item = &'a CostActual>,
    pick: impl Fn(&'a CostActual) -> Option<T>,
) -> Option<T> {
    parts.rev().find_map(pick)
}

/// The usage of several parts: a later part's count replaces an earlier one.
fn merged_usage<'a>(parts: impl Iterator<Item = &'a CostActual>) -> ActualUsage {
    let mut usage = ActualUsage::default();
    for part in parts {
        assign_usage(&mut usage, &part.usage);
    }
    usage
}

/// The first model named. It is the one the caller sent; a poll may name an
/// alias.
fn first_model(parts: &[CostActual]) -> Option<String> {
    parts.iter().find_map(|part| part.model.clone())
}

/// The first charge no rate covers.
fn first_uncovered_charge(parts: &[CostActual]) -> Option<String> {
    parts
        .iter()
        .filter_map(|part| part.uncovered_charge.as_ref())
        .find(|charge| !charge.is_empty())
        .cloned()
}

/// The last service tier named, unless it is empty.
fn last_service_tier(parts: &[CostActual]) -> Option<String> {
    last(parts.iter(), |part| part.service_tier.clone()).filter(|tier| !tier.is_empty())
}

/// Every note of the parts, or `None` when there is none.
fn merged_notes(parts: &[CostActual]) -> Option<Vec<String>> {
    let notes = unique(
        parts
            .iter()
            .filter_map(|part| part.notes.as_ref())
            .flatten(),
    );
    (!notes.is_empty()).then_some(notes)
}

/// The parts' warnings, without those the merge has settled: a part that
/// waited for a later read, or that had no figure where another has one.
fn standing_warnings<'a>(
    parts: impl Iterator<Item = &'a CostActual>,
    settled: bool,
    basis: ActualBasis,
) -> Vec<String> {
    let mut warnings = unique(parts.flat_map(|part| &part.warnings));
    warnings.retain(|warning| match warning.as_str() {
        SUBMIT_PENDING => !settled,
        NOTHING_REPORTED => basis == ActualBasis::None,
        NO_RATE_FOR_USAGE => basis == ActualBasis::UsageOnly,
        _ => true,
    });
    warnings
}

fn has_figure(part: &CostActual) -> bool {
    part.stated_usd.is_some()
        || part.stated_list_usd.is_some()
        || part.derived_usd.is_some()
        || part.usage.billable_units.is_some()
}

/// Whether a finished part with a figure is followed by an unfinished one: a
/// second call began, and its figure would silently replace the first's.
fn look_like_several_calls(parts: &[CostActual]) -> bool {
    parts
        .iter()
        .position(|part| part.settled && has_figure(part))
        .is_some_and(|at| parts[at..].iter().any(|part| !part.settled))
}

/// The child tasks of a submit that started several, or `None` when the
/// parts are not one such submit and the reads of its children.
fn child_ids(head: &CostActual, followups: &[CostActual]) -> Option<Vec<String>> {
    let ids = unique(head.task_ids.iter().flatten());
    if ids.len() <= 1 {
        return None;
    }
    let reads_a_child = |part: &CostActual| {
        part.task_ids.is_none() && part.task_id.as_ref().is_some_and(|id| ids.contains(id))
    };
    followups.iter().all(reads_a_child).then_some(ids)
}

/// One child task's own reads, merged; `None` when nothing read it.
fn merged_child(id: &str, followups: &[CostActual]) -> Option<CostActual> {
    let reads: Vec<CostActual> = followups
        .iter()
        .filter(|part| part.task_id.as_deref() == Some(id))
        .cloned()
        .collect();
    (!reads.is_empty()).then(|| merge_actuals(&reads))
}

/// The sum of one figure over every child, or `None` when any child lacks
/// it: a partial sum is no total.
fn sum_over(
    children: &[Option<CostActual>],
    pick: impl Fn(&CostActual) -> Option<f64>,
) -> Option<f64> {
    children
        .iter()
        .try_fold(0.0, |total, child| Some(total + pick(child.as_ref()?)?))
}

/// Combine one MachGen submit that started several tasks with the polls and
/// receipts of those tasks. Each task settles and bills on its own, so the
/// call's total is the sum over every one.
fn merge_multi_task(parts: &[CostActual]) -> Option<CostActual> {
    let (head, followups) = parts.split_first()?;
    let ids = child_ids(head, followups)?;
    let children: Vec<Option<CostActual>> =
        ids.iter().map(|id| merged_child(id, followups)).collect();
    let present: Vec<&CostActual> = children.iter().flatten().collect();
    let settled = children
        .iter()
        .all(|child| child.as_ref().is_some_and(|child| child.settled));
    let stated_usd = sum_over(&children, |child| child.stated_usd);
    let stated_list_usd = sum_over(&children, |child| child.stated_list_usd);
    let derived_usd = sum_over(&children, |child| child.derived_usd);
    let usage = merged_usage(present.iter().copied());
    let basis = basis_of(&usage, stated_usd, derived_usd);
    let with_head = std::iter::once(head).chain(present.iter().copied());
    let mut warnings = standing_warnings(with_head, settled, basis);
    if !settled && !warnings.iter().any(|warning| warning == SUBMIT_PENDING) {
        warnings.push(SUBMIT_PENDING.to_string());
    }
    let some_receipt = present
        .iter()
        .any(|child| child.stated_usd.is_some() || child.stated_list_usd.is_some());
    if settled && stated_usd.is_none() && stated_list_usd.is_none() && some_receipt {
        warnings.push("missing billing receipts for some tasks in task_ids".to_string());
    }
    if basis == ActualBasis::None && stated_list_usd.is_none() && warnings.is_empty() {
        warnings.push(NOTHING_REPORTED.to_string());
    }
    Some(CostActual {
        notes: merged_notes(parts),
        provider: head.provider.clone(),
        dot_path: head.dot_path.clone(),
        model: first_model(parts),
        usage,
        evidence: unique(parts.iter().flat_map(|part| &part.evidence)),
        stated_usd,
        stated_list_usd,
        derived_usd,
        usd: stated_usd.or(derived_usd),
        basis,
        settled,
        rate_as_of: last(present.iter().copied(), |child| child.rate_as_of.clone()),
        warnings,
        uncovered_charge: first_uncovered_charge(parts),
        service_tier: last_service_tier(parts),
        unit_rate: head.unit_rate.clone(),
        task_ids: Some(ids),
        task_id: None,
    })
}

/// What merging no exchange gives.
fn nothing_to_merge() -> CostActual {
    CostActual {
        notes: None,
        provider: String::new(),
        dot_path: None,
        model: None,
        usage: ActualUsage::default(),
        evidence: Vec::new(),
        stated_usd: None,
        stated_list_usd: None,
        derived_usd: None,
        usd: None,
        basis: ActualBasis::None,
        settled: false,
        rate_as_of: None,
        warnings: vec!["no exchanges to merge".to_string()],
        uncovered_charge: None,
        service_tier: None,
        unit_rate: None,
        task_ids: None,
        task_id: None,
    }
}

/// Combine the exchanges of one call, in the order they happened: a submit,
/// its polls and any receipt.
///
/// A later figure replaces an earlier one, because the terminal read holds
/// the final bill, and the last part says whether the call is settled. Units
/// a poll reports are priced at the rate the submit's request selected. Parts
/// of more than one call are not summed: split them first. A merge that looks
/// like several calls says so in `warnings`.
pub fn merge_actuals(parts: &[CostActual]) -> CostActual {
    let (Some(head), Some(tail)) = (parts.first(), parts.last()) else {
        return nothing_to_merge();
    };
    if let Some(merged) = merge_multi_task(parts) {
        return merged;
    }
    let usage = merged_usage(parts.iter());
    let stated_usd = last(parts.iter(), |part| part.stated_usd);
    let mut derived_usd = last(parts.iter(), |part| part.derived_usd);
    let mut rate_as_of = last(parts.iter(), |part| part.rate_as_of.clone());
    let unit_rate = last(parts.iter(), |part| part.unit_rate.clone());
    if let (None, Some(rate), Some(units)) = (derived_usd, &unit_rate, units_of(&usage)) {
        derived_usd = Some(rate.usd * units);
        rate_as_of.clone_from(&rate.as_of);
    }
    let settled = tail.settled;
    let basis = basis_of(&usage, stated_usd, derived_usd);
    let mut warnings = standing_warnings(parts.iter(), settled, basis);
    if look_like_several_calls(parts) {
        warnings.push(
            "these parts look like more than one call; only the last figure is kept".to_string(),
        );
    }
    CostActual {
        notes: merged_notes(parts),
        provider: head.provider.clone(),
        dot_path: head.dot_path.clone(),
        model: first_model(parts),
        usage,
        evidence: unique(parts.iter().flat_map(|part| &part.evidence)),
        stated_usd,
        stated_list_usd: last(parts.iter(), |part| part.stated_list_usd),
        derived_usd,
        usd: stated_usd.or(derived_usd),
        basis,
        settled,
        rate_as_of,
        warnings,
        uncovered_charge: first_uncovered_charge(parts),
        service_tier: last_service_tier(parts),
        unit_rate,
        task_ids: None,
        task_id: None,
    }
}
