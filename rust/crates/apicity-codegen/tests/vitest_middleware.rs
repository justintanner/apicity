//! What the middleware tests of the TypeScript packages check, asked of the
//! middleware in the Rust binding. The packages have one copy of it each;
//! here there is one for all of them, and this crate has its template.
//!
//! The TypeScript tests replace the clock. These wait, so a wait is held
//! against what it is at least, and against what the shortest of a few is.

// The binding's own test server, which this crate generates too.
#[path = "../../../bindings/rust/apicity/tests/server/mod.rs"]
mod server;

use std::cell::RefCell;
use std::sync::mpsc::{channel, Receiver};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use apicity::kimicoding::KimiCoding;
use apicity::middleware::{fallback, fallback_with, Limits, RateLimiter, Retry};
use apicity::{Error, ErrorKind, Result};
use serde_json::{json, Value};

use server::{json_answer, serve, serve_in_turn, Canned, Server};

const fn ms(count: u64) -> Duration {
    Duration::from_millis(count)
}

/// `retries` more tries after waits that start at `base` and double.
const fn steady(retries: u32, base: Duration) -> Retry {
    Retry {
        retries,
        base,
        factor: 2.0,
        jitter: false,
    }
}

/// A failure that says nothing but `message`.
fn plain(message: &str) -> Error {
    Error::new(ErrorKind::Network, message)
}

fn with_status(status: u16, message: &str) -> Error {
    plain(message).with_status(status)
}

/// A function that gives its answers in turn, the last one again and again.
/// It remembers what it was asked, and when.
struct Scripted {
    answers: Vec<Result<&'static str>>,
    calls: Mutex<Vec<(&'static str, Instant)>>,
}

impl Scripted {
    fn new(answers: Vec<Result<&'static str>>) -> Self {
        let calls = Mutex::default();
        Self { answers, calls }
    }

    /// Fails with each of `errors`, then gives `answer`.
    fn recovering(errors: Vec<Error>, answer: &'static str) -> Self {
        let failures = errors.into_iter().map(Err);
        Self::new(failures.chain([Ok(answer)]).collect())
    }

    fn call(&self, request: &'static str) -> Result<&'static str> {
        let mut calls = self.calls.lock().expect("calls");
        calls.push((request, Instant::now()));
        let place = (calls.len() - 1).min(self.answers.len() - 1);
        self.answers[place].clone()
    }

    fn asked(&self) -> Vec<&'static str> {
        let calls = self.calls.lock().expect("calls");
        calls.iter().map(|(request, _)| *request).collect()
    }

    fn count(&self) -> usize {
        self.asked().len()
    }

    /// The time from each call to the next.
    fn gaps(&self) -> Vec<Duration> {
        let calls = self.calls.lock().expect("calls");
        calls.windows(2).map(|two| two[1].1 - two[0].1).collect()
    }
}

/// What came of it, and after how many calls.
fn outcome(retry: Retry, answers: Vec<Result<&'static str>>) -> (Result<&'static str>, usize) {
    let scripted = Scripted::new(answers);
    let result = retry.run(|| scripted.call("request"));
    (result, scripted.count())
}

/// The same for an error that is raised once, before a good answer.
fn after_one(error: Error) -> (Option<&'static str>, usize) {
    let (result, count) = outcome(steady(2, ms(1)), vec![Err(error), Ok("success")]);
    (result.ok(), count)
}

#[test]
fn a_first_success_is_the_answer() {
    for retry in [steady(2, ms(1)), Retry::default()] {
        let scripted = Scripted::new(vec![Ok("success")]);
        let answer = retry.run(|| scripted.call("request")).expect("an answer");
        assert_eq!(answer, "success");
        assert_eq!(scripted.asked(), ["request"]);
        // A function of its argument.
        let doubled = |x: i64| retry.run(|| Ok(x * 2)).expect("an answer");
        assert_eq!(doubled(5), 10);
    }
}

#[test]
fn a_call_is_made_again_until_it_succeeds() {
    for (status, message) in [(500, "fail"), (429, "")] {
        let errors = vec![with_status(status, message); 2];
        let scripted = Scripted::recovering(errors, "ok");
        let retry = steady(3, ms(1));
        assert_eq!(retry.run(|| scripted.call("request")).expect("ok"), "ok");
        assert_eq!(scripted.asked(), ["request"; 3]);
    }
    // A status by either of two names, in one call.
    let errors = vec![
        with_status(429, ""),
        plain("").with_extra("statusCode", json!(500)),
    ];
    let scripted = Scripted::recovering(errors, "success");
    let answer = steady(3, ms(1)).run(|| scripted.call("req"));
    assert_eq!(answer.expect("success"), "success");
    assert_eq!(scripted.count(), 3);
}

#[test]
fn the_statuses_that_may_pass_are_tried_again() {
    for status in [408, 418, 429, 500, 503, 529] {
        let twice = (Some("success"), 2);
        assert_eq!(after_one(with_status(status, "rate")), twice, "{status}");
    }
    // The others are not, or the above would say nothing.
    for status in [400, 401, 404, 422] {
        let once = (None, 1);
        assert_eq!(after_one(with_status(status, "rate")), once, "{status}");
    }
}

#[test]
fn a_client_error_ends_it() {
    for (status, message) in [
        (400, "bad request"),
        (400, "Bad Request"),
        (401, "Unauthorized"),
        (404, "Not Found"),
    ] {
        let (result, count) = outcome(steady(3, ms(1)), vec![Err(with_status(status, message))]);
        let error = result.expect_err("an error");
        assert_eq!(
            (error.status, error.message.as_str()),
            (Some(status), message)
        );
        assert_eq!(count, 1);
    }
}

#[test]
fn status_code_and_code_count_as_the_status() {
    let named = |name: &str, status: u16| match name {
        "code" => plain("fail").with_code(json!(status)),
        name => plain("fail").with_extra(name, json!(status)),
    };
    for status in [429, 500, 503, 529] {
        for name in ["statusCode", "code"] {
            let twice = (Some("success"), 2);
            assert_eq!(after_one(named(name, status)), twice, "{name} {status}");
        }
    }
    // They are read, not ignored: without a status this would be tried again.
    for name in ["statusCode", "code"] {
        assert_eq!(after_one(named(name, 404)), (None, 1), "{name}");
    }
}

#[test]
fn an_error_without_a_status_may_pass() {
    let twice = (Some("success"), 2);
    assert_eq!(after_one(plain("network error")), twice);
    assert_eq!(after_one(plain("Network error")), twice);
    let null = plain("fail").with_extra("status", Value::Null);
    assert_eq!(after_one(null), twice);
    assert_eq!(
        after_one(plain("fail").with_extra("status", json!(400))),
        (None, 1)
    );
}

#[test]
fn the_last_error_comes_back_when_the_tries_run_out() {
    for error in [
        with_status(500, "always fail"),
        with_status(429, "Rate limited"),
        plain("Persistent failure"),
    ] {
        for retries in [0, 1, 2] {
            let (result, count) = outcome(steady(retries, ms(1)), vec![Err(error.clone())]);
            let raised = result.expect_err("an error");
            assert_eq!(
                (raised.status, &raised.message),
                (error.status, &error.message)
            );
            assert_eq!(count, retries as usize + 1);
        }
    }
    // The last one, not the first.
    let errors = vec![
        Err(with_status(500, "first")),
        Err(with_status(503, "second")),
    ];
    let raised = outcome(steady(1, ms(1)), errors).0.expect_err("an error");
    assert_eq!(
        (raised.status, raised.message.as_str()),
        (Some(503), "second")
    );
}

/// The gaps between the calls of `retry` on a function that fails `failures`
/// times: of each gap the shortest of eight, for a busy machine only ever
/// makes one longer.
fn shortest_gaps(retry: Retry, failures: usize) -> Vec<Duration> {
    let run = || {
        let errors = vec![with_status(429, "slow down"); failures];
        let scripted = Scripted::recovering(errors, "ok");
        let result = retry.run(|| scripted.call("request"));
        assert_eq!(result.is_ok(), retry.retries as usize >= failures);
        scripted.gaps()
    };
    let runs = thread::scope(|scope| {
        let threads: Vec<_> = (0..8).map(|_| scope.spawn(run)).collect();
        let gaps = threads.into_iter().map(|one| one.join().expect("gaps"));
        gaps.collect::<Vec<_>>()
    });
    let places = 0..runs[0].len();
    let shortest = |place: usize| runs.iter().map(|gaps| gaps[place]).min();
    places.filter_map(shortest).collect()
}

/// That the waits were these, in milliseconds: no shorter, and not twice as
/// long, which a busy machine does not make of the shortest of eight.
fn assert_waits(gaps: &[Duration], wanted: &[u64]) {
    assert_eq!(gaps.len(), wanted.len());
    for (gap, wanted) in gaps.iter().zip(wanted) {
        let range = ms(*wanted)..ms(*wanted * 2);
        assert!(range.contains(gap), "{gaps:?} for {wanted} ms");
    }
}

#[test]
fn the_waits_grow_by_the_factor_from_the_base() {
    thread::scope(|scope| {
        scope.spawn(|| {
            let waits = shortest_gaps(steady(4, ms(100)), 3);
            assert_waits(&waits, &[100, 200, 400]);
        });
        scope.spawn(|| {
            let waits = shortest_gaps(steady(1, ms(50)), 2);
            assert_waits(&waits, &[50]);
        });
        scope.spawn(|| {
            let thrice = Retry {
                factor: 3.0,
                ..steady(3, ms(50))
            };
            assert_waits(&shortest_gaps(thrice, 2), &[50, 150]);
        });
    });
}

/// The wait before the second try of `count` calls, shortest first.
fn first_waits(count: usize, retry: Retry) -> Vec<Duration> {
    let wait = || {
        let scripted = Scripted::recovering(vec![plain("Error")], "success");
        retry.run(|| scripted.call("request")).expect("an answer");
        assert_eq!(scripted.count(), 2);
        scripted.gaps()[0]
    };
    let mut waits = thread::scope(|scope| {
        let threads: Vec<_> = (0..count).map(|_| scope.spawn(wait)).collect();
        let waits = threads.into_iter().map(|one| one.join().expect("a wait"));
        waits.collect::<Vec<_>>()
    });
    waits.sort();
    waits
}

/// The TypeScript test has a base of 100 ms and a clock of its own. This one
/// goes by the real clock, so the fifth has to be longer than a machine
/// dawdles.
#[test]
fn a_wait_varies_by_a_fifth_when_it_may() {
    let base = ms(400);
    let varied = Retry {
        jitter: true,
        ..steady(2, base)
    };
    let (varied, constant) = thread::scope(|scope| {
        let varied = scope.spawn(|| first_waits(24, varied));
        let constant = scope.spawn(|| first_waits(24, steady(2, base)));
        (
            varied.join().expect("waits"),
            constant.join().expect("waits"),
        )
    });
    // From four fifths of the base to six: some are below it, and the middle
    // one is no longer than the longest may be.
    assert!(varied[0] >= ms(320), "{varied:?}");
    assert!(varied[0] < base, "{varied:?}");
    assert!(varied[12] <= ms(480), "{varied:?}");
    assert!(varied.iter().any(|wait| *wait != varied[0]), "{varied:?}");
    // Without it none is below.
    assert!(constant[0] >= base, "{constant:?}");
    assert!(constant[12] <= ms(480), "{constant:?}");
}

#[test]
fn two_more_tries_are_made_unless_told_otherwise() {
    let busy = || Err(with_status(429, "busy"));
    let counted = |retry: Retry, answers: Vec<Result<&'static str>>| {
        let scripted = Scripted::new(answers);
        let result = retry.run(|| scripted.call("request"));
        let result = result.map_err(|error| (error.status, error.message));
        (result, scripted.count(), scripted.gaps())
    };
    let last = || Err((Some(429), "busy".to_string()));
    let given = Retry::default();
    let once = Retry {
        retries: 1,
        ..Retry::default()
    };
    thread::scope(|scope| {
        let fail = with_status(500, "fail");
        let recovers = scope.spawn(move || counted(given, vec![Err(fail), Ok("ok")]));
        let recovers_late = scope.spawn(|| counted(given, vec![busy(), busy(), Ok("ok")]));
        let never = scope.spawn(|| counted(given, vec![busy()]));
        let fewer = scope.spawn(|| counted(once, vec![busy()]));
        let (answer, count, gaps) = recovers.join().expect("a result");
        assert_eq!((answer, count), (Ok("ok"), 2));
        // 300 ms, give or take a fifth.
        assert!(gaps[0] >= ms(240), "{gaps:?}");
        let (answer, count, gaps) = recovers_late.join().expect("a result");
        assert_eq!((answer, count), (Ok("ok"), 3));
        assert!(gaps[1] >= ms(480), "{gaps:?}");
        let (answer, count, _) = never.join().expect("a result");
        assert_eq!((answer, count), (last(), 3));
        let (answer, count, gaps) = fewer.join().expect("a result");
        assert_eq!((answer, count), (last(), 2));
        assert!(gaps[0] >= ms(240), "{gaps:?}");
    });
}

/// What the calls of `all` make together: the result, how often each was
/// made, and the failures the caller was told of.
type Fallen = (Result<&'static str>, Vec<usize>, Vec<(String, usize)>);

fn fall_back(all: Vec<Result<&'static str>>) -> Fallen {
    let scripted: Vec<Scripted> = all
        .into_iter()
        .map(|one| Scripted::new(vec![one]))
        .collect();
    let calls: Vec<_> = scripted.iter().map(|one| || one.call("request")).collect();
    let calls: Vec<&dyn Fn() -> Result<&'static str>> =
        calls.iter().map(|call| call as &dyn Fn() -> _).collect();
    let mut told = Vec::new();
    let result = fallback_with(&calls, |error, place| {
        told.push((error.message.clone(), place));
    });
    let counts = scripted.iter().map(Scripted::count).collect();
    // Nobody has to listen.
    let unheard = fallback(&calls);
    let words = |result: &Result<&'static str>| match result {
        Ok(answer) => (*answer).to_string(),
        Err(error) => error.message.clone(),
    };
    assert_eq!(words(&unheard), words(&result));
    assert_eq!(unheard.is_ok(), result.is_ok());
    (result, counts, told)
}

#[test]
fn the_first_success_ends_the_fallbacks() {
    let (result, counts, told) = fall_back(vec![Ok("first"), Ok("second")]);
    assert_eq!((result.expect("first"), counts), ("first", vec![1, 0]));
    assert!(told.is_empty());
    let (result, counts, _) = fall_back(vec![Ok("success")]);
    assert_eq!((result.expect("success"), counts), ("success", vec![1]));
}

#[test]
fn a_call_that_fails_gives_way_to_the_next() {
    let failed = |message: &str| Err(plain(message));
    let (result, counts, told) = fall_back(vec![failed("primary down"), Ok("secondary")]);
    assert_eq!((result.expect("second"), counts), ("secondary", vec![1, 1]));
    assert_eq!(told, [("primary down".to_string(), 0)]);

    let three = vec![failed("First failed"), failed("Second failed"), Ok("third")];
    let (result, counts, told) = fall_back(three);
    assert_eq!((result.expect("third"), counts), ("third", vec![1, 1, 1]));
    let both = [("First failed".into(), 0), ("Second failed".into(), 1)];
    assert_eq!(told, both);

    let mixed = vec![failed("Failed"), Ok("second"), Ok("third")];
    let (result, counts, told) = fall_back(mixed);
    assert_eq!((result.expect("second"), counts), ("second", vec![1, 1, 0]));
    assert_eq!(told, [("Failed".to_string(), 0)]);
}

#[test]
fn the_last_failure_is_the_error_of_the_fallbacks() {
    let (result, counts, told) = fall_back(vec![Err(plain("first")), Err(plain("second"))]);
    assert_eq!(result.expect_err("an error").message, "second");
    assert_eq!((counts, told.len()), (vec![1, 1], 2));
    let (result, counts, _) = fall_back(vec![Err(plain("Failed"))]);
    assert_eq!(
        (result.expect_err("an error").message, counts),
        ("Failed".into(), vec![1])
    );
}

#[test]
fn no_fallback_at_all_is_an_error() {
    let error = fallback::<()>(&[]).expect_err("an error");
    assert_eq!(error.message, "withFallback requires at least one function");
}

#[test]
fn a_call_is_retried_before_it_gives_way() {
    for (status, tries) in [(503, 2), (400, 1)] {
        let primary = Scripted::new(vec![Err(with_status(status, "primary unavailable"))]);
        let secondary = Scripted::new(vec![Ok("secondary-ok")]);
        let places = RefCell::new(Vec::new());
        let retried = || steady(1, ms(1)).run(|| primary.call("request"));
        let calls: [&dyn Fn() -> _; 2] = [&retried, &|| secondary.call("request")];
        let answer = fallback_with(&calls, |_, place| places.borrow_mut().push(place));
        assert_eq!(answer.expect("an answer"), "secondary-ok");
        assert_eq!((primary.count(), secondary.count()), (tries, 1));
        assert_eq!(*places.borrow(), [0]);
    }
}

fn events(items: &[&str]) -> Canned {
    let lines = items
        .iter()
        .map(|item| format!("data: {{\"text\":\"{item}\"}}\n\n"));
    Canned {
        status: 200,
        content_type: "text/event-stream",
        body: lines
            .chain(["data: [DONE]\n\n".to_string()])
            .collect::<String>()
            .into_bytes(),
    }
}

fn refusal(status: u16, message: &str) -> Canned {
    json_answer(status, json!({"error": {"message": message}}))
}

/// One stream from `server`, each of its items given to `chunks` as it comes.
fn stream(server: &Server, chunks: &RefCell<Vec<String>>) -> Result<()> {
    let mut kimi = KimiCoding::new("test-key");
    kimi.client().set_base_url(format!("{}/", server.base));
    let request = json!({"model": "m", "messages": [], "stream": true});
    let chat = kimi.post().stream().coding().v1().chat();
    chat.completions_streaming(request, |item| {
        let text = item["text"].as_str().unwrap_or_default();
        chunks.borrow_mut().push(text.to_string());
    })
    .map(drop)
}

#[test]
fn a_stream_is_opened_again_after_a_failure_that_may_pass() {
    let cases = [
        (vec![events(&["a", "b"])], 2, Ok(()), vec!["a", "b"], 1),
        (
            vec![refusal(500, "fail"), events(&["recovered"])],
            2,
            Ok(()),
            vec!["recovered"],
            2,
        ),
        (vec![refusal(500, "fail")], 1, Err(500), vec![], 2),
        (vec![refusal(400, "Client error")], 2, Err(400), vec![], 1),
    ];
    for (answers, retries, wanted, items, requests) in cases {
        let server = serve_in_turn(answers);
        let chunks = RefCell::default();
        let result = steady(retries, ms(1)).run(|| stream(&server, &chunks));
        if let Err(error) = &result {
            let said = if wanted == Err(400) {
                "Client error"
            } else {
                "fail"
            };
            assert!(error.message.ends_with(said), "{error:?}");
        }
        assert_eq!(result.map_err(|error| error.status.unwrap_or(0)), wanted);
        assert_eq!(*chunks.borrow(), items);
        assert_eq!(server.seen().len(), requests);
    }
}

#[test]
fn a_stream_that_fails_gives_way_to_the_next() {
    let both = |first: Canned, second: Canned| {
        let servers = [serve(first), serve(second)];
        let chunks = RefCell::default();
        let calls: [&dyn Fn() -> _; 2] = [&|| stream(&servers[0], &chunks), &|| {
            stream(&servers[1], &chunks)
        }];
        let result = fallback(&calls);
        let requests = servers.map(|server| server.seen().len());
        (result, chunks.into_inner(), requests)
    };
    let (result, chunks, requests) = both(events(&["primary"]), events(&["secondary"]));
    result.expect("the first");
    assert_eq!((chunks, requests), (vec!["primary".to_string()], [1, 0]));

    let (result, chunks, requests) = both(refusal(500, "fail"), events(&["fallback"]));
    result.expect("the second");
    assert_eq!((chunks, requests), (vec!["fallback".to_string()], [1, 1]));

    let (result, chunks, requests) = both(refusal(500, "first"), refusal(500, "second"));
    let error = result.expect_err("an error");
    assert!(error.message.ends_with("second"), "{}", error.message);
    assert_eq!((chunks, requests), (vec![], [1, 1]));
}

/// Wait for `is_so`, which is a matter of milliseconds.
fn soon(what: &str, is_so: impl Fn() -> bool) {
    let started = Instant::now();
    while !is_so() {
        assert!(started.elapsed() < Duration::from_secs(20), "never {what}");
        thread::sleep(ms(1));
    }
}

/// How many calls of `limiter` run and how many wait.
fn standing(limiter: &RateLimiter) -> (usize, usize) {
    (limiter.active(), limiter.queued())
}

fn one_at_once() -> RateLimiter {
    RateLimiter::new(Limits {
        at_once: Some(1),
        ..Limits::default()
    })
}

fn words<T>(result: Result<T>) -> String {
    result.map(drop).expect_err("an error").message
}

#[test]
fn a_turn_ends_with_the_call_however_it_ends() {
    let limiter = RateLimiter::new(Limits::default());
    let scripted = Scripted::new(vec![Ok("ok"), Err(plain("fail"))]);
    let call = || {
        let result = scripted.call("req");
        assert_eq!(limiter.active(), 1);
        result
    };
    assert_eq!(limiter.run(call).expect("ok"), "ok");
    assert_eq!((limiter.active(), scripted.asked()), (0, vec!["req"]));
    assert_eq!(words(limiter.run(call)), "fail");
    assert_eq!(limiter.active(), 0);
}

#[test]
fn a_limiter_that_is_disposed_lets_nobody_in() {
    for limits in [
        Limits::default(),
        Limits {
            per_minute: Some(1),
            ..Limits::default()
        },
    ] {
        let limiter = RateLimiter::new(limits);
        let scripted = Scripted::new(vec![Ok("ok")]);
        limiter.dispose();
        let refused = limiter.run(|| scripted.call("req"));
        assert_eq!(words(refused), "RateLimiter is disposed");
        assert_eq!(scripted.count(), 0);
        // One that is not does.
        let open = RateLimiter::new(limits);
        assert_eq!(open.run(|| scripted.call("req")).expect("ok"), "ok");
    }
}

#[test]
fn a_call_waits_for_the_one_that_runs() {
    let limiter = one_at_once();
    let (finish, finished) = channel();
    thread::scope(|scope| {
        // Dropped when an assertion fails, which ends the call that runs.
        let finish = finish;
        let limiter = &limiter;
        let first = scope.spawn(move || {
            limiter.run(|| {
                finished.recv().expect("a word");
                Ok("first")
            })
        });
        soon("one runs", || standing(limiter) == (1, 0));
        let second = scope.spawn(|| limiter.run(|| Ok("next")));
        soon("one waits", || standing(limiter) == (1, 1));
        thread::sleep(ms(20));
        assert_eq!(standing(limiter), (1, 1));
        finish.send(()).expect("sent");
        assert_eq!(first.join().expect("first").expect("ok"), "first");
        assert_eq!(second.join().expect("second").expect("ok"), "next");
        assert_eq!(standing(limiter), (0, 0));
    });
}

#[test]
fn a_call_waits_no_longer_than_it_was_told_to() {
    let limiter = RateLimiter::new(Limits {
        at_once: Some(1),
        max_wait: Duration::from_secs(60),
        ..Limits::default()
    });
    let (finish, finished) = channel();
    thread::scope(|scope| {
        let finish = finish;
        let limiter = &limiter;
        let slow = scope.spawn(move || {
            limiter.run(|| {
                finished.recv().expect("a word");
                Ok("slow")
            })
        });
        soon("one runs", || standing(limiter) == (1, 0));
        for wait in [50, 50, 10] {
            let started = Instant::now();
            let refused = words(limiter.run_within(ms(wait), || Ok("fast")));
            assert_eq!(refused, format!("Rate limit queue timeout after {wait}ms"));
            // Its own limit, not the minute of the limiter.
            let waited = started.elapsed();
            assert!(
                waited >= ms(wait) && waited < Duration::from_secs(30),
                "{waited:?}"
            );
            assert_eq!(standing(limiter), (1, 0));
        }
        finish.send(()).expect("sent");
        assert_eq!(slow.join().expect("slow").expect("ok"), "slow");
    });
}

#[test]
fn a_call_past_the_most_of_a_minute_waits() {
    let limiter = RateLimiter::new(Limits {
        per_minute: Some(2),
        max_wait: ms(100),
        ..Limits::default()
    });
    let scripted = Scripted::new(vec![Ok("ok")]);
    let call = || limiter.run(|| scripted.call("request"));
    assert_eq!(call().expect("ok"), "ok");
    assert_eq!(call().expect("ok"), "ok");
    assert_eq!((scripted.count(), standing(&limiter)), (2, (0, 0)));
    assert_eq!(words(call()), "Rate limit queue timeout after 100ms");
    assert_eq!(scripted.count(), 2);
}

/// Calls that wait, for a slot or for the minute, are refused when the
/// limiter is disposed of. The one that runs ends as it would have.
#[test]
fn whoever_waits_is_refused_when_the_limiter_is_disposed_of() {
    for per_minute in [None, Some(1)] {
        let limiter = RateLimiter::new(Limits {
            per_minute,
            at_once: Some(1),
            max_wait: Duration::from_secs(120),
        });
        let (finish, finished) = channel();
        thread::scope(|scope| {
            let finish = finish;
            let limiter = &limiter;
            let first = scope.spawn(move || {
                limiter.run(|| {
                    finished.recv().expect("a word");
                    Ok("first")
                })
            });
            soon("one runs", || standing(limiter) == (1, 0));
            let second = scope.spawn(|| limiter.run(|| Ok("next")));
            soon("one waits", || standing(limiter) == (1, 1));
            let third = scope.spawn(|| limiter.run(|| Ok("next")));
            soon("two wait", || standing(limiter) == (1, 2));
            if per_minute.is_some() {
                // The slot is free, and the minute still has no room.
                finish.send(()).expect("sent");
                soon("none runs", || limiter.active() == 0);
                thread::sleep(ms(20));
                assert_eq!(standing(limiter), (0, 2));
            }
            limiter.dispose();
            for waiting in [second, third] {
                let refused = words(waiting.join().expect("a result"));
                assert_eq!(refused, "RateLimiter disposed");
            }
            if per_minute.is_none() {
                finish.send(()).expect("sent");
            }
            assert_eq!(first.join().expect("first").expect("ok"), "first");
        });
    }
    // One that waits for the minute alone, behind a call that is over.
    let limiter = RateLimiter::new(Limits {
        per_minute: Some(1),
        ..Limits::default()
    });
    limiter.run(|| Ok(())).expect("the first");
    thread::scope(|scope| {
        let second = scope.spawn(|| words(limiter.run(|| Ok(()))));
        soon("it waits", || standing(&limiter) == (0, 1));
        limiter.dispose();
        assert_eq!(second.join().expect("a result"), "RateLimiter disposed");
    });
}

#[test]
fn a_limiter_is_shared_by_whoever_calls_through_it() {
    let limiter = RateLimiter::new(Limits {
        at_once: Some(2),
        ..Limits::default()
    });
    thread::scope(|scope| {
        let limiter = &limiter;
        let start = |answer: &'static str| {
            let (finish, finished) = channel::<()>();
            let call = scope.spawn(move || {
                limiter.run(|| {
                    finished.recv().expect("a word");
                    Ok(answer)
                })
            });
            (finish, call)
        };
        let (finish_a, a) = start("a");
        let (finish_b, b) = start("b");
        soon("two run", || standing(limiter) == (2, 0));
        let (finish_c, c) = start("c");
        soon("one waits", || standing(limiter) == (2, 1));
        finish_a.send(()).expect("sent");
        assert_eq!(a.join().expect("a").expect("ok"), "a");
        soon("it runs", || standing(limiter) == (2, 0));
        finish_b.send(()).expect("sent");
        finish_c.send(()).expect("sent");
        assert_eq!(b.join().expect("b").expect("ok"), "b");
        assert_eq!(c.join().expect("c").expect("ok"), "c");
        assert_eq!(standing(limiter), (0, 0));
    });
}

/// The presets of the xAI package are data of its surface. Its JavaScript
/// binding is generated from them.
#[test]
fn the_rate_limits_of_the_xai_tiers() {
    let surface: Value =
        serde_json::from_str(include_str!("../../../spec/surface/xai.json")).expect("the surface");
    assert_eq!(
        surface["constants"]["XAI_RATE_LIMITS"],
        json!({
            "free": {"rpm": 5, "concurrent": 2},
            "tier1": {"rpm": 60, "concurrent": 10},
            "tier2": {"rpm": 200, "concurrent": 25},
            "tier3": {"rpm": 500, "concurrent": 50},
            "tier4": {"rpm": 1000, "concurrent": 100},
        })
    );
}

// The two of the sliding minute turn a clock by hand, and wait for nothing.

/// Dispose the limiter if a test panics mid-scope so blocked worker threads
/// unwind immediately instead of hanging `thread::scope`.
struct DisposeOnDrop<'a>(&'a RateLimiter);

impl Drop for DisposeOnDrop<'_> {
    fn drop(&mut self) {
        self.0.dispose();
    }
}

/// Wait briefly for a worker thread to enter the limiter's queue (returns in
/// microseconds on the happy path; fails loudly instead of hanging on a bug).
fn wait_queued(limiter: &RateLimiter, expected: usize) {
    let deadline = Instant::now() + Duration::from_secs(2);
    while limiter.queued() != expected {
        assert!(
            Instant::now() < deadline,
            "expected limiter.queued() == {expected}, still {}",
            limiter.queued()
        );
        thread::yield_now();
    }
    limiter.settle();
}

/// Receive a completed call result that must already be ready (returns in
/// microseconds on the happy path; fails cleanly if a bug left the caller
/// stuck waiting).
fn recv_ready<T>(rx: &Receiver<Result<T>>, label: &str) -> Result<T> {
    rx.recv_timeout(Duration::from_secs(2))
        .unwrap_or_else(|err| panic!("expected {label} to complete after window slid: {err}"))
}

/// Mirrors `tests/functional/middleware.test.ts`:
/// `kimicoding middleware > rate limiting > reschedules rpm drain after a concurrency release`
/// and `fireworks middleware > rate limiting > reschedules rpm drain after a concurrency release`.
#[test]
fn a_place_freed_by_concurrency_waits_for_the_minute_to_slide() {
    let limiter = RateLimiter::with_manual_clock(Limits {
        per_minute: Some(1),
        at_once: Some(1),
        max_wait: Duration::from_secs(120),
    });

    thread::scope(|scope| {
        let _cleanup = DisposeOnDrop(&limiter);
        let limiter = &limiter;

        let (started1_tx, started1_rx) = channel();
        let (release1_tx, release1_rx) = channel();
        let p1 = scope.spawn(move || {
            limiter.run(|| {
                started1_tx.send(()).expect("notify first started");
                release1_rx.recv().expect("wait to release first");
                Ok("first")
            })
        });
        started1_rx
            .recv_timeout(Duration::from_secs(2))
            .expect("first call started");
        limiter.advance_clock(Duration::from_millis(1));

        let (done2_tx, done2_rx) = channel();
        let p2 = scope.spawn(move || {
            let result = limiter.run(|| Ok("next"));
            let _ = done2_tx.send(result);
        });
        wait_queued(limiter, 1);
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!((limiter.active(), limiter.queued()), (1, 1));

        // Release concurrency slot while the 1-rpm minute is still full.
        release1_tx.send(()).expect("release first");
        assert_eq!(p1.join().expect("first thread").expect("first ok"), "first");
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.active(), 0);
        assert_eq!(limiter.queued(), 1);
        assert!(
            done2_rx.try_recv().is_err(),
            "second call must not take the freed concurrency slot while the minute is full"
        );

        // 1ms before the 60,000ms minute ends (t = 59,999ms), the call still waits.
        limiter.advance_clock(Duration::from_millis(59_996));
        assert_eq!(limiter.queued(), 1);
        assert!(
            done2_rx.try_recv().is_err(),
            "second call must not run before the full minute elapses"
        );

        // Once the minute slides (t = 60,000ms), the queued call runs and resolves.
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 0);
        assert_eq!(
            recv_ready(&done2_rx, "second call").expect("next ok"),
            "next"
        );
        p2.join().expect("second thread");
        assert_eq!((limiter.active(), limiter.queued()), (0, 0));
    });
}

/// Mirrors `tests/functional/middleware.test.ts`:
/// `kimicoding middleware > rate limiting > drains queued requests after the rpm window slides`
/// and `fireworks middleware > rate limiting > drains queued requests after the rpm window slides`.
#[test]
fn queued_calls_drain_one_by_one_as_the_minute_slides() {
    let limiter = RateLimiter::with_manual_clock(Limits {
        per_minute: Some(1),
        at_once: None,
        max_wait: Duration::from_secs(180),
    });

    assert_eq!(limiter.run(|| Ok("ok")).expect("first ok"), "ok");
    assert_eq!((limiter.active(), limiter.queued()), (0, 0));

    thread::scope(|scope| {
        let _cleanup = DisposeOnDrop(&limiter);
        let limiter = &limiter;

        let (done2_tx, done2_rx) = channel();
        let p2 = scope.spawn(move || {
            let result = limiter.run(|| Ok("ok"));
            let _ = done2_tx.send(result);
        });
        wait_queued(limiter, 1);

        let (done3_tx, done3_rx) = channel();
        let p3 = scope.spawn(move || {
            let result = limiter.run(|| Ok("ok"));
            let _ = done3_tx.send(result);
        });
        wait_queued(limiter, 2);

        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 2);
        assert!(done2_rx.try_recv().is_err());
        assert!(done3_rx.try_recv().is_err());

        // 1ms before the first minute ends (t = 59,999ms), both calls still wait.
        limiter.advance_clock(Duration::from_millis(59_998));
        assert_eq!(limiter.queued(), 2);
        assert!(done2_rx.try_recv().is_err());
        assert!(done3_rx.try_recv().is_err());

        // First window slide (t = 60,000ms): exactly one waiting call (p2) drains.
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 1);
        assert_eq!(
            recv_ready(&done2_rx, "second call").expect("second ok"),
            "ok"
        );
        p2.join().expect("second thread");
        limiter.settle();
        assert_eq!(limiter.queued(), 1);
        assert_eq!(limiter.active(), 0);
        assert!(
            done3_rx.try_recv().is_err(),
            "third call must still wait after the first window slide lets only one call in"
        );

        // 1ms before the second minute ends (t = 119,999ms), p3 still waits.
        limiter.advance_clock(Duration::from_millis(59_999));
        assert_eq!(limiter.queued(), 1);
        assert!(done3_rx.try_recv().is_err());

        // Second window slide (t = 120,000ms): p3 drains and the queue empties.
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 0);
        assert_eq!(recv_ready(&done3_rx, "third call").expect("third ok"), "ok");
        p3.join().expect("third thread");
        assert_eq!((limiter.active(), limiter.queued()), (0, 0));
    });
}
