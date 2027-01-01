//! Tier 3, differential: `apicity har report`, over the folders the
//! TypeScript package tests itself with, over hand-made ones
//! (`common/corpora.rs`) and over the repository's own recordings.

#![cfg(unix)]

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use crate::common;
use apicity_core::EndpointSpec;
use common::corpora::{
    capture, chat, exchange, fixture_folders, over_awkward_files, over_corpora, recording,
    with_files,
};
use common::mutations::wrong_in_one_place;
use common::oracle::Oracle;
use common::vectors::bodies_named;
use common::{both_forms, line, repo_root};
use serde_json::{json, Value};

static ORACLE: Oracle = Oracle::new(module_path!());

fn in_tests(folder: &str) -> String {
    repo_root()
        .join("tests")
        .join(folder)
        .to_string_lossy()
        .into_owned()
}

/// Every fixture folder without a baseline, against itself and against the
/// two folders made to differ from it.
#[test]
fn the_fixture_folders_report_the_same() {
    let baseline = in_tests("fixtures/har-report/baseline");
    let mut cases = Vec::new();
    for folder in fixture_folders() {
        for flags in ["", "--json", "--no-baseline --json"] {
            cases.push(line(&format!("har report {folder} {flags}")));
        }
        for form in ["", "--json"] {
            cases.push(line(&format!(
                "har report {folder} --baseline {baseline} {form}"
            )));
        }
        cases.push(line(&format!(
            "har report {folder} --baseline {folder} --json"
        )));
    }
    ORACLE.assert_same_batched("the fixture folders", cases);
}

#[test]
fn hand_made_corpora_report_the_same() {
    let flags = [
        "",
        "--json",
        "--json --since 2026-12-21",
        "--json --provider openai",
        "--provider kie --endpoint api.v1.jobs.createTask",
        "--json --baseline c",
    ];
    ORACLE.assert_same_batched("hand-made corpora", over_corpora("har report", &flags));
}

#[test]
fn awkward_files_are_found_the_same() {
    ORACLE.assert_same_batched("awkward files", over_awkward_files("har report --json"));
}

#[test]
fn every_recording_of_the_repository_reports_the_same() {
    let folder = in_tests("recordings");
    let failures = in_tests("failures");
    let report = |flags: &str| line(&format!("har report {folder} {flags}"));
    let filters = [
        "",
        "--json",
        "--json --provider kie,xai,fal --since 2026-06-01",
    ];
    let mut cases = filters.map(report).to_vec();
    cases.push(line(&format!(
        "har report {failures} --baseline {folder} --json"
    )));
    ORACLE.assert_same_batched("the repository's recordings", cases);
}

#[test]
fn every_usage_error_is_the_same() {
    let commands = [
        "har report",
        "har report --json",
        "har report --bogus x",
        "har report --json=1 x",
        "har report --no-baseline=1 x",
        "har report x --since",
        "har report x --since --json",
        "har report x --since soon",
        "har report x --since=",
        "har report x --tolerance 1",
        "har report x --provider nobody",
        "har report x --provider openai,",
        "har report x --provider=openai,openai",
        "har report x --baseline y --no-baseline",
        "har report x --no-baseline --baseline",
        "har report x --baseline=",
        "har report x",
        "har report .",
        "har report . --baseline y",
        "har report --help",
    ];
    ORACLE.assert_same_batched("usage errors", both_forms(commands.map(line).to_vec()));
}

fn named(name: &str, text: String) -> (String, String) {
    (format!("work/{name}"), text)
}

/// A folder is taken for a checkout of the repository by two paths in it.
#[test]
fn the_baseline_of_a_checkout_is_found_the_same() {
    let changed_answer = exchange(
        "POST https://api.openai.com/v1/chat/completions",
        Some(json!({"model": "gpt-5.5", "messages": []})),
        200,
        json!({"model": 5, "usage": null, "extra": {"deep": [1]}}),
    );
    let corpus = || {
        vec![
            named(
                "c/a.har",
                recording("openai", vec![chat("a"), changed_answer.clone()]),
            ),
            named(
                "tests/recordings/b.har",
                recording("openai", vec![chat("b")]),
            ),
        ]
    };
    let mut checkout = corpus();
    checkout.push(named("scripts/endpoint-docs.tsv", String::new()));
    let commands = [
        "har report c",
        "har report c --json",
        "har report c --no-baseline --json",
        "har report c --baseline tests/recordings/b.har --json",
        "har report c --baseline nowhere",
        "har report tests/recordings --json",
        "har report c tests --json",
    ];
    let folders = [corpus(), checkout];
    let over = |files: &Vec<(String, String)>| {
        commands
            .map(|command| with_files(line(command), files))
            .to_vec()
    };
    ORACLE.assert_same_batched(
        "the default baseline",
        folders.iter().flat_map(over).collect(),
    );
}

/// An answer as text, whatever it is.
fn answered(mut entry: Value, status: u16, text: &str) -> Value {
    entry["response"]["status"] = json!(status);
    entry["response"]["content"]["text"] = json!(text);
    entry
}

/// Every place a provider puts the words of an error, and requests with the
/// fields those words name.
#[test]
fn refusals_are_read_and_grouped_the_same() {
    let sent = json!({
        "model": "gpt-5.5",
        "messages": [{"role": "user", "content": "x"}],
        "temperature": 9,
        "response_format": {"type": "json", "strict": {"deep": 1}},
    });
    let url = "POST https://api.openai.com/v1/chat/completions";
    let refused = |status: u16, text: &str| {
        answered(
            exchange(url, Some(sent.clone()), status, json!({})),
            status,
            text,
        )
    };
    let locations = json!({"detail": [
        {"loc": ["body", "messages", 0, "role"], "msg": "bad role"},
        {"loc": ["query", "body"], "msg": 4},
        {"loc": [null, "temperature", true], "msg": "too hot"},
        {"msg": "nowhere"},
        "text",
    ]});
    let answers = [
        json!({"error": {"message": "temperature 9 is above 2", "type": "invalid"}}),
        json!({"error": {"message": "temperature 7 is above 2", "type": "invalid"}}),
        json!({"error": {"message": "", "code": 17}}),
        json!({"error": "response_format.type and strict.deep", "message": "later"}),
        json!({"detail": "messages"}),
        json!({"detail": {"message": "in detail", "status": "s", "code": "c"}}),
        locations,
        json!({"detail": [], "msg": "short", "code": 422}),
        json!({"errors": [{"message": "first"}, {"message": "second"}], "title": "t"}),
        json!({"errors": ["x"], "title": "only a title", "code": 503}),
        json!({"message": "see https://a.b/c?d=1 for id 0f8fad5b-d9cb-469f-a165-70867728950e"}),
        json!({"message": "é".repeat(400)}),
        json!([1]),
        json!({}),
    ];
    let mut entries: Vec<Value> = Vec::new();
    for status in [400, 401, 422, 429, 500, 302] {
        entries.extend(
            answers
                .iter()
                .map(|answer| refused(status, &answer.to_string())),
        );
    }
    let xml = "<Error><Code>NoSuchKey</Code><Message>Not\nthere</Message></Error>";
    for text in [xml, "<Message></Message>", "<Message>a", "<html>", ""] {
        entries.push(refused(404, text));
    }
    let mut encoded = refused(400, "PE1lc3NhZ2U+aW4gYmFzZTY0PC9NZXNzYWdlPg==");
    encoded["response"]["content"]["encoding"] = json!("base64");
    entries.push(encoded);
    for status_text in [
        json!(""),
        json!(null),
        json!(0),
        json!(5),
        json!(["a", null]),
    ] {
        let mut entry = refused(400, "{}");
        entry["response"]["statusText"] = status_text;
        entries.push(entry);
    }
    let files = vec![
        named("c/all.har", recording("openai", entries.clone())),
        named(
            "c/some.har",
            recording("openai", entries.into_iter().step_by(3).collect()),
        ),
    ];
    let cases =
        ["", "--json"].map(|form| with_files(line(&format!("har report c {form}")), &files));
    ORACLE.assert_same_batched("refusals", cases.to_vec());
}

/// What a capture notes beyond its exchanges.
fn captured_calls() -> Vec<(String, String)> {
    let meta = |provider: &str, endpoint: &str, outcome: &str, more: Value| {
        let mut meta = json!({"provider": provider, "endpoint": endpoint, "outcome": outcome});
        for (name, value) in more.as_object().into_iter().flatten() {
            meta[name] = value.clone();
        }
        meta
    };
    let local = |error: Value, input: Value| {
        meta(
            "openai",
            "v1.embeddings",
            "local_error",
            json!({"error": error, "input": input}),
        )
    };
    let failed = |error: Value| {
        let input = json!({"model": "gpt-5.5", "long": "x".repeat(300)});
        let more = json!({"error": error, "input": input, "method": "POST"});
        meta("openai", "v1.chat.completions", "provider_error", more)
    };
    let queue = |sent: Value| {
        exchange(
            "POST https://queue.fal.run/fal-ai/flux/dev",
            Some(sent),
            200,
            json!({"id": 1}),
        )
    };
    let submit = |input: Value| meta("fal", "v1.queue.submit", "ok", json!({"input": input}));
    let mut polled = exchange(
        "GET https://api.openai.com/v1/files",
        None,
        200,
        json!({"a": 1}),
    );
    polled["_apicity"] = json!({"pollRepeat": 3.5});
    let mut backwards = polled.clone();
    backwards["_apicity"] = json!({"pollRepeat": -2});
    let elsewhere = exchange(
        "PUT https://up.example/abc12345/7?x=1",
        None,
        201,
        json!({}),
    );
    let sent = json!({"model": "m", "stream": false, "options": {"a": 1, "b": [2]}, "n": null});
    let factory = exchange(
        "POST https://api.openai.com/v1/chat/completions",
        Some(sent),
        200,
        json!({"model": "m"}),
    );
    let passed = json!({"model": "m", "options": {"a": 1}, "n": 1});
    let chat_meta = |more: Value| meta("openai", "v1.chat.completions", "ok", more);
    let shapes = json!({"a": [{"b": 1}, {"b": "x", "c": null}], "d": {"e": true}});
    let captures: Vec<(&str, Value, Vec<Value>)> = vec![
        (
            "local-a",
            local(json!({"message": "input 5 is bad", "code": null}), shapes),
            vec![],
        ),
        (
            "local-b",
            local(
                json!({"message": "input 6 is bad", "code": null}),
                json!({"a": 1}),
            ),
            vec![],
        ),
        (
            "local-c",
            local(json!({"message": "input 7 is bad", "code": 7}), json!([1])),
            vec![],
        ),
        ("local-d", local(json!({}), json!("text")), vec![]),
        ("local-e", local(json!(null), json!(null)), vec![]),
        (
            "failed-a",
            failed(json!({"message": "model 5", "status": 400, "code": "x"})),
            vec![],
        ),
        (
            "failed-b",
            failed(json!({"message": "model 6", "status": 401, "code": "x"})),
            vec![],
        ),
        ("failed-c", failed(json!(null)), vec![]),
        (
            "submit-a",
            submit(json!({"endpoint_id": "fal-ai/flux/dev", "input": {"prompt": "x"}})),
            vec![queue(json!({"prompt": "x", "seed": 1}))],
        ),
        (
            "submit-b",
            submit(json!({"endpoint_id": 5, "input": 5})),
            vec![queue(json!({"p": 1}))],
        ),
        ("submit-c", submit(json!("x")), vec![queue(json!({"p": 1}))]),
        (
            "polls",
            chat_meta(json!({})),
            vec![
                chat("x"),
                polled,
                backwards,
                elsewhere.clone(),
                elsewhere.clone(),
            ],
        ),
        (
            "factory",
            chat_meta(json!({"input": passed})),
            vec![factory],
        ),
        (
            "half",
            chat_meta(json!({})),
            vec![chat("x"), answered(elsewhere, 500, "no")],
        ),
    ];
    captures
        .into_iter()
        .map(|(name, meta, entries)| named(&format!("c/{name}.har"), capture(meta, entries)))
        .collect()
}

#[test]
fn captured_calls_report_the_same() {
    let files = captured_calls();
    let whole = ["", "--json", "--json --baseline c"]
        .map(|flags| with_files(line(&format!("har report c {flags}")), &files));
    let single = files
        .iter()
        .map(|file| with_files(line("har report c --json"), std::slice::from_ref(file)));
    ORACLE.assert_same_batched("captured calls", single.chain(whole).collect());
}

/// Exchanges that break the format in ways a hand-edited file can.
#[test]
fn broken_exchanges_are_reported_the_same() {
    let broken = |pointer: &str, value: Value| {
        let entry = common::corpora::changed(chat("broken"), &[(pointer, value)]);
        let meta = json!({"provider": "openai", "endpoint": "v1.chat.completions"});
        let files = vec![
            named(
                "c/a.har",
                recording("openai", vec![entry.clone(), chat("whole")]),
            ),
            named("c/b.har", capture(meta, vec![entry])),
        ];
        with_files(line("har report c --json"), &files)
    };
    ORACLE.assert_same_or_crashed(
        "broken exchanges",
        vec![
            broken("/response/content", json!(null)),
            broken(
                "/response/content",
                json!({"text": "", "mimeType": "text/event-stream"}),
            ),
            broken(
                "/response/content/text",
                json!("{\"_apicity_placeholder\":{\"bytes\":3}}"),
            ),
            broken("/response/status", json!(200.5)),
            broken("/response/status", json!(-1)),
            broken("/response/status", json!(0)),
            broken("/time", json!(null)),
            broken("/time", json!(-3)),
            broken("/time", json!(0.5)),
            broken("/time", json!("7")),
            broken("/request/url", json!("/v1/chat/completions")),
            broken("/request/method", json!("post")),
            broken("/request/postData", json!(null)),
            broken("/request/postData", json!({"mimeType": "application/json"})),
            broken("/request/postData/mimeType", json!("text/plain")),
            broken(
                "/request/postData/text",
                json!("{\"_apicity_placeholder\":{\"bytes\":3}}"),
            ),
            broken("/startedDateTime", json!(5)),
            broken("/_apicity", json!(null)),
            broken("/_apicity", json!({"pollRepeat": "3"})),
        ],
    );
}

/// The answers wrong requests get: most work, so the schema is what refuses
/// them, and some are refused in words that name a field.
fn judged(url: &str, bodies: Vec<Value>) -> Vec<Value> {
    let refusal = |field: &str| json!({"error": {"message": format!("{field} is not allowed")}});
    let answer = |(index, body): (usize, Value)| {
        let field = body
            .as_object()
            .and_then(|body| body.keys().next().cloned());
        match index % 4 {
            3 => exchange(url, Some(body), 422, refusal(&field.unwrap_or_default())),
            _ => exchange(url, Some(body), 200, json!({"ok": true})),
        }
    };
    bodies.into_iter().enumerate().map(answer).collect()
}

/// An endpoint's address with something in every placeholder.
fn address(endpoint: &EndpointSpec) -> String {
    let mut url = endpoint.full_url.replace("{query}", "");
    while let (Some(start), Some(end)) = (url.find('{'), url.find('}')) {
        url.replace_range(start..=end, "some");
    }
    format!("{} {url}", endpoint.method)
}

/// Every request schema of every provider, asked about the endpoint's own
/// full request and about many that are wrong in one place.
#[test]
fn every_schema_judges_the_same() {
    let mut turn = 0;
    let mut cases = Vec::new();
    for provider in apicity_spec::provider_names() {
        let mut files = Vec::new();
        for (endpoint, body) in bodies_named("full", provider) {
            turn += 1;
            // Such a request is a record of the call and not of what was sent.
            let meta = json!({
                "provider": provider,
                "endpoint": endpoint.dot_path,
                "method": endpoint.method,
                "outcome": "ok",
                "input": body,
            });
            let entries = judged(&address(endpoint), wrong_in_one_place(&body, turn));
            files.push(named(
                &format!("c/{}.har", files.len()),
                capture(meta, entries),
            ));
        }
        cases.push(with_files(
            line("har report c --json --no-baseline"),
            &files,
        ));
    }
    assert!(turn > 1_000, "most endpoints take a request: {turn}");
    ORACLE.assert_same_batched("every schema", cases);
}

fn har_files(folder: &Path, found: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(folder).expect("a readable folder").flatten() {
        let path = entry.path();
        match path.is_dir() {
            true => har_files(&path, found),
            false if path.extension().is_some_and(|name| name == "har") => found.push(path),
            false => {}
        }
    }
}

/// The recorded JSON requests, one for each address and model.
fn recorded_requests(provider: &str) -> Vec<(String, Value)> {
    let mut files = Vec::new();
    let folders = fs::read_dir(in_tests("recordings"))
        .expect("a readable folder")
        .flatten();
    for folder in folders {
        let name = folder.file_name().to_string_lossy().into_owned();
        if name
            .rsplit_once('_')
            .is_some_and(|(name, _)| name == provider)
        {
            har_files(&folder.path(), &mut files);
        }
    }
    files.sort();
    let mut seen = HashSet::new();
    let mut requests = Vec::new();
    for file in files {
        let text = fs::read_to_string(&file).expect("a readable recording");
        let har: Value = serde_json::from_str(&text).expect("a recording is JSON");
        for entry in har["log"]["entries"].as_array().into_iter().flatten() {
            let request = &entry["request"];
            let text = request["postData"]["text"].as_str().unwrap_or_default();
            let Ok(body @ Value::Object(_)) = serde_json::from_str::<Value>(text) else {
                continue;
            };
            let url = request["url"].as_str().unwrap_or_default();
            let target = format!("{} {url}", request["method"].as_str().unwrap_or_default());
            if seen.insert((target.clone(), body["model"].to_string())) {
                requests.push((target, body));
            }
        }
    }
    requests
}

/// The same with recorded requests, which know every variant of a schema
/// that is a choice between models.
#[test]
fn every_recorded_request_is_judged_the_same() {
    let mut turn = 0;
    let mut cases = Vec::new();
    for provider in [
        "kie",
        "openai",
        "xai",
        "elevenlabs",
        "alibaba",
        "anthropic",
        "fireworks",
    ] {
        let mut files = Vec::new();
        for (target, body) in recorded_requests(provider) {
            turn += 1;
            let entries = judged(&target, wrong_in_one_place(&body, turn));
            files.push(named(
                &format!("c/{}.har", files.len()),
                recording(provider, entries),
            ));
        }
        for form in ["--json", ""] {
            cases.push(with_files(
                line(&format!("har report c --no-baseline {form}")),
                &files,
            ));
        }
    }
    assert!(turn > 200, "enough different requests are recorded: {turn}");
    ORACLE.assert_same_batched("recorded requests", cases);
}
