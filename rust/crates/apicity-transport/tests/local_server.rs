//! The transport against a real HTTP server on localhost: real sockets, real
//! endpoints from the embedded spec, no stand-ins.

mod common;

use std::net::TcpListener;
use std::ops::ControlFlow;
use std::time::{Duration, Instant};

use apicity_core::{Context, ErrorKind, Input, Output};
use apicity_transport::{Hooks, Transport};
use common::{call, json_answer, serve, Canned};
use indexmap::IndexMap;
use serde_json::{json, Value};

#[test]
fn a_json_call_sends_the_bound_request_and_returns_the_answer() {
    let answer = json!({"id": "chatcmpl-1", "choices": [{"message": {"content": "hi"}}]});
    let (base, log) = serve(json_answer(200, answer.clone()));
    let body = json!({"model": "gpt-5", "messages": [{"role": "user", "content": "hé"}]});
    let output = call(
        "openai",
        "POST",
        "v1.chat.completions",
        &[],
        Some(body.clone()),
        &base,
        &mut Hooks::default(),
    )
    .expect("call");
    assert_eq!(output, Output::Json(answer));
    let seen = log.lock().expect("log")[0].clone();
    // OpenAI's default base is `https://api.openai.com/v1`: an override
    // replaces all of it, version segment included, as in the TypeScript.
    assert_eq!(
        (seen.method.as_str(), seen.target.as_str()),
        ("POST", "/chat/completions")
    );
    assert_eq!(seen.header("authorization"), Some("Bearer test-key"));
    assert_eq!(seen.header("content-type"), Some("application/json"));
    assert_eq!(
        serde_json::from_slice::<Value>(&seen.body).expect("json body"),
        body
    );
}

#[test]
fn a_positional_fills_the_path_and_no_body_is_sent() {
    let (base, log) = serve(json_answer(200, json!({"id": "file-1", "deleted": true})));
    let output = call(
        "openai",
        "DELETE",
        "v1.files",
        &[("id", "file 1/x")],
        None,
        &base,
        &mut Hooks::default(),
    )
    .expect("call");
    assert_eq!(
        output,
        Output::Json(json!({"id": "file-1", "deleted": true}))
    );
    let seen = log.lock().expect("log")[0].clone();
    assert_eq!(
        (seen.method.as_str(), seen.target.as_str()),
        ("DELETE", "/files/file%201%2Fx")
    );
    assert!(seen.body.is_empty());
    assert_eq!(seen.header("content-type"), None);
}

#[test]
fn an_error_answer_becomes_the_providers_error() {
    let (base, _) = serve(json_answer(
        429,
        json!({"error": {"message": "slow down", "type": "rate_limit"}}),
    ));
    let error = call(
        "openai",
        "GET",
        "v1.models",
        &[],
        None,
        &base,
        &mut Hooks::default(),
    )
    .expect_err("an error");
    assert_eq!(error.kind, ErrorKind::Api);
    assert_eq!(error.status, Some(429));
    assert_eq!(error.name.as_deref(), Some("OpenAiError"));
    assert_eq!(error.message, "OpenAI API error 429: slow down");
}

/// Z.AI's package tells a failure by the words after the status when the body
/// does not say what went wrong.
#[test]
fn the_words_after_the_status_reach_the_error() {
    let (base, _) = serve(Canned::Whole {
        status: 502,
        content_type: "text/html",
        body: b"<html>".to_vec(),
    });
    let error = call(
        "zaicoding",
        "POST",
        "api.coding.paas.v4.chat.completions",
        &[],
        Some(json!({"model": "glm-5", "messages": [{"role": "user", "content": "hi"}]})),
        &base,
        &mut Hooks::default(),
    )
    .expect_err("an error");
    assert_eq!(error.message, "HTTP 502: X");
}

#[test]
fn bytes_come_back_with_their_media_type() {
    let (base, _) = serve(Canned::Whole {
        status: 200,
        content_type: "audio/mpeg",
        body: vec![0, 159, 146, 150, 255],
    });
    let output = call(
        "openai",
        "POST",
        "v1.audio.speech",
        &[],
        Some(json!({"model": "tts-1", "input": "hi", "voice": "alloy"})),
        &base,
        &mut Hooks::default(),
    )
    .expect("call");
    let Output::Bytes(payload) = output else {
        panic!("expected bytes, got {output:?}");
    };
    assert_eq!(payload.bytes, vec![0, 159, 146, 150, 255]);
    assert_eq!(payload.content_type.as_deref(), Some("audio/mpeg"));
}

#[test]
fn a_file_goes_out_as_multipart() {
    let (base, log) = serve(json_answer(200, json!({"id": "file-9"})));
    let body = json!({
        "purpose": "batch",
        "file": {"$blob": {"filename": "in.jsonl", "type": "application/jsonl", "base64": "eyJhIjoxfQo="}},
    });
    call(
        "openai",
        "POST",
        "v1.files",
        &[],
        Some(body),
        &base,
        &mut Hooks::default(),
    )
    .expect("call");
    let seen = log.lock().expect("log")[0].clone();
    let kind = seen
        .header("content-type")
        .expect("content type")
        .to_string();
    let boundary = kind
        .strip_prefix("multipart/form-data; boundary=")
        .expect("a multipart content type");
    let text = String::from_utf8(seen.body).expect("text body");
    let parts: Vec<&str> = text.split(&format!("--{boundary}")).collect();
    assert_eq!(parts.len(), 4, "{text}");
    assert_eq!(
        parts[1],
        "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"in.jsonl\"\r\nContent-Type: application/jsonl\r\n\r\n{\"a\":1}\n\r\n"
    );
    assert_eq!(
        parts[2],
        "\r\nContent-Disposition: form-data; name=\"purpose\"\r\n\r\nbatch\r\n"
    );
    assert_eq!(parts[3], "--\r\n");
}

#[test]
fn a_stream_hands_over_each_item_as_it_arrives() {
    let pause = Duration::from_millis(150);
    let (base, _) = serve(Canned::Chunks {
        content_type: "text/event-stream",
        chunks: vec![
            "data: {\"n\":1}\n\n",
            "data: {\"n\"",
            ":2}\n\ndata: [DONE]\n\n",
        ],
        pause,
    });
    let started = Instant::now();
    let mut arrivals: Vec<(Value, Duration)> = Vec::new();
    let mut on_item = |item: &Value| {
        arrivals.push((item.clone(), started.elapsed()));
        ControlFlow::Continue(())
    };
    let mut hooks = Hooks {
        on_item: Some(&mut on_item),
        ..Hooks::default()
    };
    let output = call(
        "flow2api",
        "POST",
        "v1.chat.completions",
        &[],
        Some(json!({"model": "m", "messages": [], "stream": true})),
        &base,
        &mut hooks,
    )
    .expect("call");
    assert_eq!(output, Output::Events(Vec::new()));
    let items: Vec<Value> = arrivals.iter().map(|(item, _)| item.clone()).collect();
    assert_eq!(items, vec![json!({"n": 1}), json!({"n": 2})]);
    let gap = arrivals[1].1 - arrivals[0].1;
    assert!(
        gap >= pause,
        "the first item waited for the second: {gap:?}"
    );
}

#[test]
fn a_stream_nobody_watches_is_returned_whole() {
    let (base, _) = serve(Canned::Chunks {
        content_type: "text/event-stream",
        chunks: vec!["data: {\"n\":1}\n\ndata: {\"n\":2}\n\n", "data: [DONE]\n\n"],
        pause: Duration::from_millis(1),
    });
    let mut exchanges = 0;
    let mut on_exchange = |exchange: &apicity_transport::Exchange| {
        exchanges += 1;
        let answer = exchange.answer.as_ref().expect("an answer");
        assert!(answer.body.starts_with(b"data: {\"n\":1}"));
    };
    let mut hooks = Hooks {
        on_exchange: Some(&mut on_exchange),
        ..Hooks::default()
    };
    let output = call(
        "flow2api",
        "POST",
        "v1.chat.completions",
        &[],
        Some(json!({"model": "m", "messages": [], "stream": true})),
        &base,
        &mut hooks,
    )
    .expect("call");
    assert_eq!(
        output,
        Output::Events(vec![json!({"n": 1}), json!({"n": 2})])
    );
    assert_eq!(exchanges, 1);
}

/// Some servers answer 411 to a `POST` that does not say it is empty.
#[test]
fn a_post_without_a_body_says_so() {
    let (base, log) = serve(json_answer(200, json!({"id": "batch-1"})));
    let id = [("id", "batch-1")];
    call(
        "openai",
        "POST",
        "v1.batches.cancel",
        &id,
        None,
        &base,
        &mut Hooks::default(),
    )
    .expect("call");
    assert_eq!(
        log.lock().expect("log")[0].header("content-length"),
        Some("0")
    );
}

fn with_key(key: &str, base: &str) -> apicity_core::Result<Output> {
    let (spec, endpoint) = apicity_spec::endpoint("openai", "GET", "v1.models").expect("endpoint");
    let input = Input::from_cli(endpoint, IndexMap::new(), None);
    let context = Context {
        base_url: Some(base.to_string()),
        ..Context::with_credential(key)
    };
    Transport::new().run(spec, endpoint, input, context)
}

#[test]
fn white_space_around_a_key_is_not_sent() {
    let (base, log) = serve(json_answer(200, json!({"data": []})));
    with_key("test-key\n", &base).expect("call");
    assert_eq!(
        log.lock().expect("log")[0].header("authorization"),
        Some("Bearer test-key")
    );
}

/// The error is the one the package raises, or Node words. It names no key.
#[test]
fn a_key_no_header_can_carry_is_not_sent() {
    let (base, log) = serve(json_answer(200, json!({"data": []})));
    for (key, reason) in [
        (
            "test\nkey",
            "The Authorization header was not sent: its value has a line break or NUL character \
             inside, which HTTP does not allow",
        ),
        (
            "test\u{65e5}key",
            "Cannot convert argument to a ByteString because the character at index 11 has a \
             value of 26085 which is greater than 255.",
        ),
        (
            "test\u{e9}key",
            "the header authorization has letters outside ASCII, which this client cannot send",
        ),
    ] {
        let error = with_key(key, &base).expect_err("an error");
        assert_eq!(error.kind, ErrorKind::Network);
        assert_eq!(
            error.message,
            format!("OpenAI request failed: TypeError: {reason}")
        );
    }
    assert!(log.lock().expect("log").is_empty());
}

#[test]
fn an_address_with_a_password_is_refused() {
    let (base, log) = serve(json_answer(200, json!({"data": []})));
    let base = base.replace("http://", "http://user:secret@");
    let error = with_key("test-key", &base).expect_err("an error");
    assert!(
        error
            .message
            .contains("cannot be constructed from a URL that includes credentials"),
        "{}",
        error.message
    );
    assert!(log.lock().expect("log").is_empty());
}

/// The headers of an answer, as a recorder sees them.
fn headers_of_answer(lines: &[u8]) -> Vec<(String, String)> {
    let (base, _) = serve(Canned::Headed(lines.to_vec()));
    let mut seen = Vec::new();
    let mut on_exchange = |exchange: &apicity_transport::Exchange| {
        seen = exchange.answer.as_ref().expect("an answer").headers.clone();
    };
    let mut hooks = Hooks {
        on_exchange: Some(&mut on_exchange),
        ..Hooks::default()
    };
    call("openai", "GET", "v1.models", &[], None, &base, &mut hooks).expect("call");
    let is_own = |(name, _): &(String, String)| name == "content-length" || name == "connection";
    seen.retain(|header| !is_own(header));
    seen
}

#[test]
fn the_headers_of_an_answer_are_listed_the_way_fetch_lists_them() {
    let lines = b"X-Id: one\r\nset-cookie: a=1\r\nx-id:  two \r\nSet-Cookie: b=2\r\nx-empty:\r\n";
    let listed = headers_of_answer(lines);
    let listed: Vec<(&str, &str)> = listed
        .iter()
        .map(|(name, value)| (&**name, &**value))
        .collect();
    assert_eq!(
        listed,
        [
            ("x-id", "one, two"),
            ("set-cookie", "a=1"),
            ("set-cookie", "b=2"),
            ("x-empty", "")
        ]
    );
}

/// `ureq` does not hand such a value over. An empty one would be a lie.
#[test]
fn an_answer_header_nobody_can_read_is_left_out() {
    let listed = headers_of_answer("etag: \"\u{e9}\"\r\nx-id: one\r\n".as_bytes());
    assert_eq!(listed, [("x-id".to_string(), "one".to_string())]);
}

#[test]
fn nobody_listening_is_a_network_error() {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
    let base = format!("http://{}", listener.local_addr().expect("address"));
    drop(listener);
    let error = call(
        "openai",
        "GET",
        "v1.models",
        &[],
        None,
        &base,
        &mut Hooks::default(),
    )
    .expect_err("an error");
    assert_eq!(error.kind, ErrorKind::Network);
    assert_eq!(
        error.message,
        "OpenAI request failed: TypeError: fetch failed"
    );
}
