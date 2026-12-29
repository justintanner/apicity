//! A quoted estimate against what a call cost (`compare.ts`).

use crate::types::{CostActual, CostComparison, QuotedEstimate, Verdict};

/// The share of the actual that still counts as a match: 2%.
pub const DEFAULT_TOLERANCE: f64 = 0.02;

/// An endpoint estimate marks a free, followup or subscription row with
/// status "zero".
fn names_a_free_call(estimate: &QuotedEstimate) -> bool {
    estimate.source.as_deref() == Some("free") || estimate.status.as_deref() == Some("zero")
}

/// An estimate of zero that warns is the estimator failing closed, not a
/// quote of nothing.
fn failed_closed(estimate: &QuotedEstimate) -> bool {
    estimate.usd == 0.0
        && !names_a_free_call(estimate)
        && estimate
            .warnings
            .as_ref()
            .is_some_and(|warnings| !warnings.is_empty())
}

/// Compare a quoted estimate with what a call actually cost.
///
/// `tolerance` is the share of the actual that still counts as a match
/// (default [`DEFAULT_TOLERANCE`]). The actual side is the list price when the
/// provider states one, so a credit that lowers what was paid is not reported
/// as a rate error. `delta_usd` is estimate minus actual and `ratio` is
/// estimate over actual.
///
/// Verdicts, in the order they are decided:
/// - `Free`: the estimate names a free call and the actual is zero or absent,
///   or both sides are zero.
/// - `NoActual`: the exchange reported no figure, or the call has not settled.
/// - `NoEstimate`: none was quoted, or the estimator failed closed.
/// - `Match`, `Over`, `Under`: the estimate is within tolerance of, above, or
///   below the actual.
pub fn compare_cost(
    estimate: Option<&QuotedEstimate>,
    actual: &CostActual,
    tolerance: Option<f64>,
) -> CostComparison {
    let tolerance = tolerance.unwrap_or(DEFAULT_TOLERANCE);
    // An unsettled figure can still move, so it is not yet an actual.
    let actual_usd = if actual.settled {
        actual.stated_list_usd.or(actual.usd)
    } else {
        None
    };
    let estimate_usd = estimate
        .filter(|estimate| !failed_closed(estimate))
        .map(|estimate| estimate.usd);
    let verdict_of =
        |delta_usd: Option<f64>, ratio: Option<f64>, verdict: Verdict| CostComparison {
            estimate_usd,
            actual_usd,
            basis: actual.basis,
            delta_usd,
            ratio,
            verdict,
        };

    let free_estimate = estimate.is_some_and(names_a_free_call);
    let actual_is_nothing = actual_usd.is_none() || actual_usd == Some(0.0);
    if (free_estimate && actual_is_nothing)
        || (estimate_usd == Some(0.0) && actual_usd == Some(0.0))
    {
        return verdict_of(Some(0.0), None, Verdict::Free);
    }
    let Some(actual_usd) = actual_usd else {
        return verdict_of(None, None, Verdict::NoActual);
    };
    let Some(estimate_usd) = estimate_usd else {
        return verdict_of(None, None, Verdict::NoEstimate);
    };
    let delta_usd = estimate_usd - actual_usd;
    let ratio = (actual_usd != 0.0).then(|| estimate_usd / actual_usd);
    let allowed = actual_usd.abs() * tolerance;
    let verdict = if delta_usd.abs() <= allowed {
        Verdict::Match
    } else if delta_usd > 0.0 {
        Verdict::Over
    } else {
        Verdict::Under
    };
    verdict_of(Some(delta_usd), ratio, verdict)
}
