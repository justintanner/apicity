//! Issues while a value is still being looked at.
//!
//! Zod builds an issue as an object, puts the path in front of it on the way
//! out of each container and words it at the end. The order in which it adds
//! the fields shows in what it prints, so it is kept.

use apicity_script::{parsed_type, Value};
use serde_json::{Map, Value as Json};

use crate::issue::Issue;
use crate::wording;

/// Where an issue's message comes from.
#[derive(Debug, Clone)]
pub enum Message {
    /// The issue's own, or the one its check or schema was given.
    Given(String),
    /// The usual one, already worded because the fields do not tell it.
    Worded(String),
    /// The usual one for its code and fields.
    Usual,
}

/// An issue that may still change.
#[derive(Debug, Clone)]
pub struct Raised {
    /// The fields in order; `path` and `message` only hold their place.
    fields: Map<String, Json>,
    /// The path, innermost step first.
    path: Vec<Json>,
    pub message: Message,
    /// Whether the checks after it still run: `None` when nothing says so,
    /// which leaves out all but those that look at a length.
    pub goes_on: Option<bool>,
    /// What the value was, in the words of a message about its type.
    received: String,
}

/// How a value's type is told in a message.
fn told_type(value: &Value) -> String {
    match value {
        Value::Number(number) if number.is_nan() => "NaN".to_string(),
        Value::Number(number) if number.is_infinite() => value.to_text().unwrap_or_default(),
        other => parsed_type(other).to_string(),
    }
}

impl Raised {
    /// An issue about `value`, with its fields in zod's order.
    pub fn about<const N: usize>(value: &Value, fields: [(&str, Json); N]) -> Self {
        let fields = fields
            .into_iter()
            .map(|(name, field)| (name.to_string(), field))
            .collect();
        Self {
            fields,
            path: Vec::new(),
            message: Message::Usual,
            goes_on: None,
            received: told_type(value),
        }
    }

    /// A value of the wrong type.
    pub fn wrong_type(expected: &str, value: &Value) -> Self {
        Self::about(
            value,
            [
                ("expected", expected.into()),
                ("code", "invalid_type".into()),
            ],
        )
    }

    /// The same with the fields the other way round, as some schemas have it.
    pub fn invalid_type(expected: &str, value: &Value) -> Self {
        Self::about(
            value,
            [
                ("code", "invalid_type".into()),
                ("expected", expected.into()),
            ],
        )
    }

    /// The path the issue starts with, put after the fields it has so far.
    pub fn at(mut self, path: Vec<Json>) -> Self {
        self.hold_place("path");
        self.path = path;
        self.path.reverse();
        self
    }

    /// One more field, after those it has.
    pub fn with(mut self, name: &str, field: Json) -> Self {
        self.fields.insert(name.to_string(), field);
        self
    }

    /// The issue with a message of its own in the place of that field.
    pub fn saying(mut self, message: String) -> Self {
        self.hold_place("message");
        self.message = Message::Given(message);
        self
    }

    pub fn going_on(mut self, goes_on: bool) -> Self {
        self.goes_on = Some(goes_on);
        self
    }

    fn hold_place(&mut self, field: &str) {
        self.fields.entry(field).or_insert(Json::Null);
    }

    pub fn code(&self) -> &str {
        self.fields.get("code").and_then(Json::as_str).unwrap_or("")
    }

    /// Say `message` unless the issue already has one to say.
    pub fn say_if_silent(&mut self, message: Option<&String>) {
        let is_silent = !matches!(self.message, Message::Given(_));
        if let (true, Some(message)) = (is_silent, message) {
            self.message = Message::Given(message.clone());
        }
    }

    /// Put one step in front of the path.
    pub fn move_under(&mut self, step: Json) {
        self.hold_place("path");
        self.path.push(step);
    }

    /// The issue as it leaves the schema.
    pub fn finish(mut self) -> Issue {
        self.hold_place("path");
        self.hold_place("message");
        self.path.reverse();
        let message = match self.message {
            Message::Given(message) | Message::Worded(message) => message,
            Message::Usual => wording::usual(&self.fields, &self.received),
        };
        self.fields
            .insert("path".to_string(), Json::Array(self.path));
        self.fields
            .insert("message".to_string(), Json::String(message));
        Issue::new(self.fields)
    }
}

/// Whether what was found stops the checks that follow.
pub fn stops(issues: &[Raised]) -> bool {
    issues.iter().any(|issue| issue.goes_on != Some(true))
}

/// Whether one of the issues says itself that nothing may follow.
pub fn stops_all(issues: &[Raised]) -> bool {
    issues.iter().any(|issue| issue.goes_on == Some(false))
}

/// Finished issues as the JSON list another issue holds them in.
pub fn finished(issues: Vec<Raised>) -> Json {
    let objects = issues
        .into_iter()
        .map(|issue| Json::Object(issue.finish().into_object()));
    Json::Array(objects.collect())
}
