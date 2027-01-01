//! Redirects, followed by the rules of `fetch`, against a real server on
//! localhost.
//!
//! What is expected here is what Node does: the CLI's own test
//! `a_redirect_is_followed_the_same` runs the same cases through the
//! TypeScript CLI and compares the requests of both.

mod common;

use std::time::{Duration, Instant};

use apicity_core::{ErrorKind, Output, Result};
use apicity_transport::Hooks;
use common::{call, call_in, hurried, json_answer, serve_with, Canned, Seen};
use serde_json::{json, Value};

/// A server that sends every request on to `place`, and answers the ones
/// that arrive there. In `place`, `{here}` is this server and `{elsewhere}`
/// the same one under another name, so another origin.
fn sending_on(status: u16, place: Option<&str>) -> (String, Requests) {
    let place = place.map(str::to_string);
    let (base, log) = serve_with(move |seen: &Seen| {
        if seen.target.contains("sent-on") {
            return json_answer(200, json!({"id": "arrived"}));
        }
        let port = seen
            .header("host")
            .and_then(|host| host.rsplit(':').next())
            .unwrap_or("");
        let location = place.as_ref().map(|place| {
            place
                .replace("{here}", &format!("http://127.0.0.1:{port}"))
                .replace("{elsewhere}", &format!("http://localhost:{port}"))
        });
        Canned::Moved {
            status,
            location,
            pause: Duration::ZERO,
        }
    });
    (base, Requests(log))
}

struct Requests(std::sync::Arc<std::sync::Mutex<Vec<Seen>>>);

impl Requests {
    /// The requests that came after the first, each as its method, its
    /// target and what it still carries.
    fn after_the_first(&self) -> Vec<String> {
        let seen = self.0.lock().expect("log");
        seen.iter().skip(1).map(described).collect()
    }
}

fn described(seen: &Seen) -> String {
    let carries = |name: &str, word: &str| match seen.header(name) {
        Some(_) => format!(" {word}"),
        None => String::new(),
    };
    let body = if seen.body.is_empty() { "" } else { " body" };
    format!(
        "{} {}{}{}{}{body}",
        seen.method,
        seen.target,
        carries("authorization", "bearer"),
        carries("xi-api-key", "key"),
        carries("content-type", "typed"),
    )
}

fn get(base: &str) -> Result<Output> {
    call(
        "openai",
        "GET",
        "v1.models",
        &[],
        None,
        base,
        &mut Hooks::default(),
    )
}

/// The four calls of the table below.
fn calls(base: &str) -> [Result<Output>; 4] {
    let run = |provider: &str, method: &str, dot_path: &str, id: &str, body: Option<Value>| {
        let ids = [("id", id)];
        let ids = if id.is_empty() { &ids[..0] } else { &ids[..] };
        call(
            provider,
            method,
            dot_path,
            ids,
            body,
            base,
            &mut Hooks::default(),
        )
    };
    let embedding = json!({"model": "m", "input": "x"});
    let rename = json!({"name": "n"});
    let dictionary = "v1.pronunciationDictionaries.update";
    [
        get(base),
        run("openai", "POST", "v1.embeddings", "", Some(embedding)),
        run("openai", "DELETE", "v1.files", "f1", None),
        run("elevenlabs", "PATCH", dictionary, "d1", Some(rename)),
    ]
}

/// For each status, what follows a `GET`, a `POST`, a `DELETE` and a `PATCH`
/// within one origin: the method and what the request still carries. Empty
/// where the redirect is the answer.
const WITHIN: [(u16, [&str; 4]); 7] = [
    (300, ["", "", "", ""]),
    (
        301,
        [
            "GET bearer",
            "GET bearer",
            "DELETE bearer",
            "PATCH key typed body",
        ],
    ),
    (
        302,
        [
            "GET bearer",
            "GET bearer",
            "DELETE bearer",
            "PATCH key typed body",
        ],
    ),
    (303, ["GET bearer", "GET bearer", "GET bearer", "GET key"]),
    (304, ["", "", "", ""]),
    (
        307,
        [
            "GET bearer",
            "POST bearer typed body",
            "DELETE bearer",
            "PATCH key typed body",
        ],
    ),
    (
        308,
        [
            "GET bearer",
            "POST bearer typed body",
            "DELETE bearer",
            "PATCH key typed body",
        ],
    ),
];

/// The requests that arrive when all four calls are sent on to `place`.
fn arrivals(status: u16, place: &str) -> Vec<String> {
    let (base, requests) = sending_on(status, Some(place));
    let answered = calls(&base)
        .iter()
        .filter(|outcome| outcome.is_ok())
        .count();
    let seen = requests.0.lock().expect("log");
    let arrived = seen.iter().filter(|seen| seen.target.contains("sent-on"));
    let arrived: Vec<String> = arrived.map(described).collect();
    assert_eq!(
        answered,
        arrived.len(),
        "{status}: a call that arrives is answered"
    );
    arrived
}

/// The row of the table for requests that go to `target`.
fn expected(row: [&str; 4], target: &str) -> Vec<String> {
    let requests = row.iter().filter_map(|request| request.split_once(' '));
    requests
        .map(|(method, carried)| format!("{method} {target} {carried}"))
        .collect()
}

#[test]
fn a_redirect_is_followed_as_fetch_follows_it() {
    for (status, row) in WITHIN {
        assert_eq!(
            arrivals(status, "/sent-on"),
            expected(row, "/sent-on"),
            "{status}"
        );
    }
}

/// The bearer token stays with the origin it was meant for. A header `fetch`
/// does not know to be a credential is sent on.
#[test]
fn another_origin_gets_no_bearer_token() {
    for (status, row) in WITHIN {
        let without_token = |request: String| request.replace(" bearer", "");
        let row = expected(row, "/sent-on?q=1").into_iter().map(without_token);
        let arrived = arrivals(status, "{elsewhere}/sent-on?q=1#part");
        assert_eq!(arrived, row.collect::<Vec<String>>(), "{status}");
    }
}

/// What a `Location` leads to: the target of the last request, or how many
/// more were sent before `fetch` gave up.
#[test]
fn a_location_is_read_as_a_reference_to_the_page_before() {
    let places: [(&str, std::result::Result<&str, usize>); 11] = [
        ("sent-on", Ok("/sent-on")),
        ("?sent-on", Ok("/models?sent-on")),
        ("{here}/x/../sent-on", Ok("/sent-on")),
        ("", Err(20)),
        ("{here}/loop", Err(20)),
        ("/sent on", Err(20)),
        ("//", Err(0)),
        ("https://", Err(0)),
        ("ftp://x/sent-on", Err(0)),
        ("http://user:pass@127.0.0.1:9/sent-on", Err(0)),
        ("http://127.0.0.1:9/closed", Err(0)),
    ];
    for (place, expected) in places {
        let (base, requests) = sending_on(302, Some(place));
        let outcome = get(&base);
        match expected {
            Ok(target) => {
                let answer = outcome.expect(place);
                assert_eq!(answer, Output::Json(json!({"id": "arrived"})), "{place}");
                let last = requests
                    .0
                    .lock()
                    .expect("log")
                    .iter()
                    .map(|seen| seen.target.clone())
                    .nth(1);
                assert_eq!(last.as_deref(), Some(target), "{place}");
            }
            Err(more) => {
                let error = outcome.expect_err(place);
                assert_eq!(error.kind, ErrorKind::Network, "{place}: {error:?}");
                assert!(error.message.ends_with("fetch failed"), "{place}");
                assert_eq!(requests.after_the_first().len(), more, "{place}");
            }
        }
    }
}

#[test]
fn twenty_redirects_are_followed_and_no_more() {
    let (base, requests) = sending_on(302, Some("/loop"));
    assert!(get(&base).is_err());
    assert_eq!(requests.after_the_first().len(), 20);
}

#[test]
fn a_redirect_without_a_location_is_the_answer() {
    let (base, requests) = sending_on(302, None);
    assert_eq!(get(&base).expect_err("an error").status, Some(302));
    assert_eq!(requests.after_the_first(), Vec::<String>::new());
}

#[test]
fn a_redirect_that_is_the_answer_is_not_followed() {
    let (base, requests) = sending_on(307, Some("/sent-on"));
    let docs = call(
        "elevenlabs",
        "GET",
        "docs",
        &[],
        None,
        &base,
        &mut Hooks::default(),
    );
    assert!(docs.is_ok(), "{docs:?}");
    assert_eq!(requests.after_the_first(), Vec::<String>::new());
}

/// The timer of a `fetch` runs on while redirects are followed.
#[test]
fn the_timeout_covers_every_redirect_together() {
    let pause = Duration::from_millis(100);
    let (base, _) = serve_with(move |_: &Seen| Canned::Moved {
        status: 302,
        location: Some("/again".to_string()),
        pause,
    });
    let started = Instant::now();
    let models = ("openai", "GET", "v1.models");
    let error = call_in(
        hurried(&base, 350),
        models,
        &[],
        None,
        &mut Hooks::default(),
    )
    .expect_err("an error");
    assert_eq!(error.kind, ErrorKind::Timeout, "{error:?}");
    // Twenty redirects would take two seconds.
    assert!(
        started.elapsed() < Duration::from_millis(1500),
        "{:?}",
        started.elapsed()
    );
}
