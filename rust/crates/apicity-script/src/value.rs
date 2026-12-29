//! The values the evaluator computes with, and JavaScript's rules for them.
//!
//! Only what the exported code use is here: the primitives, arrays, plain
//! objects, functions, `Set`, `Map`, regular expressions and the handful of
//! global objects (`Math`, `Number`, ...). Arrays and objects are shared and
//! mutable, as in JavaScript; equality between them is identity.

use std::cell::RefCell;
use std::rc::Rc;

use indexmap::IndexMap;

use super::ast::{FunctionDef, Name};
use super::regex::Regex;
use super::scope::Scope;
use crate::js;
use crate::js::object_prototype_member;
use crate::js_value::JsValue;

/// What a failed evaluation reports: the message JavaScript throws, or the
/// name of a construct this evaluator does not support.
pub type Res<T> = Result<T, String>;

/// A plain object's own properties, in insertion order.
pub type ObjectMap = IndexMap<Name, Value>;

/// A function written in the exported code, with the scope it was made in.
pub struct Closure {
    pub def: Rc<FunctionDef>,
    pub scope: Rc<Scope>,
}

/// The global objects and functions the modules use.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Global {
    Math,
    Json,
    Number,
    Object,
    Array,
    String,
    Boolean,
    EncodeUriComponent,
    Blob,
    File,
    /// A member every object inherits, by its name (`constructor`,
    /// `toString`, ...). A plain lookup of such a key finds it. Nothing calls
    /// it; it only has to be truthy and to print as JavaScript prints it.
    Inherited(&'static str),
}

impl Global {
    /// Every global is a function but `Math`, `JSON` and `Object.prototype`.
    fn is_function(self) -> bool {
        !matches!(self, Self::Math | Self::Json | Self::Inherited("__proto__"))
    }
}

/// A file's content as a request holds it: its name when it is a `File`, and
/// whatever the caller needs to find the bytes again.
#[derive(Debug, PartialEq)]
pub struct BlobValue {
    pub name: Option<String>,
    /// The class of bytes that are no `Blob`, such as `ArrayBuffer`.
    pub class: Option<String>,
    pub source: serde_json::Value,
}

/// A function the program around the evaluator provides.
pub type NativeFunction = dyn Fn(&[Value]) -> Res<Value>;

#[derive(Clone)]
pub enum Value {
    Undefined,
    Null,
    Bool(bool),
    Number(f64),
    Str(Name),
    Array(Rc<RefCell<Vec<Value>>>),
    Object(Rc<RefCell<ObjectMap>>),
    Closure(Rc<Closure>),
    Global(Global),
    /// A `Set`: its values in insertion order.
    Set(Rc<RefCell<Vec<Value>>>),
    /// A `Map`: its entries in insertion order.
    Map(Rc<RefCell<Vec<(Value, Value)>>>),
    Regex(Rc<Regex>),
    /// A `TextEncoder`.
    Encoder,
    /// The bytes an encoder wrote.
    Bytes(Rc<[u8]>),
    /// A `Blob` or a `File`.
    Blob(Rc<BlobValue>),
    Native(Rc<NativeFunction>),
}

impl Value {
    pub fn str(text: &str) -> Self {
        Self::Str(Rc::from(text))
    }

    pub fn array(items: Vec<Value>) -> Self {
        Self::Array(Rc::new(RefCell::new(items)))
    }

    pub fn object(properties: ObjectMap) -> Self {
        Self::Object(Rc::new(RefCell::new(properties)))
    }

    pub fn set(items: Vec<Value>) -> Self {
        Self::Set(Rc::new(RefCell::new(items)))
    }

    pub fn map(entries: Vec<(Value, Value)>) -> Self {
        Self::Map(Rc::new(RefCell::new(entries)))
    }

    pub fn is_nullish(&self) -> bool {
        matches!(self, Self::Undefined | Self::Null)
    }

    pub fn is_callable(&self) -> bool {
        match self {
            Self::Closure(_) | Self::Native(_) => true,
            Self::Global(global) => global.is_function(),
            _ => false,
        }
    }

    /// Whether `if (value)` runs its branch.
    pub fn truthy(&self) -> bool {
        match self {
            Self::Undefined | Self::Null => false,
            Self::Bool(flag) => *flag,
            Self::Number(number) => *number != 0.0 && !number.is_nan(),
            Self::Str(text) => !text.is_empty(),
            _ => true,
        }
    }

    /// `typeof value`.
    pub fn type_of(&self) -> &'static str {
        match self {
            Self::Undefined => "undefined",
            Self::Bool(_) => "boolean",
            Self::Number(_) => "number",
            Self::Str(_) => "string",
            Self::Closure(_) | Self::Native(_) => "function",
            Self::Global(global) if global.is_function() => "function",
            _ => "object",
        }
    }

    /// `Number(value)`. An array or an object is read through its string.
    pub fn to_number(&self) -> Res<f64> {
        Ok(match self {
            Self::Undefined => f64::NAN,
            Self::Null => 0.0,
            Self::Bool(flag) => f64::from(u8::from(*flag)),
            Self::Number(number) => *number,
            Self::Str(text) => js::string_to_number(text),
            Self::Closure(_) | Self::Native(_) | Self::Global(_) => f64::NAN,
            other => js::string_to_number(&other.to_text()?),
        })
    }

    /// `String(value)`, also what a template literal and `+` write.
    pub fn to_text(&self) -> Res<String> {
        Ok(match self {
            Self::Undefined => "undefined".to_string(),
            Self::Null => "null".to_string(),
            Self::Bool(flag) => flag.to_string(),
            Self::Number(number) => js::number_to_string(*number),
            Self::Str(text) => text.to_string(),
            Self::Array(items) => join_items(&items.borrow(), ",")?,
            Self::Object(object) => object_text(&object.borrow())?,
            Self::Set(_) => "[object Set]".to_string(),
            Self::Map(_) => "[object Map]".to_string(),
            Self::Encoder => "[object TextEncoder]".to_string(),
            Self::Bytes(bytes) => bytes_text(bytes),
            Self::Regex(regex) => format!("/{}/{}", regex.source, regex.flags),
            Self::Global(Global::Inherited(name)) => js::inherited_member_text(name),
            Self::Blob(blob) => format!("[object {}]", blob.constructor()),
            Self::Closure(_) | Self::Native(_) | Self::Global(_) => {
                return Err("unsupported: a function converted to a string".to_string())
            }
        })
    }

    /// The property key a value names: `object[value]`.
    pub fn to_key(&self) -> Res<Name> {
        match self {
            Self::Str(text) => Ok(text.clone()),
            other => other.to_text().map(|text| Rc::from(text.as_str())),
        }
    }
}

/// Whether a value is of the class of that name. A request holds no value of
/// any other class than those that have bytes.
pub fn is_instance(value: &Value, class: &str) -> bool {
    let Value::Blob(blob) = value else {
        return false;
    };
    match &blob.class {
        Some(own) => own == class,
        None => class == "Blob" || (class == "File" && blob.name.is_some()),
    }
}

/// `value instanceof class`, for the classes the exported code asks about.
pub fn instance_of(value: &Value, class: &Value) -> Res<bool> {
    match class {
        Value::Global(Global::Blob) => Ok(is_instance(value, "Blob")),
        Value::Global(Global::File) => Ok(is_instance(value, "File")),
        _ => Err("unsupported: instanceof another class".to_string()),
    }
}

/// The name a value goes by in a schema's messages: `typeof`, but `null`,
/// `array`, `nan` and the class of an object that is not a plain one.
pub fn parsed_type(value: &Value) -> &str {
    match value {
        Value::Null => "null",
        Value::Array(_) => "array",
        Value::Number(number) if number.is_nan() => "nan",
        Value::Blob(blob) => blob.constructor(),
        Value::Set(_) => "Set",
        Value::Map(_) => "Map",
        Value::Regex(_) => "RegExp",
        other => other.type_of(),
    }
}

fn bytes_text(bytes: &[u8]) -> String {
    let parts: Vec<String> = bytes.iter().map(u8::to_string).collect();
    parts.join(",")
}

/// `String(object)`. An object from JSON that has a `toString` of its own has
/// one that is no function, which JavaScript refuses.
fn object_text(object: &ObjectMap) -> Res<String> {
    if object.contains_key("toString") {
        return Err("Cannot convert object to primitive value".to_string());
    }
    Ok("[object Object]".to_string())
}

/// `items.join(separator)`: null and undefined items are written as nothing.
pub fn join_items(items: &[Value], separator: &str) -> Res<String> {
    let mut parts: Vec<String> = Vec::with_capacity(items.len());
    for item in items {
        parts.push(if item.is_nullish() {
            String::new()
        } else {
            item.to_text()?
        });
    }
    Ok(parts.join(separator))
}

/// `left === right`.
pub fn strict_eq(left: &Value, right: &Value) -> bool {
    match (left, right) {
        (Value::Undefined, Value::Undefined) | (Value::Null, Value::Null) => true,
        (Value::Bool(a), Value::Bool(b)) => a == b,
        (Value::Number(a), Value::Number(b)) => a == b,
        (Value::Str(a), Value::Str(b)) => a == b,
        (Value::Array(a), Value::Array(b)) => Rc::ptr_eq(a, b),
        (Value::Object(a), Value::Object(b)) => Rc::ptr_eq(a, b),
        (Value::Closure(a), Value::Closure(b)) => Rc::ptr_eq(a, b),
        (Value::Global(a), Value::Global(b)) => a == b,
        (Value::Set(a), Value::Set(b)) => Rc::ptr_eq(a, b),
        (Value::Map(a), Value::Map(b)) => Rc::ptr_eq(a, b),
        (Value::Regex(a), Value::Regex(b)) => Rc::ptr_eq(a, b),
        (Value::Bytes(a), Value::Bytes(b)) => Rc::ptr_eq(a, b),
        (Value::Encoder, Value::Encoder) => true,
        (Value::Blob(a), Value::Blob(b)) => Rc::ptr_eq(a, b),
        (Value::Native(a), Value::Native(b)) => Rc::ptr_eq(a, b),
        _ => false,
    }
}

/// The equality `includes`, `Set` and `Map` use: `===`, but NaN equals NaN.
pub fn same_value_zero(left: &Value, right: &Value) -> bool {
    match (left, right) {
        (Value::Number(a), Value::Number(b)) if a.is_nan() && b.is_nan() => true,
        _ => strict_eq(left, right),
    }
}

fn is_primitive(value: &Value) -> bool {
    matches!(
        value,
        Value::Undefined | Value::Null | Value::Bool(_) | Value::Number(_) | Value::Str(_)
    )
}

/// An object as the primitive `==` and `+` compare and add: its string.
pub fn to_primitive(value: &Value) -> Res<Value> {
    if is_primitive(value) {
        return Ok(value.clone());
    }
    value.to_text().map(|text| Value::str(&text))
}

/// `left == right`.
pub fn loose_eq(left: &Value, right: &Value) -> Res<bool> {
    if left.is_nullish() || right.is_nullish() {
        return Ok(left.is_nullish() && right.is_nullish());
    }
    if !is_primitive(left) && !is_primitive(right) {
        return Ok(strict_eq(left, right));
    }
    let (left, right) = (to_primitive(left)?, to_primitive(right)?);
    Ok(match (&left, &right) {
        (Value::Str(a), Value::Str(b)) => a == b,
        _ => left.to_number()? == right.to_number()?,
    })
}

/// Whether a key is an array index, which JavaScript lists first.
fn array_index(key: &str) -> Option<u32> {
    if key.is_empty() || (key.len() > 1 && key.starts_with('0')) {
        return None;
    }
    if !key.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    key.parse::<u32>().ok().filter(|index| *index < u32::MAX)
}

/// An object's own keys in the order JavaScript lists them: array-index keys
/// ascending, then the others as they were added.
pub fn ordered_keys(object: &ObjectMap) -> Vec<Name> {
    let mut indexed: Vec<(u32, Name)> = Vec::new();
    let mut named: Vec<Name> = Vec::new();
    for key in object.keys() {
        match array_index(key) {
            Some(index) => indexed.push((index, key.clone())),
            None => named.push(key.clone()),
        }
    }
    indexed.sort_by_key(|(index, _)| *index);
    indexed
        .into_iter()
        .map(|(_, key)| key)
        .chain(named)
        .collect()
}

/// An object's own entries in `ordered_keys` order.
pub fn ordered_entries(object: &ObjectMap) -> Vec<(Name, Value)> {
    ordered_keys(object)
        .into_iter()
        .map(|key| {
            let value = object[&key].clone();
            (key, value)
        })
        .collect()
}

/// The UTF-16 units of a string, which is what JavaScript indexes.
pub fn utf16(text: &str) -> Vec<u16> {
    text.encode_utf16().collect()
}

fn string_property(text: &str, key: &str) -> Value {
    if key == "length" {
        return Value::Number(js::utf16_len(text) as f64);
    }
    let Some(index) = array_index(key) else {
        return Value::Undefined;
    };
    utf16(text)
        .get(index as usize)
        .map_or(Value::Undefined, |unit| {
            Value::str(&String::from_utf16_lossy(&[*unit]))
        })
}

fn array_property(items: &[Value], key: &str) -> Value {
    if key == "length" {
        return Value::Number(items.len() as f64);
    }
    array_index(key)
        .and_then(|index| items.get(index as usize).cloned())
        .unwrap_or(Value::Undefined)
}

fn object_property(object: &ObjectMap, key: &str) -> Value {
    if let Some(value) = object.get(key) {
        return value.clone();
    }
    object_prototype_member(key).map_or(Value::Undefined, |name| {
        Value::Global(Global::Inherited(name))
    })
}

/// What a file or blob answers to, in the order a loop over it finds them.
const FILE_MEMBERS: [&str; 2] = ["name", "lastModified"];
const BLOB_MEMBERS: [&str; 7] = [
    "type",
    "size",
    "slice",
    "arrayBuffer",
    "text",
    "bytes",
    "stream",
];

impl BlobValue {
    /// The names a loop over the file finds. JavaScript finds them on the
    /// class of the file, not on the file itself.
    fn members(&self) -> impl Iterator<Item = &'static str> {
        let own: &[&str] = match self.name {
            Some(_) => &FILE_MEMBERS,
            None => &[],
        };
        let shared: &[&str] = match self.class {
            Some(_) => &[],
            None => &BLOB_MEMBERS,
        };
        own.iter().chain(shared).copied()
    }

    fn held(&self, field: &str) -> Option<&serde_json::Value> {
        let marked = self.source.get("$blob");
        marked.or_else(|| self.source.get("$bytes"))?.get(field)
    }

    /// The name of the constructor: a `Buffer` is a `Uint8Array` by another.
    fn constructor(&self) -> &str {
        let class = self.class.as_deref();
        let named = self.held("as").and_then(serde_json::Value::as_str);
        let plain = if self.name.is_some() { "File" } else { "Blob" };
        class.map_or(plain, |class| named.unwrap_or(class))
    }

    fn size(&self) -> f64 {
        let encoded = self.held("base64").and_then(serde_json::Value::as_str);
        let decoded = |text: &str| (text.trim_end_matches('=').len() * 3 / 4) as f64;
        self.held("size")
            .and_then(serde_json::Value::as_f64)
            .or(encoded.map(decoded))
            .unwrap_or(0.0)
    }

    fn member(&self, key: &str) -> Value {
        let text = |text: Option<&str>| Value::str(text.unwrap_or(""));
        match key {
            _ if !self.members().any(|member| member == key) => Value::Undefined,
            "name" => text(self.name.as_deref()),
            "type" => text(self.held("type").and_then(serde_json::Value::as_str)),
            "size" => Value::Number(self.size()),
            // When the file was made, which nothing here depends on.
            "lastModified" => Value::Number(0.0),
            _ => Value::Native(Rc::new(|_: &[Value]| {
                Err("unsupported: reading a file in a check".to_string())
            })),
        }
    }
}

fn global_property(global: Global, key: &str) -> Res<Value> {
    match (global, key) {
        (Global::Number, "MAX_SAFE_INTEGER") => Ok(Value::Number(js::MAX_SAFE_INTEGER)),
        (Global::Inherited(_), _) => Ok(Value::Undefined),
        _ => Err(format!("unsupported: reading {global:?}.{key} as a value")),
    }
}

/// `object[key]` or `object.key`, for a key that is already a string.
pub fn get_property(object: &Value, key: &str) -> Res<Value> {
    Ok(match object {
        Value::Undefined | Value::Null => {
            return Err(format!(
                "Cannot read properties of {} (reading '{key}')",
                object.to_text()?
            ))
        }
        Value::Object(properties) => object_property(&properties.borrow(), key),
        Value::Array(items) => array_property(&items.borrow(), key),
        Value::Str(text) => string_property(text, key),
        Value::Set(items) if key == "size" => Value::Number(items.borrow().len() as f64),
        Value::Map(entries) if key == "size" => Value::Number(entries.borrow().len() as f64),
        Value::Bytes(bytes) if key == "length" => Value::Number(bytes.len() as f64),
        Value::Blob(blob) => blob.member(key),
        Value::Closure(closure) if key == "length" => {
            Value::Number(closure.def.params.len() as f64)
        }
        Value::Native(_) if key == "length" => Value::Number(0.0),
        Value::Global(global) => return global_property(*global, key),
        _ => Value::Undefined,
    })
}

fn set_array_item(items: &mut Vec<Value>, key: &str, value: Value) -> Res<()> {
    let index = array_index(key)
        .ok_or_else(|| format!("unsupported: setting the property {key} of an array"))?
        as usize;
    if index >= items.len() {
        items.resize(index + 1, Value::Undefined);
    }
    items[index] = value;
    Ok(())
}

/// `object[key] = value`.
pub fn set_property(object: &Value, key: &Name, value: Value) -> Res<()> {
    match object {
        Value::Object(properties) => {
            properties.borrow_mut().insert(key.clone(), value);
            Ok(())
        }
        Value::Array(items) => set_array_item(&mut items.borrow_mut(), key, value),
        Value::Undefined | Value::Null => Err(format!(
            "Cannot set properties of {} (setting '{key}')",
            object.to_text()?
        )),
        _ => Err(format!(
            "unsupported: setting the property {key} of a {}",
            object.type_of()
        )),
    }
}

/// `key in object`.
pub fn has_property(object: &Value, key: &Value) -> Res<bool> {
    let name = key.to_key()?;
    match object {
        Value::Object(properties) => {
            Ok(properties.borrow().contains_key(&name) || object_prototype_member(&name).is_some())
        }
        Value::Array(items) => Ok(name.as_ref() == "length"
            || array_index(&name).is_some_and(|index| (index as usize) < items.borrow().len())),
        Value::Blob(blob) => Ok(blob.members().any(|member| member == name.as_ref())),
        value if is_primitive(value) => Err(format!(
            "Cannot use 'in' operator to search for '{name}' in {}",
            value.to_text()?
        )),
        _ => Ok(false),
    }
}

// ---------------------------------------------------------------------------
// Going through a value
// ---------------------------------------------------------------------------

fn numbered(items: impl Iterator<Item = Value>) -> Vec<(Name, Value)> {
    items
        .enumerate()
        .map(|(index, item)| (Rc::from(index.to_string().as_str()), item))
        .collect()
}

/// `Object.entries(value)`: an object's own properties, a list's or a text's
/// items under their places, and nothing for any other value.
pub fn entries_of(value: &Value) -> Vec<(Name, Value)> {
    match value {
        Value::Object(object) => ordered_entries(&object.borrow()),
        Value::Array(items) => numbered(items.borrow().iter().cloned()),
        Value::Str(text) => numbered(
            utf16(text)
                .into_iter()
                .map(|unit| Value::str(&String::from_utf16_lossy(&[unit]))),
        ),
        _ => Vec::new(),
    }
}

/// `Object.keys(value)`.
pub fn own_keys(value: &Value) -> Vec<Name> {
    match value {
        Value::Object(object) => ordered_keys(&object.borrow()),
        other => entries_of(other).into_iter().map(|(key, _)| key).collect(),
    }
}

/// The keys `for (key in value)` goes through.
pub fn looped_keys(value: &Value) -> Vec<Name> {
    match value {
        Value::Blob(blob) => blob.members().map(Rc::from).collect(),
        other => own_keys(other),
    }
}

/// `Object.values(value)`.
pub fn own_values(value: &Value) -> Vec<Value> {
    entries_of(value)
        .into_iter()
        .map(|(_, item)| item)
        .collect()
}

/// `Object.hasOwn(value, key)`.
pub fn has_own(value: &Value, key: &Name) -> Res<bool> {
    Ok(match value {
        Value::Object(object) => object.borrow().contains_key(key),
        Value::Array(items) => {
            key.as_ref() == "length"
                || array_index(key).is_some_and(|index| (index as usize) < items.borrow().len())
        }
        Value::Str(text) => {
            key.as_ref() == "length"
                || array_index(key).is_some_and(|index| (index as usize) < js::utf16_len(text))
        }
        _ => false,
    })
}

/// `Object.fromEntries(entries)`.
pub fn from_entries(entries: Vec<(Value, Value)>) -> Res<Value> {
    let properties: ObjectMap = entries
        .into_iter()
        .map(|(key, value)| Ok((key.to_key()?, value)))
        .collect::<Res<ObjectMap>>()?;
    Ok(Value::object(properties))
}

/// The items `for .. of` and a spread go through: a list's items, a text's
/// characters, a set's values, a map's pairs. `None` for a value that has
/// no items.
pub fn iterate(value: &Value) -> Option<Vec<Value>> {
    Some(match value {
        Value::Array(items) | Value::Set(items) => items.borrow().clone(),
        Value::Str(text) => text
            .chars()
            .map(|c| Value::str(c.encode_utf8(&mut [0; 4])))
            .collect(),
        Value::Map(entries) => entries
            .borrow()
            .iter()
            .map(|(key, item)| Value::array(vec![key.clone(), item.clone()]))
            .collect(),
        Value::Bytes(bytes) => bytes
            .iter()
            .map(|byte| Value::Number(f64::from(*byte)))
            .collect(),
        _ => return None,
    })
}

/// A value that came from JSON, as the evaluator holds it.
pub fn from_json(value: &serde_json::Value) -> Value {
    match value {
        serde_json::Value::Null => Value::Null,
        serde_json::Value::Bool(flag) => Value::Bool(*flag),
        serde_json::Value::Number(number) => Value::Number(number.as_f64().unwrap_or(f64::NAN)),
        serde_json::Value::String(text) => Value::str(text),
        serde_json::Value::Array(items) => Value::array(items.iter().map(from_json).collect()),
        serde_json::Value::Object(object) => from_json_object(object),
    }
}

/// A JSON object, as the evaluator holds it.
pub fn from_json_object(object: &js::JsonObject) -> Value {
    Value::object(
        object
            .iter()
            .map(|(key, value)| (Rc::from(key.as_str()), from_json(value)))
            .collect(),
    )
}

/// The file a request holds as `{"$blob": {..}}`, and as `{"$bytes": {..}}`
/// bytes without more to say of them.
fn blob_of(value: &serde_json::Value) -> Option<Value> {
    let object = value.as_object().filter(|object| object.len() == 1)?;
    let (marker, held) = object.iter().next()?;
    let text = |field: &str| held.get(field)?.as_str().map(str::to_string);
    let class = match marker.as_str() {
        "$blob" => text("class"),
        "$bytes" if held.get("base64").is_some() => Some("Uint8Array".to_string()),
        _ => return None,
    };
    Some(Value::Blob(Rc::new(BlobValue {
        name: text("filename"),
        class,
        source: value.clone(),
    })))
}

/// JSON, as the evaluator holds it, where `convert` converts what is in it.
fn converted(value: &serde_json::Value, convert: fn(&serde_json::Value) -> Value) -> Value {
    match value {
        serde_json::Value::Array(items) => Value::array(items.iter().map(convert).collect()),
        serde_json::Value::Object(object) => Value::object(
            object
                .iter()
                .map(|(key, value)| (Rc::from(key.as_str()), convert(value)))
                .collect(),
        ),
        plain => from_json(plain),
    }
}

/// A request, as the evaluator holds it: JSON with files in it.
pub fn from_request(value: &serde_json::Value) -> Value {
    blob_of(value).unwrap_or_else(|| converted(value, from_request))
}

/// What JavaScript told of a value JSON has no form for: `undefined` as
/// `{"$undefined": true}`, and a number that is not finite as
/// `{"$number": "NaN"}`.
fn unwritable(value: &serde_json::Value) -> Option<Value> {
    let object = value.as_object().filter(|object| object.len() == 1)?;
    let (marker, held) = object.iter().next()?;
    match marker.as_str() {
        "$undefined" => Some(Value::Undefined),
        "$number" => held.as_str()?.parse().ok().map(Value::Number),
        _ => None,
    }
}

/// The same for a request JavaScript told, with a word for what JSON would
/// have left out.
pub fn from_javascript(value: &serde_json::Value) -> Value {
    unwritable(value)
        .or_else(|| blob_of(value))
        .unwrap_or_else(|| converted(value, from_javascript))
}

/// What `JSON.stringify` makes of a value, files as a request holds them:
/// `None` for undefined and functions, which it leaves out of an object and
/// writes as null in a list.
pub fn to_json(value: &Value) -> Res<Option<serde_json::Value>> {
    written(value, &|blob| blob.source.clone())
}

/// The text `JSON.stringify` gives, where a file is an object without
/// properties.
pub fn stringify(value: &Value) -> Res<Option<String>> {
    let held = written(value, &|_| js::JsonObject::new().into())?;
    Ok(held.as_ref().map(js::json_stringify))
}

type WriteFile = dyn Fn(&BlobValue) -> serde_json::Value;

fn written(value: &Value, file: &WriteFile) -> Res<Option<serde_json::Value>> {
    Ok(Some(match value {
        Value::Undefined | Value::Closure(_) | Value::Native(_) => return Ok(None),
        Value::Global(global) if global.is_function() => return Ok(None),
        Value::Null => serde_json::Value::Null,
        Value::Bool(flag) => serde_json::Value::Bool(*flag),
        Value::Number(number) => js::number_value(*number),
        Value::Str(text) => serde_json::Value::String(text.to_string()),
        Value::Blob(blob) => file(blob),
        Value::Array(items) => {
            let items = items.borrow();
            let each = items
                .iter()
                .map(|item| Ok(written(item, file)?.unwrap_or_default()));
            serde_json::Value::Array(each.collect::<Res<Vec<serde_json::Value>>>()?)
        }
        Value::Object(properties) => {
            let mut object = js::JsonObject::new();
            for (key, value) in ordered_entries(&properties.borrow()) {
                if let Some(value) = written(&value, file)? {
                    object.insert(key.to_string(), value);
                }
            }
            serde_json::Value::Object(object)
        }
        other => {
            return Err(format!(
                "unsupported: a value of type {} written as JSON",
                parsed_type(other)
            ))
        }
    }))
}

/// A value handed in from outside, as the evaluator holds it.
pub fn from_js(value: &JsValue) -> Value {
    match value {
        JsValue::Undefined => Value::Undefined,
        JsValue::Null => Value::Null,
        JsValue::Bool(flag) => Value::Bool(*flag),
        JsValue::Number(number) => Value::Number(*number),
        JsValue::String(text) => Value::str(text),
        JsValue::Array(items) => Value::array(items.iter().map(from_js).collect()),
        JsValue::Object(object) => Value::object(
            object
                .iter()
                .map(|(key, value)| (Rc::from(key.as_str()), from_js(value)))
                .collect(),
        ),
    }
}

/// A result as it leaves the evaluator. A function, a `Set`, a `Map` or a
/// regular expression cannot leave: nothing the estimator reads is one. The
/// object every other inherits from leaves as the empty object it looks like.
pub fn to_js(value: &Value) -> Res<JsValue> {
    Ok(match value {
        Value::Undefined => JsValue::Undefined,
        Value::Null => JsValue::Null,
        Value::Bool(flag) => JsValue::Bool(*flag),
        Value::Number(number) => JsValue::Number(*number),
        Value::Str(text) => JsValue::String(text.to_string()),
        Value::Array(items) => JsValue::Array(
            items
                .borrow()
                .iter()
                .map(to_js)
                .collect::<Res<Vec<JsValue>>>()?,
        ),
        Value::Object(properties) => JsValue::Object(
            ordered_entries(&properties.borrow())
                .iter()
                .map(|(key, value)| Ok((key.to_string(), to_js(value)?)))
                .collect::<Res<IndexMap<String, JsValue>>>()?,
        ),
        Value::Global(Global::Inherited("__proto__")) => JsValue::Object(IndexMap::new()),
        other => {
            return Err(format!(
                "unsupported: a value of type {} cannot leave the evaluator",
                other.type_of()
            ))
        }
    })
}
