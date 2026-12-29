//! Requests that are wrong in one place each: what a schema has to notice,
//! and what it has to let pass.

use serde_json::{json, Map, Value};

/// Longer than most limits on a text or a list, short enough to repeat.
const LONG_TEXT: usize = 3_000;
const LONG_LIST: usize = 120;
/// How many wrong values each place of a request gets.
const PER_PLACE: usize = 2;

fn pointer_step(key: &str) -> String {
    key.replace('~', "~0").replace('/', "~1")
}

/// Every value inside a request, by JSON pointer, outer ones first.
pub fn places(value: &Value, pointer: &str) -> Vec<String> {
    let children: Vec<(String, &Value)> = match value {
        Value::Object(map) => map
            .iter()
            .map(|(key, child)| (pointer_step(key), child))
            .collect(),
        Value::Array(items) => items
            .iter()
            .enumerate()
            .map(|(index, child)| (index.to_string(), child))
            .collect(),
        _ => Vec::new(),
    };
    children
        .into_iter()
        .flat_map(|(step, child)| {
            let at = format!("{pointer}/{step}");
            let inner = places(child, &at);
            [at].into_iter().chain(inner)
        })
        .collect()
}

fn with_unknown_key(map: &Map<String, Value>) -> Value {
    let mut map = map.clone();
    map.insert("zz_unknown".to_string(), json!({"zz_inner": 1}));
    Value::Object(map)
}

/// What can stand where a value is; `None` takes it away.
fn stand_ins(value: &Value) -> Vec<Option<Value>> {
    let own = match value {
        Value::String(_) => vec![
            json!(5),
            json!(""),
            json!("zz-none"),
            json!("x".repeat(LONG_TEXT)),
            json!("<inline base64 data; 3 bytes>"),
        ],
        Value::Number(_) => vec![
            json!("text"),
            json!(-1_000_000),
            json!(1e12),
            json!(0.5),
            json!(0),
        ],
        Value::Bool(_) | Value::Null => vec![json!("true"), json!(1), json!(["x"])],
        Value::Array(items) => vec![
            json!([]),
            json!("text"),
            items.iter().cycle().take(LONG_LIST).cloned().collect(),
            json!([5]),
            json!([null, {"zz_unknown": 1}]),
        ],
        Value::Object(map) => vec![json!({}), json!([]), json!("text"), with_unknown_key(map)],
    };
    let common = [
        None,
        Some(Value::Null),
        Some(json!({"_apicity_placeholder": {"bytes": 3}})),
    ];
    common
        .into_iter()
        .chain(own.into_iter().map(Some))
        .collect()
}

/// A request with one of its values replaced or taken away.
pub fn with_stand_in(body: &Value, pointer: &str, stand_in: Option<Value>) -> Value {
    let mut body = body.clone();
    let (parent, step) = pointer
        .rsplit_once('/')
        .expect("a place inside the request");
    let key = step.replace("~1", "/").replace("~0", "~");
    match (
        body.pointer_mut(parent).expect("the parent is there"),
        stand_in,
    ) {
        (Value::Object(map), Some(stand_in)) => {
            map.insert(key, stand_in);
        }
        (Value::Object(map), None) => {
            map.shift_remove(&key);
        }
        (Value::Array(items), stand_in) => {
            let index: usize = key.parse().expect("a place in a list");
            items.splice(index..=index, stand_in);
        }
        _ => unreachable!("only containers have places"),
    }
    body
}

/// The request itself, the request with an unknown key, and one request for
/// each of a few wrong values at each place. `turn` picks which values, so
/// many requests together meet them all.
pub fn wrong_in_one_place(body: &Value, turn: usize) -> Vec<Value> {
    let Some(map) = body.as_object() else {
        return vec![body.clone()];
    };
    let mut requests = vec![body.clone(), with_unknown_key(map)];
    for (index, place) in places(body, "").iter().enumerate() {
        let stand_ins = stand_ins(body.pointer(place).expect("a place of this request"));
        for step in 0..PER_PLACE {
            let pick = (turn + index + step * 3) % stand_ins.len();
            requests.push(with_stand_in(body, place, stand_ins[pick].clone()));
        }
    }
    requests
}

#[test]
fn a_request_is_wrong_in_one_place_at_a_time() {
    let body = json!({"a": "x", "b/c": [1, 2]});
    assert_eq!(places(&body, ""), ["/a", "/b~1c", "/b~1c/0", "/b~1c/1"]);
    assert_eq!(
        with_stand_in(&body, "/b~1c/0", None),
        json!({"a": "x", "b/c": [2]})
    );
    assert_eq!(
        with_stand_in(&body, "/b~1c", Some(json!(1))),
        json!({"a": "x", "b/c": 1})
    );
    assert_eq!(wrong_in_one_place(&body, 0).len(), 2 + 4 * PER_PLACE);
    assert!(wrong_in_one_place(&body, 0)
        .iter()
        .skip(1)
        .all(|request| *request != body));
}
