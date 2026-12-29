//! The JSON requests of an endpoint's calls, each held against the schema.

use apicity_core::EndpointSpec;
use apicity_har::outcome::exchange_succeeded;
use serde_json::Value;

use crate::har::corpus::{row_key, Call, MatchedExchange};
use crate::har::report::schema::{SchemaInfo, Variant};
use crate::har::report::validation::{validate, Validation};
use crate::har::values::request_body;

/// A request and what the schema makes of it.
#[derive(Debug, Clone)]
pub struct Body<'a> {
    pub exchange: &'a MatchedExchange,
    pub value: Value,
    pub is_success: bool,
    /// Missing without a schema, and where the check itself fails: a rule of
    /// a TypeScript schema can throw on a request it did not expect.
    pub validation: Option<Validation>,
}

/// The member of the request object that is the whole body on the wire, for
/// an endpoint that sends only one: fal's queue takes `input`. The schema
/// describes the request object, so there it is the noted input that is
/// checked, and a recording, which notes none, has nothing to check.
pub fn body_member(endpoint: &EndpointSpec) -> Option<&'static str> {
    (row_key(endpoint) == "fal POST v1.queue.submit").then_some("input")
}

/// What the caller passed, when the capture noted an object.
pub fn noted_input(call: &Call) -> Option<&Value> {
    call.meta
        .as_ref()?
        .get("input")
        .filter(|input| input.is_object())
}

/// The object an exchange's request is to be checked as.
fn checked_value(call: &Call, exchange: &MatchedExchange) -> Option<Value> {
    let sent = request_body(&exchange.exchange.entry)?;
    match body_member(call.endpoint) {
        None => Some(Value::Object(sent)),
        Some(_) => noted_input(call).cloned(),
    }
}

/// Every JSON request of these calls to one endpoint.
pub fn bodies_of<'a>(
    calls: &[&'a Call],
    info: &SchemaInfo,
    variant: Option<&Variant>,
) -> Vec<Body<'a>> {
    let mut bodies = Vec::new();
    for call in calls.iter().copied() {
        for exchange in &call.primary {
            let Some(value) = checked_value(call, exchange) else {
                continue;
            };
            let validation = validate(call.endpoint, info, &value, variant);
            let is_success = exchange_succeeded(&call.endpoint.provider, &exchange.exchange.entry);
            bodies.push(Body {
                exchange,
                value,
                is_success,
                validation,
            });
        }
    }
    bodies
}
