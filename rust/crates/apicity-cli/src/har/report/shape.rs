//! How `har report` looks at JSON values: shortened for print, compared by
//! content, and reduced to the keys and types they hold. Port of the rest of
//! `har-report-values.ts`.

use std::cmp::Ordering;

use apicity_har::js::json::{array_index, cmp_utf16, js_entries, stringify};
use indexmap::{IndexMap, IndexSet};
use serde::Serialize;
use serde_json::{Map, Value};

use crate::har::values::is_placeholder;
use crate::jstext::{utf16_len, utf16_prefix};

/// Longer texts are cut in a report.
const LONGEST_TEXT: usize = 256;
const KEPT_OF_A_CUT_TEXT: usize = 60;
/// How many different values a list shows.
const LISTED_VALUES: usize = 20;

fn with_sorted_keys(map: &Map<String, Value>, of_value: fn(&Value) -> Value) -> Value {
    let mut keys: Vec<&String> = map.keys().collect();
    keys.sort_by(|left, right| cmp_utf16(left, right));
    Value::Object(
        keys.into_iter()
            .map(|key| (key.clone(), of_value(&map[key])))
            .collect(),
    )
}

/// A value fit to print: long texts cut, keys in order.
pub fn sanitize(value: &Value) -> Value {
    match value {
        Value::String(text) if utf16_len(text) > LONGEST_TEXT => Value::String(format!(
            "{}… <truncated {} chars>",
            utf16_prefix(text, KEPT_OF_A_CUT_TEXT),
            utf16_len(text)
        )),
        Value::Array(items) => Value::Array(items.iter().map(sanitize).collect()),
        Value::Object(map) => with_sorted_keys(map, sanitize),
        other => other.clone(),
    }
}

fn sorted(value: &Value) -> Value {
    match value {
        Value::Array(items) => Value::Array(items.iter().map(sorted).collect()),
        Value::Object(map) => with_sorted_keys(map, sorted),
        other => other.clone(),
    }
}

/// One text for every value of the same content, whatever its key order.
pub fn canonical(value: &Value) -> String {
    stringify(&sorted(value))
}

/// A value and how often it was seen. A value that was not there prints as
/// a count alone.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CountedValue {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub value: Option<Value>,
    pub count: usize,
}

/// The most frequent values, and how many more there were.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ValueList {
    pub values: Vec<CountedValue>,
    pub other_count: usize,
}

pub fn value_list<'a>(values: impl IntoIterator<Item = Option<&'a Value>>) -> ValueList {
    let mut counts: IndexMap<String, CountedValue> = IndexMap::new();
    for value in values {
        let key = value.map_or("null".to_string(), canonical);
        let row = counts.entry(key).or_insert_with(|| CountedValue {
            value: value.map(sanitize),
            count: 0,
        });
        row.count += 1;
    }
    let mut rows: Vec<(String, CountedValue)> = counts.into_iter().collect();
    rows.sort_by(|(left_key, left), (right_key, right)| {
        right
            .count
            .cmp(&left.count)
            .then_with(|| cmp_utf16(left_key, right_key))
    });
    let other_count = rows
        .iter()
        .skip(LISTED_VALUES)
        .map(|(_, row)| row.count)
        .sum();
    let values = rows
        .into_iter()
        .take(LISTED_VALUES)
        .map(|(_, row)| row)
        .collect();
    ValueList {
        values,
        other_count,
    }
}

/// The type of a value as a report names it. A placeholder stands in for
/// one media value.
fn type_name(value: &Value) -> &'static str {
    match value {
        Value::Object(_) if is_placeholder(value) => "media",
        Value::Null => "null",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
        Value::String(_) => "string",
        Value::Number(_) => "number",
        Value::Bool(_) => "boolean",
    }
}

type Types = IndexSet<&'static str>;

/// The members of a value that are the caller's own, not a placeholder's.
fn members(value: &Value) -> Vec<(&String, &Value)> {
    match value {
        Value::Object(map) if !is_placeholder(value) => js_entries(map),
        _ => Vec::new(),
    }
}

/// The types at each path of an object, two levels deep; a list counts as
/// its items.
fn shape(value: &Value) -> IndexMap<String, Types> {
    let mut found: IndexMap<String, Types> = IndexMap::new();
    let mut add = |path: String, value: &Value| {
        found.entry(path).or_default().insert(type_name(value));
    };
    for (key, member) in members(value) {
        add(key.clone(), member);
        for (inner, child) in members(member) {
            add(format!("{key}.{inner}"), child);
        }
        for item in member.as_array().into_iter().flatten() {
            for (inner, child) in members(item) {
                add(format!("{key}[].{inner}"), child);
            }
        }
    }
    found
}

/// The types seen at one path, and in how many of the values it was there.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Seen {
    pub types: Types,
    pub count: usize,
}

impl Seen {
    pub fn sorted_types(&self) -> Vec<&'static str> {
        let mut types: Vec<&'static str> = self.types.iter().copied().collect();
        types.sort_unstable();
        types
    }
}

/// The shape of several values together, paths in order.
pub fn shape_union<'a>(values: impl IntoIterator<Item = &'a Value>) -> Vec<(String, Seen)> {
    let mut union: IndexMap<String, Seen> = IndexMap::new();
    for value in values {
        for (path, types) in shape(value) {
            let seen = union.entry(path).or_default();
            seen.count += 1;
            seen.types.extend(types);
        }
    }
    let mut union: Vec<(String, Seen)> = union.into_iter().collect();
    union.sort_by(|(left, _), (right, _)| cmp_utf16(left, right));
    union
}

/// One step into a value.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Step {
    Key(String),
    Index(u64),
}

impl Step {
    /// A step as an issue lists it; anything but a text or a number is none.
    pub fn read(value: &Value) -> Option<Self> {
        match value {
            Value::String(key) => Some(Self::Key(key.clone())),
            Value::Number(number) => number.as_u64().map(Self::Index),
            _ => None,
        }
    }
}

fn step_into<'a>(value: &'a Value, step: &Step) -> Option<&'a Value> {
    match (value, step) {
        (Value::Object(map), Step::Key(key)) => map.get(key),
        (Value::Object(map), Step::Index(index)) => map.get(&index.to_string()),
        (Value::Array(items), Step::Index(index)) => items.get(usize::try_from(*index).ok()?),
        (Value::Array(items), Step::Key(key)) => items.get(array_index(key)? as usize),
        _ => None,
    }
}

pub fn at_path<'a>(value: &'a Value, path: &[Step]) -> Option<&'a Value> {
    path.iter().try_fold(value, step_into)
}

/// `messages[].role` for a path through any item of a list.
pub fn path_name(path: &[Step]) -> String {
    path.iter().fold(String::new(), |name, step| match step {
        Step::Index(_) => name + "[]",
        Step::Key(key) if name.is_empty() => key.clone(),
        Step::Key(key) => format!("{name}.{key}"),
    })
}

/// Whether a section of the report has something to go on, and if not, why.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Availability {
    pub available: bool,
    pub reason: Option<String>,
}

impl Availability {
    pub fn unless(reason: Option<&str>) -> Self {
        Self {
            available: reason.is_none(),
            reason: reason.map(str::to_string),
        }
    }
}

/// `a < b` between numbers of a report, which are never `NaN`.
pub fn compare_numbers(left: f64, right: f64) -> Ordering {
    left.partial_cmp(&right).unwrap_or(Ordering::Equal)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_long_text_is_cut_and_says_so() {
        let long = Value::String("é".repeat(257));
        let cut = format!("{}… <truncated 257 chars>", "é".repeat(60));
        assert_eq!(
            sanitize(&json!({"b": 1, "a": [long]})),
            json!({"a": [cut], "b": 1})
        );
        assert_eq!(sanitize(&json!("x".repeat(256))), json!("x".repeat(256)));
    }

    #[test]
    fn content_decides_and_not_key_order() {
        assert_eq!(
            canonical(&json!({"b": 1, "a": {"10": 1, "2": 2}})),
            r#"{"a":{"2":2,"10":1},"b":1}"#
        );
        assert_eq!(canonical(&json!([1.0, "x"])), r#"[1,"x"]"#);
    }

    #[test]
    fn values_are_listed_by_how_often_they_came() {
        let values = [json!("b"), json!("a"), json!("b")];
        let list = value_list(values.iter().map(Some).chain([None]));
        let seen: Vec<(Option<Value>, usize)> = list
            .values
            .into_iter()
            .map(|row| (row.value, row.count))
            .collect();
        let expected = [(Some(json!("b")), 2), (Some(json!("a")), 1), (None, 1)];
        assert_eq!(seen, expected);
        let many: Vec<Value> = (0..25).map(Value::from).collect();
        assert_eq!(value_list(many.iter().map(Some)).other_count, 5);
    }

    #[test]
    fn a_shape_goes_two_levels_deep() {
        let value = json!({"a": {"b": {"c": 1}}, "l": [{"x": 1}, {"x": null}, 3], "n": null,
            "m": {"_apicity_placeholder": {"bytes": 1}}});
        let shape: Vec<(String, Vec<&str>)> = shape_union([&value])
            .into_iter()
            .map(|(path, seen)| (path, seen.sorted_types()))
            .collect();
        let expected = [
            ("a", vec!["object"]),
            ("a.b", vec!["object"]),
            ("l", vec!["array"]),
            ("l[].x", vec!["null", "number"]),
            ("m", vec!["media"]),
            ("n", vec!["null"]),
        ];
        assert_eq!(
            shape,
            expected.map(|(path, types)| (path.to_string(), types))
        );
        // What was not kept has no members of its own.
        assert_eq!(shape_union([&value["m"]]), []);
    }

    #[test]
    fn a_path_leads_through_lists() {
        let value = json!({"a": [{"b": 7}]});
        let path = [Step::Key("a".into()), Step::Index(0), Step::Key("b".into())];
        assert_eq!(at_path(&value, &path), Some(&json!(7)));
        assert_eq!(at_path(&value, &path[..1]), value.get("a"));
        assert_eq!(path_name(&path), "a[].b");
        assert_eq!(path_name(&[]), "");
    }
}
