//! The functions of a pricing row: what a table of rates holds as code.

use serde_json::Value;

use super::tags::encode;
use super::{object, text, Answer};
use crate::error::CostError;
use crate::script::{call_row, RowSlot};

/// The function of a row: `units`, `warn`, `extra`, or the number of a
/// selector.
fn slot(input: &Value) -> Result<RowSlot, CostError> {
    let slot = input.get("slot").unwrap_or(&Value::Null);
    let pick = slot.as_u64().and_then(|index| usize::try_from(index).ok());
    match (slot.as_str(), pick) {
        (Some("units"), _) => Ok(RowSlot::Units),
        (Some("warn"), _) => Ok(RowSlot::Warn),
        (Some("extra"), _) => Ok(RowSlot::Extra),
        (_, Some(index)) => Ok(RowSlot::Pick(index)),
        _ => Err(CostError::type_error("a row has no such function")),
    }
}

fn row(input: &Value) -> Answer {
    let hints = input.get("hints").and_then(Value::as_object);
    let (provider, key) = (text(input, "provider")?, text(input, "key")?);
    let answer = call_row(
        provider,
        key,
        slot(input)?,
        object(input, "payload")?,
        hints,
    )?;
    Ok(Some(encode(&answer)))
}

pub fn call(name: &str, input: &Value) -> Option<Answer> {
    (name == "row").then(|| row(input))
}
