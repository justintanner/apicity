//! A JavaScript value that crosses the boundary to the pricing rules.
//!
//! JSON cannot say everything a pricing rule returns: `undefined` is not
//! `null`, and a number may be NaN, an infinity or -0. The estimator's checks
//! read exactly those differences (`units === undefined`, `Number.isFinite`),
//! so the rules hand back this type and not `serde_json::Value`.

use indexmap::IndexMap;
use serde_json::Value;

use crate::js::{self, JsonObject};

/// A value a pricing rule takes or returns. Functions never cross.
#[derive(Debug, Clone, PartialEq)]
pub enum JsValue {
    Undefined,
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<JsValue>),
    Object(IndexMap<String, JsValue>),
}

impl JsValue {
    /// The value JSON text parsed to.
    pub fn from_json(value: &Value) -> Self {
        match value {
            Value::Null => Self::Null,
            Value::Bool(flag) => Self::Bool(*flag),
            Value::Number(number) => Self::Number(number.as_f64().unwrap_or(f64::NAN)),
            Value::String(text) => Self::String(text.clone()),
            Value::Array(items) => Self::Array(items.iter().map(Self::from_json).collect()),
            Value::Object(object) => Self::from_object(object),
        }
    }

    /// A JSON object as a value.
    pub fn from_object(object: &JsonObject) -> Self {
        Self::Object(
            object
                .iter()
                .map(|(key, value)| (key.clone(), Self::from_json(value)))
                .collect(),
        )
    }

    /// What `JSON.parse(JSON.stringify(value))` gives: an `undefined`
    /// property is dropped, -0 becomes 0, and `undefined` elsewhere, NaN and
    /// the infinities become null.
    pub fn to_json(&self) -> Value {
        match self {
            Self::Undefined | Self::Null => Value::Null,
            Self::Bool(flag) => Value::Bool(*flag),
            // Adding zero drops the sign of -0 and changes no other number.
            Self::Number(number) => js::number_value(*number + 0.0),
            Self::String(text) => Value::String(text.clone()),
            Self::Array(items) => Value::Array(items.iter().map(Self::to_json).collect()),
            Self::Object(object) => Value::Object(
                object
                    .iter()
                    .filter(|(_, value)| !value.is_undefined())
                    .map(|(key, value)| (key.clone(), value.to_json()))
                    .collect(),
            ),
        }
    }

    /// `value === undefined`.
    pub fn is_undefined(&self) -> bool {
        matches!(self, Self::Undefined)
    }

    /// `value == null`: undefined or null.
    pub fn is_nullish(&self) -> bool {
        matches!(self, Self::Undefined | Self::Null)
    }

    /// The number, when the value is one (`typeof value === "number"`).
    pub fn as_number(&self) -> Option<f64> {
        match self {
            Self::Number(number) => Some(*number),
            _ => None,
        }
    }

    /// The text, when the value is a string.
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Self::String(text) => Some(text),
            _ => None,
        }
    }

    /// The items, when the value is an array.
    pub fn as_array(&self) -> Option<&[JsValue]> {
        match self {
            Self::Array(items) => Some(items),
            _ => None,
        }
    }

    /// The properties, when the value is a plain object.
    pub fn as_object(&self) -> Option<&IndexMap<String, JsValue>> {
        match self {
            Self::Object(object) => Some(object),
            _ => None,
        }
    }

    /// `value[key]` on a plain object; `undefined` for anything else.
    pub fn get(&self, key: &str) -> &JsValue {
        const UNDEFINED: JsValue = JsValue::Undefined;
        self.as_object()
            .and_then(|object| object.get(key))
            .unwrap_or(&UNDEFINED)
    }

    /// `typeof value`.
    pub fn type_of(&self) -> &'static str {
        match self {
            Self::Undefined => "undefined",
            Self::Null | Self::Array(_) | Self::Object(_) => "object",
            Self::Bool(_) => "boolean",
            Self::Number(_) => "number",
            Self::String(_) => "string",
        }
    }

    /// Whether `if (value)` runs its branch.
    pub fn truthy(&self) -> bool {
        match self {
            Self::Undefined | Self::Null => false,
            Self::Bool(flag) => *flag,
            Self::Number(number) => *number != 0.0 && !number.is_nan(),
            Self::String(text) => !text.is_empty(),
            Self::Array(_) | Self::Object(_) => true,
        }
    }

    /// `Number(value)`.
    pub fn to_number(&self) -> f64 {
        match self {
            Self::Undefined => f64::NAN,
            Self::Null => 0.0,
            Self::Bool(flag) => f64::from(u8::from(*flag)),
            Self::Number(number) => *number,
            Self::String(text) => js::string_to_number(text),
            Self::Array(_) | Self::Object(_) => js::string_to_number(&self.to_js_string()),
        }
    }

    /// `String(value)`, also what a template literal writes for it.
    pub fn to_js_string(&self) -> String {
        match self {
            Self::Undefined => "undefined".to_string(),
            Self::Null => "null".to_string(),
            Self::Bool(flag) => flag.to_string(),
            Self::Number(number) => js::number_to_string(*number),
            Self::String(text) => text.clone(),
            Self::Array(items) => items
                .iter()
                .map(|item| match item {
                    Self::Undefined | Self::Null => String::new(),
                    other => other.to_js_string(),
                })
                .collect::<Vec<String>>()
                .join(","),
            Self::Object(_) => "[object Object]".to_string(),
        }
    }
}

impl From<&Value> for JsValue {
    fn from(value: &Value) -> Self {
        Self::from_json(value)
    }
}

impl From<f64> for JsValue {
    fn from(number: f64) -> Self {
        Self::Number(number)
    }
}

impl From<&str> for JsValue {
    fn from(text: &str) -> Self {
        Self::String(text.to_string())
    }
}

impl From<bool> for JsValue {
    fn from(flag: bool) -> Self {
        Self::Bool(flag)
    }
}
