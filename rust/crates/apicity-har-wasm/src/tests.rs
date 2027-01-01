//! The module driven the way a host drives it.

use apicity_abi::apicity_free;
use apicity_abi::host::{read, write};
use serde_json::{json, Value};

use super::{apicity_call, apicity_placeholder, apicity_push};

fn call_text(name: &str, input: &str) -> Value {
    let (name_ptr, name_len) = write(name.as_bytes());
    let (input_ptr, input_len) = write(input.as_bytes());
    // SAFETY: both blocks were just written, and are freed once.
    unsafe {
        let answer = read(apicity_call(name_ptr, name_len, input_ptr, input_len));
        apicity_free(name_ptr, name_len);
        apicity_free(input_ptr, input_len);
        answer
    }
}

fn call(name: &str, input: Value) -> Value {
    call_text(name, &input.to_string())
}

/// Hand bytes to one of the functions that take them.
fn with_bytes(bytes: &[u8], run: impl FnOnce(*const u8, usize) -> *mut u8) -> Value {
    let (ptr, len) = write(bytes);
    let block = run(ptr, len);
    // SAFETY: the answer is read once, and the bytes are freed once.
    unsafe {
        apicity_free(ptr, len);
        read(block)
    }
}

#[test]
fn a_function_is_called_by_its_name() {
    let is_secret = call("isSensitiveRequestHeaderName", json!({"name": "X-Api-Key"}));
    assert_eq!(is_secret, json!({"value": true}));
    let none = call(
        "persistedRequestHeaderPlaceholder",
        json!({"name": "accept"}),
    );
    assert_eq!(none, json!({}));
    let refused = call("scrubHar", json!({"har": {}}));
    assert_eq!(refused["error"]["name"], "TypeError");
    assert!(call("nothing", json!({}))["error"]["message"].is_string());
}

#[test]
fn half_of_a_surrogate_pair_does_not_stop_a_scrub() {
    let entry = r#"{"entry":{"request":{"postData":{"text":"{\"password\":\"\ud83d\"}"}}}}"#;
    let clean = call_text("scrubEntry", entry);
    assert_eq!(
        clean["value"]["request"]["postData"]["text"],
        "{\"password\":\"***\"}"
    );
}

#[test]
fn a_body_is_read_as_it_arrives() {
    let open = |input: Value| call("openBody", input)["value"].as_u64().unwrap() as u32;
    let first = open(json!({"contentType": "text/plain", "max": 5}));
    let second = open(json!({"contentType": "application/json", "isResponse": true}));
    for (body, bytes) in [
        (first, "ab"),
        (second, "{\"a\":"),
        (first, "cd"),
        (second, "1}"),
    ] {
        // SAFETY: the bytes stay where they are until the module has answered.
        let told = with_bytes(bytes.as_bytes(), |ptr, len| unsafe {
            apicity_push(body, ptr, len)
        });
        assert_eq!(told, json!({}));
    }
    let close = |body: u32| call("closeBody", json!({"body": body, "hasFailed": false}));
    assert_eq!(close(first)["value"]["text"], "abcd");
    assert_eq!(close(second)["value"]["text"], "{\"a\":1}");
    assert_eq!(close(first)["error"]["name"], "TypeError");
}

#[test]
fn bytes_are_named_by_their_hash() {
    // SAFETY: as above.
    let told = with_bytes(b"abc", |ptr, len| unsafe { apicity_placeholder(ptr, len) });
    let note = &told["value"]["_apicity_placeholder"];
    assert_eq!(note["bytes"], 3);
    assert!(note["sha256"].as_str().unwrap().starts_with("ba7816bf"));
}
