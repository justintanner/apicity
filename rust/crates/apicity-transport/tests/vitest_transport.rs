//! What `tests/functional/transport.test.ts` checks of the ten copies of the
//! packages' transport, asked of the one transport here.
//!
//! The TypeScript test gives each copy an address, a key, an error class and
//! its words. Here each provider brings its own, from the spec, so a call of
//! each is made and held against what its package makes of the same answer.
//! What no endpoint of a provider asks for, such as a form, is checked on a
//! single request too, which is what such a call comes down to.

mod common;

use std::time::{Duration, Instant};

use apicity_core::{
    Blob, Body, Call, Context, Error, ErrorKind, HttpResponse, Input, Output, Part,
    PreparedRequest, Raised, Silence, Step,
};
use apicity_transport::{Hooks, Outgoing, Transport};
use common::{call_in, context, hurried, json_answer, serve, Canned, Seen, Then};
use indexmap::IndexMap;
use serde_json::{json, Value};

/// A provider, what its package calls its errors, how those begin for an
/// answer that is an error and for no answer, and two endpoints: one that is
/// sent JSON, with the path it is at, and one to ask.
struct Package {
    name: &'static str,
    class: &'static str,
    refused: &'static str,
    failed: &'static str,
    posts: (
        &'static str,
        &'static [(&'static str, &'static str)],
        &'static str,
    ),
    gets: (
        &'static str,
        &'static str,
        &'static [(&'static str, &'static str)],
    ),
    /// The header with the key, and what comes before it.
    key: (&'static str, &'static str),
}

const BEARER: (&str, &str) = ("authorization", "Bearer ");

const PACKAGES: [Package; 10] = [
    Package {
        name: "kimicoding",
        class: "KimiCodingError",
        refused: "KimiCoding error",
        failed: "KimiCoding request failed",
        posts: ("coding.v1.embeddings", &[], "/v1/embeddings"),
        gets: ("GET", "coding.v1.models", &[]),
        key: BEARER,
    },
    Package {
        name: "alibaba",
        class: "AlibabaError",
        refused: "Alibaba API error",
        failed: "Alibaba request failed",
        posts: (
            "compatibleMode.v1.chat.completions",
            &[],
            "//chat/completions",
        ),
        gets: ("GET", "compatibleMode.v1.models", &[]),
        key: BEARER,
    },
    Package {
        name: "xai",
        class: "XaiError",
        refused: "XAI API error",
        failed: "XAI request failed",
        posts: ("v1.tokenizeText", &[], "//tokenize-text"),
        gets: ("GET", "v1.models", &[]),
        key: BEARER,
    },
    Package {
        name: "openai",
        class: "OpenAiError",
        refused: "OpenAI API error",
        failed: "OpenAI request failed",
        posts: ("v1.embeddings", &[], "//embeddings"),
        gets: ("GET", "v1.models", &[]),
        key: BEARER,
    },
    // None of its endpoints that are asked goes by the client's address.
    Package {
        name: "fireworks",
        class: "FireworksError",
        refused: "Fireworks API error",
        failed: "Fireworks request failed",
        posts: ("inference.v1.rerank", &[], "//rerank"),
        gets: ("POST", "inference.v1.rerank", &[]),
        key: BEARER,
    },
    Package {
        name: "anthropic",
        class: "AnthropicError",
        refused: "Anthropic API error",
        failed: "Anthropic request failed",
        posts: ("v1.messages", &[], "//v1/messages"),
        gets: ("GET", "v1.models.list", &[]),
        key: ("x-api-key", ""),
    },
    Package {
        name: "google",
        class: "GoogleError",
        refused: "Google API error",
        failed: "Google request failed",
        posts: (
            "v1.projects.locations.global.interactions",
            &[("project", "p")],
            "/projects/p/locations/global/interactions",
        ),
        gets: (
            "GET",
            "v1.projects.locations.global.interactions",
            &[("project", "p"), ("id", "i")],
        ),
        key: BEARER,
    },
    Package {
        name: "kie",
        class: "KieError",
        refused: "Kie API error",
        failed: "Kie request failed",
        posts: (
            "api.v1.common.downloadUrl",
            &[],
            "/api/v1/common/download-url",
        ),
        gets: ("GET", "anthropic.v1.models", &[]),
        key: BEARER,
    },
    Package {
        name: "meta",
        class: "MetaError",
        refused: "IG API error",
        failed: "IG request failed",
        posts: ("v25.media", &[("igUserId", "u")], "//v25.0/u/media"),
        gets: ("GET", "v25.container", &[("containerId", "c")]),
        key: BEARER,
    },
    Package {
        name: "x",
        class: "XError",
        refused: "X API error",
        failed: "X request failed",
        posts: ("v2.tweets", &[], "//2/tweets"),
        gets: ("GET", "v2.users.me", &[]),
        key: BEARER,
    },
];

impl Package {
    fn post(&self, context: Context, body: Value) -> apicity_core::Result<Output> {
        let (path, positional, _) = self.posts;
        let key = (self.name, "POST", path);
        call_in(context, key, positional, Some(body), &mut Hooks::default())
    }

    fn get(&self, context: Context) -> apicity_core::Result<Output> {
        let (method, path, positional) = self.gets;
        let body = (method == "POST").then(|| json!({"prompt": "hello"}));
        let key = (self.name, method, path);
        call_in(context, key, positional, body, &mut Hooks::default())
    }

    /// The error when the server answers what it is asked with `canned`.
    fn error(&self, canned: Canned) -> Error {
        let (base, _) = serve(canned);
        self.get(context(&slashed(&base))).expect_err(self.name)
    }

    /// The error when the request that is out ends in `silence`.
    fn unanswered(&self, silence: Silence, raised: Raised) -> Error {
        let (method, path, positional) = self.gets;
        let (spec, endpoint) = apicity_spec::endpoint(self.name, method, path).expect("endpoint");
        let positional: IndexMap<String, String> = positional
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect();
        let input = Input::from_cli(endpoint, positional, None);
        let context = context("https://example.test/");
        let (mut call, _) = Call::start(spec, endpoint, input, context).expect("a request");
        call.unanswered(silence, raised).expect_err(self.name)
    }

    /// An error of its class with no body, of which `message` is the rest.
    fn assert_failed(&self, error: &Error, message: &str) {
        let message = format!("{}: {message}", self.failed);
        assert_eq!(
            told(error),
            (Some(self.class), message.as_str(), Some(500), Value::Null)
        );
    }
}

/// The TypeScript test's own address ends like this.
fn slashed(base: &str) -> String {
    format!("{base}/")
}

/// What the TypeScript test compares of an error.
fn told(error: &Error) -> (Option<&str>, &str, Option<u16>, Value) {
    let body = error.body.clone().unwrap_or_default();
    (error.name.as_deref(), &error.message, error.status, body)
}

fn whole(status: u16, content_type: &'static str, body: &[u8]) -> Canned {
    Canned::Whole {
        status,
        content_type,
        body: body.to_vec(),
    }
}

#[test]
fn json_goes_out_and_comes_back() {
    for package in &PACKAGES {
        let (base, log) = serve(json_answer(200, json!({"ok": true})));
        // Google's package looks at what it is asked before it sends it.
        let body = match package.name {
            "google" => json!({"model": "gemini-4-argon", "input": "hello"}),
            _ => json!({"prompt": "hello"}),
        };
        let output = package.post(context(&slashed(&base)), body.clone());
        assert_eq!(
            output.expect(package.name),
            Output::Json(json!({"ok": true}))
        );
        let log = log.lock().expect("log");
        let [seen] = &log[..] else {
            panic!("{}: {} requests", package.name, log.len());
        };
        assert_eq!(
            (seen.method.as_str(), seen.target.as_str()),
            ("POST", package.posts.2)
        );
        assert_key(seen, package, "test-key");
        assert_eq!(
            seen.header("content-type"),
            Some("application/json"),
            "{}",
            package.name
        );
        assert_eq!(seen.body, body.to_string().into_bytes(), "{}", package.name);
    }
}

fn assert_key(seen: &Seen, package: &Package, key: &str) {
    let (header, before) = package.key;
    let value = format!("{before}{key}");
    assert_eq!(
        seen.header(header),
        Some(value.as_str()),
        "{}",
        package.name
    );
}

/// Most packages take the message from the envelope that the TypeScript test
/// uses, and two of them its code. The others find both in one of their own.
#[test]
fn an_error_envelope_becomes_the_packages_error() {
    let envelope = json!({"error": {"message": "bad request", "code": "bad_request"}});
    for package in &PACKAGES {
        let error = package.error(json_answer(400, envelope.clone()));
        let message = match package.name {
            "kie" | "x" => format!("{}: 400", package.refused),
            _ => format!("{} 400: bad request", package.refused),
        };
        assert_eq!(
            told(&error),
            (
                Some(package.class),
                message.as_str(),
                Some(400),
                envelope.clone()
            )
        );
        let code = match package.name {
            "alibaba" | "google" => Some(json!("bad_request")),
            _ => None,
        };
        assert_eq!(error.code, code, "{}", package.name);
        assert_eq!(error.kind, ErrorKind::Api);
    }
    let own = [
        (
            "kie",
            json!({"code": "bad_request", "msg": "bad request"}),
            Some("bad_request"),
        ),
        (
            "x",
            json!({"title": "Invalid", "detail": "bad request"}),
            None,
        ),
    ];
    for (name, envelope, code) in own {
        let package = PACKAGES.iter().find(|one| one.name == name).expect(name);
        let error = package.error(json_answer(400, envelope.clone()));
        let message = format!("{} 400: bad request", package.refused);
        assert_eq!(
            told(&error),
            (Some(package.class), message.as_str(), Some(400), envelope)
        );
        assert_eq!(error.code, code.map(Value::from), "{name}");
    }
}

#[test]
fn an_error_body_that_is_not_json_leaves_the_status() {
    for package in &PACKAGES {
        let error = package.error(whole(502, "text/plain;charset=UTF-8", b"not-json"));
        let message = format!("{}: 502", package.refused);
        assert_eq!(
            told(&error),
            (
                Some(package.class),
                message.as_str(),
                Some(502),
                Value::Null
            )
        );
    }
}

#[test]
fn no_connection_is_the_packages_error_too() {
    for package in &PACKAGES {
        let offline = Raised {
            name: "Error",
            message: "offline",
        };
        let error = package.unanswered(Silence::Lost, offline);
        package.assert_failed(&error, "Error: offline");
        // On a real connection, which breaks before the answer.
        let error = package.error(Canned::Stall(Duration::ZERO));
        package.assert_failed(&error, "TypeError: fetch failed");
    }
}

#[test]
fn a_good_answer_that_is_not_json_is_an_error() {
    for package in &PACKAGES {
        let error = package.error(whole(200, "application/json", b"{broken"));
        package.assert_failed(
            &error,
            "SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)",
        );
        assert!(error.message.to_lowercase().contains("failed"));
    }
}

#[test]
fn a_call_ends_when_its_time_is_up() {
    for package in &PACKAGES {
        let aborted = Raised {
            name: "AbortError",
            message: "aborted",
        };
        let error = package.unanswered(Silence::Late, aborted);
        package.assert_failed(&error, "AbortError: aborted");
        assert_eq!(error.kind, ErrorKind::Timeout);
        // After a millisecond, from a server that says nothing for long.
        let (base, log) = serve(Canned::Stall(Duration::from_secs(20)));
        let started = Instant::now();
        let error = package
            .get(hurried(&slashed(&base), 1))
            .expect_err("an error");
        let taken = started.elapsed();
        package.assert_failed(&error, "AbortError: This operation was aborted");
        assert!(
            taken < Duration::from_secs(10),
            "{}: {taken:?}",
            package.name
        );
        drop(log);
    }
}

/// A call goes by its own address, key and timer, whatever the one before it
/// went by.
#[test]
fn an_address_a_timer_and_headers_are_the_calls_own() {
    for package in &PACKAGES {
        let (usual, usual_log) = serve(json_answer(200, json!({"data": ["usual"]})));
        let (other, other_log) = serve(json_answer(200, json!({"data": []})));
        package.get(context(&slashed(&usual))).expect(package.name);
        let mut context = hurried(&slashed(&other), 5000);
        context.credential = Some("override".to_string());
        let output = package.get(context).expect(package.name);
        assert_eq!(
            output,
            Output::Json(json!({"data": []})),
            "{}",
            package.name
        );
        let (usual_log, other_log) = (
            usual_log.lock().expect("log"),
            other_log.lock().expect("log"),
        );
        assert_eq!(
            (usual_log.len(), other_log.len()),
            (1, 1),
            "{}",
            package.name
        );
        assert_eq!(usual_log[0].target, other_log[0].target);
        assert_key(&usual_log[0], package, "test-key");
        assert_key(&other_log[0], package, "override");

        let timer = |context: Context| {
            let (method, path, positional) = package.gets;
            let (spec, endpoint) =
                apicity_spec::endpoint(package.name, method, path).expect("endpoint");
            let positional = positional
                .iter()
                .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
                .collect();
            let input = Input::from_cli(endpoint, positional, None);
            let (call, _) = Call::start(spec, endpoint, input, context).expect("a request");
            call.timer().expect("a timer").ms
        };
        let base = "https://override.test/";
        assert_eq!(timer(hurried(base, 5)), 5.0, "{}", package.name);
        assert_eq!(timer(self::context(base)), 30_000.0, "{}", package.name);
    }
    // Any header of the caller's own goes out with its request, and only it.
    let (base, log) = serve(json_answer(200, json!({"data": []})));
    let headers = [("authorization", "Bearer override"), ("x-extra", "1")];
    assert_eq!(
        body_of(&request("GET", &base, &headers, Body::None)),
        b"{\"data\":[]}"
    );
    body_of(&request("GET", &base, &[], Body::None));
    let log = log.lock().expect("log");
    assert_eq!(log[0].header("authorization"), Some("Bearer override"));
    assert_eq!(log[0].header("x-extra"), Some("1"));
    assert_eq!(
        (log[1].header("authorization"), log[1].header("x-extra")),
        (None, None)
    );
}

fn request(method: &str, url: &str, headers: &[(&str, &str)], body: Body) -> PreparedRequest {
    let headers = headers
        .iter()
        .map(|(name, value)| ((*name).to_string(), (*value).to_string()));
    PreparedRequest {
        method: method.to_string(),
        url: url.to_string(),
        headers: headers.collect(),
        body,
        ..PreparedRequest::default()
    }
}

/// The body of the answer to a single request.
fn body_of(request: &PreparedRequest) -> Vec<u8> {
    let exchange = Transport::new().send(request).expect("an exchange");
    exchange.answer.expect("an answer").body
}

/// The `abc` of `a.txt` in a form, as `fetch` sends it.
const PART: &str = "Content-Disposition: form-data; name=\"file\"; filename=\"a.txt\"\r\n\
Content-Type: text/plain\r\n\r\nabc\r\n";

/// That a body of this type is a form and no JSON, with `part` in it.
fn assert_form(content_type: Vec<&str>, body: &[u8], part: &str, whose: &str) {
    let [kind] = content_type[..] else {
        panic!("{whose}: {content_type:?}");
    };
    let boundary = kind.strip_prefix("multipart/form-data; boundary=");
    let boundary = boundary.unwrap_or_else(|| panic!("{whose}: {kind}"));
    let body = String::from_utf8(body.to_vec()).expect("text");
    assert!(
        body.starts_with(&format!("--{boundary}\r\n")),
        "{whose}: {body}"
    );
    assert!(body.contains(part), "{whose}: {body}");
}

fn a_file() -> Value {
    json!({"$blob": {"filename": "a.txt", "type": "text/plain", "base64": "YWJj"}})
}

#[test]
fn a_form_names_its_own_content_type() {
    // The form of the TypeScript test, which is one that no package sends.
    // Its file has no type of its own.
    let (base, log) = serve(json_answer(200, json!({"uploaded": true})));
    let untyped = json!({"$blob": {"filename": "a.txt", "base64": "YWJj"}});
    let file = Part::File {
        name: "file".to_string(),
        blob: Blob::from_value(&untyped).expect("a file"),
    };
    let key = [("authorization", "Bearer test-key")];
    let sent = request(
        "POST",
        &format!("{base}/upload"),
        &key,
        Body::Multipart(vec![file]),
    );
    // Nobody has named a type before the form is written out.
    assert_eq!(
        sent.headers,
        [("authorization".to_string(), "Bearer test-key".to_string())]
    );
    let uploaded: Value = serde_json::from_slice(&body_of(&sent)).expect("JSON");
    assert_eq!(uploaded, json!({"uploaded": true}));
    let seen = log.lock().expect("log")[0].clone();
    assert_eq!(
        (seen.method.as_str(), seen.target.as_str()),
        ("POST", "/upload")
    );
    let types = seen
        .headers
        .iter()
        .filter(|(name, _)| name.eq_ignore_ascii_case("content-type"));
    let types = types.map(|(_, value)| value.as_str()).collect();
    let part = PART.replace("text/plain", "application/octet-stream");
    assert_form(types, &seen.body, &part, "a single request");

    // The forms that six of them send. Kimi, Alibaba, Google and Meta have no
    // endpoint that takes one.
    type Form<'a> = (&'a str, &'a str, &'a [(&'a str, &'a str)], Value, &'a str);
    let forms: [Form; 6] = [
        (
            "xai",
            "v1.files",
            &[],
            json!({"file": a_file(), "filename": "a.txt"}),
            PART,
        ),
        ("openai", "v1.files", &[], json!({"file": a_file()}), PART),
        (
            "fireworks",
            "inference.v1.audio.transcriptions",
            &[],
            json!({"file": a_file()}),
            PART,
        ),
        (
            "anthropic",
            "v1.files",
            &[],
            json!({"file": a_file()}),
            PART,
        ),
        (
            "kie",
            "api.fileStreamUpload",
            &[],
            json!({"file": a_file(), "filename": "a.txt", "mimeType": "text/plain"}),
            PART,
        ),
        (
            "x",
            "v2.media.upload.append",
            &[("id", "1")],
            json!({"media": a_file(), "segment_index": 0}),
            "name=\"media\"; filename=\"a.txt\"\r\nContent-Type: text/plain\r\n\r\nabc\r\n",
        ),
    ];
    for (name, path, positional, body, part) in forms {
        let (spec, endpoint) = apicity_spec::endpoint(name, "POST", path).expect("endpoint");
        let positional = positional
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect();
        let input = Input::from_cli(endpoint, positional, Some(body));
        let context = context("https://example.test/");
        let (mut call, request) = Call::start(spec, endpoint, input, context).expect(name);
        let named = |(header, _): &(String, String)| header.eq_ignore_ascii_case("content-type");
        assert!(!request.headers.iter().any(named), "{name}");
        let sent = Outgoing::new(&request).expect(name);
        assert_eq!(sent.method, "POST", "{name}");
        let types = sent
            .headers
            .iter()
            .filter(|(header, _)| header == "content-type");
        let types = types.map(|(_, value)| value.as_str()).collect();
        assert_form(types, &sent.body.expect(name), part, name);
        let answer = HttpResponse::new(200, Vec::new(), b"{\"uploaded\":true}".to_vec());
        let step = call.advance(answer).expect(name);
        assert_eq!(
            step,
            Step::Done(Output::Json(json!({"uploaded": true}))),
            "{name}"
        );
    }
}

/// An endpoint that is asked with a GET: its provider, path and positional.
type Asked = (&'static str, &'static str, (&'static str, &'static str));

fn ask((name, path, positional): Asked, canned: Canned) -> Output {
    let (base, _) = serve(canned);
    let key = (name, "GET", path);
    let context = context(&slashed(&base));
    call_in(context, key, &[positional], None, &mut Hooks::default()).expect(name)
}

/// Two packages have an endpoint that answers a GET with bytes.
#[test]
fn bytes_come_back_as_they_are() {
    let bytes = [1, 2, 3];
    let canned = || whole(200, "application/octet-stream", &bytes);
    let (base, log) = serve(canned());
    assert_eq!(
        body_of(&request("GET", &format!("{base}/asset"), &[], Body::None)),
        bytes
    );
    assert_eq!(log.lock().expect("log")[0].target, "/asset");
    for asked in [
        ("xai", "v1.customVoices.audio", ("voiceId", "v")),
        ("anthropic", "v1.files.content", ("fileId", "f")),
    ] {
        let Output::Bytes(payload) = ask(asked, canned()) else {
            panic!("no bytes from {asked:?}");
        };
        assert_eq!(payload.bytes, bytes, "{asked:?}");
    }
}

#[test]
fn text_comes_back_as_text() {
    let canned = || whole(200, "text/plain;charset=UTF-8", b"plain text");
    let (base, log) = serve(canned());
    let wanted = request("GET", &format!("{base}/asset.txt"), &[], Body::None);
    let exchange = Transport::new().send(&wanted).expect("an exchange");
    assert_eq!(exchange.answer.expect("an answer").text(), "plain text");
    assert_eq!(log.lock().expect("log")[0].target, "/asset.txt");
    for asked in [
        ("openai", "v1.files.content", ("id", "f")),
        ("xai", "v1.files.content", ("fileId", "f")),
        ("anthropic", "v1.messages.batches.results", ("batchId", "b")),
    ] {
        assert_eq!(
            ask(asked, canned()),
            Output::Text("plain text".into()),
            "{asked:?}"
        );
    }
}

/// A request that is no endpoint's own: text of any type goes out as it is,
/// and the answer comes back with its status and its body unread by anybody.
#[test]
fn a_single_request_gets_the_answer_itself() {
    let (base, log) = serve(whole(200, "text/plain;charset=UTF-8", b"event: done\n\n"));
    let headers = [("content-type", "text/event-stream")];
    let body = Body::Text("payload".to_string());
    let sent = request("POST", &format!("{base}/stream"), &headers, body);
    let exchange = Transport::new().send(&sent).expect("an exchange");
    let answer = exchange.answer.expect("an answer");
    assert_eq!(
        (answer.status, answer.text().as_str()),
        (200, "event: done\n\n")
    );
    let seen = log.lock().expect("log")[0].clone();
    assert_eq!(
        (seen.method.as_str(), seen.target.as_str()),
        ("POST", "/stream")
    );
    assert_eq!(seen.body, b"payload");
    let types = seen
        .headers
        .iter()
        .filter(|(name, _)| name.eq_ignore_ascii_case("content-type"));
    let types: Vec<&str> = types.map(|(_, value)| value.as_str()).collect();
    assert_eq!(types, ["text/event-stream"]);
}

/// How Polymarket's package words an error
/// (`tests/unit/polymarket-helpers.test.ts`), one without a body included.
#[test]
fn polymarket_words_an_error_by_its_body() {
    let broken_off = Canned::Unfinished {
        status: 500,
        content_type: "text/plain",
        start: "Read err",
        then: Then::HangUp,
    };
    let whole_text = whole(500, "text/plain", b"Read error");
    for (canned, status, words, body) in [
        (
            whole(404, "text/plain", b"Not found"),
            404,
            " 404: Not found",
            json!("Not found"),
        ),
        (
            json_answer(500, json!({"error": "Server error"})),
            500,
            " 500: Server error",
            json!({"error": "Server error"}),
        ),
        (whole(500, "text/plain", b""), 500, ": 500", json!("")),
        (
            json_answer(500, json!({"code": 123})),
            500,
            ": 500",
            json!({"code": 123}),
        ),
        (broken_off, 500, ": 500", Value::Null),
        (whole_text, 500, " 500: Read error", json!("Read error")),
    ] {
        let (base, _) = serve(canned);
        let mut context = context(&base);
        context
            .options
            .insert("clobBaseURL".to_string(), json!(base));
        let key = ("polymarket", "GET", "clob.time");
        let error = call_in(context, key, &[], None, &mut Hooks::default()).expect_err("an error");
        let message = format!("Polymarket API error{words}");
        assert_eq!(
            told(&error),
            (
                Some("PolymarketError"),
                message.as_str(),
                Some(status),
                body
            )
        );
    }
}
