//! The ABI driven the way a host drives it: bytes in, packed answers out.

use apicity_abi::apicity_free;
use apicity_abi::host::{read, write};
use apicity_core::paygate::{
    canonical_hash, canonicalize_json, mint_otp, GateKey, Minted, ID_BYTES,
};
use serde_json::{json, Value};

use super::*;

fn call_json(
    function: unsafe extern "C" fn(*const u8, usize) -> *mut u8,
    argument: &Value,
) -> Value {
    let (ptr, len) = write(argument.to_string().as_bytes());
    let answer = unsafe { read(function(ptr, len)) };
    unsafe { apicity_free(ptr, len) };
    answer
}

/// `({ status, body }) => new DemoError("Demo said " + body.x, status, body)`
fn error_code() -> Value {
    let read = |name: &str| json!([".", ["i", "answer"], name]);
    let message = json!(["bin", "+", "Demo said ", [".", read("body"), "x"]]);
    let properties = json!([
        ["p", "name", "DemoError"],
        ["p", "message", message],
        ["p", "status", read("status")],
        ["p", "body", read("body")]
    ]);
    let code = json!([
        "f",
        [["e", ["i", "answer"], null]],
        ["e", ["o", properties]]
    ]);
    json!({"functions": [{"names": {}, "code": code}], "values": []})
}

fn spec() -> Value {
    json!({
        "provider": "demo", "package": "@apicity/demo", "factory": "createDemo",
        "envVar": "DEMO_API_KEY", "optionKey": "apiKey", "driver": "http",
        "code": error_code(),
        "errorProfiles": [{"name": "DemoError", "failure": 0}],
        "silences": [{
            "timeoutMs": 30000,
            "lost": {"name": "DemoError", "message": "Demo request failed: {error}", "status": 500},
            "late": {"name": "DemoError", "message": "Demo took too long", "status": 408}
        }],
        "endpoints": [{
            "provider": "demo", "dotPath": "v1.things", "method": "POST",
            "fullUrl": "https://demo.example/v1/things/{id}", "docsUrl": "https://demo.example/docs",
            "pathParams": ["id"], "requestParams": [], "paid": false, "gated": false, "gate": "none",
            "billing": "free", "accessPath": "v1.things", "transport": "http",
            "http": {
                "method": "POST", "url": "https://demo.example/v1/things/{id}", "base": 20,
                "path": {"id": {"from": "positional", "name": "id", "encode": "component"}},
                "headers": [
                    {"name": "authorization", "value": "Bearer {credential}"},
                    {"name": "content-type", "value": "application/json"}
                ],
                "body": {"kind": "json", "from": [], "absent": "none"}
            },
            "response": {
                "ok": "json", "errors": 0,
                "stream": {"when": ["stream"], "data": "json", "done": "[DONE]"}
            }
        }]
    })
}

/// `z.object({ n: z.number() })`
fn schemas() -> Value {
    json!({
        "endpoints": {"POST v1.things": 0},
        "guards": {}, "parameters": {}, "checks": {},
        "carried": {}, "named": {}, "maps": {},
        "code": {"functions": [], "values": []},
        "nodes": [{"kind": {"object": {"shape": [["n", 1]]}}}, {"kind": "number"}],
    })
}

fn load_demo() -> u64 {
    let (spec_ptr, spec_len) = write(spec().to_string().as_bytes());
    let (schemas_ptr, schemas_len) = write(schemas().to_string().as_bytes());
    let answer = unsafe { read(apicity_load(spec_ptr, spec_len, schemas_ptr, schemas_len)) };
    assert_eq!(answer["ok"], json!(true), "{answer}");
    answer["provider"].as_u64().expect("a provider number")
}

fn start_demo(provider: u64, body: Value) -> Value {
    call_json(
        apicity_start,
        &json!({
            "provider": provider, "endpoint": 0,
            "input": {"positional": {"id": "a b"}, "body": body},
            "context": {"options": {"apiKey": "key-1"}},
        }),
    )
}

#[test]
fn a_call_goes_out_and_its_answer_comes_back() {
    let provider = load_demo();
    let started = start_demo(provider, json!({"n": 1}));
    assert_eq!(
        started["request"],
        json!({
            "method": "POST",
            "url": "https://demo.example/v1/things/a%20b",
            "headers": [["authorization", "Bearer key-1"], ["content-type", "application/json"]],
            "body": {"kind": "text", "text": "{\"n\":1}"},
            "timer": {"ms": 30000.0, "whole": false, "shared": false, "yields": false},
        })
    );
    let call = started["call"].as_u64().expect("a call number") as u32;
    let (head_ptr, head_len) = write(json!({"status": 200, "headers": []}).to_string().as_bytes());
    let (body_ptr, body_len) = write(b"{\"id\":7}");
    let answer = unsafe {
        read(apicity_advance(
            call, head_ptr, head_len, body_ptr, body_len,
        ))
    };
    assert_eq!(
        answer,
        json!({"ok": true, "done": true, "output": {"kind": "json", "value": {"id": 7}}})
    );
}

#[test]
fn an_error_answer_is_an_error_object() {
    let provider = load_demo();
    let call = start_demo(provider, json!({"n": 1}))["call"]
        .as_u64()
        .expect("call") as u32;
    let (head_ptr, head_len) = write(json!({"status": 500, "headers": []}).to_string().as_bytes());
    let (body_ptr, body_len) = write(b"{\"x\":1}");
    let answer = unsafe {
        read(apicity_advance(
            call, head_ptr, head_len, body_ptr, body_len,
        ))
    };
    assert_eq!(answer["ok"], json!(false));
    assert_eq!(answer["error"]["name"], json!("DemoError"));
    assert_eq!(answer["error"]["message"], json!("Demo said 1"));
    assert_eq!(answer["error"]["status"], json!(500));
    assert_eq!(answer["error"]["body"], json!({"x": 1}));
}

#[test]
fn a_stream_is_fed_and_finished() {
    let provider = load_demo();
    let call = start_demo(provider, json!({"stream": true}))["call"]
        .as_u64()
        .expect("call") as u32;
    let head = json!({"status": 200, "headers": [["content-type", "text/event-stream"]]});
    let (head_ptr, head_len) = write(head.to_string().as_bytes());
    let opened = unsafe { read(apicity_head(call, head_ptr, head_len)) };
    assert_eq!(opened, json!({"ok": true, "stream": true}));
    let (first_ptr, first_len) = write(b"data: {\"n\":1}\n\ndata: {\"n\"");
    let first = unsafe { read(apicity_feed(call, first_ptr, first_len)) };
    assert_eq!(
        first,
        json!({"ok": true, "items": [{"n": 1}], "done": false})
    );
    let (second_ptr, second_len) = write(b":2}\n\n");
    let second = unsafe { read(apicity_feed(call, second_ptr, second_len)) };
    assert_eq!(second["items"], json!([{"n": 2}]));
    assert_eq!(
        unsafe { read(apicity_finish(call)) },
        json!({"ok": true, "items": [], "done": true})
    );
    assert_eq!(unsafe { read(apicity_finish(call)) }["ok"], json!(false));
}

#[test]
fn an_unknown_provider_or_call_is_a_usage_error() {
    let answer = call_json(apicity_start, &json!({"provider": 999_999, "endpoint": 0}));
    assert_eq!(answer["error"]["kind"], json!("usage"));
    let (head_ptr, head_len) = write(b"{}");
    let answer = unsafe {
        read(apicity_advance(
            4_000_000,
            head_ptr,
            head_len,
            std::ptr::null(),
            0,
        ))
    };
    assert_eq!(answer["error"]["kind"], json!("usage"));
}

#[test]
fn a_request_is_held_against_its_schema() {
    let provider = load_demo();
    let check = |value: Value| {
        call_json(
            apicity_check,
            &json!({"provider": provider, "schema": 0, "value": value}),
        )
    };
    assert_eq!(
        check(json!({"n": 1})),
        json!({"ok": true, "data": {"n": 1}})
    );
    let refused = check(json!({"n": "1"}));
    assert_eq!(refused["issues"][0]["path"], json!(["n"]));
    assert_eq!(refused["issues"][0]["code"], json!("invalid_type"));
}

/// The call of a fresh demo, told what became of its request.
fn silent_demo(said: Value) -> Value {
    let call = start_demo(load_demo(), json!({"n": 1}))["call"]
        .as_u64()
        .expect("call") as u32;
    let (ptr, len) = write(said.to_string().as_bytes());
    unsafe { read(apicity_unanswered(call, ptr, len)) }
}

#[test]
fn a_request_without_an_answer_is_worded_as_the_package_does() {
    let late = silent_demo(json!({
        "silence": "late", "name": "AbortError", "message": "This operation was aborted",
    }));
    assert_eq!(late["error"]["message"], json!("Demo took too long"));
    assert_eq!(
        (&late["error"]["status"], &late["hid"]),
        (&json!(408), &json!(false))
    );
    let cut = silent_demo(json!({
        "silence": "cut", "name": "TypeError", "message": "terminated",
        "head": {"status": 200, "headers": []},
    }));
    assert_eq!(cut["error"]["name"], json!("TypeError"));
    assert_eq!(cut["error"]["message"], json!("terminated"));
}

#[test]
fn the_key_is_taken_out_of_what_fetch_says() {
    let lost = silent_demo(json!({
        "silence": "lost", "name": "TypeError", "message": "Bearer key-1 is no header",
    }));
    let words = "Demo request failed: TypeError: Bearer [REDACTED] is no header";
    assert_eq!(
        (&lost["error"]["message"], &lost["hid"]),
        (&json!(words), &json!(true))
    );
}

#[test]
fn the_gate_answers_with_what_the_host_has_to_spend() {
    let provider = load_demo();
    let ask = |arguments: Value| {
        let mut asked = json!({"provider": provider, "endpoint": 0});
        for (name, value) in arguments.as_object().expect("arguments") {
            asked[name] = value.clone();
        }
        call_json(apicity_gate, &asked)
    };
    let code = |answer: Value| answer["error"]["code"].clone();
    assert_eq!(ask(json!({})), json!({"ok": true}));
    assert_eq!(
        code(ask(json!({"otp": "x"}))),
        json!("paygate-not-configured")
    );
    assert_eq!(
        code(ask(json!({"secret": "s", "nowMs": 0}))),
        json!("otp-missing")
    );

    let request = json!({"n": 1});
    let key = GateKey {
        provider: "demo",
        method: "POST",
        dot_path: "v1.things",
    };
    let minted = Minted {
        now_ms: 5000,
        entropy: [7; ID_BYTES],
    };
    let otp = mint_otp("s", &key, &canonical_hash(&request), 60.0, minted).expect("a password");
    let armed = |now: Option<i64>| json!({"secret": "s", "otp": otp, "canonical": canonicalize_json(&request), "nowMs": now});
    let passed = ask(armed(Some(6000)));
    assert_eq!(passed["jti"], json!("07".repeat(ID_BYTES)));
    assert_eq!(passed["replayed"]["code"], json!("otp-replayed"));
    assert_eq!(code(ask(armed(None))), json!("otp-expired"));
}
