//! The frontier registry.

use serde_json::Value;

use super::tags::number;
use super::{plain, text, typed, Answer};
use crate::error::CostError;
use crate::frontier::{
    format_frontier_price, format_frontier_score, frontier, frontier_type, FrontierMetric,
    FrontierOptions, FrontierPrice, FrontierRatePrice,
};

fn figure(value: &Value, key: &str) -> Result<f64, CostError> {
    number(value.get(key)).ok_or_else(|| CostError::type_error(format!("{key} must be a number")))
}

/// A price: nothing, `{"unit": "dynamic"}`, or a range of rates.
fn price(value: Option<&Value>) -> Result<Option<FrontierPrice>, CostError> {
    let Some(value) = value.filter(|value| !value.is_null()) else {
        return Ok(None);
    };
    if value.get("unit").and_then(Value::as_str) == Some("dynamic") {
        return Ok(Some(FrontierPrice::Dynamic));
    }
    let optional = |key: &str| value.get(key).and_then(Value::as_str).unwrap_or_default();
    Ok(Some(FrontierPrice::Rate(FrontierRatePrice {
        unit: typed(value.get("unit").unwrap_or(&Value::Null))?,
        min: figure(value, "min")?,
        max: figure(value, "max")?,
        as_of: optional("asOf").to_string(),
        url: optional("url").to_string(),
    })))
}

fn rows(input: &Value) -> Answer {
    let provider = input.pointer("/options/provider").and_then(Value::as_str);
    let options = FrontierOptions {
        provider: provider.map(str::to_string),
    };
    plain(&frontier(text(input, "type")?, &options)?)
}

fn score(input: &Value) -> Answer {
    let metric: FrontierMetric = typed(input.get("metric").unwrap_or(&Value::Null))?;
    plain(&format_frontier_score(figure(input, "score")?, &metric))
}

pub fn call(name: &str, input: &Value) -> Option<Answer> {
    Some(match name {
        "frontier" => rows(input),
        "frontierType" => text(input, "input")
            .map(|input| frontier_type(input).map(|kind| Value::from(kind.as_str()))),
        "formatFrontierPrice" => price(input.get("price"))
            .and_then(|price| plain(&format_frontier_price(price.as_ref()))),
        "formatFrontierScore" => score(input),
        _ => return None,
    })
}
