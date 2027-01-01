//! How the vectors and traces write what JSON has no form for, and what the
//! core takes in its place.

use serde_json::{json, Map, Value};

/// What a one-key marker object such as `{ "$text": … }` holds.
pub fn marker<'v>(value: &'v Value, name: &str) -> Option<&'v Value> {
    let map = value.as_object().filter(|map| map.len() == 1)?;
    map.get(name)
}

/// The class of bytes that are no `Blob`; a `Buffer` is a `Uint8Array`.
fn class_of(described: &Map<String, Value>) -> &'static str {
    match described.get("as").and_then(Value::as_str) {
        Some("ArrayBuffer") => "ArrayBuffer",
        _ => "Uint8Array",
    }
}

/// The facts of a `$blob` or `$bytes` marker, as the core reads a file.
pub fn file_facts(value: &Value) -> Option<Map<String, Value>> {
    if let Some(blob) = marker(value, "$blob") {
        return blob.as_object().cloned();
    }
    let mut facts = marker(value, "$bytes")?.as_object().cloned()?;
    let class = class_of(&facts);
    facts.insert("class".to_string(), class.into());
    Some(facts)
}

/// `value` with every file in it as the core reads one.
pub fn with_files(value: &Value) -> Value {
    if let Some(facts) = file_facts(value) {
        return json!({ "$blob": facts });
    }
    match value {
        Value::Array(items) => items.iter().map(with_files).collect(),
        Value::Object(map) => map
            .iter()
            .map(|(key, item)| (key.clone(), with_files(item)))
            .collect::<Map<String, Value>>()
            .into(),
        other => other.clone(),
    }
}
