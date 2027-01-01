//! Build the query string a declarative binding describes.

use serde_json::Value;

use crate::encode::{encode_uri_component, form_encode};
use crate::json::{js_coerce, js_ordered, js_spread, stringify};
use crate::request::{fill_template, get_path, holds, is_truthy, or_default, Context, Input};
use crate::spec::{HttpBinding, QueryRest, QuerySlot};

/// One pair: a name and its value, or the values of a `bareCsv` list, whose
/// items are encoded one by one and the commas between them not at all.
struct Pair {
    name: String,
    values: Vec<String>,
}

fn encode_part(text: &str, encode: &str) -> String {
    match encode {
        "component" => encode_uri_component(text),
        _ => form_encode(text),
    }
}

impl Pair {
    fn new(name: impl Into<String>, value: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            values: vec![value.into()],
        }
    }

    fn text(&self, encode: &str) -> String {
        let values: Vec<String> = self
            .values
            .iter()
            .map(|value| encode_part(value, encode))
            .collect();
        format!("{}={}", encode_part(&self.name, encode), values.join(","))
    }
}

/// How a field's value becomes pairs, as its slot, or the rest, says.
#[derive(Clone, Copy)]
struct Style<'a> {
    array: Option<&'a str>,
    always: bool,
    sends_null: bool,
    drops_nulls: bool,
    skip_empty: bool,
}

impl<'a> From<&'a QuerySlot> for Style<'a> {
    fn from(slot: &'a QuerySlot) -> Self {
        Self {
            array: slot.array.as_deref(),
            always: slot.always == Some(true),
            sends_null: slot.sends_null == Some(true),
            drops_nulls: slot.drops_nulls == Some(true),
            skip_empty: slot.skip_empty == Some(true),
        }
    }
}

impl<'a> From<&'a QueryRest> for Style<'a> {
    fn from(rest: &'a QueryRest) -> Self {
        Self {
            array: rest.array.as_deref(),
            always: false,
            sends_null: rest.sends_null == Some(true),
            drops_nulls: rest.drops_nulls == Some(true),
            skip_empty: rest.skip_empty == Some(true),
        }
    }
}

/// The items of a list as one value, their texts joined by commas.
fn comma_joined<'a>(items: impl Iterator<Item = &'a Value>) -> String {
    items.map(js_coerce).collect::<Vec<_>>().join(",")
}

/// The pairs of a field that holds a list.
fn list_pairs(name: &str, items: &[Value], style: Style) -> Vec<Pair> {
    let kept = items
        .iter()
        .filter(|item| !style.drops_nulls || !item.is_null());
    let is_empty = items.is_empty();
    match style.array {
        Some("csv") => Vec::from_iter((!is_empty).then(|| Pair::new(name, comma_joined(kept)))),
        Some("text") => vec![Pair::new(name, js_coerce(&Value::Array(items.to_vec())))],
        Some("json") => vec![Pair::new(name, stringify(&Value::Array(items.to_vec())))],
        Some("bareCsv") => {
            let values: Vec<String> = kept
                .filter(|item| is_truthy(Some(item)))
                .map(js_coerce)
                .collect();
            let name = name.to_string();
            Vec::from_iter((!values.is_empty()).then_some(Pair { name, values }))
        }
        Some("brackets") => kept
            .map(|item| Pair::new(format!("{name}[]"), js_coerce(item)))
            .collect(),
        _ => kept.map(|item| Pair::new(name, js_coerce(item))).collect(),
    }
}

/// Whether a value is an empty text or an empty list.
fn is_empty(value: &Value) -> bool {
    match value {
        Value::String(text) => text.is_empty(),
        Value::Array(items) => items.is_empty(),
        _ => false,
    }
}

/// The pairs one field sends. An absent one sends none, or, with `always`,
/// the text JavaScript makes of it; a null one also with `sends_null`.
fn field_pairs(name: &str, value: Option<&Value>, style: Style) -> Vec<Pair> {
    let present = match value {
        None => return Vec::from_iter(style.always.then(|| Pair::new(name, "undefined"))),
        Some(Value::Null) => {
            let is_sent = style.always || style.sends_null;
            return Vec::from_iter(is_sent.then(|| Pair::new(name, "null")));
        }
        Some(present) => present,
    };
    if style.skip_empty && is_empty(present) {
        return Vec::new();
    }
    match (style.array, present) {
        (Some("deep"), Value::Object(map)) => js_ordered(map)
            .into_iter()
            .map(|(key, item)| Pair::new(format!("{name}[{key}]"), js_coerce(item)))
            .collect(),
        (_, Value::Array(items)) => list_pairs(name, items, style),
        _ => vec![Pair::new(name, js_coerce(present))],
    }
}

/// One pair per `{field, op, value}` comparison: the key is the field for
/// `=`, and the field followed by the operator otherwise. A text is taken
/// apart by `for (const filter of filters)`, and none of its characters has
/// any of the three.
fn comparison_pairs(filters: Option<&Value>) -> Vec<Pair> {
    let filters = match filters {
        Some(Value::Array(filters)) => filters.clone(),
        Some(Value::String(text)) => text.chars().map(|_| Value::Bool(false)).collect(),
        _ => return Vec::new(),
    };
    let pair_of = |filter: &Value| {
        let text = |key: &str| filter.get(key).map_or("undefined".to_string(), js_coerce);
        let name = match text("op").as_str() {
            "=" => text("field"),
            op => format!("{}{op}", text("field")),
        };
        Pair::new(name, text("value"))
    };
    filters.iter().map(pair_of).collect()
}

/// The value a query slot sends: the request field, or the slot's `default`
/// for a missing one, and with `map: "flag"` a boolean as `1` or `0`.
fn slot_value(slot: &QuerySlot, body: Option<&Value>) -> Option<Value> {
    let given = get_path(body, slot.path.as_deref().unwrap_or(&[]));
    let value = or_default(given, slot.default.as_ref(), slot.sends_null)?;
    match (slot.map.as_deref(), value) {
        (Some("flag"), Value::Bool(flag)) => Some(Value::from(u8::from(*flag))),
        _ => Some(value.clone()),
    }
}

fn slot_pairs(
    slot: &QuerySlot,
    binding: &HttpBinding,
    body: Option<&Value>,
    context: &Context,
) -> Vec<Pair> {
    if let Some(path) = &slot.comparisons {
        return comparison_pairs(get_path(body, path));
    }
    if let Some(value) = &slot.value {
        return vec![Pair::new(
            slot.name.as_str(),
            fill_template(value, binding, context),
        )];
    }
    let value = slot_value(slot, body);
    field_pairs(&slot.name, value.as_ref(), slot.into())
}

/// The query a request gives as a whole, under the field `rest` names.
fn whole_query<'a>(rest: &QueryRest, body: Option<&'a Value>) -> Option<&'a Value> {
    let whole = body?.get(rest.own.as_ref()?)?;
    (whole.is_object() || whole.is_array()).then_some(whole)
}

/// The request's own fields that no other slot took, which `consumed` names
/// and is added to.
fn rest_pairs(rest: &QueryRest, body: Option<&Value>, consumed: &mut Vec<String>) -> Vec<Pair> {
    if let Some(whole) = whole_query(rest, body) {
        return js_ordered(&js_spread(whole))
            .into_iter()
            .flat_map(|(key, value)| field_pairs(key, Some(value), rest.into()))
            .collect();
    }
    if rest.own_only {
        return Vec::new();
    }
    let Some(Value::Object(source)) = get_path(body, &rest.from) else {
        return Vec::new();
    };
    let is_top_level = rest.from.is_empty();
    let is_left_out =
        |key: &String| (is_top_level && consumed.contains(key)) || rest.skip.contains(key);
    let sent: Vec<(&String, &Value)> = js_ordered(source)
        .into_iter()
        .filter(|(key, _)| !is_left_out(key))
        .collect();
    let pairs = sent
        .iter()
        .flat_map(|(key, value)| field_pairs(key, Some(value), rest.into()))
        .collect();
    if is_top_level {
        consumed.extend(sent.into_iter().map(|(key, _)| key.clone()));
    }
    pairs
}

/// The query string, without its `?`; `None` when there is nothing to send.
/// The names of the request fields it took are added to `consumed`.
pub(crate) fn build_query(
    binding: &HttpBinding,
    input: &Input,
    body: Option<&Value>,
    context: &Context,
    consumed: &mut Vec<String>,
) -> Option<String> {
    consumed.extend(
        binding
            .query
            .iter()
            .filter_map(|slot| match slot.path.as_deref() {
                Some([name]) => Some(name.clone()),
                _ => None,
            }),
    );
    // A list's filters are sent only `without` the id that asks for one item.
    let is_given =
        |param: Option<&String>| param.is_some_and(|name| input.positional.contains_key(name));
    let own = binding
        .query
        .iter()
        .filter(|slot| !is_given(slot.without.as_ref()) && holds(slot.when.as_ref(), body))
        .flat_map(|slot| slot_pairs(slot, binding, body, context));
    let mut pairs: Vec<Pair> = own.collect();
    if let Some(rest) = &binding.query_rest {
        let others = match is_given(rest.without.as_ref()) {
            true => Vec::new(),
            false => rest_pairs(rest, body, consumed),
        };
        let at = match rest.position.as_deref() {
            Some("start") => 0,
            _ => pairs.len(),
        };
        pairs.splice(at..at, others);
    }
    let encode = binding.query_encode.as_deref().unwrap_or("form");
    let texts: Vec<String> = pairs.iter().map(|pair| pair.text(encode)).collect();
    (!texts.is_empty()).then(|| texts.join("&"))
}
