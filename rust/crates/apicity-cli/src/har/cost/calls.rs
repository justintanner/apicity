//! The calls of a corpus as they were billed, and what each one cost.
//!
//! A capture's exchanges are one call. A recording has no such mark, so a
//! poll joins the call before it in the same file: the request and its quote
//! are on the submit, and the bill is on the last answer.

use std::cmp::Ordering;

use apicity_core::EndpointSpec;
use apicity_cost::actual::{extract_actual, merge_actuals};
use apicity_cost::estimate_endpoint::{estimate_endpoint, EndpointEstimateRequest};
use apicity_cost::pricing::{is_priced_provider, pricing_lookup, PricingEntry, PRICING_AS_OF};
use apicity_cost::{
    compare_cost, endpoint_billing, endpoint_pricing_key, CostActual, CostComparison,
    EndpointBillingKind, EstimateStatus, QuotedEstimate,
};
use apicity_har::js::json::cmp_utf16;
use apicity_har::js::uri::decode_uri_component;
use serde_json::{Map, Value};
use url::Url;

use crate::har::corpus::Call;
use crate::har::cost::corrections::{token_vote, unit_vote, RateVote, RowKey, Solved};
use crate::har::provider_exchange::{provider_exchange, NotAnExchange};
use crate::har::values::request_body;
use crate::jstext::{is_js_whitespace, utf16_len, utf16_prefix};
use crate::stable_sort::sort_like_v8;

/// One billed call: the submit and everything that followed it.
#[derive(Debug)]
pub struct AssembledCall {
    pub endpoint: &'static EndpointSpec,
    kind: EndpointBillingKind,
    pub file: String,
    meta: Option<Value>,
    time: Option<String>,
    /// Which entry carries the request. An upload beside it has a body too.
    request: Option<usize>,
    entries: Vec<Value>,
}

/// What one call cost, by its quote, by this build and by its provider.
#[derive(Debug)]
pub struct CallCost {
    pub endpoint: &'static EndpointSpec,
    pub model: Option<String>,
    pub actual: CostActual,
    /// The quote the capture stored.
    pub is_quoted: bool,
    /// What this build says the call costs.
    pub recomputed_usd: Option<f64>,
    pub comparison: CostComparison,
    /// The call is older than the rate it is compared with.
    pub is_before_rate: bool,
    pub vote: Option<RateVote>,
    /// Set when a known rate on this row missed a stated charge.
    pub wrong_row: Option<RowKey>,
}

/// `compare` of the TypeScript, on two members that may not be there: one
/// that is missing never sorts before anything.
fn compare_started(left: &Value, right: &Value) -> Ordering {
    let started = |entry: &Value| entry.get("startedDateTime").cloned();
    match (started(left), started(right)) {
        (Some(Value::String(left)), Some(Value::String(right))) => cmp_utf16(&left, &right),
        (left, right) if left == right => Ordering::Equal,
        (Some(Value::Null), _) => Ordering::Less,
        _ => Ordering::Greater,
    }
}

fn path_and_query(url: &str) -> Option<String> {
    let parsed = Url::parse(url).ok()?;
    let query = parsed.query().filter(|query| !query.is_empty());
    let search = query.map(|query| format!("?{query}")).unwrap_or_default();
    decode_uri_component(&format!("{}/{search}", parsed.path())).ok()
}

fn url_of(entry: &Value) -> &str {
    entry
        .pointer("/request/url")
        .and_then(Value::as_str)
        .unwrap_or_default()
}

fn is_id(token: &str) -> bool {
    let length = utf16_len(token);
    length >= 16 || (length >= 8 && token.bytes().any(|byte| byte.is_ascii_digit()))
}

/// The ids a poll names: long or numbered tokens in its URL or body.
fn ids_in(entry: &Value) -> Vec<String> {
    let url = url_of(entry);
    let address = path_and_query(url).unwrap_or_else(|| url.to_string());
    let body = entry
        .pointer("/request/postData/text")
        .and_then(Value::as_str);
    format!("{address}/{}", body.unwrap_or_default())
        .split(|ch: char| "/?&=,\":{}".contains(ch) || is_js_whitespace(ch))
        .filter(|token| is_id(token))
        .map(str::to_string)
        .collect()
}

fn mentions(entry: &Value, ids: &[String]) -> bool {
    let answer = entry
        .pointer("/response/content/text")
        .and_then(Value::as_str);
    ids.iter().any(|id| {
        answer.is_some_and(|text| text.contains(id.as_str())) || url_of(entry).contains(id.as_str())
    })
}

/// The call a poll belongs to: the latest that already mentions the poll's
/// id, so interleaved tasks stay apart and the poll of a task with no submit
/// stands alone. A poll naming no id can only follow the call before it.
fn owner_of(entries: &[Value], provider: &str, in_file: &mut [AssembledCall]) -> Option<usize> {
    let ids: Vec<String> = entries.iter().flat_map(ids_in).collect();
    let is_owner = |call: &AssembledCall| match ids.is_empty() {
        true => call.kind != EndpointBillingKind::Followup,
        false => call.entries.iter().any(|entry| mentions(entry, &ids)),
    };
    in_file.iter().rposition(|call| {
        call.endpoint.provider == provider
            && call.kind != EndpointBillingKind::Free
            && is_owner(call)
    })
}

/// A corpus call with its exchanges in the order they were made.
fn assembled(call: Call) -> AssembledCall {
    let endpoint = call.endpoint;
    let kind = endpoint_billing(&endpoint.provider, &endpoint.method, &endpoint.dot_path).kind;
    let primary = call
        .primary
        .into_iter()
        .map(|primary| primary.exchange.entry);
    let marked = primary
        .enumerate()
        .map(|(place, entry)| (place == 0, entry));
    let rest = call.auxiliary.into_iter().map(|entry| (false, entry));
    let mut entries: Vec<(bool, Value)> = marked.chain(rest).collect();
    sort_like_v8(&mut entries, |left, right| {
        compare_started(&left.1, &right.1)
    });
    AssembledCall {
        endpoint,
        kind,
        file: call.file,
        meta: call.meta,
        time: call.time,
        request: entries.iter().position(|(is_request, _)| *is_request),
        entries: entries.into_iter().map(|(_, entry)| entry).collect(),
    }
}

/// Put every poll with the call it follows. The calls of one file come one
/// after another.
pub fn assemble_calls(corpus_calls: Vec<Call>) -> Vec<AssembledCall> {
    let mut calls: Vec<AssembledCall> = Vec::new();
    let mut file_start = 0;
    for call in corpus_calls {
        if calls
            .get(file_start)
            .is_none_or(|first| first.file != call.file)
        {
            file_start = calls.len();
        }
        let mut call = assembled(call);
        let is_poll = call.meta.is_none() && call.kind == EndpointBillingKind::Followup;
        let in_file = &mut calls[file_start..];
        let provider = &call.endpoint.provider;
        let owner = is_poll
            .then(|| owner_of(&call.entries, provider, in_file))
            .flatten();
        match owner {
            Some(owner) => in_file[owner].entries.append(&mut call.entries),
            None => calls.push(call),
        }
    }
    calls
}

/// `/models/<model>:` in a Google URL.
fn google_model(url: &str) -> Option<&str> {
    url.match_indices("/models/").find_map(|(at, marker)| {
        let rest = &url[at + marker.len()..];
        let end = rest.find(['/', ':'])?;
        (end > 0 && rest[end..].starts_with(':')).then(|| &rest[..end])
    })
}

/// What this build says the call costs.
///
/// A poll's bill belongs to the submit it follows, so a poll seen alone has
/// no figure of its own. A free row needs no request body to say it is free.
/// A figure the estimator warns about is partial, and a ratio against it
/// says nothing.
fn recomputed(
    call: &AssembledCall,
    payload: Option<&Map<String, Value>>,
) -> Option<QuotedEstimate> {
    let needs_no_body =
        [EndpointBillingKind::Free, EndpointBillingKind::Subscription].contains(&call.kind);
    if call.kind == EndpointBillingKind::Followup || (payload.is_none() && !needs_no_body) {
        return None;
    }
    let url = call.request.map(|request| url_of(&call.entries[request]));
    let is_google = call.endpoint.provider == "google";
    let estimate = estimate_endpoint(&EndpointEstimateRequest {
        provider: call.endpoint.provider.clone(),
        method: call.endpoint.method.clone(),
        dot_path: call.endpoint.dot_path.clone(),
        payload: Some(payload.cloned().unwrap_or_default()),
        endpoint: url
            .filter(|_| is_google)
            .and_then(google_model)
            .map(str::to_string),
        base_url: url.map(str::to_string),
        cost_hints: None,
        mode: None,
    })
    .ok()?;
    let is_whole =
        estimate.status != EstimateStatus::Unavailable && estimate.estimate.warnings.is_empty();
    is_whole.then(|| QuotedEstimate::from(&estimate))
}

/// The quote a capture stored, when it is a figure.
fn stored_quote(meta: Option<&Value>) -> Option<QuotedEstimate> {
    let estimate = meta?.get("estimate")?;
    let text = |name: &str| {
        estimate
            .get(name)
            .and_then(Value::as_str)
            .map(str::to_string)
    };
    let warnings = estimate.get("warnings").and_then(Value::as_array);
    Some(QuotedEstimate {
        usd: estimate
            .get("usd")?
            .as_f64()
            .filter(|usd| usd.is_finite())?,
        source: text("source"),
        warnings: warnings.map(|warnings| warnings.iter().map(Value::to_string).collect()),
        status: text("status"),
    })
}

/// The row whose rate the call was billed at. The error is a model name that
/// only a JavaScript object would answer to.
fn pricing_of(
    endpoint: &EndpointSpec,
    model: Option<&str>,
) -> Result<Option<(RowKey, PricingEntry)>, NotAnExchange> {
    let provider = endpoint.provider.as_str();
    if !is_priced_provider(provider) {
        return Ok(None);
    }
    let bound = endpoint_pricing_key(provider, &endpoint.method, &endpoint.dot_path);
    let found = [bound, model]
        .into_iter()
        .flatten()
        .filter(|key| !key.is_empty())
        .find_map(|key| pricing_lookup(provider, key).map(|entry| (key, entry)));
    match found {
        Some((_, PricingEntry::Inherited)) => Err(NotAnExchange),
        Some((key, entry)) => Ok(Some((RowKey::new(provider, key), entry))),
        None => Ok(None),
    }
}

/// A capture older than its rate shows a price change, not an error.
fn is_before_rate(entry: &PricingEntry, time: Option<&str>) -> bool {
    let as_of = entry
        .source()
        .map_or(PRICING_AS_OF, |source| source.as_of.as_str());
    let is_older = |time: &str| cmp_utf16(&utf16_prefix(time, 10), as_of).is_lt();
    !as_of.is_empty() && time.is_none_or(is_older)
}

/// What the call says about the rate it was billed at.
fn solve(
    call: &AssembledCall,
    actual: &CostActual,
    payload: Option<&Map<String, Value>>,
    pricing: Option<&(RowKey, PricingEntry)>,
) -> Solved {
    // A correction names a provider and a key, not a deployment, so a scoped
    // Alibaba charge cannot speak for the row of the catalog.
    if !actual.settled || call.endpoint.provider == "alibaba" {
        return Solved::default();
    }
    match pricing {
        Some((row, PricingEntry::Tokens(entry))) => token_vote(actual, entry, row, &call.file),
        // A rate table's rules read arbitrary payloads. One that fails costs
        // that vote, not the call.
        Some((row, PricingEntry::PerUnit(entry))) => {
            unit_vote(actual, entry, payload, row, &call.file).unwrap_or_default()
        }
        _ => Solved::default(),
    }
}

fn text_at(map: Option<&Map<String, Value>>, name: &str) -> Option<String> {
    map?.get(name)?.as_str().map(str::to_string)
}

/// Everything known about what one call cost.
pub fn cost_of(call: AssembledCall, tolerance: f64) -> Result<CallCost, NotAnExchange> {
    let endpoint = call.endpoint;
    let parts = call
        .entries
        .iter()
        .map(|entry| provider_exchange(entry, &endpoint.provider, &endpoint.dot_path))
        .map(|exchange| exchange.map(|exchange| extract_actual(&exchange)))
        .collect::<Result<Vec<CostActual>, NotAnExchange>>()?;
    let actual = merge_actuals(&parts);
    let payload = call
        .request
        .and_then(|request| request_body(&call.entries[request]));
    // The tables key on what the caller sent; an answer may name an alias.
    let answered = if endpoint.provider == "google" {
        actual.model.clone()
    } else {
        None
    };
    let context = call
        .meta
        .as_ref()
        .and_then(|meta| meta.get("context"))
        .and_then(Value::as_object);
    let model = answered
        .or_else(|| text_at(payload.as_ref(), "model"))
        .or_else(|| text_at(payload.as_ref(), "model_id"))
        .or_else(|| actual.model.clone())
        .or_else(|| text_at(context, "model"));
    let quote = stored_quote(call.meta.as_ref());
    let recomputed = recomputed(&call, payload.as_ref());
    let comparison = compare_cost(
        quote.as_ref().or(recomputed.as_ref()),
        &actual,
        Some(tolerance),
    );
    let pricing = pricing_of(endpoint, model.as_deref())?;
    let solved = solve(&call, &actual, payload.as_ref(), pricing.as_ref());
    let time = call.time.as_deref();
    Ok(CallCost {
        endpoint,
        model,
        is_quoted: quote.is_some(),
        recomputed_usd: recomputed.map(|estimate| estimate.usd),
        comparison,
        is_before_rate: pricing
            .as_ref()
            .is_some_and(|(_, entry)| is_before_rate(entry, time)),
        wrong_row: pricing
            .map(|(row, _)| row)
            .filter(|_| solved.is_contradicted),
        vote: solved.vote,
        actual,
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_poll_names_its_task() {
        let poll = json!({"request": {
            "url": "https://a.b/v1/tasks/task%201234/short?x=abc1",
            "postData": {"text": "{\"id\":\"abcdefghijklmnop\"}"},
        }});
        assert_eq!(ids_in(&poll), ["abcdefghijklmnop"]);
        let poll = json!({"request": {"url": "https://a.b/tasks/task1234?taskId=0123456789"}});
        assert_eq!(ids_in(&poll), ["task1234", "0123456789"]);
    }

    #[test]
    fn a_google_url_names_its_model() {
        assert_eq!(
            google_model("https://a.b/v1/models/gemini-3:run"),
            Some("gemini-3")
        );
        assert_eq!(google_model("https://a.b/models/x/models/y:run"), Some("y"));
        assert_eq!(google_model("https://a.b/models/x"), None);
        assert_eq!(google_model("https://a.b/models/:run"), None);
    }
}
