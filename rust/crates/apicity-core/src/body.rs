//! Build the body of the HTTP request a declarative binding describes.

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use indexmap::IndexMap;
use serde_json::{Map, Value};

use crate::encode::form_encode;
use crate::error::{Error, Result};
use crate::json::{js_coerce, js_join, js_ordered, js_string, stringify};
use crate::request::{
    get_path, holds, is_truthy, or_default, without_keys, Blob, Body, Context, Part,
};
use crate::spec::{BodySpec, FilenameRule, FormField, MediaTypeRule, OrSelf, PartSlot, RestParts};

/// A request body, and whether a `fetch` body was written as JSON.
pub(crate) struct BuiltBody {
    pub body: Body,
    pub is_json: bool,
}

/// A JSON body written field by field: `{ q: req.query }`, a field with
/// fields of its own being an object written the same way.
fn json_fields(fields: &[FormField], body: Option<&Value>) -> Value {
    let value_of = |field: &FormField| match (&field.fields, &field.value) {
        (Some(own), _) => Some(json_fields(own, body)),
        (None, Some(constant)) => Some(Value::String(constant.clone())),
        (None, None) => get_path(body, field.path.as_deref().unwrap_or(&[])).cloned(),
    };
    let out: Map<String, Value> = fields
        .iter()
        .filter(|field| holds(field.when.as_ref(), body))
        .filter_map(|field| Some((field.name.clone(), value_of(field)?)))
        .collect();
    Value::Object(out)
}

/// `{ request: body }`: the body under the key `wrap` names.
fn wrapped(spec: &BodySpec, value: Value) -> Value {
    match &spec.wrap {
        Some(key) => Value::Object(Map::from_iter([(key.clone(), value)])),
        None => value,
    }
}

/// The field a body is made from, or, for a request without it, the request
/// itself less what never travels; and which of the two it is.
fn source_of(
    from: &[String],
    or_self: Option<&OrSelf>,
    body: Option<&Value>,
) -> (Option<Value>, bool) {
    match (get_path(body, from), or_self) {
        (None, Some(rule)) => (without_keys(body, &[], &rule.omit), true),
        (own, _) => (own.cloned(), false),
    }
}

fn is_empty_object(value: &Value) -> bool {
    value.as_object().is_some_and(Map::is_empty)
}

/// What an absent request sends as JSON.
fn absent_json(spec: &BodySpec) -> Body {
    if spec.absent.as_deref() != Some("own") {
        return Body::None;
    }
    let mut own = spec.pre.clone().unwrap_or_default();
    own.extend(spec.post.clone().unwrap_or_default());
    Body::Text(stringify(&Value::Object(own)))
}

/// The request's own fields that a JSON body carries.
fn carried_fields(spec: &BodySpec, source: &Map<String, Value>) -> Map<String, Value> {
    if let Some(pick) = &spec.pick {
        return pick
            .iter()
            .filter_map(|key| Some((key.clone(), source.get(key)?.clone())))
            .collect();
    }
    let omit = spec.omit.as_deref().unwrap_or(&[]);
    js_ordered(source)
        .into_iter()
        .filter(|(key, _)| !omit.contains(key))
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect()
}

fn build_json_body(spec: &BodySpec, body: Option<&Value>) -> Body {
    if let Some(fields) = &spec.fields {
        return Body::Text(stringify(&json_fields(fields, body)));
    }
    if let (Some("attach"), Some(request @ Value::Object(fields))) = (spec.files.as_deref(), body) {
        if holds_file(request) {
            return attachment_form(fields);
        }
    }
    let from = spec.from.as_deref().unwrap_or(&[]);
    let (source, is_self) = source_of(from, spec.or_self.as_ref(), body);
    let Some(source) = source else {
        return absent_json(spec);
    };
    let Value::Object(source) = source else {
        return Body::Text(stringify(&wrapped(spec, source)));
    };
    let mut out = spec.pre.clone().unwrap_or_default();
    out.extend(carried_fields(spec, &source));
    out.extend(spec.post.clone().unwrap_or_default());
    let drops_empty = is_self || spec.empty.as_deref() == Some("none");
    if drops_empty && out.is_empty() {
        return Body::None;
    }
    Body::Text(stringify(&wrapped(spec, Value::Object(out))))
}

/// A body handed to `fetch` as it is: a string as text, a file as bytes,
/// anything else as JSON.
fn build_fetch_body(spec: &BodySpec, body: Option<&Value>) -> BuiltBody {
    let plain = |body: Body| BuiltBody {
        body,
        is_json: false,
    };
    let from = spec.from.as_deref().unwrap_or(&[]);
    let (source, is_self) = source_of(from, spec.or_self.as_ref(), body);
    match source {
        None => plain(Body::None),
        Some(source) if is_self && is_empty_object(&source) => plain(Body::None),
        Some(Value::String(text)) => plain(Body::Text(text)),
        Some(source) => match Blob::from_value(&source) {
            Some(blob) => plain(Body::Bytes(blob)),
            None => BuiltBody {
                body: Body::Text(stringify(&source)),
                is_json: true,
            },
        },
    }
}

/// What one field of a form adds to it, by name.
fn form_pairs(field: &FormField, body: Option<&Value>, context: &Context) -> Vec<(String, String)> {
    if field.spread == Some(true) {
        let own = body.and_then(Value::as_object).map(js_ordered);
        return own
            .unwrap_or_default()
            .into_iter()
            .map(|(name, value)| (name.clone(), js_coerce(value)))
            .collect();
    }
    let value = match (&field.value, &field.option, &field.path) {
        (Some(value), _, _) => Some(value.clone()),
        (None, Some(option), _) => context.options.get(option).map(js_coerce),
        (None, None, Some(path)) => get_path(body, path).map(js_coerce),
        (None, None, None) => None,
    };
    let missing = || (field.always == Some(true)).then(|| "undefined".to_string());
    let value = value.or_else(missing);
    Vec::from_iter(value.map(|value| (field.name.clone(), value)))
}

/// An `application/x-www-form-urlencoded` body, as `URLSearchParams` writes it.
fn build_form_body(spec: &BodySpec, body: Option<&Value>, context: &Context) -> Body {
    let fields = spec.fields.as_deref().unwrap_or(&[]);
    // `URLSearchParams.set`: a repeated name replaces the earlier value.
    let mut pairs: IndexMap<String, String> = IndexMap::new();
    pairs.extend(
        fields
            .iter()
            .flat_map(|field| form_pairs(field, body, context)),
    );
    let text = pairs
        .iter()
        .map(|(name, value)| format!("{}={}", form_encode(name), form_encode(value)))
        .collect::<Vec<_>>()
        .join("&");
    Body::Text(text)
}

/// A value that is given: neither missing nor `null`.
fn given_at<'a>(body: Option<&'a Value>, path: Option<&[String]>) -> Option<&'a Value> {
    get_path(body, path?).filter(|value| !value.is_null())
}

/// The filename a multipart file part is sent under. `item` is the entry of
/// the list the file came from.
fn part_filename(
    rule: Option<&FilenameRule>,
    blob: &Blob,
    body: Option<&Value>,
    item: &Value,
) -> Option<String> {
    let Some(rule) = rule else {
        return blob.filename.clone();
    };
    let told = |holder, path: Option<&[String]>| {
        let named = get_path(holder, path?)?;
        (!named.is_null() || rule.sends_null == Some(true)).then(|| js_coerce(named))
    };
    let named = told(body, rule.path.as_deref()).or_else(|| told(Some(item), rule.item.as_deref()));
    if named.is_some() {
        return named;
    }
    if rule.keep == Some(true) && blob.filename.is_some() {
        return blob.filename.clone();
    }
    rule.default.clone().or_else(|| blob.filename.clone())
}

/// `name.split(".").pop()?.toLowerCase()`: the whole name when it has no dot.
fn extension_of(name: &str) -> String {
    name.rsplit('.').next().unwrap_or("").to_lowercase()
}

/// The media type `rule` finds for a file whose own is `own`.
pub(crate) fn told_media_type(
    rule: &MediaTypeRule,
    own: Option<&str>,
    body: Option<&Value>,
) -> Option<String> {
    let told = given_at(body, rule.path.as_deref()).map(js_coerce);
    let kept = || own.filter(|_| rule.keep == Some(true)).map(str::to_string);
    let known = || {
        let name = js_coerce(given_at(body, rule.extension_of.as_deref())?);
        rule.types.get(&extension_of(&name)).cloned()
    };
    told.or_else(kept)
        .or_else(known)
        .or_else(|| rule.default.clone())
}

/// The media type a multipart file part is sent as.
pub(crate) fn part_media_type(
    rule: Option<&MediaTypeRule>,
    blob: &Blob,
    body: Option<&Value>,
) -> Option<String> {
    let own = blob.content_type.as_deref().filter(|own| !own.is_empty());
    match rule {
        None => own.map(str::to_string),
        Some(rule) => told_media_type(rule, own, body).map(|kind| blob_type(&kind)),
    }
}

/// The `type` a `Blob` keeps: lower case, and none unless it is all printable
/// ASCII.
fn blob_type(kind: &str) -> String {
    let printable = kind.bytes().all(|byte| (0x20..=0x7e).contains(&byte));
    if printable {
        kind.to_ascii_lowercase()
    } else {
        String::new()
    }
}

/// `new Blob([value])`: a file as it is, anything else as the text it reads
/// as.
fn wrapped_in_blob(value: Option<&Value>) -> Blob {
    let text = || value.map_or("undefined".to_string(), js_coerce);
    value.and_then(Blob::from_value).unwrap_or_else(|| Blob {
        base64: Some(BASE64.encode(text())),
        ..Blob::default()
    })
}

/// What `FormData` says when a part that is given a filename is no file.
const NOT_A_FILE: &str =
    "Failed to execute 'append' on 'FormData': parameter 2 is not of type 'Blob'";

/// True when the function names the part itself, as only a file may be.
fn is_named_file(slot: &PartSlot, body: Option<&Value>) -> bool {
    slot.filename.as_ref().is_some_and(|rule| {
        let told = rule.path.as_deref().and_then(|path| get_path(body, path));
        rule.default.is_some() || is_truthy(told)
    })
}

/// The text of a value that is no file: an object, or a list, as JSON where
/// the slot says so, and `String(value)` otherwise.
fn slot_text(slot: &PartSlot, value: &Value) -> String {
    if slot.json_always == Some(true) {
        return stringify(value);
    }
    let is_json = slot.json == Some(true) || (slot.json_list == Some(true) && value.is_array());
    if is_json {
        js_string(value)
    } else {
        js_coerce(value)
    }
}

/// The characters of a text that a slot takes apart.
fn characters(slot: &PartSlot, value: &Value) -> Option<Vec<Value>> {
    let text = value.as_str().filter(|_| slot.iterates == Some(true))?;
    Some(
        text.chars()
            .map(|character| Value::from(character.to_string()))
            .collect(),
    )
}

/// The values one field sends: each item of a list, or the value itself.
fn items_of(value: &Value, each: bool) -> Vec<&Value> {
    match value {
        Value::Array(items) if each => items.iter().collect(),
        single => vec![single],
    }
}

/// The parts one slot of the binding sends.
fn slot_parts(slot: &PartSlot, body: Option<&Value>) -> Result<Vec<Part>> {
    if !holds(slot.when.as_ref(), body) {
        return Ok(Vec::new());
    }
    let text = |value: &str| Part::Text {
        name: slot.name.clone(),
        value: value.to_string(),
    };
    if let Some(value) = &slot.value {
        return Ok(vec![text(value)]);
    }
    let given = get_path(body, slot.path.as_deref().unwrap_or(&[]));
    let named = |blob: Blob, item: &Value| Blob {
        filename: part_filename(slot.filename.as_ref(), &blob, body, item),
        content_type: part_media_type(slot.media_type.as_ref(), &blob, body),
        ..blob
    };
    if slot.wraps == Some(true) {
        let blob = named(wrapped_in_blob(given), &Value::Null);
        return Ok(vec![Part::File {
            name: slot.name.clone(),
            blob,
        }]);
    }
    let needs_file = is_named_file(slot, body);
    if needs_file && slot.when.is_none() && given.is_some_and(Value::is_null) {
        return Err(Error::type_error(NOT_A_FILE));
    }
    let present = or_default(given, slot.default.as_ref(), slot.sends_null);
    let Some(value) = present.filter(|value| !value.is_null()) else {
        // `form.append("file", req.file)`: a missing value as text.
        let is_sent =
            slot.always == Some(true) || (given.is_some() && slot.sends_null == Some(true));
        let missing = text(given.map_or("undefined", |_| "null"));
        return Ok(Vec::from_iter(is_sent.then_some(missing)));
    };
    if let (Some(separator), Value::Array(items)) = (&slot.join, value) {
        return Ok(vec![text(&js_join(items, separator))]);
    }
    let is_bracketed_list =
        slot.each == Some(true) && slot.brackets == Some(true) && value.is_array();
    let item_name = if is_bracketed_list {
        format!("{}[]", slot.name)
    } else {
        slot.name.clone()
    };
    let part_of = |item: &Value| {
        let held = given_at(Some(item), slot.item.as_deref()).unwrap_or(item);
        if needs_file && Blob::from_value(held).is_none() {
            return Err(Error::type_error(NOT_A_FILE));
        }
        Ok(match Blob::from_value(held) {
            Some(blob) => Part::File {
                name: item_name.clone(),
                blob: named(blob, item),
            },
            None => Part::Text {
                name: item_name.clone(),
                value: slot_text(slot, held),
            },
        })
    };
    if let Some(characters) = characters(slot, value) {
        return characters.iter().map(part_of).collect();
    }
    items_of(value, slot.each == Some(true))
        .into_iter()
        .map(part_of)
        .collect()
}

/// One of the request's own fields, or an item of one, as a part: a file as
/// it is, and objects and lists as JSON.
fn rest_part(name: &str, item: &Value) -> Part {
    let name = name.to_string();
    match Blob::from_value(item) {
        Some(blob) => Part::File { name, blob },
        None => Part::Text {
            name,
            value: js_string(item),
        },
    }
}

/// The request's own fields as parts: every one no named part and no other
/// slot took, in the order the request gives them. Nulls are left out.
fn rest_parts(
    rest: &RestParts,
    named: &[PartSlot],
    body: Option<&Value>,
    consumed: &[String],
) -> Vec<Part> {
    let Some(Value::Object(fields)) = body else {
        return Vec::new();
    };
    let is_taken = |key: &String| {
        consumed.contains(key)
            || rest.skip.contains(key)
            || named
                .iter()
                .any(|slot| slot.path.as_deref().and_then(<[String]>::first) == Some(key))
    };
    let is_split = |key: &String| rest.every_list == Some(true) || rest.each.contains(key);
    js_ordered(fields)
        .into_iter()
        .filter(|(key, _)| !is_taken(key))
        .flat_map(|(key, value)| {
            items_of(value, is_split(key))
                .into_iter()
                .map(move |item| (key, item))
        })
        .filter(|(_, item)| !item.is_null())
        .map(|(key, item)| rest_part(key, item))
        .collect()
}

/// Whether a value is a file, or holds one at any depth.
fn holds_file(value: &Value) -> bool {
    match value {
        Value::Object(map) => Blob::from_value(value).is_some() || map.values().any(holds_file),
        Value::Array(items) => items.iter().any(holds_file),
        _ => false,
    }
}

/// The part name of a file found at `path`: the steps to it, joined.
fn attachment_name(path: &[String]) -> String {
    let is_word = |c: char| c.is_ascii_alphanumeric() || c == '_';
    let step_name = |step: &String| {
        // Every run of other characters is one underscore.
        let mut out = String::new();
        let mut in_run = false;
        for character in step.chars() {
            if is_word(character) {
                out.push(character);
            } else if !in_run {
                out.push('_');
            }
            in_run = !is_word(character);
        }
        out
    };
    let steps: Vec<String> = path
        .iter()
        .map(step_name)
        .filter(|step| !step.is_empty())
        .collect();
    steps.join("_")
}

/// `value` with each file in it put on `parts` and named by a reference.
fn with_files_attached(value: &Value, path: &[String], parts: &mut Vec<Part>) -> Value {
    if let Some(blob) = Blob::from_value(value) {
        let name = attachment_name(path);
        let reference = Value::String(format!("attach://{name}"));
        parts.push(Part::File { name, blob });
        return reference;
    }
    let mut attached = |step: String, item: &Value| {
        let mut inner = path.to_vec();
        inner.push(step);
        with_files_attached(item, &inner, parts)
    };
    match value {
        Value::Array(items) => items
            .iter()
            .enumerate()
            .map(|(index, item)| attached(index.to_string(), item))
            .collect(),
        Value::Object(map) => js_ordered(map)
            .into_iter()
            .map(|(key, item)| (key.clone(), attached(key.clone(), item)))
            .collect(),
        scalar => scalar.clone(),
    }
}

/// A request that holds a file, as a form: a part per field, and a file
/// inside a field as a part of its own.
fn attachment_form(fields: &Map<String, Value>) -> Body {
    let mut parts = Vec::new();
    for (key, value) in js_ordered(fields) {
        if value.is_null() {
            continue;
        }
        if let Some(blob) = Blob::from_value(value) {
            parts.push(Part::File {
                name: key.clone(),
                blob,
            });
            continue;
        }
        let sent = with_files_attached(value, std::slice::from_ref(key), &mut parts);
        parts.push(Part::Text {
            name: key.clone(),
            value: js_string(&sent),
        });
    }
    Body::Multipart(parts)
}

fn build_multipart_body(
    spec: &BodySpec,
    body: Option<&Value>,
    consumed: &[String],
) -> Result<Body> {
    let named = spec.parts.as_deref().unwrap_or(&[]);
    let mut parts: Vec<Part> = Vec::new();
    for slot in named {
        parts.extend(slot_parts(slot, body)?);
    }
    let Some(rest) = &spec.rest else {
        return Ok(Body::Multipart(parts));
    };
    let own = rest_parts(rest, named, body, consumed);
    let at = match rest.position.as_deref() {
        Some("start") => 0,
        _ => parts.len(),
    };
    parts.splice(at..at, own);
    Ok(Body::Multipart(parts))
}

/// The body `spec` describes. `consumed` names the request fields the URL
/// and the headers already took.
pub(crate) fn build_body(
    spec: Option<&BodySpec>,
    body: Option<&Value>,
    context: &Context,
    consumed: &[String],
) -> Result<BuiltBody> {
    let Some(spec) = spec else {
        return Ok(BuiltBody {
            body: Body::None,
            is_json: false,
        });
    };
    if !holds(spec.when.as_ref(), body) {
        return build_body(spec.otherwise.as_deref(), body, context, consumed);
    }
    let from = spec.from.as_deref().unwrap_or(&[]);
    let built = match spec.kind.as_str() {
        "fetch" => return Ok(build_fetch_body(spec, body)),
        "json" => build_json_body(spec, body),
        "form" => build_form_body(spec, body, context),
        "const" => Body::Text(spec.text.clone().unwrap_or_default()),
        // A field handed to `fetch`: a file as its bytes, or its text.
        "text" | "bytes" => match given_at(body, Some(from)) {
            Some(value) => match Blob::from_value(value) {
                Some(blob) => Body::Bytes(blob),
                None => Body::Text(js_coerce(value)),
            },
            None => Body::None,
        },
        "multipart" => build_multipart_body(spec, body, consumed)?,
        _ => Body::None,
    };
    Ok(BuiltBody {
        is_json: spec.kind == "json" && matches!(built, Body::Text(_)),
        body: built,
    })
}
