//! Replays the rule vectors of `vectors/tables.mjs`: what JavaScript itself
//! gives for the operations `src/js.rs` and `src/js_value.rs` stand in for.

mod common;

use apicity_cost::js;
use apicity_cost::types::JsonObject;
use apicity_cost::JsValue;
use common::{decode_js, encode_js, replay, text, Outcome};
use serde_json::{json, Value};

fn out(value: Value) -> Outcome {
    Outcome::Value(Some(value))
}

/// The double a vector names by its 16 hex digits, or by `nan`.
fn double(input: &Value) -> f64 {
    match text(input, "bits") {
        "nan" => f64::NAN,
        bits => f64::from_bits(u64::from_str_radix(bits, 16).expect("16 hex digits")),
    }
}

/// A double as the vectors write one: its bits, and one word for every NaN.
fn bits_out(x: f64) -> Outcome {
    if x.is_nan() {
        return out(json!("nan"));
    }
    out(json!(format!("{:016x}", x.to_bits())))
}

fn count(input: &Value, key: &str) -> usize {
    input[key].as_u64().expect("a count") as usize
}

fn numbers(name: &str, input: &Value) -> Outcome {
    match name {
        "String(x)" => out(json!(js::number_to_string(double(input)))),
        "x.toFixed(d)" => out(json!(js::to_fixed(double(input), count(input, "digits")))),
        "Number(s)" => bits_out(js::string_to_number(text(input, "text"))),
        "Math.round(x)" => bits_out(js::round(double(input))),
        "Number.isInteger(x)" => out(json!(js::is_integer(double(input)))),
        "Number.isSafeInteger(x)" => out(json!(js::is_safe_integer(double(input)))),
        "JSON.stringify(x)" => out(json!(js::json_stringify(&js::number_value(double(input))))),
        "Number.MAX_SAFE_INTEGER" => bits_out(js::MAX_SAFE_INTEGER),
        other => panic!("no Rust function for {other}"),
    }
}

/// The code points `trim` removes, out of the range the vector gives.
fn white_space(input: &Value) -> Vec<u32> {
    (count(input, "from") as u32..=count(input, "to") as u32)
        .filter(|point| char::from_u32(*point).is_some_and(js::is_js_whitespace))
        .collect()
}

fn object(value: &Value) -> &JsonObject {
    value.as_object().expect("an object")
}

fn entries(value: &Value) -> Value {
    js::object_entries(object(value))
        .into_iter()
        .map(|(key, item)| json!([key, js::json_stringify(item)]))
        .collect()
}

fn json_values(name: &str, input: &Value) -> Outcome {
    let value: Value = serde_json::from_str(text(input, "json")).expect("a JSON text");
    match name {
        "typeof v" => out(json!(js::type_of(&value))),
        "Boolean(v)" => out(json!(js::truthy(&value))),
        "String(v)" => out(json!(js::to_js_string(&value))),
        "number of v" => js::number_of(&value).map_or(Outcome::Value(None), bits_out),
        "JSON.stringify(v)" => out(json!(js::json_stringify(&value))),
        "Object.keys(v)" => out(json!(js::object_keys(object(&value)))),
        "Object.entries(v)" => out(entries(&value)),
        other => panic!("no Rust function for {other}"),
    }
}

fn js_values(name: &str, input: &Value) -> Outcome {
    let value: JsValue = decode_js(&input["value"]);
    match name {
        "JsValue Number(v)" => bits_out(value.to_number()),
        "JsValue String(v)" => out(json!(value.to_js_string())),
        "JsValue Boolean(v)" => out(json!(value.truthy())),
        "JsValue typeof v" => out(json!(value.type_of())),
        "JsValue v == null" => out(json!(value.is_nullish())),
        "JsValue v === undefined" => out(json!(value.is_undefined())),
        "JsValue through JSON" => out(encode_js(&JsValue::from_json(&value.to_json()))),
        other => panic!("no Rust function for {other}"),
    }
}

fn texts(name: &str, input: &Value) -> Outcome {
    match name {
        "s.length" => out(json!(js::utf16_len(text(input, "text")))),
        "s.trim()" => out(json!(js::trim(text(input, "text")))),
        "white space" => out(json!(white_space(input))),
        name if name.starts_with("JsValue ") => js_values(name, input),
        name => json_values(name, input),
    }
}

#[test]
fn numbers_behave_as_javascript_numbers() {
    replay("tables-js-number", numbers);
}

#[test]
fn texts_and_values_behave_as_in_javascript() {
    replay("tables-js-text", texts);
}
