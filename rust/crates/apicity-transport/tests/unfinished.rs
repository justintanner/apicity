//! Answers that never come, or never come whole, from a real server on
//! localhost.
//!
//! What a package says about each is checked in `apicity-core` against the
//! packages themselves, and by the CLI's tests against the TypeScript CLI.
//! Here it is when a call stops waiting, and what its caller has by then.

mod common;

use std::net::SocketAddr;
use std::ops::ControlFlow;
use std::sync::mpsc::channel;
use std::sync::Arc;
use std::time::{Duration, Instant};

use apicity_core::{Context, Error, ErrorKind, Input, Output, PreparedRequest, Result};
use apicity_transport::{agent_builder, Exchange, Hooks, SendFailure, Transport};
use common::{call_in, context, hurried, json_answer, serve, serve_with, Canned, Seen, Then};
use indexmap::IndexMap;
use serde_json::{json, Value};
use ureq::{ReadWrite, TlsConnector};

/// How long a call here may take, on a busy machine too, and how much longer
/// the servers stay silent.
const PROMPT: Duration = Duration::from_secs(4);
const SILENCE: Duration = Duration::from_secs(10);

const MODELS: (&str, &str, &str) = ("openai", "GET", "v1.models");
/// Its package times the body too.
const PREDICTION: (&str, &str, &str) = ("wavespeed", "GET", "api.v3.predictions.result");
/// Its package never reads the body of a good answer.
const HANG_UP: (&str, &str, &str) = ("openai", "POST", "v1.realtime.calls.hangup");
/// A stream that is over at its end marker.
const CHAT: (&str, &str, &str) = ("kie", "POST", "gemini3Pro.v1.chat.completions");
/// A stream whose package times all of it.
const WATCHED_CHAT: (&str, &str, &str) = ("flow2api", "POST", "v1.chat.completions");

/// What `work` answers, provided it does so while the server is silent.
fn promptly<T>(work: impl FnOnce() -> T) -> T {
    let started = Instant::now();
    let result = work();
    let taken = started.elapsed();
    assert!(taken < PROMPT, "took {taken:?}");
    result
}

fn answer(context: Context, key: (&str, &str, &str), hooks: &mut Hooks) -> Result<Output> {
    let id = [("id", "x"), ("call_id", "x")];
    let positional = match key {
        PREDICTION => &id[..1],
        HANG_UP => &id[1..],
        _ => &[],
    };
    let is_chat = key == CHAT || key == WATCHED_CHAT;
    let body = is_chat.then(|| json!({"model": "m", "messages": [], "stream": true}));
    call_in(context, key, positional, body, hooks)
}

fn error_of(context: Context, key: (&str, &str, &str)) -> Error {
    promptly(|| answer(context, key, &mut Hooks::default())).expect_err("an error")
}

fn unfinished(content_type: &'static str, start: &'static str, then: Then) -> Canned {
    Canned::Unfinished {
        status: 200,
        content_type,
        start,
        then,
    }
}

fn unfinished_json(then: Then) -> Canned {
    unfinished("application/json", "{\"id\":", then)
}

fn unfinished_stream(start: &'static str, then: Then) -> Canned {
    unfinished("text/event-stream", start, then)
}

#[test]
fn a_timer_runs_out_before_the_head() {
    let (base, _) = serve(Canned::Stall(SILENCE));
    let error = error_of(hurried(&base, 300), MODELS);
    assert_eq!(error.kind, ErrorKind::Timeout, "{error:?}");
    assert_eq!(
        error.message,
        "OpenAI request failed: AbortError: This operation was aborted"
    );
}

#[test]
fn a_timer_for_the_body_runs_out_in_it() {
    let (base, _) = serve(unfinished_json(Then::Silence(SILENCE)));
    let error = error_of(hurried(&base, 300), PREDICTION);
    assert_eq!(error.kind, ErrorKind::Timeout, "{error:?}");
    assert_eq!(
        (error.message.as_str(), error.status),
        ("WaveSpeed request timed out", Some(408))
    );
}

/// Most packages stop their timer when the status and headers are in.
#[test]
fn a_timer_for_the_head_does_not_cut_a_long_body() {
    let (base, _) = serve(Canned::Chunks {
        content_type: "application/json",
        chunks: vec!["{\"data\"", ":[", "1]", "}"],
        pause: Duration::from_millis(400),
    });
    let started = Instant::now();
    let output = answer(hurried(&base, 1000), MODELS, &mut Hooks::default()).expect("call");
    assert_eq!(output, Output::Json(json!({"data": [1]})));
    assert!(started.elapsed() > Duration::from_millis(1500));
}

/// The server speaks no TLS, so the connection is handed on as it is.
struct NoTls;

impl TlsConnector for NoTls {
    fn connect(
        &self,
        _: &str,
        io: Box<dyn ReadWrite>,
    ) -> std::result::Result<Box<dyn ReadWrite>, ureq::Error> {
        Ok(io)
    }
}

/// A transport that reaches the server at `base` whatever host is asked for.
fn rerouted(base: &str) -> Transport {
    let address: SocketAddr = base
        .trim_start_matches("http://")
        .parse()
        .expect("an address");
    let agent = agent_builder()
        .resolver(move |_: &str| Ok(vec![address]))
        .tls_connector(Arc::new(NoTls))
        .build();
    Transport::with_agent(agent)
}

/// A video page, then its captions. Each takes 700 ms.
fn video_page(seen: &Seen) -> Canned {
    let is_page = seen.target.starts_with("/watch");
    let text = if is_page {
        "<script>var ytInitialPlayerResponse = {\"captions\":{\"playerCaptionsTracklistRenderer\":\
         {\"captionTracks\":[{\"baseUrl\":\"https://www.youtube.com/api/timedtext?v=x\",\
         \"languageCode\":\"en\"}]}}};</script>"
    } else {
        "<transcript><text start=\"0\" dur=\"1\">hello</text></transcript>"
    };
    Canned::Chunks {
        content_type: "text/html",
        chunks: vec![text],
        pause: Duration::from_millis(700),
    }
}

#[test]
fn a_shared_timer_runs_on_through_the_next_request() {
    let (base, log) = serve_with(video_page);
    let (spec, endpoint) =
        apicity_spec::endpoint("youtube", "GET", "transcripts").expect("endpoint");
    let captions = |timeout_ms: u64| {
        let video = json!({"videoId": "dQw4w9WgXcQ"});
        let input = Input::from_cli(endpoint, IndexMap::new(), Some(video));
        // The hosts are YouTube's own: no base URL reaches them.
        let context = Context {
            base_url: None,
            ..hurried(&base, timeout_ms)
        };
        rerouted(&base).run(spec, endpoint, input, context)
    };
    let error = captions(1100).expect_err("an error");
    assert_eq!(
        error.message,
        "YouTube caption request failed: AbortError: This operation was aborted"
    );
    let Output::Json(transcript) = captions(20_000).expect("call") else {
        panic!("not JSON");
    };
    assert_eq!(transcript["plainText"], json!("hello"));
    let targets = |log: &[Seen]| log.iter().map(|seen| seen.target.clone()).collect();
    let targets: Vec<String> = targets(&log.lock().expect("log"));
    assert!(targets.iter().any(|target| target.contains("timedtext")));
}

#[test]
fn a_body_that_breaks_off_is_an_error() {
    let (base, _) = serve(unfinished_json(Then::HangUp));
    let error = error_of(context(&base), MODELS);
    assert_eq!(error.kind, ErrorKind::Network, "{error:?}");
    assert_eq!(
        error.message,
        "OpenAI request failed: TypeError: terminated"
    );
}

#[test]
fn a_body_the_package_never_reads_is_not_waited_for() {
    for then in [Then::Silence(SILENCE), Then::HangUp] {
        let (base, _) = serve(unfinished_json(then));
        let output = promptly(|| answer(context(&base), HANG_UP, &mut Hooks::default()));
        assert!(output.is_ok(), "{then:?}: {output:?}");
    }
}

#[test]
fn a_stream_is_over_at_its_end_marker() {
    let whole = "data: {\"n\":1}\n\ndata: [DONE]\n\n";
    for then in [Then::Silence(SILENCE), Then::HangUp] {
        let (base, _) = serve(unfinished_stream(whole, then));
        let output = promptly(|| answer(context(&base), CHAT, &mut Hooks::default()));
        let events = Output::Events(vec![json!({"n": 1})]);
        assert_eq!(output.expect("call"), events, "{then:?}");
    }
}

#[test]
fn a_caller_can_leave_a_stream() {
    let (left, chunks) = channel();
    let (base, _) = serve(Canned::Endless {
        content_type: "text/event-stream",
        chunk: "data: {\"n\":1}\n\ndata: {\"n\":2}\n\n",
        pause: Duration::from_millis(5),
        left,
    });
    let mut items = Vec::new();
    let mut on_item = |item: &Value| {
        items.push(item["n"].clone());
        match items.len() {
            3 => ControlFlow::Break(()),
            _ => ControlFlow::Continue(()),
        }
    };
    let mut hooks = Hooks {
        on_item: Some(&mut on_item),
        ..Hooks::default()
    };
    let output = promptly(|| answer(context(&base), CHAT, &mut hooks));
    assert_eq!(output.expect("no error"), Output::Events(Vec::new()));
    assert_eq!(items, [1, 2, 1]);
    let sent = chunks.recv_timeout(PROMPT);
    assert!(sent.is_ok(), "the connection is still open");
}

/// The items a hook was given and the error the call ended with.
fn items_and_error(context: Context, key: (&str, &str, &str)) -> (Vec<Value>, Error) {
    let mut items = Vec::new();
    let mut on_item = |item: &Value| {
        items.push(item.clone());
        ControlFlow::Continue(())
    };
    let mut hooks = Hooks {
        on_item: Some(&mut on_item),
        ..Hooks::default()
    };
    let error = promptly(|| answer(context, key, &mut hooks)).expect_err("an error");
    (items, error)
}

#[test]
fn what_came_before_a_break_counts() {
    let (base, _) = serve(unfinished_stream(
        "data: {\"n\":1}\n\ndata: {\"n\":",
        Then::HangUp,
    ));
    let (items, error) = items_and_error(context(&base), CHAT);
    assert_eq!(items, [json!({"n": 1})]);
    assert_eq!(
        (error.name.as_deref(), error.message.as_str()),
        (Some("TypeError"), "terminated")
    );
}

#[test]
fn what_came_before_an_event_that_reports_an_error_counts() {
    let failing = "data: {\"n\":1}\n\ndata: {\"error\":{\"message\":\"no\",\"code\":429}}\n\n";
    let (base, _) = serve(unfinished_stream(failing, Then::Silence(SILENCE)));
    let (items, error) = items_and_error(context(&base), WATCHED_CHAT);
    assert_eq!(items, [json!({"n": 1})]);
    assert_eq!(error.message, "Flow2API error 429: no");
}

#[test]
fn a_timer_for_all_of_a_stream_runs_out_in_it() {
    let (base, _) = serve(unfinished_stream(
        "data: {\"n\":1}\n\n",
        Then::Silence(SILENCE),
    ));
    let (items, error) = items_and_error(hurried(&base, 1000), WATCHED_CHAT);
    assert_eq!(items, [json!({"n": 1})]);
    assert_eq!(error.message, "Flow2API request timed out");
}

/// What a hook sees of an exchange: the status or the failure, the body, and
/// why it ends early.
type Glimpse = (
    std::result::Result<u16, SendFailure>,
    String,
    Option<SendFailure>,
);

fn glimpse(exchange: &Exchange) -> Glimpse {
    let status = exchange.answer.as_ref().map(|answer| answer.status);
    let body = exchange.answer.as_ref().map(|answer| answer.text());
    let body = body.unwrap_or_default();
    (
        status.map_err(SendFailure::clone),
        body,
        exchange.cut.clone(),
    )
}

/// A call watched at its head and at its end, by a recorder or not.
fn watched(base: &str, key: (&str, &str, &str), is_recorder: bool) -> [Glimpse; 2] {
    let (mut head, mut end) = (None, None);
    let mut on_head = |exchange: &Exchange| head = Some(glimpse(exchange));
    let mut on_exchange = |exchange: &Exchange| end = Some(glimpse(exchange));
    let mut hooks = Hooks {
        on_head: Some(&mut on_head),
        on_exchange: Some(&mut on_exchange),
        whole_bodies: is_recorder,
        ..Hooks::default()
    };
    let _ = answer(context(base), key, &mut hooks);
    [head.expect("a head"), end.expect("an end")]
}

#[test]
fn a_recorder_gets_the_body_the_package_leaves() {
    let text = "{\"ok\":true}";
    let (base, _) = serve(Canned::Chunks {
        content_type: "application/json",
        chunks: vec![text],
        pause: Duration::from_millis(100),
    });
    let nothing = (Ok(200), String::new(), None);
    let all = (Ok(200), text.to_string(), None);
    assert_eq!(
        watched(&base, HANG_UP, false),
        [nothing.clone(), nothing.clone()]
    );
    assert_eq!(watched(&base, HANG_UP, true), [nothing, all]);
}

#[test]
fn a_recorder_gets_what_follows_the_end_marker() {
    let marked = "data: {\"n\":1}\n\ndata: [DONE]\n\n";
    let (base, _) = serve(Canned::Chunks {
        content_type: "text/event-stream",
        chunks: vec![marked, ": bye\n\n"],
        pause: Duration::from_millis(100),
    });
    let [_, end] = watched(&base, CHAT, false);
    assert_eq!(end.1, marked);
    let [_, end] = watched(&base, CHAT, true);
    assert_eq!(end.1, format!("{marked}: bye\n\n"));
}

/// The call is done, and what breaks off after that is the recorder's.
#[test]
fn a_break_after_the_end_does_not_undo_a_call() {
    let marked = "data: {\"n\":1}\n\ndata: [DONE]\n\n";
    let (base, _) = serve(unfinished_stream(marked, Then::HangUp));
    let mut cut = None;
    let mut on_exchange = |exchange: &Exchange| cut = exchange.cut.clone();
    let mut hooks = Hooks {
        on_exchange: Some(&mut on_exchange),
        whole_bodies: true,
        ..Hooks::default()
    };
    let output = answer(context(&base), CHAT, &mut hooks).expect("call");
    assert_eq!(output, Output::Events(vec![json!({"n": 1})]));
    assert_eq!(cut, Some(SendFailure::Terminated));
}

#[test]
fn a_request_nobody_answers_is_reported_twice_too() {
    let (base, _) = serve(Canned::Stall(Duration::ZERO));
    let failed = (Err(SendFailure::NoAnswer), String::new(), None);
    assert_eq!(watched(&base, MODELS, true), [failed.clone(), failed]);
}

fn storage(base: &str) -> Context {
    let options = json!({
        "accessKeyId": "AKIAFAKE", "secretAccessKey": "fake", "region": "us-east-1",
        "endpoint": base,
    });
    let mut context = context(base);
    context.options = options.as_object().cloned().unwrap_or_default();
    context
}

/// Reads an object as a stream: `objects.getStream` hands its body on.
fn object(base: &str, hooks: &mut Hooks) -> Result<Output> {
    let key = ("s3", "GET", "objects.getStream");
    let request = json!({"bucket": "b", "key": "k"});
    call_in(storage(base), key, &[], Some(request), hooks)
}

/// The bytes of an object are in the result, unless the caller has no use
/// for them.
#[test]
fn a_caller_can_do_without_a_body_that_is_handed_on() {
    let (base, _) = serve(json_answer(200, json!({"a": 1})));
    let Output::Json(whole) = object(&base, &mut Hooks::default()).expect("call") else {
        panic!("not JSON");
    };
    assert_eq!(whole["body"]["$stream"]["size"], json!(7), "{whole}");
    let (base, _) = serve(unfinished_json(Then::Silence(SILENCE)));
    let mut hooks = Hooks {
        head_is_enough: true,
        ..Hooks::default()
    };
    let output = promptly(|| object(&base, &mut hooks)).expect("call");
    let Output::Json(bare) = output else {
        panic!("not JSON");
    };
    assert_eq!(bare["contentType"], json!("application/json"));
}

/// An error keeps its body even so: that is where the reason is.
#[test]
fn an_error_answer_is_read_whatever_the_caller_can_do_without() {
    let (base, _) = serve(Canned::Whole {
        status: 404,
        content_type: "application/xml",
        body: b"<Error><Code>NoSuchKey</Code><Message>gone</Message></Error>".to_vec(),
    });
    let mut hooks = Hooks {
        head_is_enough: true,
        ..Hooks::default()
    };
    let error = object(&base, &mut hooks).expect_err("an error");
    assert!(error.message.contains("gone"), "{}", error.message);
}

fn request(url: String) -> PreparedRequest {
    PreparedRequest {
        method: "GET".to_string(),
        url,
        ..PreparedRequest::default()
    }
}

#[test]
fn a_single_request_is_sent_without_a_call() {
    let (base, _) = serve(json_answer(503, json!({"a": 1})));
    let wanted = request(format!("{base}/x"));
    let exchange = Transport::new().send(&wanted).expect("an exchange");
    assert_eq!(glimpse(&exchange), (Ok(503), "{\"a\":1}".to_string(), None));
}

/// Nobody has words of their own for it, and a refusal is not quoted.
#[test]
fn a_single_request_fails_in_the_words_of_fetch() {
    let failure = |url: String| {
        let error = Transport::new().send(&request(url)).expect_err("an error");
        (error.kind, error.name.unwrap_or_default(), error.message)
    };
    let raised = |message: &str| (ErrorKind::Network, "TypeError".into(), message.to_string());
    let (base, _) = serve(Canned::Stall(Duration::ZERO));
    assert_eq!(failure(base), raised("fetch failed"));
    let (base, _) = serve(unfinished_json(Then::HangUp));
    assert_eq!(failure(base), raised("terminated"));
    assert_eq!(
        failure("http://user:secret@127.0.0.1/".to_string()),
        raised("the address names a user or a password")
    );
}
