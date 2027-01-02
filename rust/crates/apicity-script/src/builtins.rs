//! The part of JavaScript's standard library the exported code use.
//!
//! A method is found by the kind of value it is called on and its name, as
//! in JavaScript: `trim` on a number is no method, and the call fails the way
//! Node fails it. A test walks every tree and checks that each name the
//! modules use is known here.

use std::rc::Rc;

#[cfg(feature = "own")]
use url::Url;

use super::ast::Name;
use super::interp::call_value;
use super::regex::{Regex, Span};
use super::render;
use super::value::{
    entries_of, from_entries, has_own, iterate, join_items, own_keys, own_values, same_value_zero,
    set_property, stringify, to_primitive, Global, Res, Value,
};
use crate::js;

/// What `toFixed` throws, a `RangeError`: the one failure of an exported function
/// that is not a `TypeError`.
pub const TO_FIXED_RANGE: &str = "toFixed() digits argument must be between 0 and 100";

/// A standard method or static function, by what it does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Method {
    ArrayPush,
    ArraySome,
    ArrayEvery,
    ArrayFilter,
    ArrayMap,
    ArrayFind,
    ArrayReduce,
    ArrayJoin,
    ArraySlice,
    ArrayIncludes,
    ArrayEntries,
    ArrayForEach,
    ArrayFlat,
    ArrayFlatMap,
    ArraySort,
    TextLower,
    TextTrim,
    TextStartsWith,
    TextEndsWith,
    TextIncludes,
    TextLastIndexOf,
    TextMatch,
    TextReplace,
    TextSplit,
    TextSlice,
    TextMatchAll,
    TextCodePointAt,
    TextCharCodeAt,
    NumberToFixed,
    RegexTest,
    RegexExec,
    SetHas,
    SetAdd,
    MapHas,
    MapGet,
    MapSet,
    Encode,
    IsArray,
    ArrayFrom,
    JsonStringify,
    MathMax,
    MathMin,
    MathCeil,
    MathFloor,
    MathRound,
    MathAbs,
    IsInteger,
    IsSafeInteger,
    IsFinite,
    HasOwn,
    FromEntries,
    ObjectEntries,
    ObjectKeys,
    ObjectValues,
    ObjectAssign,
}

fn array_method(name: &str) -> Option<Method> {
    Some(match name {
        "push" => Method::ArrayPush,
        "some" => Method::ArraySome,
        "every" => Method::ArrayEvery,
        "filter" => Method::ArrayFilter,
        "map" => Method::ArrayMap,
        "find" => Method::ArrayFind,
        "reduce" => Method::ArrayReduce,
        "join" => Method::ArrayJoin,
        "slice" => Method::ArraySlice,
        "includes" => Method::ArrayIncludes,
        "entries" => Method::ArrayEntries,
        "forEach" => Method::ArrayForEach,
        "flat" => Method::ArrayFlat,
        "flatMap" => Method::ArrayFlatMap,
        "sort" => Method::ArraySort,
        _ => return None,
    })
}

fn text_method(name: &str) -> Option<Method> {
    Some(match name {
        "toLowerCase" => Method::TextLower,
        "trim" => Method::TextTrim,
        "startsWith" => Method::TextStartsWith,
        "endsWith" => Method::TextEndsWith,
        "includes" => Method::TextIncludes,
        "lastIndexOf" => Method::TextLastIndexOf,
        "match" => Method::TextMatch,
        "replace" => Method::TextReplace,
        "split" => Method::TextSplit,
        "slice" => Method::TextSlice,
        "matchAll" => Method::TextMatchAll,
        "codePointAt" => Method::TextCodePointAt,
        "charCodeAt" => Method::TextCharCodeAt,
        _ => return None,
    })
}

fn set_method(name: &str) -> Option<Method> {
    Some(match name {
        "has" => Method::SetHas,
        "add" => Method::SetAdd,
        _ => return None,
    })
}

fn map_method(name: &str) -> Option<Method> {
    Some(match name {
        "has" => Method::MapHas,
        "get" => Method::MapGet,
        "set" => Method::MapSet,
        _ => return None,
    })
}

fn regex_method(name: &str) -> Option<Method> {
    Some(match name {
        "test" => Method::RegexTest,
        "exec" => Method::RegexExec,
        _ => return None,
    })
}

fn static_function(global: Global, name: &str) -> Option<Method> {
    Some(match (global, name) {
        (Global::Array, "isArray") => Method::IsArray,
        (Global::Array, "from") => Method::ArrayFrom,
        (Global::Json, "stringify") => Method::JsonStringify,
        (Global::Math, "max") => Method::MathMax,
        (Global::Math, "min") => Method::MathMin,
        (Global::Math, "ceil") => Method::MathCeil,
        (Global::Math, "floor") => Method::MathFloor,
        (Global::Math, "round") => Method::MathRound,
        (Global::Math, "abs") => Method::MathAbs,
        (Global::Number, "isInteger") => Method::IsInteger,
        (Global::Number, "isSafeInteger") => Method::IsSafeInteger,
        (Global::Number, "isFinite") => Method::IsFinite,
        (Global::Object, "hasOwn") => Method::HasOwn,
        (Global::Object, "fromEntries") => Method::FromEntries,
        (Global::Object, "entries") => Method::ObjectEntries,
        (Global::Object, "keys") => Method::ObjectKeys,
        (Global::Object, "values") => Method::ObjectValues,
        (Global::Object, "assign") => Method::ObjectAssign,
        _ => return None,
    })
}

/// The standard method `target.name` is, if it is one.
pub fn method_of(target: &Value, name: &str) -> Option<Method> {
    match target {
        Value::Array(_) => array_method(name),
        Value::Str(_) => text_method(name),
        Value::Number(_) => (name == "toFixed").then_some(Method::NumberToFixed),
        Value::Regex(_) => regex_method(name),
        Value::Set(_) => set_method(name),
        Value::Map(_) => map_method(name),
        Value::Encoder => (name == "encode").then_some(Method::Encode),
        Value::Global(global) => static_function(*global, name),
        _ => None,
    }
}

/// Whether some standard value has a method of this name that is known here.
pub fn knows_method(name: &str) -> bool {
    [
        array_method,
        text_method,
        set_method,
        map_method,
        regex_method,
    ]
    .iter()
    .any(|find| find(name).is_some())
        || matches!(name, "toFixed" | "encode")
}

/// The global a name stands for when no scope declares it.
pub fn global(name: &str) -> Option<Value> {
    Some(match name {
        "undefined" => Value::Undefined,
        "NaN" => Value::Number(f64::NAN),
        "Infinity" => Value::Number(f64::INFINITY),
        "Math" => Value::Global(Global::Math),
        "JSON" => Value::Global(Global::Json),
        "Number" => Value::Global(Global::Number),
        "Object" => Value::Global(Global::Object),
        "Array" => Value::Global(Global::Array),
        "String" => Value::Global(Global::String),
        "Boolean" => Value::Global(Global::Boolean),
        "encodeURIComponent" => Value::Global(Global::EncodeUriComponent),
        "Blob" => Value::Global(Global::Blob),
        "File" => Value::Global(Global::File),
        _ => return None,
    })
}

/// The argument at `index`, `undefined` when it was not given.
fn argument(args: &[Value], index: usize) -> Value {
    args.get(index).cloned().unwrap_or(Value::Undefined)
}

fn argument_text(args: &[Value], index: usize) -> Res<String> {
    argument(args, index).to_text()
}

// ---------------------------------------------------------------------------
// Arrays
// ---------------------------------------------------------------------------

/// The callback of an array method, which must be a function even when the
/// array is empty.
fn callback(args: &[Value]) -> Res<Value> {
    let found = argument(args, 0);
    if !found.is_callable() {
        return Err(render::callback_not_a_function(&found));
    }
    Ok(found)
}

/// `callback(item, index, array)`.
fn visit(callback: &Value, item: &Value, index: usize, array: &Value) -> Res<Value> {
    call_value(
        callback,
        &[item.clone(), Value::Number(index as f64), array.clone()],
    )
}

/// The first item whose callback answers as wanted, with its place.
fn first_where(
    items: &[Value],
    array: &Value,
    callback: &Value,
    wanted: bool,
) -> Res<Option<usize>> {
    for (index, item) in items.iter().enumerate() {
        if visit(callback, item, index, array)?.truthy() == wanted {
            return Ok(Some(index));
        }
    }
    Ok(None)
}

fn filter(items: &[Value], array: &Value, callback: &Value) -> Res<Value> {
    let mut kept: Vec<Value> = Vec::new();
    for (index, item) in items.iter().enumerate() {
        if visit(callback, item, index, array)?.truthy() {
            kept.push(item.clone());
        }
    }
    Ok(Value::array(kept))
}

fn map(items: &[Value], array: &Value, callback: &Value) -> Res<Value> {
    items
        .iter()
        .enumerate()
        .map(|(index, item)| visit(callback, item, index, array))
        .collect::<Res<Vec<Value>>>()
        .map(Value::array)
}

fn for_each(items: &[Value], array: &Value, callback: &Value) -> Res<Value> {
    for (index, item) in items.iter().enumerate() {
        visit(callback, item, index, array)?;
    }
    Ok(Value::Undefined)
}

/// The items, with those of each list among them in its place.
fn flat(items: &[Value]) -> Value {
    let inner = |item: &Value| match item {
        Value::Array(nested) => nested.borrow().clone(),
        other => vec![other.clone()],
    };
    Value::array(items.iter().flat_map(inner).collect())
}

/// Whether `right` goes before `left`: by the sign of what `compare` gives,
/// or by their texts' UTF-16 units when there is none.
fn is_before(right: &Value, left: &Value, compare: &Value) -> Res<bool> {
    if matches!(compare, Value::Undefined) {
        let (right, left) = (right.to_text()?, left.to_text()?);
        return Ok(right.encode_utf16().lt(left.encode_utf16()));
    }
    let order = call_value(compare, &[left.clone(), right.clone()])?;
    Ok(order.to_number()? > 0.0)
}

/// Two sorted runs as one. Equal items keep their order.
fn merge(left: Vec<Value>, right: Vec<Value>, compare: &Value) -> Res<Vec<Value>> {
    let mut merged: Vec<Value> = Vec::with_capacity(left.len() + right.len());
    let (mut left, mut right) = (left.into_iter().peekable(), right.into_iter().peekable());
    while let (Some(first), Some(second)) = (left.peek(), right.peek()) {
        let from_right = is_before(second, first, compare)?;
        merged.extend(if from_right {
            right.next()
        } else {
            left.next()
        });
    }
    merged.extend(left);
    merged.extend(right);
    Ok(merged)
}

fn sorted(mut items: Vec<Value>, compare: &Value) -> Res<Vec<Value>> {
    if items.len() < 2 {
        return Ok(items);
    }
    let right = items.split_off(items.len() / 2);
    merge(sorted(items, compare)?, sorted(right, compare)?, compare)
}

/// `items.reduce(callback, initial?)`.
fn reduce(items: &[Value], array: &Value, callback: &Value, args: &[Value]) -> Res<Value> {
    let (mut held, start) = match (args.get(1), items.first()) {
        (Some(initial), _) => (initial.clone(), 0),
        (None, Some(first)) => (first.clone(), 1),
        (None, None) => return Err("Reduce of empty array with no initial value".to_string()),
    };
    for (index, item) in items.iter().enumerate().skip(start) {
        held = call_value(
            callback,
            &[
                held,
                item.clone(),
                Value::Number(index as f64),
                array.clone(),
            ],
        )?;
    }
    Ok(held)
}

/// Where `slice` starts or ends: a negative place counts from the end.
fn slice_place(value: &Value, length: usize, absent: usize) -> Res<usize> {
    if matches!(value, Value::Undefined) {
        return Ok(absent);
    }
    let place = value.to_number()?;
    let place = if place.is_nan() { 0.0 } else { place.trunc() };
    let place = if place < 0.0 {
        (length as f64 + place).max(0.0)
    } else {
        place.min(length as f64)
    };
    Ok(place as usize)
}

fn slice(items: &[Value], args: &[Value]) -> Res<Value> {
    let start = slice_place(&argument(args, 0), items.len(), 0)?;
    let end = slice_place(&argument(args, 1), items.len(), items.len())?;
    Ok(Value::array(
        items
            .get(start..end)
            .map(<[Value]>::to_vec)
            .unwrap_or_default(),
    ))
}

fn join(items: &[Value], args: &[Value]) -> Res<Value> {
    let separator = match argument(args, 0) {
        Value::Undefined => ",".to_string(),
        given => given.to_text()?,
    };
    join_items(items, &separator).map(|text| Value::str(&text))
}

/// `[...items.entries()]`: each item with its place before it.
fn indexed(items: &[Value]) -> Value {
    let pair = |(index, item): (usize, &Value)| {
        Value::array(vec![Value::Number(index as f64), item.clone()])
    };
    Value::array(items.iter().enumerate().map(pair).collect())
}

fn call_array_method(method: Method, target: &Value, args: &[Value]) -> Res<Value> {
    let Value::Array(shared) = target else {
        return unsupported(method);
    };
    if method == Method::ArrayPush {
        let mut items = shared.borrow_mut();
        items.extend(args.iter().cloned());
        return Ok(Value::Number(items.len() as f64));
    }
    // A copy: the callback may reach the same array.
    let items: Vec<Value> = shared.borrow().clone();
    let found = |wanted: bool| first_where(&items, target, &callback(args)?, wanted);
    match method {
        Method::ArraySome => found(true).map(|place| Value::Bool(place.is_some())),
        Method::ArrayEvery => found(false).map(|place| Value::Bool(place.is_none())),
        Method::ArrayFind => {
            found(true).map(|place| place.map_or(Value::Undefined, |place| items[place].clone()))
        }
        Method::ArrayFilter => filter(&items, target, &callback(args)?),
        Method::ArrayMap => map(&items, target, &callback(args)?),
        Method::ArrayReduce => reduce(&items, target, &callback(args)?, args),
        Method::ArrayJoin => join(&items, args),
        Method::ArraySlice => slice(&items, args),
        Method::ArrayIncludes => {
            let wanted = argument(args, 0);
            Ok(Value::Bool(
                items.iter().any(|item| same_value_zero(item, &wanted)),
            ))
        }
        Method::ArrayEntries => Ok(indexed(&items)),
        Method::ArrayForEach => for_each(&items, target, &callback(args)?),
        Method::ArrayFlat if args.is_empty() => Ok(flat(&items)),
        Method::ArrayFlatMap => {
            let mapped = map(&items, target, &callback(args)?)?;
            Ok(flat(&iterate(&mapped).unwrap_or_default()))
        }
        Method::ArraySort => {
            *shared.borrow_mut() = sorted(items, &argument(args, 0))?;
            Ok(target.clone())
        }
        _ => unsupported(method),
    }
}

// ---------------------------------------------------------------------------
// Texts and regular expressions
// ---------------------------------------------------------------------------

fn span_text(text: &[char], span: &Span) -> Value {
    span.map_or(Value::Undefined, |(start, end)| {
        Value::str(&text[start..end].iter().collect::<String>())
    })
}

/// `regex.exec(text)`: the whole match and its groups, or null.
fn exec(regex: &Regex, text: &str) -> Value {
    let chars: Vec<char> = text.chars().collect();
    regex.exec(&chars).map_or(Value::Null, |spans| {
        Value::array(spans.iter().map(|span| span_text(&chars, span)).collect())
    })
}

/// `text.replace(regex, replacement)`: the first match, with a replacement
/// that names no group.
fn replace(text: &str, args: &[Value]) -> Res<Value> {
    let Value::Regex(regex) = argument(args, 0) else {
        return Err("unsupported: replacing something that is no regular expression".to_string());
    };
    let replacement = argument_text(args, 1)?;
    if replacement.contains('$') {
        return Err("unsupported: a replacement that names a group".to_string());
    }
    let chars: Vec<char> = text.chars().collect();
    let Some((start, end)) = regex.exec(&chars).and_then(|spans| spans[0]) else {
        return Ok(Value::str(text));
    };
    let before: String = chars[..start].iter().collect();
    let after: String = chars[end..].iter().collect();
    Ok(Value::str(&format!("{before}{replacement}{after}")))
}

fn text_match(text: &str, args: &[Value]) -> Res<Value> {
    match argument(args, 0) {
        Value::Regex(regex) => Ok(exec(&regex, text)),
        _ => Err("unsupported: matching something that is no regular expression".to_string()),
    }
}

/// `text.split(separator)`, for a text of at least one character or a
/// regular expression without groups that never matches nothing.
fn split(text: &str, args: &[Value]) -> Res<Value> {
    let separator = argument(args, 0);
    if args.len() > 1 {
        return Err("unsupported: splitting up to a limit".to_string());
    }
    if let Value::Str(separator) = &separator {
        if !separator.is_empty() {
            return Ok(Value::array(
                text.split(separator.as_ref()).map(Value::str).collect(),
            ));
        }
    }
    let Value::Regex(regex) = separator else {
        return Err("unsupported: splitting at this separator".to_string());
    };
    let chars: Vec<char> = text.chars().collect();
    let mut parts: Vec<Value> = Vec::new();
    let mut start = 0;
    for spans in regex.all(&chars) {
        let [Some((from, to))] = spans[..] else {
            return Err("unsupported: splitting at a group".to_string());
        };
        if from == to {
            return Err("unsupported: splitting at an empty match".to_string());
        }
        parts.push(span_text(&chars, &Some((start, from))));
        start = to;
    }
    parts.push(span_text(&chars, &Some((start, chars.len()))));
    Ok(Value::array(parts))
}

/// `text.slice(start, end)`, counted in UTF-16 units.
fn text_slice(text: &str, args: &[Value]) -> Res<Value> {
    let units: Vec<u16> = text.encode_utf16().collect();
    let start = slice_place(&argument(args, 0), units.len(), 0)?;
    let end = slice_place(&argument(args, 1), units.len(), units.len())?;
    let kept = units.get(start..end).unwrap_or_default();
    Ok(Value::str(&String::from_utf16_lossy(kept)))
}

/// `[...text.matchAll(regex)]`: every match with its groups.
fn match_all(text: &str, args: &[Value]) -> Res<Value> {
    let regex = match argument(args, 0) {
        Value::Regex(regex) if regex.is_global() => regex,
        _ => return Err("unsupported: matching all of something else".to_string()),
    };
    let chars: Vec<char> = text.chars().collect();
    let groups =
        |spans: Vec<Span>| Value::array(spans.iter().map(|span| span_text(&chars, span)).collect());
    Ok(Value::array(
        regex.all(&chars).into_iter().map(groups).collect(),
    ))
}

/// `text.lastIndexOf(part)`, counted in UTF-16 units; -1 without one.
fn last_index_of(text: &str, args: &[Value]) -> Res<Value> {
    let part = argument_text(args, 0)?;
    if args.len() > 1 {
        return Err("unsupported: looking for the last index before a place".to_string());
    }
    let units_before = |at: usize| js::utf16_len(&text[..at]) as f64;
    Ok(Value::Number(text.rfind(&*part).map_or(-1.0, units_before)))
}

/// The place an argument names in a text of UTF-16 units.
fn unit_place(args: &[Value]) -> Res<usize> {
    let place = argument(args, 0).to_number()?;
    let place = if place.is_nan() { 0.0 } else { place.trunc() };
    Ok(if place < 0.0 {
        usize::MAX
    } else {
        place as usize
    })
}

fn char_code_at(text: &str, args: &[Value]) -> Res<Value> {
    let unit = text.encode_utf16().nth(unit_place(args)?);
    Ok(Value::Number(unit.map_or(f64::NAN, f64::from)))
}

/// `text.codePointAt(place)`: the character that starts there, or the second
/// half of the one that does not.
fn code_point_at(text: &str, args: &[Value]) -> Res<Value> {
    let units: Vec<u16> = text.encode_utf16().collect();
    let Some(rest) = units
        .get(unit_place(args)?..)
        .filter(|rest| !rest.is_empty())
    else {
        return Ok(Value::Undefined);
    };
    let first = char::decode_utf16(rest.iter().copied()).next();
    let code = match first {
        Some(Ok(c)) => c as u32,
        _ => u32::from(rest[0]),
    };
    Ok(Value::Number(f64::from(code)))
}

fn call_text_method(method: Method, target: &Value, args: &[Value]) -> Res<Value> {
    let Value::Str(text) = target else {
        return unsupported(method);
    };
    match method {
        Method::TextLower => Ok(Value::str(&text.to_lowercase())),
        Method::TextTrim => Ok(Value::str(js::trim(text))),
        Method::TextStartsWith => Ok(Value::Bool(text.starts_with(&argument_text(args, 0)?))),
        Method::TextEndsWith => Ok(Value::Bool(text.ends_with(&argument_text(args, 0)?))),
        Method::TextIncludes => Ok(Value::Bool(text.contains(&argument_text(args, 0)?))),
        Method::TextLastIndexOf => last_index_of(text, args),
        Method::TextMatch => text_match(text, args),
        Method::TextReplace => replace(text, args),
        Method::TextSplit => split(text, args),
        Method::TextSlice => text_slice(text, args),
        Method::TextMatchAll => match_all(text, args),
        Method::TextCodePointAt => code_point_at(text, args),
        Method::TextCharCodeAt => char_code_at(text, args),
        _ => unsupported(method),
    }
}

fn call_regex_method(method: Method, target: &Value, args: &[Value]) -> Res<Value> {
    let Value::Regex(regex) = target else {
        return unsupported(method);
    };
    if regex.is_global() {
        return Err("unsupported: a regular expression that keeps its place".to_string());
    }
    let text = argument_text(args, 0)?;
    match method {
        Method::RegexTest => Ok(Value::Bool(regex.test(&text))),
        Method::RegexExec => Ok(exec(regex, &text)),
        _ => unsupported(method),
    }
}

/// `number.toFixed(digits)`.
fn number_to_fixed(target: &Value, args: &[Value]) -> Res<Value> {
    let digits = argument(args, 0).to_number()?;
    let digits = if digits.is_nan() { 0.0 } else { digits.trunc() };
    if !(0.0..=100.0).contains(&digits) {
        return Err(TO_FIXED_RANGE.to_string());
    }
    Ok(Value::str(&js::to_fixed(
        target.to_number()?,
        digits as usize,
    )))
}

// ---------------------------------------------------------------------------
// Sets, maps and the text encoder
// ---------------------------------------------------------------------------

fn call_collection_method(method: Method, target: &Value, args: &[Value]) -> Res<Value> {
    let key = argument(args, 0);
    match (method, target) {
        (Method::SetHas, Value::Set(items)) => Ok(Value::Bool(
            items
                .borrow()
                .iter()
                .any(|item| same_value_zero(item, &key)),
        )),
        (Method::SetAdd, Value::Set(items)) => {
            let mut items = items.borrow_mut();
            if !items.iter().any(|item| same_value_zero(item, &key)) {
                items.push(key);
            }
            Ok(target.clone())
        }
        (Method::MapHas, Value::Map(entries)) => Ok(Value::Bool(
            entries
                .borrow()
                .iter()
                .any(|(held, _)| same_value_zero(held, &key)),
        )),
        (Method::MapGet, Value::Map(entries)) => Ok(entries
            .borrow()
            .iter()
            .find(|(held, _)| same_value_zero(held, &key))
            .map_or(Value::Undefined, |(_, value)| value.clone())),
        (Method::MapSet, Value::Map(entries)) => {
            set_entry(&mut entries.borrow_mut(), key, argument(args, 1));
            Ok(target.clone())
        }
        _ => unsupported(method),
    }
}

fn set_entry(entries: &mut Vec<(Value, Value)>, key: Value, value: Value) {
    match entries
        .iter_mut()
        .find(|(held, _)| same_value_zero(held, &key))
    {
        Some((_, held)) => *held = value,
        None => entries.push((key, value)),
    }
}

/// `encoder.encode(text)`: the text's UTF-8 bytes.
fn encode(args: &[Value]) -> Res<Value> {
    let text = match argument(args, 0) {
        Value::Undefined => String::new(),
        given => given.to_text()?,
    };
    Ok(Value::Bytes(Rc::from(text.as_bytes())))
}

/// The items a constructor or a static function is given to go through.
fn items_of(value: &Value) -> Res<Vec<Value>> {
    iterate(value).ok_or_else(|| render::value_not_iterable(value))
}

fn new_set(args: &[Value]) -> Res<Value> {
    let given = argument(args, 0);
    let mut items: Vec<Value> = Vec::new();
    if !given.is_nullish() {
        for item in items_of(&given)? {
            if !items.iter().any(|held| same_value_zero(held, &item)) {
                items.push(item);
            }
        }
    }
    Ok(Value::set(items))
}

fn new_map(args: &[Value]) -> Res<Value> {
    let given = argument(args, 0);
    let mut entries: Vec<(Value, Value)> = Vec::new();
    if !given.is_nullish() {
        for (key, value) in entry_pairs(&given)? {
            set_entry(&mut entries, key, value);
        }
    }
    Ok(Value::map(entries))
}

/// The `[key, value]` pairs of an iterable, as `new Map` and
/// `Object.fromEntries` take them.
fn entry_pairs(value: &Value) -> Res<Vec<(Value, Value)>> {
    items_of(value)?
        .iter()
        .map(|entry| match entry {
            Value::Array(pair) => {
                let pair = pair.borrow();
                Ok((argument(&pair, 0), argument(&pair, 1)))
            }
            other => Err(format!(
                "Iterator value {} is not an entry object",
                other.to_text()?
            )),
        })
        .collect()
}

#[cfg(not(feature = "own"))]
fn new_url(args: &[Value]) -> Res<Value> {
    if args.len() > 1 {
        return Err("unsupported: new URL with a base".to_string());
    }
    let parts = super::host::url_parts(&argument_text(args, 0)?).ok_or("Invalid URL")?;
    let names = [
        "href", "origin", "protocol", "username", "password", "host", "hostname", "port",
        "pathname", "search", "hash",
    ];
    let properties = names.into_iter().zip(&parts);
    Ok(Value::object(
        properties
            .map(|(name, text)| (Rc::from(name), Value::str(text)))
            .collect(),
    ))
}

/// `new URL(text)`: the parts of the address as properties.
#[cfg(feature = "own")]
fn new_url(args: &[Value]) -> Res<Value> {
    if args.len() > 1 {
        return Err("unsupported: new URL with a base".to_string());
    }
    let parsed = Url::parse(&argument_text(args, 0)?).map_err(|_| "Invalid URL".to_string())?;
    let host = parsed.host_str().unwrap_or("").to_string();
    let port = parsed.port().map_or(String::new(), |port| port.to_string());
    let marked = |mark: char, part: Option<&str>| match part {
        Some(part) if !part.is_empty() => format!("{mark}{part}"),
        _ => String::new(),
    };
    let parts = [
        ("href", parsed.as_str().to_string()),
        ("origin", parsed.origin().ascii_serialization()),
        ("protocol", format!("{}:", parsed.scheme())),
        ("username", parsed.username().to_string()),
        ("password", parsed.password().unwrap_or("").to_string()),
        (
            "host",
            if port.is_empty() {
                host.clone()
            } else {
                format!("{host}:{port}")
            },
        ),
        ("hostname", host),
        ("port", port),
        ("pathname", parsed.path().to_string()),
        ("search", marked('?', parsed.query())),
        ("hash", marked('#', parsed.fragment())),
    ];
    let properties = parts
        .iter()
        .map(|(name, text)| (Rc::from(*name), Value::str(text)));
    Ok(Value::object(properties.collect()))
}

/// `new Error(message)`. Nothing here reads more of an error than that.
fn new_error(args: &[Value]) -> Res<Value> {
    let message = match argument(args, 0) {
        Value::Undefined => String::new(),
        message => message.to_text()?,
    };
    let fields = [(Rc::from("message"), Value::str(&message))];
    Ok(Value::object(fields.into_iter().collect()))
}

/// `new name(..args)`.
pub fn construct(name: &str, args: &[Value]) -> Res<Value> {
    match name {
        "Set" => new_set(args),
        "Map" => new_map(args),
        "TextEncoder" => Ok(Value::Encoder),
        "URL" => new_url(args),
        "Error" => new_error(args),
        _ => Err(format!("unsupported: new {name}")),
    }
}

// ---------------------------------------------------------------------------
// Statics and global functions
// ---------------------------------------------------------------------------

/// `Math.max` and `Math.min`: NaN when any argument is, and a zero of the
/// sign the order asks for.
fn extreme(args: &[Value], start: f64, better: fn(f64, f64) -> bool) -> Res<Value> {
    let mut held = start;
    let mut any_nan = false;
    for arg in args {
        let number = arg.to_number()?;
        any_nan |= number.is_nan();
        if better(number, held) {
            held = number;
        }
    }
    Ok(Value::Number(if any_nan { f64::NAN } else { held }))
}

fn is_larger(candidate: f64, held: f64) -> bool {
    candidate > held || (candidate == held && held.is_sign_negative() && candidate == 0.0)
}

fn is_smaller(candidate: f64, held: f64) -> bool {
    candidate < held || (candidate == held && candidate.is_sign_negative() && candidate == 0.0)
}

fn rounded(args: &[Value], round: fn(f64) -> f64) -> Res<Value> {
    argument(args, 0)
        .to_number()
        .map(|x| Value::Number(round(x)))
}

/// A test only a number can pass: nothing is converted first.
fn number_test(args: &[Value], accepts: fn(f64) -> bool) -> Value {
    Value::Bool(matches!(args.first(), Some(Value::Number(x)) if accepts(*x)))
}

const NO_OBJECT: &str = "Cannot convert undefined or null to object";

/// The argument of `Object.keys` and its relatives, which null and undefined
/// cannot be.
fn object_argument(args: &[Value]) -> Res<Value> {
    let given = argument(args, 0);
    if given.is_nullish() {
        return Err(NO_OBJECT.to_string());
    }
    Ok(given)
}

/// `Object.assign(target, ..sources)`: the target, with the sources' own
/// properties written over its own.
fn assign(args: &[Value]) -> Res<Value> {
    let target = object_argument(args)?;
    for source in args.iter().skip(1) {
        for (key, value) in entries_of(source) {
            set_property(&target, &key, value)?;
        }
    }
    Ok(target)
}

/// `Array.from(items)`, without a mapping function.
fn array_from(args: &[Value]) -> Res<Value> {
    if args.len() > 1 {
        return Err("unsupported: Array.from with a mapping function".to_string());
    }
    items_of(&argument(args, 0)).map(Value::array)
}

fn texts(names: Vec<Name>) -> Value {
    Value::array(names.into_iter().map(Value::Str).collect())
}

fn pairs(entries: Vec<(Name, Value)>) -> Value {
    Value::array(
        entries
            .into_iter()
            .map(|(key, value)| Value::array(vec![Value::Str(key), value]))
            .collect(),
    )
}

/// `JSON.stringify(value)`, without a replacer or an indentation.
fn json_text(args: &[Value]) -> Res<Value> {
    if args.len() > 1 {
        return Err("unsupported: JSON.stringify with more than a value".to_string());
    }
    let text = stringify(&argument(args, 0))?;
    Ok(text.map_or(Value::Undefined, |text| Value::str(&text)))
}

fn call_static(method: Method, args: &[Value]) -> Res<Value> {
    match method {
        Method::IsArray => Ok(Value::Bool(matches!(args.first(), Some(Value::Array(_))))),
        Method::ArrayFrom => array_from(args),
        Method::JsonStringify => json_text(args),
        Method::MathMax => extreme(args, f64::NEG_INFINITY, is_larger),
        Method::MathMin => extreme(args, f64::INFINITY, is_smaller),
        Method::MathCeil => rounded(args, f64::ceil),
        Method::MathFloor => rounded(args, f64::floor),
        Method::MathRound => rounded(args, js::round),
        Method::MathAbs => rounded(args, f64::abs),
        Method::IsInteger => Ok(number_test(args, js::is_integer)),
        Method::IsSafeInteger => Ok(number_test(args, js::is_safe_integer)),
        Method::IsFinite => Ok(number_test(args, f64::is_finite)),
        Method::HasOwn => {
            has_own(&object_argument(args)?, &argument(args, 1).to_key()?).map(Value::Bool)
        }
        Method::FromEntries => from_entries(entry_pairs(&argument(args, 0))?),
        Method::ObjectEntries => Ok(pairs(entries_of(&object_argument(args)?))),
        Method::ObjectKeys => Ok(texts(own_keys(&object_argument(args)?))),
        Method::ObjectValues => Ok(Value::array(own_values(&object_argument(args)?))),
        Method::ObjectAssign => assign(args),
        _ => unsupported(method),
    }
}

/// The characters `encodeURIComponent` leaves as they are.
fn is_uri_safe(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&byte)
}

fn encode_uri_component(text: &str) -> String {
    text.bytes()
        .map(|byte| {
            if is_uri_safe(byte) {
                char::from(byte).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

/// `String(..)`, `Number(..)`, `Boolean(..)` or `encodeURIComponent(..)`.
pub fn call_global(global: Global, args: &[Value]) -> Res<Value> {
    match global {
        Global::String if args.is_empty() => Ok(Value::str("")),
        Global::String => argument_text(args, 0).map(|text| Value::str(&text)),
        Global::Number if args.is_empty() => Ok(Value::Number(0.0)),
        Global::Number => to_primitive(&args[0])?.to_number().map(Value::Number),
        Global::Boolean => Ok(Value::Bool(argument(args, 0).truthy())),
        Global::EncodeUriComponent => {
            argument_text(args, 0).map(|text| Value::str(&encode_uri_component(&text)))
        }
        other => Err(format!("unsupported: calling {other:?}")),
    }
}

fn unsupported(method: Method) -> Res<Value> {
    Err(format!("unsupported: {method:?} on this value"))
}

/// `target.method(..args)`.
pub fn call_method(method: Method, target: &Value, args: &[Value]) -> Res<Value> {
    match target {
        Value::Array(_) => call_array_method(method, target, args),
        Value::Str(_) => call_text_method(method, target, args),
        Value::Regex(_) => call_regex_method(method, target, args),
        Value::Number(_) => number_to_fixed(target, args),
        Value::Set(_) | Value::Map(_) => call_collection_method(method, target, args),
        Value::Encoder => encode(args),
        Value::Global(_) => call_static(method, args),
        _ => unsupported(method),
    }
}
