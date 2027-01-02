//! Inputs from cost-extract and the pricing helpers in cost-pricing.
//! Negative cases share a test with successful reads of the same kind.
use apicity_cost::extract::{
    as_object, extract_chat, extract_openai, extract_xai, flatten_messages,
};
use apicity_cost::script::call_function;
use apicity_cost::JsValue;
use serde_json::json;

#[test]
fn message_text_and_plain_objects() {
    assert_eq!(flatten_messages(None), "");
    for input in [json!(null), json!("string"), json!(42), json!({})] {
        assert_eq!(flatten_messages(Some(&input)), "");
    }
    let messages = json!([
        {"role":"user","content":"Valid"}, null, "not-an-object", 42,
        {"role":"assistant","content":"Also valid"}
    ]);
    assert_eq!(flatten_messages(Some(&messages)), "Valid\nAlso valid");
    let plain = json!({"a": 1});
    assert!(std::ptr::eq(
        as_object(Some(&plain)).unwrap(),
        plain.as_object().unwrap()
    ));
    for input in [json!(null), json!([]), json!("str"), json!(42)] {
        assert!(as_object(Some(&input)).is_none());
    }
}

#[test]
fn chat_text_and_missing_models() {
    for (provider, model, key, text) in [
        ("kimicoding", "kimi-k2.6", "prompt", "hello world"),
        ("fireworks", "deepseek-v3", "text", "test input"),
        ("alibaba", "qwen3.5-0.8b", "input", "direct input"),
    ] {
        let payload = json!({"model":model, (key):text});
        let read = extract_chat(provider, payload.as_object().unwrap()).unwrap();
        assert_eq!(read.text, text);
        assert_eq!(read.max_output_tokens, None);
    }
    let capped = json!({"model":"kimi-k2.6","prompt":"hello world","max_output_tokens":20});
    let read = extract_chat("kimicoding", capped.as_object().unwrap()).unwrap();
    assert_eq!(read.max_output_tokens, Some(20.0));
    let missing = json!({"messages":[{"role":"user","content":"hello"}]});
    let warnings = extract_chat("alibaba", missing.as_object().unwrap()).unwrap_err();
    assert!(warnings
        .iter()
        .any(|w| w == "alibaba: payload.model is required"));
}

#[test]
fn openai_and_xai_text_and_missing_models() {
    let empty = json!({});
    let empty = empty.as_object().unwrap();
    let openai = json!({"model":"gpt-4o","input":"hello"});
    assert_eq!(
        extract_openai(openai.as_object().unwrap()).unwrap().text,
        "hello"
    );
    assert!(extract_openai(empty)
        .unwrap_err()
        .iter()
        .any(|w| w == "openai: payload.model is required"));
    let messages = json!({"model":"grok-4-fast","input":[{"role":"user","content":"array input"}]});
    let prompt = json!({"model":"grok-4-1-fast","prompt":"prompt text"});
    assert_eq!(
        extract_xai(messages.as_object().unwrap()).unwrap().text,
        "array input"
    );
    assert_eq!(
        extract_xai(prompt.as_object().unwrap()).unwrap().text,
        "prompt text"
    );
    assert!(extract_xai(empty)
        .unwrap_err()
        .iter()
        .any(|w| w == "xai: payload.model is required"));
}

fn pricing_helper(name: &str, value: JsValue) -> JsValue {
    call_function("pricing/helpers", name, &[value]).unwrap()
}

#[test]
fn pricing_strings_and_finite_numbers() {
    use JsValue::{Bool, Null, Number, String, Undefined};
    for text in ["hello", ""] {
        assert_eq!(
            pricing_helper("asString", String(text.into())),
            String(text.into())
        );
    }
    let array = JsValue::from_json(&json!([]));
    let object = JsValue::from_json(&json!({}));
    for value in [
        Number(42.0),
        Null,
        Undefined,
        object.clone(),
        array.clone(),
        Bool(true),
    ] {
        assert_eq!(pricing_helper("asString", value), Undefined);
    }
    // The Vitest decimal is 3.14.
    for number in [42.0, 0.0, 314.0 / 100.0, -1.0] {
        assert_eq!(pricing_helper("asNumber", Number(number)), Number(number));
    }
    for value in [
        String("42".into()),
        Null,
        Undefined,
        object,
        array,
        Number(f64::INFINITY),
        Number(f64::NEG_INFINITY),
        Number(f64::NAN),
    ] {
        assert_eq!(pricing_helper("asNumber", value), Undefined);
    }
}

#[test]
fn pricing_objects_exclude_arrays() {
    use JsValue::{Bool, Null, Number, String, Undefined};
    let empty = JsValue::from_json(&json!({}));
    assert_eq!(pricing_helper("asObject", empty.clone()), empty);
    for value in [
        String("hello".into()),
        Number(42.0),
        Null,
        Undefined,
        Bool(true),
        JsValue::from_json(&json!([])),
        JsValue::from_json(&json!([1, 2, 3])),
    ] {
        assert_eq!(pricing_helper("asObject", value), Undefined);
    }
}

#[test]
fn pricing_object_keeps_its_identity() {
    // Observe the actual expression before conversion to JsValue copies it.
    use apicity_script::{
        call_value, closure, from_json, global, parse_function, strict_eq, Names, Scope, Value,
    };
    use serde_json::value::RawValue;
    use std::rc::Rc;
    struct Globals;
    impl Names for Globals {
        fn lookup(&self, name: &str) -> Result<Value, String> {
            global(name).ok_or_else(|| format!("unknown global {name}"))
        }
    }
    #[derive(serde::Deserialize)]
    struct Helpers<'a> {
        #[serde(borrow)]
        items: Vec<(&'a str, &'a str, &'a RawValue)>,
    }
    let helpers: Helpers<'static> =
        serde_json::from_str(include_str!("../../../../spec/cost/script/helpers.json")).unwrap();
    let (_, _, raw) = helpers
        .items
        .iter()
        .find(|(_, name, _)| *name == "asObject")
        .unwrap();
    let read = closure(
        &parse_function(raw.get()).unwrap(),
        &Scope::among(Rc::new(Globals)),
    );
    let empty = JsValue::from_json(&json!({}));
    assert_eq!(pricing_helper("asObject", empty.clone()), empty);
    let obj = from_json(&json!({"a":1}));
    let result = call_value(&read, std::slice::from_ref(&obj)).unwrap();
    assert!(strict_eq(&result, &obj));
    assert!(!strict_eq(&result, &from_json(&json!({"a":1}))));
}

#[test]
fn pricing_seconds_accept_numeric_prefixes() {
    use JsValue::{Null, Number, String, Undefined};
    for seconds in [5.0, 10.0, 0.0, 3.5] {
        assert_eq!(
            pricing_helper("coerceSeconds", Number(seconds)),
            Number(seconds)
        );
    }
    for (text, seconds) in [
        ("5s", 5.0),
        ("10s", 10.0),
        ("120s", 120.0),
        ("6", 6.0),
        ("30", 30.0),
        ("5.5", 5.5),
        ("5.5s", 5.5),
    ] {
        assert_eq!(
            pricing_helper("coerceSeconds", String(text.into())),
            Number(seconds)
        );
    }
    for value in [
        String("hello".into()),
        String("".into()),
        String("s5".into()),
        Number(f64::INFINITY),
        Number(f64::NAN),
        Null,
        Undefined,
    ] {
        assert_eq!(pricing_helper("coerceSeconds", value), Undefined);
    }
}
