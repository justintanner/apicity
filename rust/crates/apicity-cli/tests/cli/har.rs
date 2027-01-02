//! Tier 3, differential: recordings of calls (`--capture-har`,
//! `APICITY_HAR_CAPTURE`) and the commands over them (`har list`, `show`,
//! `scrub`).
//!
//! Every call goes to a real local server, and the files each CLI leaves are
//! compared member by member; what is normalised in them is listed in
//! `common/recordings.rs`.

#![cfg(unix)]

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::sync::Arc;

use crate::common;
use base64::Engine;
use common::calls::{to_server, Call, NamedResponder};
use common::oracle::Oracle;
use common::server::{Answer, Pace, Seen};
use common::sweep::Swept;
use common::vectors::{
    calls_named, loose_headers, ordinary_answer, recorded, unwelcome_answers, with_credentials,
    LOOKS_TWO_THINGS_UP,
};
use common::{both_forms, case, line, repo_root, Case};
use serde_json::json;

static ORACLE: Oracle = Oracle::new(module_path!());

fn captured(call: Swept) -> Swept {
    Swept {
        case: recorded(call.case),
        ..call
    }
}

#[test]
fn every_endpoint_is_recorded_the_same() {
    let calls = calls_named("full", &[ordinary_answer()]);
    ORACLE.assert_same_sweep("recorded calls", calls.into_iter().map(captured).collect());
}

#[test]
fn every_endpoint_records_an_unwelcome_answer_the_same() {
    let calls = calls_named("min", &unwelcome_answers())
        .into_iter()
        .map(captured)
        .collect();
    ORACLE.assert_same_sweep_except("recorded failures", calls, &[LOOKS_TWO_THINGS_UP]);
}

fn chat() -> Case {
    to_server(line(
        "openai v1.chat.completions --method POST --capture-har all",
    ))
    .env("OPENAI_API_KEY", "sk-test")
}

fn ask(body: &str) -> Case {
    chat().arg("--data").arg(body)
}

fn models() -> Case {
    to_server(line("openai v1.models --method GET --capture-har all"))
        .env("OPENAI_API_KEY", "sk-test")
}

/// Bytes with no pattern a rule could shorten.
fn noise(length: usize) -> Vec<u8> {
    let mut state: u32 = 7;
    (0..length)
        .map(|_| {
            state = state.wrapping_mul(1_103_515_245).wrapping_add(12_345);
            (state >> 16) as u8
        })
        .collect()
}

fn base64(length: usize) -> String {
    base64::engine::general_purpose::STANDARD.encode(noise(length))
}

fn events(count: usize, filler: &str) -> String {
    let frame = |index: usize| {
        format!("data: {{\"choices\":[{{\"delta\":{{\"content\":\"{index} {filler}\"}}}}]}}\n\n")
    };
    let end = "data: {\"choices\":[],\"usage\":{\"total_tokens\":3}}\n\ndata: [DONE]\n\n";
    (0..count).map(frame).chain([end.to_string()]).collect()
}

fn stream(body: &str) -> Answer {
    Answer::new(200, "text/event-stream; charset=utf-8", body.as_bytes())
}

/// Answers that a recording must shorten, replace or mark as cut.
fn awkward_answers() -> Vec<Answer> {
    let long_text = "word ".repeat(80_000);
    let long_json = json!({"text": long_text}).to_string();
    let media_json = json!({"url": format!("data:image/png;base64,{}", base64(3000))}).to_string();
    let filler = "é".repeat(400);
    vec![
        Answer::json(&long_json),
        Answer::json(&media_json),
        Answer::json(&json!({"b64_json": base64(300_000)}).to_string()),
        Answer::new(200, "text/plain", long_text.as_bytes()),
        Answer::new(200, "text/plain", b"\xEF\xBB\xBFwith a mark"),
        Answer::new(200, "text/plain", b"not utf-8: \xff\xfe"),
        Answer::new(200, "image/png", &noise(500)),
        Answer::new(200, "", b"no type"),
        Answer::new(200, "application/problem+json; charset=utf-8", b"{\"cut\": "),
        Answer::new(200, "application/jsonl", b"{\"a\":1}\n{\"b\":2}\n"),
        Answer::new(204, "", b""),
        Answer::json("{\"n\":1.50,\"10\":1,\"2\":2,\"big\":12345678901234567890}"),
        Answer::json("{\"api_key\":\"sk-live\",\"url\":\"https://x.s3.amazonaws.com/a?X-Amz-Signature=abc&b=1\"}")
            .header("set-cookie", "a=b; Path=/")
            .header("x-request-id", "req-1")
            .header("x-twice", "one")
            .header("x-twice", "two"),
        Answer::json("{\"a\":1}").pace(Pace::BrokenOff),
        Answer::json(&long_json).pace(Pace::BrokenOff),
        Answer::new(200, "text/plain", b"half of a text").pace(Pace::BrokenOff),
        Answer::json("{}").pace(Pace::Dropped),
        stream(&events(3, "x")),
        stream(&events(900, &filler)),
        stream(&events(3, "x")).pace(Pace::BrokenOff),
        stream(&events(3, "x").replace("usage", "used")),
        stream("data: {\"choices\":[]}"),
        stream("event: ping\ndata: {\"type\":\"ping\"}\n\n: comment\n\n"),
        stream(""),
        stream("{\"not\":\"a stream\"}"),
        Answer::json(&long_json).gzipped(),
    ]
}

#[test]
fn awkward_answers_are_recorded_the_same() {
    let plain = awkward_answers()
        .into_iter()
        .map(|answer| Call::new(models(), answer));
    let streamed = awkward_answers()
        .into_iter()
        .map(|answer| Call::new(ask(r#"{"model":"m","stream":true,"messages":[]}"#), answer));
    ORACLE.assert_same_calls("awkward answers", plain.chain(streamed).collect());
}

#[test]
fn awkward_requests_are_recorded_the_same() {
    let image = |size: usize| {
        let url = format!("data:image/png;base64,{}", base64(size));
        json!({"model": "m", "messages": [{"role": "user", "content": [{"image_url": url}]}]})
    };
    let bodies = [
        json!({"model": "m", "prompt": "word ".repeat(80_000)}),
        image(3000),
        image(400_000),
        json!({"model": "m", "a": base64(300_000), "text": "word ".repeat(80_000)}),
        json!({"api_key": "sk-live", "password": "p", "10": 1, "2": 2, "f": 1.5e300}),
        json!({"type": "Buffer", "data": noise(2000)}),
        json!([]),
        json!("text"),
    ];
    let answer = || Answer::json("{\"ok\":true}");
    let mut calls: Vec<Call> = bodies
        .iter()
        .map(|body| {
            let file = "work/body.json";
            let call = chat()
                .arg("--data-file")
                .arg("body.json")
                .file(file, &body.to_string());
            Call::new(call, answer())
        })
        .collect();
    let upload = |fields: &str| {
        to_server(line("openai v1.files --method POST --capture-har all"))
            .env("OPENAI_API_KEY", "sk-test")
            .bytes_file("work/clip.png", &noise(3000))
            .arg("--data")
            .arg(fields)
    };
    calls.extend(
        [
            r#"{"purpose":"batch","file":{"$file":"clip.png"}}"#,
            r#"{"purpose":"two\nlines\r\nof text","file":{"$file":"clip.png","filename":"a \"b\".png"}}"#,
        ]
        .map(|fields| Call::new(upload(fields), answer())),
    );
    ORACLE.assert_same_calls("awkward requests", calls);
}

#[test]
fn a_call_that_never_got_an_answer_is_recorded_the_same() {
    let silent = Answer::json("{}").pace(Pace::Silent);
    let refused = |case: Case| Call::new(case, Answer::json("{}"));
    let nowhere = |command: &str| line(command).env("OPENAI_API_KEY", "sk-test");
    ORACLE.assert_same_calls(
        "calls without an answer",
        vec![
            Call::new(models().arg("--timeout").arg("300"), silent.clone()),
            Call::new(ask("{\"model\":\"m\"}").arg("--timeout").arg("300"), silent),
            refused(nowhere(
                "openai v1.models --method GET --capture-har all --verbose --base-url http://127.0.0.1:9",
            )),
            refused(nowhere(
                "openai v1.models --method GET --capture-har all --verbose --base-url nonsense",
            )),
            refused(nowhere(
                "openai v1.models --method GET --capture-har all --verbose --base-url ftp://127.0.0.1",
            )),
            refused(nowhere(
                "openai v1.models --method GET --capture-har all --base-url http://user:pass@127.0.0.1:9",
            )),
            refused(nowhere("openai v1.models --method GET --base-url http://user@127.0.0.1:9")),
            refused(nowhere("openai v1.models --method GET --base-url http://:pass@127.0.0.1:9")),
        ],
    );
}

/// A key with a line break is refused before there is a request to record. One
/// `fetch` cannot turn into a header ends the capture, not the call.
#[test]
fn a_key_no_header_can_carry_is_recorded_the_same() {
    let with_key = |key: &str| {
        let command = "elevenlabs v1.models --method GET --capture-har all --verbose";
        let case = to_server(line(command)).env("ELEVENLABS_API_KEY", key);
        Call::new(case, Answer::json("{}"))
    };
    ORACLE.assert_same_calls(
        "keys no header can carry",
        ["two\nlines", "\u{65e5}\u{672c}"].map(with_key).to_vec(),
    );
}

/// Hand-written drivers (S3, B2, Polymarket) follow the same capture rule:
/// a line break is refused before `fetch` and recorded as a local failure,
/// while a header value/name or credentialed URL that `fetch` refuses ends
/// the capture with no recording, and valid values are recorded.
#[test]
fn hand_written_drivers_record_refused_and_valid_headers_the_same() {
    let s3_case = |command: &str, data: &str| {
        let case = with_credentials(to_server(line(command)), "s3")
            .arg("--data")
            .arg(data);
        Call::new(case, Answer::new(200, "", b"")).loose(loose_headers("s3"))
    };
    let b2_case = |data: &str| {
        let case = with_credentials(
            to_server(line(
                "b2 buckets.putCors --method PUT --capture-har all --verbose",
            )),
            "b2",
        )
        .arg("--data")
        .arg(data);
        Call::new(case, Answer::new(200, "", b"")).loose(loose_headers("b2"))
    };
    let poly_case = |data: &str| {
        let case = with_credentials(
            line("polymarket clob.auth.apiKey --method POST --capture-har all --verbose"),
            "polymarket",
        )
        .arg("--data")
        .arg(data);
        Call::new(case, Answer::json("{}"))
    };
    let s3_cred_url = Call::new(
        line("s3 buckets.list --method GET --capture-har all --verbose")
            .env("S3_ACCESS_KEY_ID", "AKIAFAKE")
            .env("S3_SECRET_ACCESS_KEY", "fake/secret")
            .env("S3_ENDPOINT", "http://user:pass@127.0.0.1:9"),
        Answer::new(200, "", b""),
    );
    ORACLE.assert_same_calls(
        "hand-written driver headers",
        vec![
            s3_case(
                "s3 buckets.putPublicAccessBlock --method PUT --capture-har all --verbose",
                r#"{"bucket":"b","body":"x","checksumAlgorithm":"中"}"#,
            ),
            s3_case(
                "s3 buckets.putPublicAccessBlock --method PUT --capture-har all --verbose",
                r#"{"bucket":"b","body":"x","checksumAlgorithm":"CRC32"}"#,
            ),
            s3_case(
                "s3 buckets.putPublicAccessBlock --method PUT --capture-har all --verbose",
                r#"{"bucket":"b","body":"x","checksumAlgorithm":"two\nlines"}"#,
            ),
            s3_case(
                "s3 objects.put --method PUT --capture-har all --verbose",
                r#"{"bucket":"b","key":"k","body":"x","metadata":{"bad name":"v"}}"#,
            ),
            s3_cred_url,
            b2_case(r#"{"bucket":"b","body":"x","expectedBucketOwner":"中"}"#),
            b2_case(r#"{"bucket":"b","body":"x","expectedBucketOwner":"123456789012"}"#),
            poly_case(r#"{"address":"中","signature":"s","timestamp":"1"}"#),
            poly_case(
                r#"{"address":"0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266","signature":"s","timestamp":"1"}"#,
            ),
        ],
    );
}

#[test]
fn a_call_refused_before_it_is_sent_is_recorded_the_same() {
    let paid = || {
        to_server(line("kie api.v1.jobs.createTask --capture-har all --data"))
            .arg(r#"{"model":"nano-banana-2","input":{"prompt":"a cat"}}"#)
            .env("KIE_API_KEY", "k")
            .arg("--paygate-secret-file")
            .arg("secret")
    };
    let answer = || Answer::json("{\"code\":200}");
    ORACLE.assert_same_calls(
        "refused calls",
        both_forms(vec![
            paid(),
            paid().file("work/secret", "s3cret"),
            paid().file("work/secret", ""),
            paid()
                .file("work/secret", "s3cret")
                .arg("--otp")
                .arg("nonsense"),
        ])
        .into_iter()
        .map(|case| Call::new(case, answer()))
        .collect(),
    );
}

#[test]
fn the_capture_settings_mean_the_same() {
    let answer = || Answer::json("{\"ok\":true}");
    let bare = || to_server(line("openai v1.models --method GET")).env("OPENAI_API_KEY", "sk-test");
    let failing = |case: Case| Call::new(case, Answer::status_json(500, "{\"error\":\"no\"}"));
    let working = |case: Case| Call::new(case, answer());
    let mode = |mode: &str| bare().arg("--capture-har").arg(mode);
    ORACLE.assert_same_calls(
        "capture settings",
        vec![
            working(bare()),
            working(mode("failures")),
            failing(mode("failures")),
            failing(mode("failures").arg("--verbose")),
            failing(mode("off").env("APICITY_HAR_CAPTURE", "all")),
            working(mode("sometimes")),
            working(bare().env("APICITY_HAR_CAPTURE", "sometimes")),
            working(bare().env("APICITY_HAR_CAPTURE", "")),
            working(
                bare()
                    .env("APICITY_HAR_CAPTURE", "all")
                    .env("APICITY_HAR_DIR", ""),
            ),
            working(mode("all").env("APICITY_HAR_DIR", "deep/er")),
            working(mode("all").tty()),
            working(mode("all").arg("--verbose").tty()),
            working(mode("all").arg("--quiet")),
            working(mode("all").arg("--json").arg("--quiet")),
            working(
                mode("all")
                    .env("APICITY_HAR_DIR", "taken")
                    .file("work/taken", "a file"),
            ),
            working(
                mode("all")
                    .env("APICITY_HAR_DIR", "har")
                    .file("work/har/index.jsonl", "not json\n"),
            ),
            working(
                mode("all")
                    .env("APICITY_HAR_DIR", "har")
                    .file("work/har/index.jsonl", "{\"ts\":1}\n")
                    .arg("--verbose"),
            ),
            working(
                mode("all")
                    .env("APICITY_HAR_DIR", "locked")
                    .arrange(|root| {
                        fs::create_dir(root.join("work/locked")).expect("can be made");
                        fs::set_permissions(
                            root.join("work/locked"),
                            fs::Permissions::from_mode(0o500),
                        )
                        .expect("a settable mode");
                    }),
            ),
            working(line("commands --capture-har all")),
        ],
    );
}

#[test]
fn a_saved_result_and_its_recording_agree() {
    let picture = Answer::json(r#"{"data":[{"url":"{server}/media/a.png"}]}"#);
    let respond = move |seen: &Seen| match seen.path().starts_with("/media/") {
        true => Answer::new(200, "image/png", b"\x89PNG\r\n\x1a\n picture"),
        false => {
            let host = seen.header("host").unwrap_or_default();
            let body = String::from_utf8_lossy(&picture.body)
                .replace("{server}", &format!("http://{host}"));
            Answer::json(&body)
        }
    };
    let draw = || {
        to_server(line(
            "openai v1.images.generations --capture-har all --verbose --data",
        ))
        .arg(r#"{"model":"m","prompt":"p"}"#)
        .env("OPENAI_API_KEY", "sk-test")
    };
    let respond = NamedResponder::new("saved_result_media", Arc::new(respond));
    ORACLE.assert_same_calls(
        "saved results",
        vec![
            Call::with(draw(), respond.clone()),
            // The call worked and its picture cannot be saved: the recording
            // is named twice, as the call ends and as the command fails.
            Call::with(
                draw()
                    .arg("--output-dir")
                    .arg("taken")
                    .file("work/taken", "a file"),
                respond,
            ),
        ],
    );
}

fn row(ts: &str, id: &str, provider: &str, outcome: &str, file: &str) -> String {
    json!({
        "ts": ts, "callId": id, "provider": provider, "endpoint": "v1.x",
        "outcome": outcome, "status": 200, "file": file, "context": {"argv": []},
    })
    .to_string()
}

fn index() -> String {
    [
        row("2026-12-01T00:00:00.000Z", "a", "openai", "ok", "openai/a.har"),
        row("2026-12-03T00:00:00.000Z", "b", "fal", "provider_error", "fal/b.har"),
        row("2026-12-02T12:00:00.000Z", "c", "fal", "ok", "../c.har"),
        "  ".to_string(),
        r#"{"ts":"when","callId":"d","provider":"x","endpoint":"e","outcome":"ok","file":"d.har"}"#
            .to_string(),
        r#"{"ts":"2026-12-04","callId":"e","provider":"x","endpoint":"e","outcome":"ok","status":null,"file":"e.har"}"#
            .to_string(),
    ]
    .join("\n")
}

fn with_library(case: Case) -> Case {
    let recording = json!({"log": {
        "version": "1.2",
        "_apicity": {"provider": "openai", "input": {"api_key": "sk-1"}, "outcome": "ok"},
        "entries": [{
            "request": {
                "method": "POST",
                "url": "https://api.openai.com/v1/x?a=1",
                "headers": [{"name": "Authorization", "value": "Bearer sk-1"}],
                "queryString": [],
                "postData": {"mimeType": "application/json", "text": "{\"password\":\"p\"}"},
            },
            "response": {"status": 200, "content": {"size": 2, "text": "{}"}},
            "_apicity": {"kind": "http", "role": "create", "pollRepeat": 2},
        }],
    }});
    case.file("work/har/index.jsonl", &index())
        .file("work/har/openai/a.har", &recording.to_string())
        .env("APICITY_HAR_DIR", "har")
}

#[test]
fn har_list_is_the_same() {
    let commands = [
        "har list",
        "har list --json",
        "har list --failures",
        "har list --provider fal",
        "har list --provider=nobody",
        "har list --since 2026-12-02",
        "har list --since 2026-12-02T12:00:00.000Z --provider fal --failures",
        "har list --since 2026-12-02T12:00",
        "har list --since=2026-12-03T07:00:00+07:00",
        "har list --since yesterday",
        "har list --since 12/2/2026",
        "har list --since dec-2-2026",
        "har list --since 2026-12-02T1200",
        "har list --since 2026-12-02t12:00:00+0000",
        "har list --since",
        "har list --since= x",
        "har list --dir har",
        "har list --dir nowhere",
        "har list --dir har/openai/a.har",
        "har list extra",
        "har list --bogus",
        "har list --json=1",
        "har list --failures --bodies",
        "har list -v",
    ];
    let mut cases: Vec<Case> = commands
        .iter()
        .map(|command| with_library(line(command)))
        .collect();
    cases.push(line("har list"));
    for spaced in [
        "2026-12-02 12:00",
        "Dec 2 2026 12:00 UTC",
        "2 Dec",
        "2026-12-02 noon",
        " ",
    ] {
        cases.push(with_library(line("har list --since").arg(spaced)));
    }
    for broken in ["{", "null", "7", "{\"ts\":\"x\"}", "[]"] {
        cases.push(line("har list").file("home/.config/apicity/har/index.jsonl", broken));
    }
    cases.push(line("har list").env("APICITY_HAR_CAPTURE", "mistyped"));
    let calls = both_forms(cases)
        .into_iter()
        .map(|case| Call::new(case, Answer::json("{}")));
    ORACLE.assert_same_calls("har list", calls.collect());
}

#[test]
fn har_show_and_scrub_are_the_same() {
    let commands = [
        "har",
        "har nonsense",
        "har --json",
        "har show",
        "har show a",
        "har show a --json",
        "har show a --bodies",
        "har show openai/a.har",
        "har show har/openai/a.har",
        "har show b",
        "har show c",
        "har show missing",
        "har show a b",
        "har show a --failures",
        "har show a --dir nowhere",
        "har scrub",
        "har scrub har/openai/a.har",
        "har scrub --check har/openai/a.har",
        "har scrub --check har/openai/a.har har/index.jsonl",
        "har scrub har/openai/a.har missing.har",
        "har scrub --dir har a",
        "har scrub har",
    ];
    let mut cases: Vec<Case> = commands
        .iter()
        .map(|command| with_library(line(command)))
        .collect();
    let shapes = [
        "",
        "null",
        "7",
        "[]",
        "{}",
        r#"{"log":null}"#,
        r#"{"log":{}}"#,
        r#"{"log":7}"#,
        r#"{"log":{"entries":[]}}"#,
        r#"{"log":{"entries":{}}}"#,
        r#"{"log":{"entries":[{}]}}"#,
        r#"{"log":{"entries":[{"request":{"url":"nonsense","queryString":[]}}]}}"#,
        r#"{"log":{"entries":[{"request":{"url":"https://a.b/c?d=1"},"response":{}}]}}"#,
        r#"{"log":{"_apicity":null,"entries":[],"10":1,"2":2}}"#,
        r#"{"log":{"_apicity":{"input":null,"error":{"message":"Bearer sk-1"}},"entries":[]}}"#,
    ];
    for shape in shapes {
        for command in [
            "har show x.har",
            "har scrub x.har",
            "har scrub --check x.har",
        ] {
            cases.push(line(command).file("work/x.har", shape));
        }
    }
    cases.push(case(&["har", "scrub", ""]));
    let calls = both_forms(cases)
        .into_iter()
        .map(|case| Call::new(case, Answer::json("{}")));
    ORACLE.assert_same_calls("har show and scrub", calls.collect());
}

/// Every recording of the repository, by its full path.
fn repository_recordings() -> Vec<String> {
    let mut files: Vec<String> = Vec::new();
    let mut folders = vec![repo_root().join("tests/recordings")];
    while let Some(folder) = folders.pop() {
        for entry in fs::read_dir(&folder).expect("a readable folder").flatten() {
            let path = entry.path();
            if path.is_dir() {
                folders.push(path);
            } else if path.extension().is_some_and(|kind| kind == "har") {
                files.push(path.to_string_lossy().into_owned());
            }
        }
    }
    files.sort();
    assert!(
        files.len() > 500,
        "the recordings must be there, found {}",
        files.len()
    );
    files
}

/// The repository's own recordings are real answers of every provider: the
/// hardest files there are to scrub alike. `show --bodies` prints all of a
/// recording's scrubbed content and writes nothing.
#[test]
fn every_repository_recording_is_shown_the_same() {
    let cases = repository_recordings()
        .iter()
        .map(|file| case(&["har", "show", file, "--bodies", "--json"]))
        .collect::<Vec<Case>>();
    ORACLE.assert_same_batched("the repository's recordings", cases);
}

#[test]
fn every_repository_recording_scrubs_the_same() {
    let cases = repository_recordings()
        .chunks(40)
        .map(|files| {
            let command = line("har scrub --check --json");
            files.iter().fold(command, |case, file| case.arg(file))
        })
        .collect::<Vec<Case>>();
    ORACLE.assert_same_batched("the repository's recordings, checked", cases);
}
