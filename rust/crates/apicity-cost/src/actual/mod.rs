//! What a provider's own answer says a call used and cost
//! (`extractActual` and `mergeActuals` in the TypeScript).
//!
//! `families` holds one reader per provider, `tokens` the usage objects
//! several of them share, `derive` prices the usage a reader found, and
//! `merge` puts the exchanges of one call together.

mod derive;
mod families;
mod merge;
mod shared;
mod tokens;

use crate::types::{ActualBasis, ActualUsage, CostActual, ProviderExchange};

use self::derive::{derive, Derived};
use self::shared::{
    usage_is_empty, Extracted, NOTHING_REPORTED, NO_RATE_FOR_USAGE, RESPONSE_NOT_CAPTURED,
    SUBMIT_PENDING, TRUNCATED_STREAM,
};
use self::tokens::stream_has_final_usage;

pub use self::merge::merge_actuals;

/// Read an exchange with its provider's reader. The data can have any shape,
/// so an exchange that cannot be read reports the reason and no figure; an
/// error must not reach a billing path.
fn safe_extract(exchange: &ProviderExchange) -> Extracted {
    families::extract_family(exchange).unwrap_or_else(|error| Extracted {
        warnings: vec![format!(
            "could not read this exchange: {}",
            error.to_js_string()
        )],
        ..Extracted::default()
    })
}

/// What a figure rests on: the provider's own, one worked out from its usage,
/// usage alone, or nothing.
fn basis_of(usage: &ActualUsage, stated_usd: Option<f64>, derived_usd: Option<f64>) -> ActualBasis {
    if stated_usd.is_some() {
        return ActualBasis::Stated;
    }
    if derived_usd.is_some() {
        return ActualBasis::Derived;
    }
    if usage_is_empty(usage) {
        return ActualBasis::None;
    }
    ActualBasis::UsageOnly
}

/// A 4xx ends the call: there is no later read to wait for. A 429 or a 5xx
/// may pass, so it keeps what the reader said.
fn failed_for_good(exchange: &ProviderExchange) -> bool {
    exchange.status >= 400.0 && exchange.status < 500.0 && exchange.status != 429.0
}

/// Whether the response stops before its usage is complete. An explicitly
/// incomplete response cannot settle. `body_truncated` alone can also
/// describe a request or a retention cap, so a stream marked only that way
/// must visibly lack usage before its figure is withheld.
fn is_cut_short(exchange: &ProviderExchange, usage: &ActualUsage) -> bool {
    if exchange.stream_incomplete == Some(true) {
        return true;
    }
    let Some(serde_json::Value::Array(frames)) = &exchange.response_body else {
        return false;
    };
    exchange.body_truncated == Some(true)
        && (!stream_has_final_usage(frames)
            || (usage.output_tokens.is_some() && usage.input_tokens.is_none()))
}

/// Whether the response's body was not captured, or did not parse.
fn body_is_missing(exchange: &ProviderExchange) -> bool {
    exchange.response_body == Some(serde_json::Value::Null)
}

/// Whether a body cut before it closed leaves nothing to read. That is not a
/// final answer with nothing in it: a poll cut that way must not end its
/// call. Headers arrive whole, so a figure from them stands.
fn is_cut_with_nothing_read(exchange: &ProviderExchange, extracted: &Extracted) -> bool {
    exchange.response_cut == Some(true)
        && body_is_missing(exchange)
        && !failed_for_good(exchange)
        && extracted.stated_usd.is_none()
        && usage_is_empty(&extracted.usage)
}

fn remove_warning(warnings: &mut Vec<String>, warning: &str) {
    if let Some(at) = warnings.iter().position(|found| found == warning) {
        warnings.remove(at);
    }
}

/// `text ? { field: text } : {}`: an empty text is left out.
fn present(text: Option<String>) -> Option<String> {
    text.filter(|text| !text.is_empty())
}

/// Read what one exchange says the call used and cost.
///
/// Pure and local: no network, no file access, and it never guesses. A
/// provider with nothing to read returns basis [`ActualBasis::None`] and a
/// warning, and an unpriced model returns [`ActualBasis::UsageOnly`] with the
/// estimator's reason.
///
/// `stated_usd` is the provider's figure or a fixed conversion (xAI ticks,
/// MachGen micros, KIE credits at 0.005 USD). ElevenLabs credits are
/// `usage.credits`, never USD, because their value depends on the plan.
/// `settled` is false on a submit or an in-flight poll; merge those with
/// [`merge_actuals`]. A figure on an unsettled part can still move: a KIE poll
/// may read 0 credits until it ends.
pub fn extract_actual(exchange: &ProviderExchange) -> CostActual {
    let extracted = safe_extract(exchange);
    let mut warnings = extracted.warnings.clone();
    let mut settled = extracted.settled.unwrap_or(true);
    if exchange.status >= 400.0 {
        warnings.push(format!(
            "the provider answered HTTP {}",
            crate::js::number_to_string(exchange.status)
        ));
        if failed_for_good(exchange) && !extracted.still_pending {
            settled = true;
            remove_warning(&mut warnings, SUBMIT_PENDING);
        }
    }
    let cut_short = is_cut_short(exchange, &extracted.usage);
    if cut_short {
        settled = false;
        warnings.push(TRUNCATED_STREAM.to_string());
    }
    if exchange.body_truncated == Some(true) && body_is_missing(exchange) {
        warnings.push(RESPONSE_NOT_CAPTURED.to_string());
    }
    if is_cut_with_nothing_read(exchange, &extracted) {
        settled = false;
    }
    let derived = if cut_short {
        Derived::default()
    } else {
        derive(exchange, &extracted)
    };
    warnings.extend(derived.warnings);
    let basis = basis_of(&extracted.usage, extracted.stated_usd, derived.usd);
    // Every result without a figure says why.
    if basis == ActualBasis::None && extracted.stated_list_usd.is_none() && warnings.is_empty() {
        warnings.push(NOTHING_REPORTED.to_string());
    }
    if basis == ActualBasis::UsageOnly && warnings.is_empty() {
        warnings.push(NO_RATE_FOR_USAGE.to_string());
    }
    CostActual {
        notes: derived.notes,
        provider: exchange.provider.clone(),
        dot_path: exchange.dot_path.clone(),
        model: extracted.model,
        usage: extracted.usage,
        evidence: extracted.evidence,
        stated_usd: extracted.stated_usd,
        stated_list_usd: extracted.stated_list_usd,
        derived_usd: derived.usd,
        usd: extracted.stated_usd.or(derived.usd),
        basis,
        settled,
        rate_as_of: derived.rate_as_of,
        warnings,
        uncovered_charge: present(extracted.uncovered_charge.or(derived.uncovered_charge)),
        service_tier: present(extracted.service_tier),
        unit_rate: derived.unit_rate,
        task_ids: extracted.task_ids,
        task_id: present(extracted.task_id),
    }
}
