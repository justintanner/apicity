//! What `har report` reads off an endpoint's JSON Schema: which alternative
//! a request chose, the keys the schema names and the defaults it declares.
//! Port of `har-report-schema.ts`; `validation.rs` holds the check itself.

use apicity_core::EndpointSpec;
use apicity_har::js::json::{cmp_utf16, js_entries};
use indexmap::IndexMap;
use serde::Serialize;
use serde_json::{Map, Value};

use crate::har::report::shape::{path_name, Step};
use crate::har::values::{is_placeholder, sorted_unique};

/// The request schema of an endpoint.
///
/// The TypeScript report also knows a schema it could not load or convert.
/// The spec holds every schema converted already, so here an endpoint has
/// one or it has none.
#[derive(Debug, Clone, Copy)]
pub struct SchemaInfo {
    pub json: Option<&'static Value>,
    /// The key that tells the alternatives of the schema apart.
    pub variant_key: Option<&'static str>,
}

impl SchemaInfo {
    pub fn of(endpoint: &'static EndpointSpec) -> Self {
        let json = apicity_spec::schema(endpoint);
        Self {
            json,
            variant_key: json.and_then(variant_key),
        }
    }

    pub fn status(&self) -> &'static str {
        match self.json {
            Some(_) => "ok",
            None => "absent",
        }
    }

    /// Why nothing can be checked against the schema, if so.
    pub fn reason(&self) -> Option<&'static str> {
        match self.json {
            Some(_) => None,
            None => Some("endpoint has no .schema"),
        }
    }

    pub fn option_count(&self) -> usize {
        self.json.map_or(0, |json| options(json).len())
    }
}

/// The alternative a request chose: `model=gpt-image-2`.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize)]
pub struct Variant {
    pub key: String,
    pub value: String,
}

/// The alternatives of a schema that is a choice.
fn options(node: &Value) -> Vec<&Value> {
    let options = node.get("anyOf").and_then(Value::as_array);
    options
        .into_iter()
        .flatten()
        .filter(|option| option.is_object())
        .collect()
}

fn properties(node: &Value) -> Option<&Map<String, Value>> {
    node.get("properties").and_then(Value::as_object)
}

/// The one text a key of an alternative may hold.
fn constant<'a>(option: &'a Value, key: &str) -> Option<&'a str> {
    properties(option)?.get(key)?.get("const")?.as_str()
}

/// The first key, in order, that every alternative holds a constant under.
fn variant_key(node: &'static Value) -> Option<&'static str> {
    let options = options(node);
    let mut keys: Vec<&String> = properties(options.first()?)?.keys().collect();
    keys.sort_by(|left, right| cmp_utf16(left, right));
    let is_constant = |key: &&String| options.iter().all(|option| constant(option, key).is_some());
    keys.into_iter().find(is_constant).map(String::as_str)
}

/// The part of a schema that describes one variant.
#[derive(Debug, Clone, Copy)]
pub struct Selected {
    /// The chosen alternative, or the whole schema when there was no choice.
    pub node: Option<&'static Value>,
    /// Which alternative it is.
    pub index: Option<usize>,
}

pub fn selected_schema(info: &SchemaInfo, variant: Option<&Variant>) -> Selected {
    let Some(variant) = variant else {
        return Selected {
            node: info.json,
            index: None,
        };
    };
    let options = info.json.map(options).unwrap_or_default();
    let index = options
        .iter()
        .position(|option| constant(option, &variant.key) == Some(variant.value.as_str()));
    Selected {
        node: index.map(|index| options[index]),
        index,
    }
}

/// What several schemas together say of the value they describe.
#[derive(Default)]
struct Children<'a> {
    /// One of them allows anything.
    is_open: bool,
    keys: IndexMap<&'a str, Vec<&'a Value>>,
    items: Vec<&'a Value>,
}

/// The schemas a schema is made of.
fn members(node: &Value) -> Vec<&Value> {
    ["anyOf", "allOf"]
        .iter()
        .filter_map(|name| node.get(name)?.as_array())
        .flatten()
        .filter(|member| member.is_object())
        .collect()
}

/// For a schema without parts: it names neither keys nor items, and is of an
/// object or of anything.
fn allows_anything(node: &Value) -> bool {
    let has = |name: &str| node.get(name).is_some_and(|value| !value.is_null());
    let is_object = match node.get("type") {
        None | Some(Value::Null) => true,
        Some(name) => name == "object",
    };
    !has("properties") && !has("items") && is_object
}

fn children<'a>(nodes: &[&'a Value]) -> Children<'a> {
    let mut found = Children::default();
    for node in nodes {
        for (key, child) in properties(node).into_iter().flatten() {
            if child.is_object() {
                found.keys.entry(key).or_default().push(child);
            }
        }
        found
            .items
            .extend(node.get("items").filter(|items| items.is_object()));
        let nested = members(node);
        if nested.is_empty() {
            found.is_open |= allows_anything(node);
            continue;
        }
        let nested = children(&nested);
        found.is_open |= nested.is_open;
        for (key, schemas) in nested.keys {
            found.keys.entry(key).or_default().extend(schemas);
        }
        found.items.extend(nested.items);
    }
    found
}

fn joined(path: &[Step], step: Step) -> Vec<Step> {
    path.iter().cloned().chain([step]).collect()
}

fn walk_keys(value: &Value, nodes: &[&Value], path: &[Step], found: &mut Vec<String>) {
    let known = children(nodes);
    // A placeholder stands in for a media value, whose keys no schema names.
    if known.is_open || is_placeholder(value) {
        return;
    }
    if let Value::Object(map) = value {
        for (key, child) in js_entries(map) {
            let path = joined(path, Step::Key(key.clone()));
            match known.keys.get(key.as_str()) {
                Some(nodes) => walk_keys(child, nodes, &path, found),
                None => found.push(path_name(&path)),
            }
        }
    }
    let items = value.as_array().into_iter().flatten().enumerate();
    for (index, item) in items.filter(|(_, item)| item.is_object()) {
        walk_keys(
            item,
            &known.items,
            &joined(path, Step::Index(index as u64)),
            found,
        );
    }
}

/// The keys of a request its schema does not name.
pub fn unknown_keys(body: &Value, node: &Value) -> Vec<String> {
    let mut found = Vec::new();
    walk_keys(body, &[node], &[], &mut found);
    sorted_unique(found.iter().map(String::as_str))
}

/// A default a schema declares.
#[derive(Debug, Clone, PartialEq)]
pub struct SchemaDefault<'a> {
    pub path: String,
    pub segments: Vec<String>,
    pub value: &'a Value,
}

fn walk_defaults<'a>(
    node: &'a Value,
    segments: &[String],
    found: &mut IndexMap<String, SchemaDefault<'a>>,
) {
    if let Some(value) = node.get("default").filter(|_| !segments.is_empty()) {
        let path = segments.join(".");
        let segments = segments.to_vec();
        found.insert(
            path.clone(),
            SchemaDefault {
                path,
                segments,
                value,
            },
        );
    }
    for (key, child) in properties(node).into_iter().flat_map(js_entries) {
        if child.is_object() {
            let segments: Vec<String> = segments.iter().chain([key]).cloned().collect();
            walk_defaults(child, &segments, found);
        }
    }
    let parts = node
        .get("allOf")
        .and_then(Value::as_array)
        .into_iter()
        .flatten();
    for part in parts.filter(|part| part.is_object()) {
        walk_defaults(part, segments, found);
    }
}

/// The defaults of a schema, by path.
pub fn defaults(node: &Value) -> Vec<SchemaDefault<'_>> {
    let mut found = IndexMap::new();
    walk_defaults(node, &[], &mut found);
    let mut found: Vec<SchemaDefault> = found.into_values().collect();
    found.sort_by(|left, right| cmp_utf16(&left.path, &right.path));
    found
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn info(schema: Value) -> SchemaInfo {
        let json: &'static Value = Box::leak(Box::new(schema));
        SchemaInfo {
            json: Some(json),
            variant_key: variant_key(json),
        }
    }

    fn choice() -> SchemaInfo {
        let option = |model: &str| json!({"properties": {"size": {"type": "string"}, "model": {"const": model}}});
        info(json!({"anyOf": [option("a"), option("b")]}))
    }

    #[test]
    fn a_choice_is_told_apart_by_the_key_that_is_constant_in_all() {
        assert_eq!(choice().variant_key, Some("model"));
        let uneven = json!({"anyOf": [{"properties": {"a": {"const": "x"}}}, {"properties": {}}]});
        assert_eq!(info(uneven).variant_key, None);
        assert_eq!(
            info(json!({"properties": {"a": {"const": "x"}}})).variant_key,
            None
        );
    }

    #[test]
    fn the_variant_selects_its_alternative() {
        let info = choice();
        let variant = |value: &str| Variant {
            key: "model".into(),
            value: value.into(),
        };
        assert_eq!(selected_schema(&info, Some(&variant("b"))).index, Some(1));
        assert!(selected_schema(&info, Some(&variant("c"))).node.is_none());
        assert_eq!(selected_schema(&info, None).node, info.json);
    }

    #[test]
    fn a_key_no_schema_names_is_unknown() {
        let schema = json!({"type": "object", "properties": {
            "text": {"type": "string"},
            "free": {"type": "object"},
            "list": {"type": "array", "items": {"properties": {"a": {"type": "string"}}}},
            "either": {"anyOf": [{"properties": {"x": {}}}, {"properties": {"y": {}}}]},
        }});
        let body = json!({
            "zz": 1, "free": {"any": 1}, "list": [{"a": 1, "b": 2}, 3, {"b": 1}],
            "either": {"x": 1, "y": 2, "z": 3}, "text": {"_apicity_placeholder": {}},
        });
        assert_eq!(unknown_keys(&body, &schema), ["either.z", "list[].b", "zz"]);
    }

    #[test]
    fn defaults_are_found_through_objects_and_joined_schemas() {
        let schema = json!({"default": {}, "properties": {
            "b": {"default": null},
            "a": {"properties": {"c": {"default": 3}}, "allOf": [{"default": {"c": 4}}]},
        }});
        let found: Vec<(String, Value)> = defaults(&schema)
            .into_iter()
            .map(|row| (row.path, row.value.clone()))
            .collect();
        let expected = [
            ("a", json!({"c": 4})),
            ("a.c", json!(3)),
            ("b", json!(null)),
        ];
        assert_eq!(
            found,
            expected.map(|(path, value)| (path.to_string(), value))
        );
    }
}
