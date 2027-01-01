//! Checks a request against the schema a provider package declares for an
//! endpoint, and reports what zod reports.
//!
//! The schemas come from `rust/spec/schemas`, which
//! `rust/migrate/export-schemas.mjs` writes from the live zod objects and
//! documents. `schema` reads them, `parse` holds a value against one, `rules`
//! runs the checks that come after the type, those written by hand as
//! `apicity-script` runs them, and `raised` with `wording` make the issues
//! zod would. `document` writes a schema as JSON Schema.

mod document;
mod issue;
mod parse;
mod raised;
mod rules;
mod schema;
mod wording;

pub use issue::Issue;
pub use schema::{SchemaId, SchemaSource, Schemas};

use apicity_script::{from_javascript, from_request, get_property, iterate, to_json, Value};

/// Why a value could not be judged.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Failure {
    /// A hand-written check threw, as it does in JavaScript.
    Thrown(String),
    /// The schema uses something this crate does not know.
    Unsupported(String),
}

impl Failure {
    fn from_script(message: String) -> Self {
        match message.starts_with("unsupported") {
            true => Self::Unsupported(message),
            false => Self::Thrown(message),
        }
    }

    fn into_script(self) -> String {
        match self {
            Self::Thrown(message) | Self::Unsupported(message) => message,
        }
    }
}

/// What a schema makes of a value: the value it gives back, with defaults
/// filled in and unknown keys left out, or everything wrong with the value.
pub type Verdict = Result<serde_json::Value, Vec<Issue>>;

impl Schemas {
    /// `schema.safeParse(value)`, `None` being `undefined`.
    pub fn judge(
        &'static self,
        schema: SchemaId,
        value: Option<&serde_json::Value>,
    ) -> Result<Verdict, Failure> {
        self.verdict(schema, argument(value))
    }

    /// The same for a value JavaScript told, see [`from_javascript`].
    pub fn judge_told(
        &'static self,
        schema: SchemaId,
        value: Option<&serde_json::Value>,
    ) -> Result<Verdict, Failure> {
        self.verdict(schema, value.map_or(Value::Undefined, from_javascript))
    }

    fn verdict(&'static self, schema: SchemaId, value: Value) -> Result<Verdict, Failure> {
        match parse::parse(self, schema, value)? {
            Ok(parsed) => to_json(&parsed)
                .map(|json| Ok(json.unwrap_or_default()))
                .map_err(Failure::from_script),
            Err(issues) => Ok(Err(issues)),
        }
    }

    /// Run one of the package's own checks: the first thing it finds wrong,
    /// if anything. `None` among the arguments is `undefined`.
    pub fn complaint(
        &'static self,
        check: &str,
        arguments: &[Option<&serde_json::Value>],
    ) -> Result<Option<String>, Failure> {
        let own = self.own_check(check)?;
        let values: Vec<Value> = arguments.iter().copied().map(argument).collect();
        match self.call(own.call, &values) {
            Ok(_) if own.throws => Ok(None),
            Ok(issues) => first_message(&issues).map_err(Failure::from_script),
            Err(Failure::Thrown(message)) if own.throws => Ok(Some(message)),
            Err(failure) => Err(failure),
        }
    }
}

fn argument(value: Option<&serde_json::Value>) -> Value {
    value.map_or(Value::Undefined, from_request)
}

/// The message of the first issue in a list.
fn first_message(issues: &Value) -> Result<Option<String>, String> {
    let first = iterate(issues).unwrap_or_default().into_iter().next();
    first
        .map(|issue| get_property(&issue, "message")?.to_text())
        .transpose()
}
