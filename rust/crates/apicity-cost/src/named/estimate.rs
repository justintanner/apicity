//! What a call will cost, and what it did.

use serde_json::Value;

use super::tags::{encode_number, number};
use super::{plain, text, typed, Answer};
use crate::actual::{extract_actual, merge_actuals};
use crate::compare::compare_cost;
use crate::compute::compute_estimate;
use crate::error::CostError;
use crate::estimate_endpoint::{estimate_endpoint, EndpointEstimateRequest};
use crate::slugs::{model_display, model_slug};
use crate::types::{CostActual, EstimateRequest, ProviderExchange, QuotedEstimate};

/// The figures of an actual that JSON may not be able to carry.
const ACTUAL_FIGURES: [&str; 3] = ["statedUsd", "statedListUsd", "usd"];

/// The quote of a comparison, which `null` or nothing leaves out.
fn quote(input: &Value) -> Result<Option<QuotedEstimate>, CostError> {
    let Some(Value::Object(given)) = input.get("estimate") else {
        return Ok(None);
    };
    let mut plain = given.clone();
    plain.insert("usd".to_string(), Value::from(0));
    let mut quote: QuotedEstimate = typed(&Value::Object(plain))?;
    quote.usd = number(given.get("usd"))
        .ok_or_else(|| CostError::type_error("estimate.usd must be a number"))?;
    Ok(Some(quote))
}

fn actual(input: &Value) -> Result<CostActual, CostError> {
    let given = input.get("actual").cloned().unwrap_or_default();
    let mut plain = given.clone();
    for figure in ACTUAL_FIGURES.iter().filter(|_| given.is_object()) {
        plain[*figure] = Value::Null;
    }
    let mut actual: CostActual = typed(&plain)?;
    [actual.stated_usd, actual.stated_list_usd, actual.usd] =
        ACTUAL_FIGURES.map(|figure| number(given.get(figure)));
    Ok(actual)
}

fn compare(input: &Value) -> Answer {
    let tolerance = input
        .get("options")
        .and_then(|options| number(options.get("tolerance")));
    let compared = compare_cost(quote(input)?.as_ref(), &actual(input)?, tolerance);
    let figures = [
        ("estimateUsd", compared.estimate_usd),
        ("actualUsd", compared.actual_usd),
        ("deltaUsd", compared.delta_usd),
        ("ratio", compared.ratio),
    ];
    let mut answer = plain(&compared)?.unwrap_or_default();
    for (name, figure) in figures {
        answer[name] = figure.map_or(Value::Null, encode_number);
    }
    Ok(Some(answer))
}

fn merge(input: &Value) -> Answer {
    let parts: Vec<CostActual> = typed(input.get("parts").unwrap_or(&Value::Null))?;
    plain(&merge_actuals(&parts))
}

pub fn call(name: &str, input: &Value) -> Option<Answer> {
    Some(match name {
        "computeEstimate" => typed::<EstimateRequest>(input)
            .and_then(|request| compute_estimate(&request))
            .and_then(|estimate| plain(&estimate)),
        "estimateEndpoint" => typed::<EndpointEstimateRequest>(input)
            .and_then(|request| estimate_endpoint(&request))
            .and_then(|estimate| plain(&estimate)),
        "extractActual" => {
            typed::<ProviderExchange>(input).and_then(|exchange| plain(&extract_actual(&exchange)))
        }
        "mergeActuals" => merge(input),
        "compareCost" => compare(input),
        "modelSlug" | "modelDisplay" => named_model(name, input),
        _ => return None,
    })
}

fn named_model(name: &str, input: &Value) -> Answer {
    let (provider, model) = (text(input, "provider")?, text(input, "model")?);
    plain(&match name {
        "modelSlug" => model_slug(provider, model)?,
        _ => model_display(provider, model)?,
    })
}
