//! Zod's English messages.

use apicity_script::js;
use serde_json::{Map, Value as Json};

type Fields = Map<String, Json>;

fn text<'a>(fields: &'a Fields, name: &str) -> &'a str {
    fields
        .get(name)
        .and_then(Json::as_str)
        .unwrap_or("undefined")
}

/// A field in a template: a number or a text without quotes.
fn printed(fields: &Fields, name: &str) -> String {
    fields
        .get(name)
        .map_or_else(|| "undefined".to_string(), js::to_js_string)
}

fn flag(fields: &Fields, name: &str) -> bool {
    fields.get(name).is_some_and(js::truthy)
}

/// A value in a list of what is allowed: a text in quotes.
fn listed(value: &Json) -> String {
    match value {
        Json::String(text) => format!("\"{text}\""),
        other => js::to_js_string(other),
    }
}

fn list(fields: &Fields, name: &str) -> Vec<Json> {
    match fields.get(name) {
        Some(Json::Array(items)) => items.clone(),
        _ => Vec::new(),
    }
}

fn joined(items: &[Json], separator: &str) -> String {
    let texts: Vec<String> = items.iter().map(listed).collect();
    texts.join(separator)
}

/// The unit a size is told in, for what has one.
fn unit(origin: &str) -> Option<&'static str> {
    match origin {
        "string" => Some("characters"),
        "file" => Some("bytes"),
        "array" | "set" => Some("items"),
        "map" => Some("entries"),
        _ => None,
    }
}

/// `>=` or `>`, or the words for an exact size.
fn relation<'a>(fields: &Fields, inclusive: &'a str, exclusive: &'a str) -> &'a str {
    match (flag(fields, "exact"), flag(fields, "inclusive")) {
        (true, _) => "exactly ",
        (false, true) => inclusive,
        (false, false) => exclusive,
    }
}

fn too_big(fields: &Fields) -> String {
    let relation = relation(fields, "<=", "<");
    let maximum = printed(fields, "maximum");
    let origin = match fields.get("origin") {
        Some(Json::String(origin)) => origin,
        _ => "value",
    };
    match unit(origin) {
        Some(unit) => format!("Too big: expected {origin} to have {relation}{maximum} {unit}"),
        None => format!("Too big: expected {origin} to be {relation}{maximum}"),
    }
}

fn too_small(fields: &Fields) -> String {
    let relation = relation(fields, ">=", ">");
    let minimum = printed(fields, "minimum");
    let origin = text(fields, "origin");
    match unit(origin) {
        Some(unit) => format!("Too small: expected {origin} to have {relation}{minimum} {unit}"),
        None => format!("Too small: expected {origin} to be {relation}{minimum}"),
    }
}

fn invalid_format(fields: &Fields) -> String {
    match text(fields, "format") {
        "starts_with" => format!(
            "Invalid string: must start with \"{}\"",
            text(fields, "prefix")
        ),
        "regex" => format!(
            "Invalid string: must match pattern {}",
            text(fields, "pattern")
        ),
        "url" => "Invalid URL".to_string(),
        "date" => "Invalid ISO date".to_string(),
        "base64" => "Invalid base64-encoded string".to_string(),
        other => format!("Invalid {other}"),
    }
}

fn invalid_value(fields: &Fields) -> String {
    let values = list(fields, "values");
    match values.as_slice() {
        [only] => format!("Invalid input: expected {}", listed(only)),
        _ => format!("Invalid option: expected one of {}", joined(&values, "|")),
    }
}

fn unrecognized_keys(fields: &Fields) -> String {
    let keys = list(fields, "keys");
    let plural = if keys.len() > 1 { "s" } else { "" };
    format!("Unrecognized key{plural}: {}", joined(&keys, ", "))
}

/// The message about an issue that was not given one. `received` is the type
/// of the value it is about.
pub fn usual(fields: &Fields, received: &str) -> String {
    match text(fields, "code") {
        "invalid_type" => {
            let expected = match text(fields, "expected") {
                "nan" => "NaN",
                other => other,
            };
            format!("Invalid input: expected {expected}, received {received}")
        }
        "invalid_value" => invalid_value(fields),
        "too_big" => too_big(fields),
        "too_small" => too_small(fields),
        "invalid_format" => invalid_format(fields),
        "not_multiple_of" => format!(
            "Invalid number: must be a multiple of {}",
            printed(fields, "divisor")
        ),
        "unrecognized_keys" => unrecognized_keys(fields),
        "invalid_key" => format!("Invalid key in {}", text(fields, "origin")),
        "invalid_element" => format!("Invalid value in {}", text(fields, "origin")),
        _ => "Invalid input".to_string(),
    }
}
