//! JavaScript values JSON cannot carry, tagged: `{"$undefined": true}`, and
//! `{"$number": "NaN"}` for NaN, the infinities and negative zero.

use serde_json::{json, Value};

use crate::js;
use crate::js_value::JsValue;

/// The double a `{"$number": ..}` tag stands for.
pub fn tagged_number(value: &Value) -> Option<f64> {
    let object = value.as_object().filter(|object| object.len() == 1)?;
    match object.get("$number")?.as_str()? {
        "NaN" => Some(f64::NAN),
        "Infinity" => Some(f64::INFINITY),
        "-Infinity" => Some(f64::NEG_INFINITY),
        "-0" => Some(-0.0),
        _ => None,
    }
}

/// A tagged value as JavaScript has it.
pub fn decode(value: &Value) -> JsValue {
    if let Some(number) = tagged_number(value) {
        return JsValue::Number(number);
    }
    match value {
        Value::Object(object)
            if object.len() == 1 && object.get("$undefined") == Some(&Value::Bool(true)) =>
        {
            JsValue::Undefined
        }
        Value::Object(object) => JsValue::Object(
            object
                .iter()
                .map(|(key, item)| (key.clone(), decode(item)))
                .collect(),
        ),
        Value::Array(items) => JsValue::Array(items.iter().map(decode).collect()),
        other => JsValue::from_json(other),
    }
}

/// A number among the arguments, tagged or plain. `None` stands for one that
/// is absent, undefined or null.
pub fn number(value: Option<&Value>) -> Option<f64> {
    value.and_then(|value| decode(value).as_number())
}

/// A double as JSON, tagged when JSON cannot carry it.
pub fn encode_number(number: f64) -> Value {
    if number.is_nan() {
        return json!({ "$number": "NaN" });
    }
    if number == f64::INFINITY {
        return json!({ "$number": "Infinity" });
    }
    if number == f64::NEG_INFINITY {
        return json!({ "$number": "-Infinity" });
    }
    if number == 0.0 && number.is_sign_negative() {
        return json!({ "$number": "-0" });
    }
    js::number_value(number)
}

/// A JavaScript value as tagged JSON: an `undefined` property is left out,
/// an `undefined` item is null.
pub fn encode(value: &JsValue) -> Value {
    match value {
        JsValue::Undefined => json!({ "$undefined": true }),
        JsValue::Null => Value::Null,
        JsValue::Bool(flag) => Value::Bool(*flag),
        JsValue::Number(number) => encode_number(*number),
        JsValue::String(text) => Value::String(text.clone()),
        JsValue::Array(items) => Value::Array(
            items
                .iter()
                .map(|item| match item {
                    JsValue::Undefined => Value::Null,
                    other => encode(other),
                })
                .collect(),
        ),
        JsValue::Object(object) => Value::Object(
            object
                .iter()
                .filter(|(_, item)| !item.is_undefined())
                .map(|(key, item)| (key.clone(), encode(item)))
                .collect(),
        ),
    }
}
