//! What some providers do to a request before they build anything from it:
//! send a field under another name, fill in one that is missing, or put the
//! keys in their schema's order.

use std::borrow::Cow;

use serde_json::{Map, Value};

use crate::json::js_trim;
use crate::request::{holds, Blob, Input};
use crate::spec::{DefaultSlot, HttpBinding, KeyOrder, RenameSlot};

type Fields = Map<String, Value>;

/// `{ [key]: value }`.
fn keyed(key: &str, value: Value) -> Value {
    let mut out = Map::new();
    out.insert(key.to_string(), value);
    Value::Object(out)
}

/// The value a renamed field is sent as: itself, or the object `key` makes.
fn renamed_value(value: &Value, slot: &RenameSlot) -> Value {
    let Some(key) = &slot.key else {
        return value.clone();
    };
    match (slot.each, value) {
        (Some(true), Value::Array(items)) => {
            items.iter().map(|item| keyed(key, item.clone())).collect()
        }
        _ => keyed(key, value.clone()),
    }
}

fn apply_renames(fields: &mut Fields, slots: &[RenameSlot]) {
    for slot in slots {
        let Some(value) = fields.shift_remove(&slot.field) else {
            continue;
        };
        if !fields.contains_key(&slot.to) {
            fields.insert(slot.to.clone(), renamed_value(&value, slot));
        }
    }
}

/// The conditions read the request as it was given.
fn apply_defaults(fields: &mut Fields, slots: &[DefaultSlot], given: &Value) {
    for slot in slots {
        if !fields.contains_key(&slot.name) && holds(slot.when.as_ref(), Some(given)) {
            fields.insert(slot.name.clone(), slot.value.clone());
        }
    }
}

/// A media reference with `image_url` sent as `url`, unless it has both.
fn media_reference(value: &Value) -> Value {
    let Value::Object(map) = value else {
        return value.clone();
    };
    let mut out = map.clone();
    let image_url = out.shift_remove("image_url");
    if let (false, Some(url)) = (out.contains_key("url"), image_url) {
        out.insert("url".to_string(), url);
    }
    Value::Object(out)
}

fn apply_references(fields: &mut Fields, names: &[String]) {
    for name in names {
        // `images?.map(…)`: nothing is left of a `null`.
        if fields.get(name).is_some_and(Value::is_null) {
            fields.shift_remove(name);
        }
        let Some(value) = fields.get_mut(name) else {
            continue;
        };
        *value = match &*value {
            Value::Array(items) => items.iter().map(media_reference).collect(),
            single => media_reference(single),
        };
    }
}

/// The keys `order` lists first and in that order, then the others.
fn in_order(mut fields: Fields, order: &[KeyOrder]) -> Fields {
    let mut out = Fields::new();
    for entry in order {
        let (name, nested) = match entry {
            KeyOrder::Name(name) => (name, &[][..]),
            KeyOrder::Nested(name, nested) => (name, nested.as_slice()),
        };
        if let Some(value) = fields.shift_remove(name) {
            out.insert(name.clone(), value_in_order(value, nested));
        }
    }
    out.extend(fields);
    out
}

/// `order` applied to an object, or to each object of a list. A file is not
/// a request object.
fn value_in_order(value: Value, order: &[KeyOrder]) -> Value {
    match value {
        value if order.is_empty() || Blob::from_value(&value).is_some() => value,
        Value::Object(fields) => Value::Object(in_order(fields, order)),
        Value::Array(items) => items
            .into_iter()
            .map(|item| value_in_order(item, order))
            .collect(),
        other => other,
    }
}

/// The input without the spaces around the texts the provider trims.
pub(crate) fn trimmed<'a>(binding: &HttpBinding, input: &'a Input) -> Cow<'a, Input> {
    if binding.trims.is_empty() {
        return Cow::Borrowed(input);
    }
    let mut out = input.clone();
    for name in &binding.trims {
        if let Some(text) = out.positional.get_mut(name) {
            *text = js_trim(text).to_string();
        }
        let field = out.body.as_mut().and_then(|body| body.get_mut(name));
        if let Some(Value::String(text)) = field {
            *text = js_trim(text).to_string();
        }
    }
    Cow::Owned(out)
}

/// The request as the provider rewrites it before it builds anything.
pub(crate) fn rewrite<'a>(
    binding: &HttpBinding,
    body: Option<&'a Value>,
) -> Option<Cow<'a, Value>> {
    let body = body?;
    let changes = !binding.rename.is_empty()
        || !binding.defaults.is_empty()
        || !binding.references.is_empty()
        || binding.order.is_some();
    let (true, Value::Object(given)) = (changes, body) else {
        return Some(Cow::Borrowed(body));
    };
    let mut fields = given.clone();
    apply_renames(&mut fields, &binding.rename);
    apply_defaults(&mut fields, &binding.defaults, body);
    apply_references(&mut fields, &binding.references);
    let fields = in_order(fields, binding.order.as_deref().unwrap_or(&[]));
    Some(Cow::Owned(Value::Object(fields)))
}
