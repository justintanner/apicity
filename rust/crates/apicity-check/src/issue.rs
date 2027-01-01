//! What a schema finds wrong with a value.

use serde::Serialize;
use serde_json::{Map, Value};

/// One thing wrong with a value, as zod reports it: an object with a `code`,
/// a `path`, a `message` and what the code calls for, in zod's order.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(transparent)]
pub struct Issue(Map<String, Value>);

impl Issue {
    pub(crate) fn new(fields: Map<String, Value>) -> Self {
        Self(fields)
    }

    /// An issue from the object zod writes; `None` for anything else.
    pub fn from_value(value: &Value) -> Option<Self> {
        value.as_object().cloned().map(Self)
    }

    pub fn code(&self) -> &str {
        self.text("code")
    }

    pub fn message(&self) -> &str {
        self.text("message")
    }

    /// Where in the value the issue is: keys and places, outermost first.
    pub fn path(&self) -> &[Value] {
        self.get("path")
            .and_then(Value::as_array)
            .map_or(&[], Vec::as_slice)
    }

    /// Any field of the issue: `keys`, `values`, `origin`, `minimum`, …
    pub fn get(&self, field: &str) -> Option<&Value> {
        self.0.get(field)
    }

    /// The issues of each option of a failed union, their paths relative to
    /// the union; empty for any other issue.
    pub fn errors(&self) -> Vec<Vec<Issue>> {
        let options = self.get("errors").and_then(Value::as_array);
        options
            .into_iter()
            .flatten()
            .map(|option| {
                let issues = option.as_array().into_iter().flatten();
                issues.filter_map(Self::from_value).collect()
            })
            .collect()
    }

    /// The issue as the object zod writes.
    pub fn as_object(&self) -> &Map<String, Value> {
        &self.0
    }

    pub(crate) fn into_object(self) -> Map<String, Value> {
        self.0
    }

    fn text(&self, field: &str) -> &str {
        self.get(field).and_then(Value::as_str).unwrap_or("")
    }
}
