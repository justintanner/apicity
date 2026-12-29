//! Small functions the packages export beside their clients, by name. They
//! send nothing.
//!
//! Most of them are code of the package, which the spec holds and which runs
//! here (`rust/migrate/lib/helpers.mjs`); a few are written by hand.

use apicity_script::{from_json, ordered_entries, to_json, Code, FunctionId, Value as Script};
use serde_json::Value;

use crate::encode::form_encode;
use crate::error::{Error, Result};
use crate::faults::{failed, thrown};
use crate::json::{js_coerce, js_ordered, js_received, js_spread};
use crate::request::is_truthy;
use crate::session;
use crate::spec::ProviderSpec;
use crate::webhook;

/// The arguments of a call; one that was not given is `undefined`.
struct Arguments<'a>(&'a [Value]);

impl<'a> Arguments<'a> {
    fn at(&self, index: usize) -> Option<&'a Value> {
        self.0.get(index)
    }

    /// The argument as `String(argument)` has it.
    fn text(&self, index: usize) -> String {
        written(self.at(index))
    }

    /// The text of the field `name`; none is as good as an empty one.
    fn field_text(&self, name: &str) -> Result<&'a str> {
        Ok(self.field(name)?.and_then(Value::as_str).unwrap_or(""))
    }

    /// The field `name` of the object that is the only argument.
    fn field(&self, name: &str) -> Result<Option<&'a Value>> {
        match self.at(0) {
            None | Some(Value::Null) => {
                let given = self.text(0);
                let message =
                    format!("Cannot destructure property '{name}' of 'input' as it is {given}.");
                Err(Error::type_error(message))
            }
            Some(input) => Ok(input.get(name)),
        }
    }
}

fn written(value: Option<&Value>) -> String {
    value.map_or("undefined".to_string(), js_coerce)
}

/// V8's words for the entries of what has none.
fn no_object() -> Error {
    Error::type_error("Cannot convert undefined or null to object")
}

/// `?` and the parameters as a form has them, a list as one pair for each of
/// its items; nothing at all for none.
pub(crate) fn search(params: Option<&Value>, skips_null: bool) -> Result<String> {
    let fields = js_spread(
        params
            .filter(|params| !params.is_null())
            .ok_or_else(no_object)?,
    );
    let pairs = js_ordered(&fields)
        .into_iter()
        .filter(|(_, value)| !(skips_null && value.is_null()));
    let texts: Vec<String> = pairs
        .flat_map(|(name, value)| match value {
            Value::Array(items) => items.iter().map(|item| (name, js_coerce(item))).collect(),
            one => vec![(name, js_coerce(one))],
        })
        .map(|(name, text)| format!("{}={}", form_encode(name), form_encode(&text)))
        .collect();
    let mark = if texts.is_empty() { "" } else { "?" };
    Ok(format!("{mark}{}", texts.join("&")))
}

fn sign_webhook(args: &Arguments) -> Result<Value> {
    let secret = args.at(2);
    let Some(key) = secret.and_then(Value::as_str) else {
        let message = format!(
            "The \"key\" argument must be of type string or an instance of ArrayBuffer, Buffer, \
             TypedArray, DataView, KeyObject, or CryptoKey. Received {}",
            js_received(secret)
        );
        return Err(Error::type_error(message).with_code(Value::from("ERR_INVALID_ARG_TYPE")));
    };
    Ok(Value::from(webhook::sign(
        &args.text(0),
        &args.text(1),
        key,
    )))
}

fn verify_signature(args: &Arguments) -> Result<Value> {
    let secret = args.field_text("secret")?;
    let timestamp = written(args.field("timestamp")?);
    let (task_id, signature) = (args.field_text("taskId")?, args.field_text("signature")?);
    Ok(Value::from(webhook::is_signed(
        task_id, &timestamp, signature, secret,
    )))
}

/// The value of a header, of which a list has the first.
fn header_text(value: &Value) -> String {
    let first = match value {
        Value::Array(values) => values.first(),
        one => Some(one),
    };
    first
        .filter(|value| is_truthy(Some(value)))
        .map_or(String::new(), js_coerce)
}

fn verify_request(args: &Arguments) -> Result<Value> {
    let Some(input) = args.at(0).filter(|input| !input.is_null()) else {
        return Err(Error::cannot_read(args.at(0), "headers"));
    };
    let headers = js_spread(
        input
            .get("headers")
            .filter(|headers| !headers.is_null())
            .ok_or_else(no_object)?,
    );
    let headers: Vec<(&String, String)> = headers
        .iter()
        .map(|(name, value)| (name, header_text(value)))
        .collect();
    let headers: Vec<(&str, &str)> = headers
        .iter()
        .map(|(name, value)| (name.as_str(), value.as_str()))
        .collect();
    let body = input.get("body").unwrap_or(&Value::Null);
    let secret = input.get("secret").and_then(Value::as_str).unwrap_or("");
    Ok(Value::from(webhook::is_genuine(&headers, body, secret)))
}

/// The functions that are written here.
fn by_hand(name: &str, args: &[Value]) -> Option<Result<Option<Value>>> {
    let given = Arguments(args);
    let answer = match name {
        "buildOpenLigaDBQuery" => search(given.at(0), true).map(Value::from),
        "buildQueryString" => search(given.at(0), false).map(Value::from),
        "elevenLabsSpeechToTextRealtimeSampleRate" => Ok(session::sample_rate(given.at(0))),
        "signKieWebhook" => sign_webhook(&given),
        "verifyKieWebhookRequest" => verify_request(&given),
        "verifyKieWebhookSignature" => verify_signature(&given),
        "extractKieWebhookTaskId" => {
            return Some(Ok(given.at(0).and_then(webhook::task_id).map(Value::from)));
        }
        _ => return None,
    };
    Some(answer.map(Some))
}

/// Run the package's own code for a helper.
fn translated(provider: &ProviderSpec, call: FunctionId, args: &[Value]) -> Result<Option<Value>> {
    let Some(source) = provider.code else {
        return Err(Error::unsupported(format!(
            "{} has no functions",
            provider.provider
        )));
    };
    let args: Vec<Script> = args.iter().map(from_json).collect();
    let outcome = source
        .library()
        .and_then(|library| Code::of(library).call(call, &args));
    let Script::Object(outcome) = outcome.map_err(failed)? else {
        return Err(Error::unsupported(
            "a function that says neither what it gives nor what it throws",
        ));
    };
    let said = ordered_entries(&outcome.borrow()).into_iter().next();
    match said {
        Some((name, value)) if name.as_ref() == "error" => Err(thrown(&value).map_err(failed)?),
        Some((_, value)) => to_json(&value).map_err(failed),
        None => Ok(None),
    }
}

/// Call the function `name` that the package of `provider` exports. An
/// argument that is not there is `undefined`, and so is an answer of `None`.
pub fn call(provider: &ProviderSpec, name: &str, args: &[Value]) -> Result<Option<Value>> {
    if let Some(answer) = by_hand(name, args) {
        return answer;
    }
    let helper = provider.helpers.iter().find(|helper| helper.name == name);
    match helper.and_then(|helper| helper.call) {
        Some(call) => translated(provider, call, args),
        None => Err(Error::usage(format!(
            "{} has no function {name}",
            provider.provider
        ))),
    }
}
