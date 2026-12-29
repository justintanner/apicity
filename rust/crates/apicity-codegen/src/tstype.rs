//! Print a JSON Schema as a TypeScript type.
//!
//! The request schemas in the spec come from zod and use a small part of
//! JSON Schema: `type`, `properties`, `required`, `items`, `enum`, `const`,
//! `anyOf`, `additionalProperties`. Limits such as `minLength` or `pattern`
//! have no TypeScript form and are left to the description.

use serde_json::{Map, Value};

use crate::names::js_key;

fn indent(depth: usize) -> String {
    "  ".repeat(depth)
}

/// A JSON value as a TypeScript literal type.
fn literal(value: &Value) -> String {
    match value {
        Value::String(_) | Value::Number(_) | Value::Bool(_) | Value::Null => value.to_string(),
        _ => "unknown".to_string(),
    }
}

/// Wrap a union member that would otherwise swallow its neighbours.
fn member(text: String) -> String {
    let compound = text.contains(" | ") || text.contains(" & ") || text.contains("=>");
    if compound && !text.starts_with('{') && !text.starts_with("Array<") {
        return format!("({text})");
    }
    text
}

fn union(parts: Vec<String>) -> String {
    let mut seen: Vec<String> = Vec::new();
    for part in parts {
        if !seen.contains(&part) {
            seen.push(part);
        }
    }
    if seen.iter().any(|part| part == "unknown") {
        return "unknown".to_string();
    }
    match seen.len() {
        0 => "never".to_string(),
        1 => seen.remove(0),
        _ => seen
            .into_iter()
            .map(member)
            .collect::<Vec<String>>()
            .join(" | "),
    }
}

/// A description as the body of a doc comment, safe inside `/** */`.
pub fn doc_text(text: &str) -> String {
    text.replace("*/", "*\\/").trim().to_string()
}

fn doc_comment(schema: &Value, depth: usize) -> String {
    let Some(text) = schema.get("description").and_then(Value::as_str) else {
        return String::new();
    };
    let pad = indent(depth);
    let lines: Vec<String> = doc_text(text).lines().map(str::to_string).collect();
    if lines.len() == 1 {
        return format!("{pad}/** {} */\n", lines[0]);
    }
    let body: String = lines
        .iter()
        .map(|line| format!("{pad} * {line}\n").replace(" * \n", " *\n"))
        .collect();
    format!("{pad}/**\n{body}{pad} */\n")
}

fn object_type(schema: &Map<String, Value>, depth: usize) -> String {
    let empty = Map::new();
    let properties = schema
        .get("properties")
        .and_then(Value::as_object)
        .unwrap_or(&empty);
    let required: Vec<&str> = schema
        .get("required")
        .and_then(Value::as_array)
        .map(|names| names.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default();
    let extra = match schema.get("additionalProperties") {
        Some(Value::Object(rule)) => Some(type_of(&Value::Object(rule.clone()), depth + 1)),
        Some(Value::Bool(true)) => Some("unknown".to_string()),
        _ => None,
    };
    if properties.is_empty() {
        return format!(
            "Record<string, {}>",
            extra.unwrap_or_else(|| "unknown".to_string())
        );
    }
    let pad = indent(depth + 1);
    let mut out = String::from("{\n");
    for (name, property) in properties {
        let mark = if required.contains(&name.as_str()) {
            ""
        } else {
            "?"
        };
        out.push_str(&doc_comment(property, depth + 1));
        out.push_str(&format!(
            "{pad}{}{mark}: {};\n",
            js_key(name),
            type_of(property, depth + 1)
        ));
    }
    if extra.is_some() {
        out.push_str(&format!("{pad}[key: string]: unknown;\n"));
    }
    out.push_str(&format!("{}}}", indent(depth)));
    out
}

fn array_type(schema: &Map<String, Value>, depth: usize) -> String {
    match schema.get("items") {
        Some(items) => format!("Array<{}>", type_of(items, depth)),
        None => "unknown[]".to_string(),
    }
}

fn named_type(name: &str, schema: &Map<String, Value>, depth: usize) -> String {
    match name {
        "string" => "string".to_string(),
        "number" | "integer" => "number".to_string(),
        "boolean" => "boolean".to_string(),
        "null" => "null".to_string(),
        "array" => array_type(schema, depth),
        "object" => object_type(schema, depth),
        _ => "unknown".to_string(),
    }
}

/// The TypeScript type of `schema`, written at nesting `depth`.
pub fn type_of(schema: &Value, depth: usize) -> String {
    let Some(map) = schema.as_object() else {
        return match schema {
            Value::Bool(false) => "never".to_string(),
            _ => "unknown".to_string(),
        };
    };
    if let Some(value) = map.get("const") {
        return literal(value);
    }
    if let Some(values) = map.get("enum").and_then(Value::as_array) {
        return union(values.iter().map(literal).collect());
    }
    for key in ["anyOf", "oneOf"] {
        if let Some(parts) = map.get(key).and_then(Value::as_array) {
            return union(parts.iter().map(|part| type_of(part, depth)).collect());
        }
    }
    if let Some(parts) = map.get("allOf").and_then(Value::as_array) {
        let parts: Vec<String> = parts
            .iter()
            .map(|part| member(type_of(part, depth)))
            .collect();
        return parts.join(" & ");
    }
    match map.get("type") {
        Some(Value::String(name)) => named_type(name, map, depth),
        Some(Value::Array(names)) => union(
            names
                .iter()
                .filter_map(Value::as_str)
                .map(|name| named_type(name, map, depth))
                .collect(),
        ),
        _ if map.contains_key("properties") => object_type(map, depth),
        _ => "unknown".to_string(),
    }
}

/// True when a request built from `schema` may be left out entirely: it is
/// an object and none of its properties is required.
pub fn is_optional_request(schema: Option<&Value>) -> bool {
    let Some(schema) = schema else {
        return true;
    };
    let is_object = schema.get("type").and_then(Value::as_str) == Some("object");
    let required = schema
        .get("required")
        .and_then(Value::as_array)
        .is_some_and(|names| !names.is_empty());
    is_object && !required
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn scalars_unions_and_arrays() {
        assert_eq!(type_of(&json!({"type": "string"}), 0), "string");
        assert_eq!(type_of(&json!({"type": "integer"}), 0), "number");
        assert_eq!(
            type_of(&json!({"enum": ["a", "b", 3]}), 0),
            "\"a\" | \"b\" | 3"
        );
        assert_eq!(type_of(&json!({"const": "x"}), 0), "\"x\"");
        assert_eq!(
            type_of(&json!({"anyOf": [{"type": "string"}, {"type": "null"}]}), 0),
            "string | null"
        );
        assert_eq!(
            type_of(
                &json!({"type": "array", "items": {"anyOf": [{"type": "string"}, {"type": "number"}]}}),
                0
            ),
            "Array<string | number>"
        );
        assert_eq!(type_of(&json!({}), 0), "unknown");
        assert_eq!(
            type_of(&json!({"anyOf": [{"type": "string"}, {}]}), 0),
            "unknown"
        );
    }

    #[test]
    fn objects_mark_optional_properties() {
        let schema = json!({
            "type": "object",
            "properties": {
                "model": {"type": "string", "description": "Which model."},
                "top-p": {"type": "number"},
                "meta": {"type": "object", "additionalProperties": {"type": "string"}}
            },
            "required": ["model"]
        });
        assert_eq!(
            type_of(&schema, 0),
            "{\n  /** Which model. */\n  model: string;\n  \"top-p\"?: number;\n  meta?: Record<string, string>;\n}"
        );
        assert!(!is_optional_request(Some(&schema)));
        assert!(is_optional_request(Some(
            &json!({"type": "object", "properties": {}})
        )));
    }
}
