//! The query strings the provider builds, each the way its function does.
//!
//! Three shapes exist: `URLSearchParams` (form encoding, `String(value)`),
//! a comma-joined list through `encodeURIComponent`, and `buildQuery`, which
//! walks whatever the caller passed with `Object.entries`. None validates,
//! so a wrong shape either goes out as JavaScript prints it or fails with
//! the `TypeError` the property read raises.

use serde_json::{Map, Value};

use crate::encode::encode_uri_component;
use crate::error::Result;
use crate::json::js_coerce;
use crate::web::SearchParams;

use super::errors::{cannot_read, not_a_function};
use super::js::{self, Js};

/// `buildQuery(params)`: every own property that is not `null`, an array
/// once per item.
pub fn build_query(params: Js) -> String {
    if !js::truthy(params) {
        return String::new();
    }
    let mut search = SearchParams::new();
    for (key, value) in js::entries(params) {
        match &value {
            Value::Null => {}
            Value::Array(items) => {
                for item in items {
                    search.append(&key, js::text(Some(item)));
                }
            }
            other => search.set(&key, js::text(Some(other))),
        }
    }
    if search.is_empty() {
        return String::new();
    }
    format!("?{}", search.to_text())
}

/// `withDefaultSignatureType(params)`: the configured signature type joins
/// the query unless the caller named one. `None` means the caller's value
/// goes through untouched.
pub fn with_signature_type(params: Js, options: &Map<String, Value>) -> Option<Value> {
    if js::get(params, "signature_type").is_some() {
        return None;
    }
    let configured = options.get("clobSignatureType")?;
    // `{ ...params, signature_type }`: the spread copies own properties.
    let mut merged: Map<String, Value> = js::entries(params).into_iter().collect();
    merged.insert("signature_type".to_string(), configured.clone());
    Some(Value::Object(merged))
}

/// `params[field].join(",")`, with the `TypeError` each wrong shape raises.
fn joined(params: Js, field: &str) -> Result<String> {
    match js::read(params, field)? {
        Some(list @ Value::Array(_)) => Ok(js_coerce(list)),
        Some(Value::Null) => Err(cannot_read("null", "join")),
        None => Err(cannot_read("undefined", "join")),
        Some(_) => Err(not_a_function(&format!("params.{field}.join"))),
    }
}

/// `` `?token_ids=${encodeURIComponent(params.token_ids.join(","))}` ``.
pub fn token_ids(params: Js) -> Result<String> {
    Ok(format!(
        "?token_ids={}",
        encode_uri_component(&joined(params, "token_ids")?)
    ))
}

/// The token ids and, after them, the sides.
pub fn token_ids_and_sides(params: Js) -> Result<String> {
    let ids = token_ids(params)?;
    let sides = encode_uri_component(&joined(params, "sides")?);
    Ok(format!("{ids}&sides={sides}"))
}

/// `` `?ids=${encodeURIComponent(params.ids.join(","))}` ``.
pub fn notification_ids(params: Js) -> Result<String> {
    Ok(format!(
        "?ids={}",
        encode_uri_component(&joined(params, "ids")?)
    ))
}

/// A query whose first field is always set and whose others are set when
/// they are not `undefined`.
fn fixed_fields(params: Js, required: &str, optional: &[&str]) -> Result<String> {
    let mut search = SearchParams::new();
    search.set(required, js::text(js::read(params, required)?));
    for field in optional {
        if let Some(value) = js::get(params, field) {
            search.set(field, js::text(Some(value)));
        }
    }
    Ok(format!("?{}", search.to_text()))
}

/// The price-history filters: `market`, then the optional window.
pub fn price_history(params: Js) -> Result<String> {
    fixed_fields(
        params,
        "market",
        &["interval", "startTs", "endTs", "fidelity"],
    )
}

/// The public search: `q`, then the optional limits.
pub fn search(params: Js) -> Result<String> {
    fixed_fields(params, "q", &["limit_per_type", "events_status"])
}

#[cfg(test)]
mod tests {
    use super::super::testing::options;
    use super::*;
    use serde_json::json;

    fn message<T: std::fmt::Debug>(result: Result<T>) -> String {
        let error = result.unwrap_err();
        format!("{}: {}", error.name.unwrap_or_default(), error.message)
    }

    #[test]
    fn build_query_walks_the_argument() {
        assert_eq!(build_query(None), "");
        assert_eq!(build_query(Some(&json!(null))), "");
        assert_eq!(build_query(Some(&json!(0))), "");
        assert_eq!(build_query(Some(&json!(""))), "");
        assert_eq!(build_query(Some(&json!(5))), "");
        assert_eq!(build_query(Some(&json!(true))), "");
        assert_eq!(build_query(Some(&json!({"a": null}))), "");
        assert_eq!(build_query(Some(&json!({"id": []}))), "");
        assert_eq!(build_query(Some(&json!("ab"))), "?0=a&1=b");
        assert_eq!(build_query(Some(&json!(["x", 2]))), "?0=x&1=2");
        assert_eq!(
            build_query(Some(&json!({"id": ["a", null, 5, [1, 2], {"k": 1}]}))),
            "?id=a&id=null&id=5&id=1%2C2&id=%5Bobject+Object%5D"
        );
        assert_eq!(
            build_query(Some(&json!({"b": false, "10": 0, "2": "", "a": "x y"}))),
            "?2=&10=0&b=false&a=x+y"
        );
        assert_eq!(
            build_query(Some(&json!({"zz_extra": "zz_extra_value q&r=s/t"}))),
            "?zz_extra=zz_extra_value+q%26r%3Ds%2Ft"
        );
    }

    #[test]
    fn the_signature_type_joins_unless_the_caller_named_one() {
        let configured = options(json!({"clobSignatureType": 0}));
        let merged = with_signature_type(None, &configured);
        assert_eq!(build_query(merged.as_ref()), "?signature_type=0");
        let asset = json!({"asset_type": "COLLATERAL"});
        let merged = with_signature_type(Some(&asset), &configured);
        assert_eq!(
            build_query(merged.as_ref()),
            "?asset_type=COLLATERAL&signature_type=0"
        );
        let explicit = json!({"signature_type": 2, "asset_type": "X"});
        assert_eq!(with_signature_type(Some(&explicit), &configured), None);
        let explicit_null = json!({"signature_type": null});
        assert_eq!(with_signature_type(Some(&explicit_null), &configured), None);
        assert_eq!(with_signature_type(Some(&asset), &options(json!({}))), None);
        let text = json!("ab");
        let merged = with_signature_type(Some(&text), &configured);
        assert_eq!(build_query(merged.as_ref()), "?0=a&1=b&signature_type=0");
        let null_option = options(json!({"clobSignatureType": null}));
        let merged = with_signature_type(Some(&asset), &null_option);
        assert_eq!(build_query(merged.as_ref()), "?asset_type=COLLATERAL");
        let text_option = options(json!({"clobSignatureType": "1"}));
        let merged = with_signature_type(Some(&json!(5)), &text_option);
        assert_eq!(build_query(merged.as_ref()), "?signature_type=1");
    }

    #[test]
    fn a_list_joins_and_encodes_as_a_component() {
        assert_eq!(
            token_ids(Some(&json!({"token_ids": ["a b", "c/d"]}))).unwrap(),
            "?token_ids=a%20b%2Cc%2Fd"
        );
        assert_eq!(
            token_ids(Some(&json!({"token_ids": []}))).unwrap(),
            "?token_ids="
        );
        assert_eq!(
            token_ids(Some(&json!({"token_ids": ["a b", null, 5, 1.5, true, [1, 2], [], {"k": 1}, "é/&=?#"]})))
                .unwrap(),
            "?token_ids=a%20b%2C%2C5%2C1.5%2Ctrue%2C1%2C2%2C%2C%5Bobject%20Object%5D%2C%C3%A9%2F%26%3D%3F%23"
        );
        assert_eq!(
            token_ids_and_sides(Some(
                &json!({"token_ids": ["1", "2"], "sides": ["BUY", "SELL"]})
            ))
            .unwrap(),
            "?token_ids=1%2C2&sides=BUY%2CSELL"
        );
        assert_eq!(
            notification_ids(Some(&json!({"ids": ["a b", "c/d"]}))).unwrap(),
            "?ids=a%20b%2Cc%2Fd"
        );
    }

    #[test]
    fn a_wrong_shape_raises_the_type_error_v8_raises() {
        assert_eq!(
            message(token_ids(None)),
            "TypeError: Cannot read properties of undefined (reading 'token_ids')"
        );
        assert_eq!(
            message(token_ids(Some(&json!(null)))),
            "TypeError: Cannot read properties of null (reading 'token_ids')"
        );
        for shape in [
            json!({}),
            json!("abc"),
            json!(5),
            json!([1]),
            json!(true),
            json!({"zz_extra": 1}),
        ] {
            assert_eq!(
                message(token_ids(Some(&shape))),
                "TypeError: Cannot read properties of undefined (reading 'join')"
            );
        }
        assert_eq!(
            message(token_ids(Some(&json!({"token_ids": null})))),
            "TypeError: Cannot read properties of null (reading 'join')"
        );
        for wrong in [json!("abc"), json!(5), json!({}), json!(true)] {
            assert_eq!(
                message(token_ids(Some(&json!({"token_ids": wrong})))),
                "TypeError: params.token_ids.join is not a function"
            );
        }
        assert_eq!(
            message(token_ids_and_sides(Some(&json!({"token_ids": ["1"]})))),
            "TypeError: Cannot read properties of undefined (reading 'join')"
        );
        assert_eq!(
            message(token_ids_and_sides(Some(
                &json!({"token_ids": ["1"], "sides": "BUY"})
            ))),
            "TypeError: params.sides.join is not a function"
        );
        assert_eq!(
            message(token_ids_and_sides(Some(
                &json!({"token_ids": "1", "sides": "BUY"})
            ))),
            "TypeError: params.token_ids.join is not a function"
        );
        assert_eq!(
            message(notification_ids(None)),
            "TypeError: Cannot read properties of undefined (reading 'ids')"
        );
        assert_eq!(
            message(notification_ids(Some(&json!({"ids": 5})))),
            "TypeError: params.ids.join is not a function"
        );
    }

    #[test]
    fn fixed_fields_keep_their_order_and_coerce_their_values() {
        assert_eq!(
            price_history(Some(&json!({"fidelity": 5, "endTs": 2, "startTs": 1, "interval": "1h", "market": "m", "x": 1}))).unwrap(),
            "?market=m&interval=1h&startTs=1&endTs=2&fidelity=5"
        );
        assert_eq!(
            price_history(Some(&json!({"zz_extra": 1}))).unwrap(),
            "?market=undefined"
        );
        assert_eq!(
            price_history(Some(&json!({"market": null, "interval": null}))).unwrap(),
            "?market=null&interval=null"
        );
        assert_eq!(
            price_history(Some(&json!({"market": [1, 2], "interval": {"a": 1}}))).unwrap(),
            "?market=1%2C2&interval=%5Bobject+Object%5D"
        );
        assert_eq!(
            price_history(Some(&json!("text"))).unwrap(),
            "?market=undefined"
        );
        assert_eq!(
            message(price_history(None)),
            "TypeError: Cannot read properties of undefined (reading 'market')"
        );
        assert_eq!(
            search(Some(&json!({"q": "trump", "limit_per_type": 2}))).unwrap(),
            "?q=trump&limit_per_type=2"
        );
        assert_eq!(
            search(Some(&json!({"events_status": "open", "q": "a b"}))).unwrap(),
            "?q=a+b&events_status=open"
        );
        assert_eq!(
            message(search(None)),
            "TypeError: Cannot read properties of undefined (reading 'q')"
        );
        assert_eq!(
            message(search(Some(&json!(null)))),
            "TypeError: Cannot read properties of null (reading 'q')"
        );
    }
}
