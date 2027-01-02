//! Tier 3, differential: what the vitest files of the `har` commands and of
//! the pay gate check, asked of both command lines with the vitest test's own
//! input. `rust/suite/maps/s6c.tsv` says which case stands for which test.

#![cfg(unix)]

use std::fs;
use std::os::unix::fs::symlink;
use std::path::Path;

use crate::common;
use apicity_core::{Call as CoreCall, Context, Input};
use base64::Engine;
use common::calls::{to_server, Call};
use common::corpora::{at_time, capture, changed, exchange, recording, with_files, without};
use common::oracle::Oracle;
use common::server::{always, Answer, Pace, Server};
use common::sweep::Swept;
use common::tokens::{
    changed as with_field, grant, grant_payload, now_seconds, otp, otp_payload, request_hash,
    SECRET,
};
use common::vectors::{calls_named, ordinary_answer, with_credentials, LOOKS_TWO_THINGS_UP};
use common::{case, line, repo_root, run_in, Case, Cli, Sandbox};
use serde_json::{json, Value};

static ORACLE: Oracle = Oracle::new(module_path!());

const MODE: &str = "APICITY_HAR_CAPTURE";
const DIR: &str = "APICITY_HAR_DIR";

fn ok() -> Answer {
    Answer::json(r#"{"ok":true}"#)
}

fn openai(command: &str) -> Case {
    to_server(line(command)).env("OPENAI_API_KEY", "sk-test-key")
}

/// A recorded call that sends no body.
fn read() -> Case {
    openai("openai v1.models --method GET --capture-har all")
}

/// A recorded call that sends `body`, which is too long for an argument.
fn send(body: &Value) -> Case {
    openai("openai v1.chat.completions --method POST --capture-har all --data-file body.json")
        .file("work/body.json", &body.to_string())
}

fn events(text: &str) -> Answer {
    Answer::new(200, "text/event-stream", text.as_bytes())
}

/// An answer that breaks off after `arrived`: the server sends one half.
fn cut(kind: &str, arrived: &str) -> Answer {
    let whole = format!("{arrived}{}", " ".repeat(arrived.len()));
    Answer::new(200, kind, whole.as_bytes()).pace(Pace::BrokenOff)
}

// ---- cli-har ----------------------------------------------------------------

#[test]
fn har_capture_obeys_the_flag_before_the_variable() {
    let bare = || openai("openai v1.models --method GET");
    let flag = |flag: &str| bare().arg(flag);
    let works = |case: Case| Call::new(case, ok());
    let fails = |case: Case| Call::new(case, Answer::status_json(403, r#"{"error":"no"}"#));
    ORACLE.assert_same_calls(
        "capture flags",
        vec![
            works(bare()),
            works(flag("--capture-har")),
            works(flag("--capture-har").arg("failures")),
            fails(flag("--capture-har").arg("failures")),
            works(flag("--capture-har=all")),
            works(flag("--capture-har=off")),
            works(bare().env(MODE, "failures").env(DIR, "captures")),
            fails(bare().env(MODE, "failures").env(DIR, "captures")),
            works(bare().env(MODE, "off")),
            works(flag("--capture-har=all").env(MODE, "off")),
            works(bare().env(MODE, "typo")),
        ],
    );
}

#[test]
fn har_capture_is_refused_where_nothing_is_called() {
    let commands = ["commands", "describe", "providers", "doctor"];
    ORACLE.assert_same(
        "capture flags on other commands",
        commands
            .iter()
            .map(|command| case(&[command, "--capture-har=all"]))
            .collect(),
    );
}

/// The four ways a call can end, each with a key in its body. The refusal is
/// xAI's own, made before anything is sent.
#[test]
fn har_capture_tells_the_four_outcomes_apart() {
    let film = |seconds: u32, origin: &str| {
        let body = json!({
            "model": "grok-imagine-video", "prompt": "A red panda waves once.",
            "reference_images": [{"url": "https://example.com/panda.png"}],
            "duration": seconds, "api_key": "fake-body-secret",
        });
        line("xai v1.videos.generations --capture-har --verbose --base-url")
            .arg(origin)
            .arg("--data")
            .arg(&body.to_string())
            .env("XAI_API_KEY", "fake-secret")
            .env(DIR, "captures")
    };
    let refused = Answer::status_json(403, r#"{"error":"provider refusal"}"#);
    ORACLE.assert_same_calls(
        "recorded outcomes",
        vec![
            Call::new(film(8, "{server}"), Answer::json(r#"{"data":[]}"#)),
            Call::new(film(8, "{server}"), refused),
            Call::new(film(12, "{server}"), ok()),
            Call::new(film(8, "http://127.0.0.1:9"), ok()),
        ],
    );
}

/// The same of a GET. The package refuses an address with a step up in it.
#[test]
fn har_capture_tells_the_four_outcomes_of_a_read_apart() {
    let models = |origin: &str| {
        line("openai v1.models --method GET --capture-har --base-url")
            .arg(origin)
            .env("OPENAI_API_KEY", "fake-secret")
            .env(DIR, "captures")
    };
    let quota = line("zaicoding api.monitor.usage.quota.limit --capture-har")
        .arg("--base-url")
        .arg("http://127.0.0.1:9/a/../b")
        .env("ZAI_CODING_PLAN_API_KEY", "fake-secret")
        .env(DIR, "captures");
    let refused = Answer::status_json(403, r#"{"error":"provider refusal"}"#);
    ORACLE.assert_same_calls(
        "recorded outcomes of a read",
        vec![
            Call::new(models("{server}"), Answer::json(r#"{"data":[]}"#)),
            Call::new(models("{server}"), refused),
            Call::new(quota, ok()),
            Call::new(models("http://127.0.0.1:9"), ok()),
        ],
    );
}

const DIRTY: &str = "work/captures/openai/v1.models/dirty.har";

/// Two captures, a good one and a failed one; a key was added to the first.
fn with_captures(case: Case) -> Case {
    let row = |id: &str, outcome: &str, status: u16| {
        json!({
            "ts": "2026-12-01T00:00:00.000Z", "callId": id, "provider": "openai",
            "endpoint": "v1.models", "outcome": outcome, "status": status,
            "file": format!("openai/v1.models/{id}.har"), "context": {"argv": []},
        })
    };
    let file = |outcome: &str, status: u16, key: &str| {
        let entry = exchange(
            "GET https://api.openai.com/v1/models",
            None,
            status,
            json!({"data": []}),
        );
        let headers = json!([{"name": "Authorization", "value": format!("Bearer {key}")}]);
        let meta = json!({"provider": "openai", "endpoint": "v1.models", "outcome": outcome});
        capture(meta, vec![changed(entry, &[("/request/headers", headers)])])
    };
    let index = format!(
        "{}\n{}\n",
        row("dirty", "ok", 200),
        row("failed", "provider_error", 403)
    );
    case.file("work/captures/index.jsonl", &index)
        .file(DIRTY, &file("ok", 200, "dirty-secret"))
        .file(
            "work/captures/openai/v1.models/failed.har",
            &file("provider_error", 403, "***"),
        )
}

#[test]
fn har_files_are_listed_shown_and_scrubbed() {
    let commands = [
        "har list --dir captures --failures --provider openai --since 2000-01-01 --json",
        "har list --dir captures --json",
        "har show dirty --dir captures --json",
        "har show captures/openai/v1.models/dirty.har --bodies --json",
        "har scrub captures/openai/v1.models/dirty.har --check",
        "har scrub captures/openai/v1.models/dirty.har",
        // The one a scrub has been over already.
        "har scrub captures/openai/v1.models/failed.har --check",
    ];
    let calls = commands.map(|command| Call::new(with_captures(line(command)), ok()));
    ORACLE.assert_same_calls("captures on disk", calls.to_vec());
}

// ---- har-capture ------------------------------------------------------------

#[test]
fn har_capture_keeps_no_key_of_the_request() {
    // The signed address is the file to fetch: it is sent as it is.
    let signed = "https://files.example/a?X-Amz-Signature=fake-presign";
    let body =
        json!({"model": "m", "prompt": "hello", "signature": "input-secret", "file": signed});
    let answer = Answer::json(r#"{"state":"pending"}"#).header("set-cookie", "secret=cookie");
    ORACLE.assert_same_calls(
        "a recorded request",
        vec![Call::new(send(&body).env(DIR, "captures"), answer)],
    );
}

/// An object put in a bucket: the one call whose body has any type.
fn put(kind: &str, body: &str) -> Case {
    let object = json!({"bucket": "b", "key": "k", "body": body, "contentType": kind});
    line("s3 objects.put --capture-har all --data-file body.json")
        .file("work/body.json", &object.to_string())
        .env("S3_ACCESS_KEY_ID", "AKIAFAKE")
        .env("S3_SECRET_ACCESS_KEY", "fake/secret")
        .env("S3_ENDPOINT", "{server}")
}

#[test]
fn har_bodies_over_the_limit_leave_a_placeholder() {
    let long = "plain words, ".repeat(25_000);
    let calls = ["text/plain", "application/octet-stream"].map(|kind| {
        Call::new(put(kind, &long), Answer::new(200, kind, long.as_bytes()))
            .loose(common::vectors::loose_headers("s3"))
    });
    ORACLE.assert_same_calls("bodies over the limit", calls.to_vec());
}

/// The type of a body is its media type, whatever a parameter says.
#[test]
fn har_bodies_take_no_type_from_a_parameter() {
    let forms = ["xmlX", "jsonX", "textX"].map(|boundary| {
        let arrived = format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"password\"\r\n\r\n\
             LIVE-SECRET\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; \
             filename=\"a.png\"\r\nContent-Type: image/png\r\n\r\nRAWFILEBYTES"
        );
        let kind = format!("multipart/form-data; boundary={boundary}");
        Call::new(read(), cut(&kind, &arrived))
    });
    let sent = [
        "multipart/form-data; boundary=xmlX",
        "image/png; name=a.json",
    ]
    .map(|kind| {
        Call::new(put(kind, "LIVE-SECRET not a form"), ok())
            .loose(common::vectors::loose_headers("s3"))
    });
    ORACLE.assert_same_calls(
        "bodies with a parameter",
        forms.into_iter().chain(sent).collect(),
    );
}

/// Each of these scrubbing rules reads a whole document, so one that was cut
/// would pass them all.
#[test]
fn har_bodies_that_break_off_keep_no_secret() {
    let fields = [
        r#""api_key":"LIVE-SECRET-cut-in-tw"#,
        r#""api_key":"LIVE-SECRET\"#,
        r#""guestToken":"LIVE-SECRET-cut-in-tw"#,
        r#""create_api_key_id":"LIVE-SECRET-cut-in-tw"#,
        r#""checkpoint":{"url":"https://v3.fal.media/x.safetensors","signature":"LIVE-SECRET-cut-in-tw"#,
        r#""apiKeys":[{"key":"LIVE-SECRET-cut-in-tw"#,
        r#""guestToken":"LIVE-SECRET","a":"b"#,
    ];
    let shapes = [
        ("text/event-stream", "data: {\"a\":1}\n\ndata: {"),
        ("application/json", "{"),
        ("text/plain", "{"),
        ("text/plain", "data: {\"a\":1}\n\ndata: {"),
        ("text/plain", "event: x\ndata: {"),
        ("text/plain", ")]}'\n{"),
        ("text/plain", "{\"a\":1}\n{"),
        ("text/html", "<pre>{"),
        ("application/xml", "<a>{"),
    ];
    let calls = fields.iter().flat_map(|field| {
        shapes.map(|(kind, before)| Call::new(read(), cut(kind, &format!("{before}{field}"))))
    });
    ORACLE.assert_same_calls("bodies that break off", calls.collect());
}

/// `--timeout` is how the program ends a call, also one whose answer has
/// begun and never ends.
#[test]
fn har_capture_ends_with_the_time_limit() {
    let begun = Answer::json(r#"{"partial":"#).pace(Pace::Open);
    let late = read().arg("--timeout").arg("700");
    ORACLE.assert_same_calls("an answer without an end", vec![Call::new(late, begun)]);
}

/// The bytes the vitest test makes its media of.
fn picture() -> Vec<u8> {
    (0..3000_usize).map(|at| (at % 256) as u8).collect()
}

fn base64(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

/// `text` with a line end after every 76 characters that fill a line.
fn wrapped(text: &str, end: &str) -> String {
    let lines = text.as_bytes().chunks(76);
    lines
        .map(|line| {
            let line = String::from_utf8_lossy(line).into_owned();
            match line.len() {
                76 => line + end,
                _ => line,
            }
        })
        .collect()
}

#[test]
fn har_input_loses_a_large_image_and_nothing_else() {
    let image: Vec<u8> = (0..1_200_000_u32).map(|at| (at % 251) as u8).collect();
    let url = format!("data:image/jpeg;base64,{}", base64(&image));
    let body = json!({
        "model": "gpt-5.6-sol", "max_output_tokens": 900,
        "input": [{"role": "user", "content": [
            {"type": "input_text", "text": "what is in this frame?"},
            {"type": "input_image", "image_url": url, "detail": "low"},
        ]}],
    });
    ORACLE.assert_same_calls("a large image", vec![Call::new(send(&body), ok())]);
    let file = left_by(send(&body), ok(), COMPLETIONS);
    assert!(file.contains("image/jpeg") && file.len() < 10_000);
    ORACLE.assert_same(
        "a large image scrubbed again",
        over_captures(&[file], &["har scrub --check --json {files}"]),
    );
}

/// Strings that are no media, or too short to matter, in one request.
#[test]
fn har_input_keeps_what_only_looks_like_media() {
    let words = "cat dog tree house ";
    let wide = "A".repeat(76);
    let values = json!({
        "a short data URL": format!("data:image/png;base64,{}", "A".repeat(100)),
        "a data URL at the cap": format!("data:,{}", "a".repeat(1018)),
        "base64 at the cap": "A".repeat(1024),
        "unpunctuated prose": words.repeat(100),
        "prose after data:": format!("data: {}", words.repeat(100)),
        "prose shaped like a data URL": format!("data:note, {}", words.repeat(100)),
        "prose with a slash and a comma": format!("data: a/b, {}", words.repeat(100)),
        "a word before a comma": format!("data:note,{}", "a".repeat(2000)),
        "a long URL": format!("https://example.com/{}", "a/".repeat(1000)),
        "words one to a line": "cat\ndog\ntree\nhouse\n".repeat(100),
        "ids one to a line": "123e4567-e89b-12d3-a456-426614174000\n".repeat(60),
        "paths one to a line": "packages/provider/har/src/capture\n".repeat(60),
        "lines of one width too short for a wrap": format!("{}\n", "A".repeat(59)).repeat(40),
        "lines of uneven width": format!("{wide}\n{}\n", "A".repeat(40)).repeat(20),
        "a last line longer than the rest":
            format!("{}{}", format!("{wide}\n").repeat(20), "A".repeat(80)),
        "base64 wrapped on spaces": format!("{wide} ").repeat(20),
    });
    ORACLE.assert_same_calls("no media", vec![Call::new(send(&values), ok())]);
}

/// Media in every spelling the program knows, in one request.
#[test]
fn har_input_loses_media_however_it_is_written() {
    let media = base64(&picture());
    let values = json!({
        "a data URL": format!("data:image/png;base64,{media}"),
        "bare base64": media,
        "base64 wrapped on line feeds": wrapped(&media, "\n"),
        "base64 wrapped on CRLF": wrapped(&media, "\r\n"),
        "base64 with a space after it": format!("{media} "),
        "base64 with a line end after it": format!("{media}\r\n"),
        "a data URL with a space in its parameters":
            format!("data:audio/webm; codecs=opus;base64,{media}"),
        "a data URL with only its flag": format!("data:base64,{media}"),
        "a data URL with a space before its flag": format!("data:audio/mpeg; base64,{media}"),
        "a data URL with a space before its type": format!("data: image/png;base64,{media}"),
        "a data URL with a space before it": format!(" data:image/png;base64,{media}"),
        "a data URL with a long header":
            format!("data:image/png;name={};base64,{media}", "a".repeat(1100)),
        "URL-safe base64": media.replace('+', "-").replace('/', "_"),
        "a data URL with parameters": format!("DATA:audio/mpeg;name=a.mp3;BASE64,{media}"),
        "a data URL with no media type": format!("data:;base64,{media}"),
        "a data URL that is not base64":
            format!("data:image/svg+xml,{}", "%3Csvg%3E".repeat(200)),
        "text in a data URL with no media type": format!("data:,{}", "a".repeat(2000)),
        "deep": [{"value": format!("data:image/png;base64,{media}")}],
    });
    ORACLE.assert_same_calls("media", vec![Call::new(send(&values), ok())]);
}

#[test]
fn har_input_that_is_one_value_is_kept_by_its_kind() {
    let media = format!("data:image/png;base64,{}", base64(&picture()));
    let plain = json!({
        "at": "2026-11-04T00:00:00.000Z",
        "earlier": {"_apicity_placeholder": {"sha256": "ab", "bytes": 3}},
        "count": 3, "on": true, "none": null,
    });
    // Bytes as JSON writes a Buffer: all of them, a part, and ten words.
    let all: Vec<usize> = (0..2000).map(|at| at % 256).collect();
    let buffer = |bytes: &[usize]| json!({"type": "Buffer", "data": bytes});
    let bytes = json!({
        "buffer": buffer(&all), "view": buffer(&all[100..1100]), "words": buffer(&all[..20]),
    });
    let keyed = json!({"api_key": "A".repeat(2000)});
    let bodies = [json!(media), plain, keyed, bytes];
    let calls = bodies.iter().map(|body| Call::new(send(body), ok()));
    ORACLE.assert_same_calls("inputs of one kind", calls.collect());
}

#[test]
fn har_capture_keeps_no_credential_of_a_form() {
    let form = "client_id=id&grant_type=refresh_token&refresh_token=LIVE-REFRESH-TOKEN\
                &client_secret=LIVE-CLIENT-SECRET";
    let tokens = r#"{"access_token":"LIVE-ACCESS-TOKEN","token_type":"bearer","expires_in":1}"#;
    let kind = "application/x-www-form-urlencoded";
    let posted = Call::new(put(kind, form), Answer::json(tokens));
    let grant = json!({
        "grant_type": "refresh_token", "refresh_token": "LIVE-REFRESH-TOKEN",
        "client_secret": "LIVE-CLIENT-SECRET",
    });
    let asked = line("dropbox oauth2.token --capture-har all --data")
        .arg(&grant.to_string())
        .env("DROPBOX_OAUTH_TOKEN", "test-key");
    ORACLE.assert_same_calls(
        "a form with credentials",
        vec![
            posted.loose(common::vectors::loose_headers("s3")),
            Call::new(asked, ok()),
        ],
    );
}

/// A capture from before forms were scrubbed, and what a scrub makes of it.
#[test]
fn har_scrub_finds_a_credential_in_an_old_form() {
    let old = |secret: &str| {
        let form = json!({
            "mimeType": "application/x-www-form-urlencoded",
            "text": format!("client_id=id&client_secret={secret}"),
        });
        let entry = exchange(
            "POST https://api.dropboxapi.com/oauth2/token",
            None,
            200,
            json!({}),
        );
        json!({"log": {
            "version": "1.2", "creator": {"name": "apicity", "version": "0"},
            "entries": [changed(entry, &[("/request/postData", form)])],
        }})
        .to_string()
    };
    let over = |command: &str, secret: &str| {
        Call::new(line(command).file("work/old.har", &old(secret)), ok())
    };
    ORACLE.assert_same_calls(
        "an old form",
        vec![
            over("har scrub --check old.har", "LIVE-CLIENT-SECRET"),
            over("har scrub old.har", "LIVE-CLIENT-SECRET"),
            over("har scrub --check old.har", "***"),
        ],
    );
}

// ---- recordings read again --------------------------------------------------

/// Sets every member called `name`, wherever it is.
fn set_all(value: &mut Value, name: &str, to: &Value) {
    match value {
        Value::Object(map) => {
            for (key, item) in map.iter_mut() {
                match key == name {
                    true => *item = to.clone(),
                    false => set_all(item, name, to),
                }
            }
        }
        Value::Array(items) => items.iter_mut().for_each(|item| set_all(item, name, to)),
        _ => {}
    }
}

fn har_files(folder: &std::path::Path) -> Vec<std::path::PathBuf> {
    let entries = fs::read_dir(folder).into_iter().flatten().flatten();
    entries
        .flat_map(|entry| match entry.path() {
            path if path.is_dir() => har_files(&path),
            path if path.extension().is_some_and(|kind| kind == "har") => vec![path],
            _ => Vec::new(),
        })
        .collect()
}

/// The recording the Rust program leaves of a call, with everything that
/// differs from run to run replaced. Both programs then read this one file.
fn left_by(call: Case, answer: Answer, address: &str) -> String {
    common::require_network_jail();
    let server = Server::start(always(answer));
    let sandbox = Sandbox::with_server(&server.origin());
    let run = run_in(Cli::Rust, &call, &sandbox);
    let files = har_files(&sandbox.root);
    assert_eq!(files.len(), 1, "one call leaves one recording: {run:?}");
    let text = fs::read_to_string(&files[0]).expect("a readable recording");
    let mut kept: Value = serde_json::from_str(&text).expect("a recording is JSON");
    let noon = json!("2026-12-20T12:00:00.000Z");
    for (name, to) in [
        ("startedAt", noon.clone()),
        ("startedDateTime", noon),
        ("callId", json!("call-1")),
        ("durationMs", json!(1)),
        ("time", json!(1)),
        ("wait", json!(1)),
        ("apicityVersion", json!("0.0.0")),
        ("cli", json!("0.0.0")),
        ("creator", json!({"name": "apicity", "version": "0.0.0"})),
        ("argv", json!([])),
        ("url", json!(address)),
    ] {
        set_all(&mut kept, name, &to);
    }
    kept.to_string()
}

const RESPONSES: &str = "https://api.openai.com/v1/responses";
const COMPLETIONS: &str = "https://api.openai.com/v1/chat/completions";

fn ask(endpoint: &str, answer: Answer, address: &str) -> String {
    let command = format!("openai {endpoint} --method POST --capture-har all");
    left_by(openai(&command).arg("--data").arg("{}"), answer, address)
}

/// The commands over recordings that the vitest tests run on their captures.
fn over_captures(files: &[String], commands: &[&str]) -> Vec<Case> {
    let named: Vec<(String, String)> = files
        .iter()
        .enumerate()
        .map(|(at, text)| (format!("work/c/{}.har", at + 1), text.clone()))
        .collect();
    let paths: Vec<String> = (1..=files.len()).map(|at| format!("c/{at}.har")).collect();
    commands
        .iter()
        .map(|command| {
            let command = command.replace("{files}", &paths.join(" "));
            with_files(line(&command), &named)
        })
        .collect()
}

const READ_AGAIN: [&str; 3] = [
    "har scrub --check --json {files}",
    "har report c --no-baseline --json",
    "har cost c --json",
];

#[test]
fn har_commands_read_a_recording_of_every_dead_body() {
    let dead = [
        (
            "text/event-stream",
            "data: {\"type\":\"response.output_text.delta\"}\n\nda",
        ),
        (
            "application/json",
            r#"{"model":"gpt-5","usage":{"input_tokens":1"#,
        ),
        ("text/plain", "words"),
        ("image/png", "bytes"),
        ("multipart/form-data; boundary=X", "--X\r\ncut"),
    ];
    let mut files: Vec<String> = dead
        .iter()
        .map(|(kind, arrived)| ask("v1.responses", cut(kind, arrived), RESPONSES))
        .collect();
    // Nothing of this one arrived: half of one byte.
    let empty = events(" ").pace(Pace::BrokenOff);
    files.push(ask("v1.responses", empty, RESPONSES));
    ORACLE.assert_same("dead bodies", over_captures(&files, &READ_AGAIN));
}

// ---- har-cost-evidence --------------------------------------------------------

/// How much of an answer a recording keeps from its start, and of a stream
/// from its end too.
const HEAD: usize = 256 * 1024;
const TAIL: usize = 64 * 1024;

const USAGE: &str = concat!(
    r#"data: {"type":"response.completed","response":{"model":"gpt-5.6-sol","#,
    r#""status":"completed","service_tier":"default","usage":{"input_tokens":1000,"#,
    r#""input_tokens_details":{"cached_tokens":200,"cache_write_tokens":300},"#,
    r#""output_tokens":50}}}"#,
    "\n\n"
);

/// `length` bytes of comment frames.
fn padding(length: usize) -> String {
    assert!(length > 3, "a comment frame has four bytes or more");
    format!(":{}\n\n", "-".repeat(length - 3))
}

/// A stream with `head` up to the last byte a recording keeps of its start,
/// `cut` over that byte, and `tail` as the first lines kept of its end.
fn long_stream(head: &str, cut: &str, at: usize, tail: &str) -> String {
    let start = format!("{}{head}{cut}", padding(HEAD - at - head.len()));
    let end = format!("{tail}{}", padding(TAIL - 1 - tail.len() - USAGE.len()));
    format!("{start}{}{end}{USAGE}", padding(TAIL))
}

#[test]
fn har_request_over_the_limit_tells_its_size_whatever_is_scrubbed() {
    let media = |bytes: usize| format!("data:image/png;base64,{}", "A".repeat(bytes));
    let bodies = |extra: (&str, &str)| {
        [media(1_000_000), "short".to_string()].map(|input| {
            let mut body = json!({"model": "m", "input": input});
            body[extra.0] = json!(extra.1);
            body
        })
    };
    let mut calls = Vec::new();
    for mut body in bodies(("payload", "x")) {
        // The provider refuses a picture without these two.
        body["chat_id"] = json!("1");
        body["photo"] = body["input"].take();
        let photo = line("telegram sendPhoto --capture-har all --data-file body.json");
        calls.push(photo.file("work/body.json", &body.to_string()));
    }
    for body in bodies(("signature", "0xabc")) {
        let order = "polymarket clob.order --method POST --capture-har all --data-file body.json";
        calls.push(line(order).file("work/body.json", &body.to_string()));
    }
    // Each goes to its provider's own address, which is out of reach here.
    let calls = calls.into_iter().map(|case| {
        let provider = case.args[0].clone();
        Call::new(common::vectors::with_credentials(case, &provider), ok())
            .loose(common::vectors::loose_headers(&provider))
    });
    ORACLE.assert_same_calls("sizes of scrubbed bodies", calls.collect());
}

#[test]
fn har_stream_is_kept_whole_when_its_end_covers_the_overflow() {
    let delta = |at: usize| {
        format!("data: {{\"type\":\"response.output_text.delta\",\"delta\":\"{at}\"}}\n\n")
    };
    let stream: String = (0..4700).map(delta).collect::<String>() + USAGE;
    assert!(stream.len() > HEAD && stream.len() < HEAD + TAIL);
    ORACLE.assert_same_calls(
        "a stream a little over the limit",
        vec![Call::new(read(), events(&stream))],
    );
}

/// The scrubber reads JSON strings across line ends. A string left open where
/// the two halves meet would run on into the first field of the second.
#[test]
fn har_stream_cut_in_two_is_scrubbed_on_both_sides() {
    let words = "data: {\"delta\":\"some words in a string\"}\n\n";
    let key = |secret: &str| format!("data: {{\"api_key\":\"{secret}\"}}\n\n");
    let after = key("sk-live-after-open-string");
    let mut streams: Vec<String> = (0..12)
        .map(|offset| long_stream(&words.repeat(3), words, 16 + offset, &after))
        .collect();
    // The secret itself is cut in two by the limit.
    let halved = key("sk-live-cut-in-half-by-the-cap");
    streams.push(long_stream("", &halved, 30, words));
    // A string left open by the line before the cut, in text that is no JSON.
    let open = "data: words\n\ndata: {\"name\":\"Jo\n";
    streams.push(long_stream(open, "data: hn\",\"z\":1}\n\n", 3, &after));
    let calls = streams.iter().map(|text| Call::new(read(), events(text)));
    ORACLE.assert_same_calls("streams cut in two", calls.collect());
}

/// Without a line end there is no frame, and nothing of the stream is kept.
#[test]
fn har_stream_without_frames_leaves_its_length_only() {
    let unframed = [
        "x".repeat(400_000),
        "data: {\"delta\":\"word\"}\r\r".repeat(20_000),
    ];
    let calls = unframed.map(|text| Call::new(read(), events(&text)));
    ORACLE.assert_same_calls("streams without frames", calls.to_vec());
}

#[test]
fn har_cost_reads_the_figure_of_a_stream_cut_after_its_end() {
    let delta = "data: {\"type\":\"response.output_text.delta\",\"delta\":\"w\"}\n\n";
    let completed = concat!(
        r#"data: {"type":"response.completed","response":{"model":"gpt-5","status":"completed","#,
        r#""usage":{"input_tokens":1000,"output_tokens":50}}}"#,
        "\n\n"
    );
    let chunk = |finish: Value| {
        let chunk = json!({
            "id": "c", "model": "gpt-5",
            "choices": [{"index": 0, "delta": {"content": "w"}, "finish_reason": finish}],
            "usage": {"prompt_tokens": 1000, "completion_tokens": 7, "total_tokens": 1007},
        });
        format!("data: {chunk}\n\n")
    };
    let responses = cut("text/event-stream", &format!("{delta}{completed}"));
    let chat = cut(
        "text/event-stream",
        &format!("{}{}", chunk(Value::Null), chunk(json!("stop"))),
    );
    let unfinished = cut("text/event-stream", delta);
    let files = [
        ask("v1.responses", responses, RESPONSES),
        ask("v1.chat.completions", chat, COMPLETIONS),
        ask("v1.responses", unfinished, RESPONSES),
    ];
    for file in &files {
        assert!(file.contains("\"bodyTruncated\":true"), "{file}");
    }
    let cases = files.map(|file| over_captures(&[file], &["har cost c --json"]));
    ORACLE.assert_same("streams cut after their end", cases.concat());
}

/// A rule of the scrubber each, in a frame of its own.
const SECRET_FRAMES: [&str; 5] = [
    "data: {\"checkpoint\":{\"url\":\"https://v3.fal.media/x.safetensors\",\"signature\":\"LIVE-SECRET-fal\"}}\n\n",
    "data: {\"guestToken\":\"LIVE-SECRET-guest\"}\n\n",
    "data: {\"usage\":{\"create_api_key_id\":\"LIVE-SECRET-acct\"}}\n\n",
    "data: {\"apiKeys\":[{\"key\":\"LIVE-SECRET-fw\",\"keyId\":\"LIVE-SECRET-fwid\"}]}\n\n",
    "data: {\"tokens\":[\"x\",\":\"],\"api_key\":\"LIVE-SECRET-desync\"}\n\n",
];

/// Each frame alone, and at the end of a stream over the limit.
fn secret_streams() -> Vec<String> {
    let filler = "data: {\"type\":\"delta\",\"delta\":\"word\"}\n\n".repeat(10_000);
    SECRET_FRAMES
        .iter()
        .flat_map(|frame| [frame.to_string(), format!("{filler}{frame}")])
        .collect()
}

#[test]
fn har_stream_is_scrubbed_frame_by_frame() {
    let untouched = "data:{\"a\": 1}\r\n\r\nevent: x\ndata: {\"b\":2}\n\n: ping\n\n\
                     data: [DONE]\n\ndata: not json\n\n";
    let windows = "data: {\"guestToken\":\"LIVE-SECRET\"}\r\n\r\ndata: {\"a\":1}\r\n";
    let quotes = format!("data: [\"{}\"]\n\n", "\\\"".repeat(80_000));
    let mut streams = secret_streams();
    streams.extend([untouched, windows, &quotes].map(str::to_string));
    let calls = streams.iter().map(|text| Call::new(read(), events(text)));
    ORACLE.assert_same_calls("streams scrubbed by the frame", calls.collect());
}

#[test]
fn har_scrub_finds_nothing_in_what_was_just_recorded() {
    let files: Vec<String> = secret_streams()
        .iter()
        .map(|text| ask("v1.responses", events(text), RESPONSES))
        .collect();
    for file in &files {
        assert!(file.contains("***") && !file.contains("LIVE-SECRET"));
    }
    let leaked = files[2].replace("\\\"guestToken\\\":\\\"***", "\\\"guestToken\\\":\\\"LIVE");
    assert_ne!(leaked, files[2]);
    let check = ["har scrub --check --json {files}"];
    let mut cases = over_captures(&files, &check);
    cases.extend(over_captures(&[leaked], &check));
    ORACLE.assert_same("recordings scrubbed again", cases);
}

/// What a recording of a request with media and of a long stream look like
/// today, and as they were when neither was kept in part.
#[test]
fn har_commands_read_new_and_old_recordings() {
    let media = format!("data:image/png;base64,{}", "A".repeat(1_000_000));
    let request = json!({"model": "gpt-5.6-sol", "input": media});
    let delta = "data: {\"type\":\"response.output_text.delta\"}\n\n";
    let usage = "data: {\"type\":\"response.completed\",\"response\":\
                 {\"usage\":{\"input_tokens\":1,\"output_tokens\":2}}}\n\n";
    let sent = openai("openai v1.responses --method POST --capture-har all --data-file body.json")
        .file("work/body.json", &request.to_string());
    let pictured = left_by(sent, Answer::json("{}"), RESPONSES);
    let streamed = ask(
        "v1.responses",
        events(&format!("{}{usage}", delta.repeat(10_000))),
        RESPONSES,
    );
    let with = |file: &str, changes: &[(&str, Value)]| {
        let file: Value = serde_json::from_str(file).expect("a recording is JSON");
        changed(file, changes).to_string()
    };
    let estimate = (
        "/log/_apicity/estimate",
        json!({"usd": 0.1, "source": "free"}),
    );
    let note = json!({"_apicity_placeholder": {
        "sha256": "ab", "bytes": request.to_string().len(), "contentType": "application/json",
    }});
    let entry = "/log/entries/0";
    let files = [
        with(&pictured, std::slice::from_ref(&estimate)),
        streamed.clone(),
        with(
            &pictured,
            &[
                estimate,
                (
                    &format!("{entry}/request/postData/text"),
                    json!(note.to_string()),
                ),
                (&format!("{entry}/_apicity/bodyTruncated"), json!(true)),
            ],
        ),
        with(
            &streamed,
            &[(
                &format!("{entry}/response/content/text"),
                json!(delta.repeat(5_000)),
            )],
        ),
    ];
    let commands = [
        "har scrub --check --json {files}",
        "har report c --no-baseline --json",
    ];
    ORACLE.assert_same("new and old recordings", over_captures(&files, &commands));
}

/// Each of four stored estimates against four charges: none, nothing, less
/// than a hundredth of a cent and five dollars. Two of the estimates are also
/// left out, for the program to make them itself.
#[test]
fn har_cost_compares_a_stored_estimate_like_its_own() {
    let priced = json!({
        "usd": 0.0001025, "currency": "USD", "source": "tokens-heuristic+table",
        "breakdown": {
            "inputTokens": 2, "outputTokens": 10, "unit": "tokens",
            "inputUsdPerMillion": 1.25, "outputUsdPerMillion": 10,
        },
        "rateAsOf": "2026-11-04", "warnings": [],
    });
    let failed = json!({
        "usd": 0, "currency": "USD", "source": "tokens-heuristic+table",
        "breakdown": {"inputTokens": 2, "outputTokens": 0, "unit": "tokens"},
        "rateAsOf": "2026-04-30",
        "warnings": [
            "maxOutputTokens not provided; output cost not included in estimate",
            "model 'not-a-model' not found in pricing table for provider 'openai'",
        ],
    });
    let with = |changes: &[(&str, Value)]| changed(priced.clone(), changes);
    let free = with(&[("/usd", json!(0)), ("/source", json!("free"))]);
    let zero = with(&[("/usd", json!(0)), ("/status", json!("zero"))]);
    let known = json!({"model": "gpt-5", "input": "hello", "max_output_tokens": 10});
    let unknown = json!({"model": "not-a-model", "input": "hello"});
    // OpenAI's answer counts tokens, here at 1.25 USD a million; xAI's, which
    // no rate is needed for, says what the call cost.
    let tokens = |tokens: u32| json!({"input_tokens": tokens, "output_tokens": 0});
    let ticks = |ticks: u64| json!({"cost_in_usd_ticks": ticks});
    let counted = [tokens(0), tokens(80), tokens(4_000_000)];
    let stated = [ticks(0), ticks(1_000_000), ticks(50_000_000_000)];
    let asked = |estimate: Option<&Value>, request: &Value| {
        let (provider, host, usages) = match request["model"] == "gpt-5" {
            true => ("openai", "api.openai.com", &counted),
            false => ("xai", "api.x.ai", &stated),
        };
        let bill = |usage: &Value| json!({"model": request["model"], "status": "completed", "usage": usage});
        let charges = [json!({})].into_iter().chain(usages.iter().map(bill));
        let mut meta = json!({
            "provider": provider, "endpoint": "v1.responses", "method": "POST", "outcome": "ok",
        });
        if let Some(estimate) = estimate {
            meta["estimate"] = estimate.clone();
        }
        let files = charges.enumerate().map(|(at, charge)| {
            let post = format!("POST https://{host}/v1/responses");
            let entry = exchange(&post, Some(request.clone()), 200, charge);
            (
                format!("work/c/{at}.har"),
                capture(meta.clone(), vec![entry]),
            )
        });
        with_files(line("har cost c --json"), &files.collect::<Vec<_>>())
    };
    ORACLE.assert_same(
        "stored estimates",
        vec![
            asked(Some(&priced), &known),
            asked(None, &known),
            asked(Some(&failed), &unknown),
            asked(None, &unknown),
            asked(Some(&free), &known),
            asked(Some(&zero), &known),
        ],
    );
}

#[test]
fn har_scrub_reaches_an_estimate_and_a_context() {
    let meta = |query: &str, key: &str| {
        json!({
            "provider": "openai", "endpoint": "v1.responses", "outcome": "ok",
            "context": {"attemptId": "attempt-1", "signature": key},
            "estimate": {
                "usd": 1, "warnings": [format!("see https://x.example/a{query}")],
                "breakdown": {"api_key": key},
            },
        })
    };
    let entry = exchange(
        &format!("POST {RESPONSES}"),
        Some(json!({})),
        200,
        json!({}),
    );
    let signed = meta("?X-Amz-Signature=abc123", "sk-live-secret-in-estimate");
    let dirty = capture(signed, vec![entry.clone()]);
    let clean = capture(meta("", "***"), vec![entry]);
    let over = |command: &str, text: &str| Call::new(line(command).file("work/x.har", text), ok());
    ORACLE.assert_same_calls(
        "an estimate with a key",
        vec![
            over("har scrub x.har", &dirty),
            over("har scrub --check x.har", &dirty),
            over("har show x.har --json", &dirty),
            over("har scrub --check x.har", &clean),
        ],
    );
}

// ---- cli-har-report, fal-queue-catalog ---------------------------------------

fn in_fixtures(path: &str) -> String {
    let path = repo_root().join("tests/fixtures").join(path);
    path.to_string_lossy().into_owned()
}

fn fixture(path: &str) -> Value {
    let text = fs::read_to_string(in_fixtures(path)).expect("a fixture");
    serde_json::from_str(&text).expect("a recording is JSON")
}

/// A command over the folder `c`, which holds these files.
fn over(command: &str, files: &[(&str, &Value)]) -> Case {
    files.iter().fold(line(command), |case, (name, har)| {
        case.file(&format!("work/c/{name}"), &har.to_string())
    })
}

/// The whole report of one recording, whose name says what is in it: a stored
/// answer keeps the command line and not the file.
fn report_of(name: &str, har: &Value) -> Case {
    line(&format!("har report {name}.har --no-baseline --json"))
        .file(&format!("work/{name}.har"), &har.to_string())
}

const META: &str = "/log/_apicity";

/// Changes below the recording's own notes and its first exchange.
fn edited(har: &Value, notes: &[(&str, Value)], first: &[(&str, Value)]) -> Value {
    let under = |root: &str, changes: &[(&str, Value)]| -> Vec<(String, Value)> {
        let full = |(at, value): &(&str, Value)| (format!("{root}{at}"), value.clone());
        changes.iter().map(full).collect()
    };
    let all = [under(META, notes), under("/log/entries/0", first)].concat();
    all.iter().fold(har.clone(), |har, (at, value)| {
        changed(har, &[(at.as_str(), value.clone())])
    })
}

#[test]
fn har_report_finds_a_local_call_by_the_method_it_was_recorded_with() {
    let aborted = json!({"name": "OpenAiError", "message": "aborted", "status": 500});
    let with_method = edited(
        &fixture("har-report/corpus/c1.har"),
        &[
            ("/provider", json!("openai")),
            ("/endpoint", json!("v1.responses")),
            ("/method", json!("POST")),
            ("/input", json!({"model": "gpt-5.6-sol", "input": "hi"})),
            ("/outcome", json!("local_error")),
            ("/error", aborted.clone()),
        ],
        &[
            ("/request/url", json!("https://local.invalid/v1.responses")),
            ("/response/status", json!(0)),
            ("/response/statusText", json!("")),
            ("/_apicity", json!({"kind": "local", "error": aborted})),
        ],
    );
    let with_method = without(with_method, "/log/entries/0/request/postData");
    let bare = without(with_method.clone(), "/log/_apicity/method");
    ORACLE.assert_same(
        "a method",
        vec![
            report_of("with-method", &with_method),
            report_of("without-method", &bare),
        ],
    );
}

#[test]
fn har_report_counts_what_it_cannot_use() {
    let mut har = fixture("har-report/corpus/c1.har");
    let entries = har
        .pointer_mut("/log/entries")
        .and_then(Value::as_array_mut);
    entries.expect("a list").push(Value::Null);
    let legacy = without(fixture("har-report/corpus/c5.har"), META);
    let linked = |work: &Path| {
        symlink(".", work.join("work/c/link")).expect("a link");
    };
    let folder = over(
        "har report c c/input.har --no-baseline --json",
        &[("input.har", &har)],
    )
    .file("work/c/bad.har", "{")
    .file("work/c/not.har", "{}")
    .file("work/c/.hidden.har", "{")
    .file("work/c/node_modules/a.har", "{")
    .arrange(linked);
    ORACLE.assert_same("awkward files", vec![folder, report_of("local", &legacy)]);
}

#[test]
fn har_report_takes_a_date_a_provider_and_an_endpoint() {
    let corpus = in_fixtures("har-report/corpus");
    let over_all = |flags: &str| line(&format!("har report {corpus} --no-baseline --json {flags}"));
    let undated = edited(
        &fixture("har-report/corpus/c1.har"),
        &[("/startedAt", json!("invalid"))],
        &[],
    );
    ORACLE.assert_same(
        "filters",
        vec![
            over_all("--since 2026-10-24T00:00:00Z"),
            over_all("--since 2026-10-25"),
            over_all("--provider kie --endpoint api.v1.jobs.createTask"),
            over_all(""),
            line("har report undated.har --since 2026-10-01 --no-baseline --json")
                .file("work/undated.har", &undated.to_string()),
        ],
    );
}

#[test]
fn har_report_leaves_its_input_out_of_the_baseline() {
    let input = fixture("har-report/corpus/c1.har");
    let baseline = fixture("har-report/baseline/b1.har");
    let itself = over("har report c --baseline c --json", &[("input.har", &input)]);
    let alone = over("har report c/input.har --json", &[("input.har", &input)]);
    let checkout = alone
        .clone()
        .file("work/tests/recordings/b1.har", &baseline.to_string())
        .file("work/scripts/endpoint-docs.tsv", "");
    ORACLE.assert_same("baselines", vec![itself, alone, checkout]);
}

#[test]
fn har_report_prints_markdown_or_says_what_is_wrong() {
    let input = fixture("har-report/corpus/c1.har");
    let with = |flags: &str| {
        over(
            &format!("har report c/input.har {flags}"),
            &[("input.har", &input)],
        )
    };
    let refused = [
        "--quiet",
        "--since bad",
        "--provider unknown",
        "--baseline",
        "--baseline c --no-baseline",
    ];
    let mut cases = vec![with("--no-baseline")];
    cases.extend(refused.map(with));
    cases.push(line("har report c/missing"));
    cases.push(line("har report .").file("work/.keep", ""));
    ORACLE.assert_same("markdown and usage", cases);
}

/// Something that was taken out of a body, as an object and as a text.
fn taken_out() -> [Value; 2] {
    let noted = json!({"sha256": "ab", "bytes": 9, "contentType": "image/png"});
    [
        json!({"_apicity_placeholder": noted}),
        json!("<inline image/png data URL — replace with a real URL or upload>"),
    ]
}

/// Media that was taken out of a body breaks no rule and has no members, and a
/// key that no schema names is told by its path.
#[test]
fn har_report_lets_a_placeholder_pass_any_rule() {
    let chat = |content: Value, extra: Value| {
        let mut message = json!({"role": "user", "content": content});
        if let (Some(message), Some(extra)) = (message.as_object_mut(), extra.as_object()) {
            message.extend(extra.clone());
        }
        let body = json!({"model": "gpt-5.5", "messages": [message]});
        exchange(&format!("POST {COMPLETIONS}"), Some(body), 200, json!({}))
    };
    let film = |image: &Value| {
        let body = json!({
            "model": "omnihuman-1-5/subject-detection", "input": {"image_url": image},
        });
        let task = json!({"code": 200, "data": {"taskId": "t"}});
        exchange(&format!("POST {CREATE_TASK}"), Some(body), 200, task)
    };
    let of = |name: &str, provider: &str, entry: Value| {
        let har =
            json!({"log": {"_recordingName": provider, "version": "1.2", "entries": [entry]}});
        report_of(name, &har)
    };
    let [object, text] = taken_out();
    ORACLE.assert_same(
        "placeholders",
        vec![
            of("url-taken-out", "kie", film(&object)),
            of("url-taken-out-of-text", "kie", film(&text)),
            of("url-is-none", "kie", film(&json!("no address"))),
            of(
                "extra-key",
                "openai",
                chat(json!("hi"), json!({"extra": true})),
            ),
            of(
                "text-taken-out",
                "openai",
                chat(object, json!({"extra": true})),
            ),
        ],
    );
}

const CREATE_TASK: &str = "https://api.kie.ai/api/v1/jobs/createTask";

/// What is new in an answer is listed by path and type: media that was taken
/// out is `media`, and nothing is listed below it.
#[test]
fn har_report_names_the_shape_of_an_answer() {
    let [object, _] = taken_out();
    let answer = json!({
        "model": "m", "image": object, "nested": {"image": object},
        "images": [object, {"url": "u"}],
    });
    let sent = json!({"model": "gpt-5.5", "messages": []});
    let call = |answer: Value| {
        let entry = exchange(
            &format!("POST {COMPLETIONS}"),
            Some(sent.clone()),
            200,
            answer,
        );
        recording("openai", vec![entry])
    };
    let case = line("har report new.har --baseline old.har --json")
        .file("work/new.har", &call(answer))
        .file("work/old.har", &call(json!({})));
    ORACLE.assert_same("shapes", vec![case]);
}

/// A provider's message loses what differs from call to call.
#[test]
fn har_report_groups_messages_without_their_identifiers() {
    let said = |name: &str, message: &str| {
        let sent = json!({"model": "gpt-5.5", "messages": []});
        let answer = json!({"error": {"message": message}});
        let entry = exchange(&format!("POST {COMPLETIONS}"), Some(sent), 400, answer);
        let har =
            json!({"log": {"_recordingName": "openai", "version": "1.2", "entries": [entry]}});
        report_of(name, &har)
    };
    ORACLE.assert_same(
        "messages",
        vec![
            said("all-kinds", "  task 8f14e45fceea167a at https://a.invalid/123 key abc123def456ghi7 value 12\nfailed "),
            said("uuid", "id 123e4567-e89b-12d3-a456-426614174000"),
            said("long", &"z".repeat(400)),
        ],
    );
}

#[test]
fn har_report_tells_a_refused_body_from_other_failures() {
    let c1 = fixture("har-report/corpus/c1.har");
    let answers = |status: u16, text: Value| {
        edited(
            &c1,
            &[],
            &[
                ("/response/status", json!(status)),
                ("/response/content/text", json!(text.to_string())),
            ],
        )
    };
    let broken = answers(500, json!({"message": "Server failed", "code": 500}));
    let later = edited(
        &answers(200, json!({"code": 200})),
        &[(
            "/error",
            json!({"name": "Error", "message": "Failed later", "status": 422, "code": "later"}),
        )],
        &[],
    );
    let lost = edited(
        &later,
        &[("/outcome", json!("network_error"))],
        &[("/response/status", json!(0))],
    );
    ORACLE.assert_same(
        "failures",
        vec![
            report_of("refused", &c1),
            report_of("server-error", &broken),
            report_of("later-error", &later),
            report_of("network-error", &lost),
        ],
    );
}

#[test]
fn har_report_prints_no_secret_and_no_long_text() {
    let c1 = fixture("har-report/corpus/c1.har");
    let text = c1["log"]["entries"][0]["request"]["postData"]["text"].as_str();
    let mut body: Value = serde_json::from_str(text.expect("a body")).expect("JSON");
    body["api_key"] = json!("fixture-secret-do-not-emit");
    body["description"] = json!("z".repeat(500));
    let har = edited(
        &c1,
        &[],
        &[("/request/postData/text", json!(body.to_string()))],
    );
    let prose =
        line("har report secret.har --no-baseline").file("work/secret.har", &har.to_string());
    ORACLE.assert_same("a secret", vec![report_of("secret", &har), prose]);
}

const QUEUE_ID: &str = "01a15e15-e01b-7052-af20-d94990a75498";

/// A queue's polls have rows of their own in the catalog: the submit, both
/// reads of the task and a status read that is refused, as a capture of the
/// four calls holds them.
#[test]
fn har_report_finds_the_polls_of_a_queue() {
    let queue = "https://queue.fal.run/fal-ai/flux";
    let at = |path: &str| format!("{queue}/requests/{QUEUE_ID}{path}");
    let call = |name: &str, input: Value, entry: Value, status: u16| {
        let outcome = match status {
            200 => "ok",
            _ => "provider_error",
        };
        let meta = json!({
            "provider": "fal", "endpoint": format!("v1.queue.{name}"), "input": input,
            "outcome": outcome, "status": status,
        });
        capture(meta, vec![entry])
    };
    let read = |url: &str, status: u16, answer: Value| {
        exchange(&format!("GET {url}"), None, status, answer)
    };
    let poll = |id: &str| json!({"endpoint_id": "fal-ai/flux", "request_id": id});
    let submit = json!({"endpoint_id": "fal-ai/flux/dev", "input": {"prompt": "a cat"}});
    let taken =
        json!({"request_id": QUEUE_ID, "status_url": at("/status"), "response_url": at("")});
    let sent = exchange(
        &format!("POST {queue}/dev"),
        Some(submit["input"].clone()),
        200,
        taken,
    );
    let missing = json!({"detail": [{
        "loc": ["path", "request_id"], "msg": "Request not found", "type": "value_error",
    }]});
    let done = read(&at("/status"), 200, json!({"status": "COMPLETED"}));
    let result = read(&at(""), 200, json!({"images": []}));
    let lost = read(&format!("{queue}/requests/missing/status"), 422, missing);
    let hars = [
        call("submit", submit, sent, 200),
        call("status", poll(QUEUE_ID), done, 200),
        call("result", poll(QUEUE_ID), result, 200),
        call("status", poll("missing"), lost, 422),
    ];
    ORACLE.assert_same(
        "a queue",
        over_captures(&hars, &["har report c --no-baseline --json"]),
    );
}

#[test]
fn har_report_judges_a_submit_by_what_was_asked() {
    let submit = fixture("har-report/fal-queue/submit-retry.har");
    let input = json!({
        "endpoint_id": "fal-ai/flux/dev", "input": {"prompt": "a cat"},
        "priority": "high", "extra": true,
    });
    let wrong = edited(&submit, &[("/input", input)], &[]);
    let legacy = without(submit, META);
    ORACLE.assert_same(
        "a submit",
        vec![
            report_of("wrong-input", &wrong),
            report_of("no-input", &legacy),
        ],
    );
}

// ---- har-report-golden --------------------------------------------------------

/// The report over the fixtures is the file a person has read, both times.
/// The stored answers are written by a program; these files are not.
#[test]
fn har_report_is_the_reviewed_file_twice_over() {
    let root = format!("{}/", repo_root().display());
    let folder = in_fixtures("har-report");
    for (flag, golden) in [("", "report.md.golden"), (" --json", "report.json.golden")] {
        let command = format!("har report {folder}/corpus --baseline {folder}/baseline{flag}");
        let reviewed = fs::read_to_string(format!("{folder}/{golden}")).expect("a golden file");
        for _ in 0..2 {
            let run = run_in(Cli::Rust, &line(&command), &Sandbox::new());
            assert_eq!(run.code, 0, "{}", run.stderr);
            assert!(
                run.stdout.replace(&root, "") == reviewed,
                "{golden} differs from the report"
            );
        }
    }
}

// ---- cli-har-cost -------------------------------------------------------------

#[test]
fn har_cost_takes_each_filter() {
    let corpus = in_fixtures("har-cost/corpus");
    let cost = |flags: &str| line(&format!("har cost {corpus} --json {flags}"));
    let filters = [
        "",
        "--provider openai",
        "--endpoint api.v1.chat.credit",
        "--model grok-4",
        "--since 2026-06-26",
    ];
    ORACLE.assert_same("filters", filters.map(cost).to_vec());
}

#[test]
fn har_cost_refuses_what_it_does_not_know() {
    let corpus = in_fixtures("har-cost/corpus");
    let flags = [
        "--nope",
        "--model",
        "--since nope",
        "--tolerance -1",
        "--tolerance lots",
        "--provider nope",
    ];
    let mut cases = flags
        .map(|flags| line(&format!("har cost {corpus} {flags}")))
        .to_vec();
    cases.extend(["har cost --json", "har cost missing", "har cost ."].map(line));
    ORACLE.assert_same("usage", cases);
}

/// A KIE film of five seconds and the poll that says what it cost.
#[test]
fn har_cost_gives_a_poll_to_the_task_it_names() {
    let submit = |task: &str| {
        let body = json!({
            "model": "kling/v3-turbo-image-to-video",
            "input": {"duration": "5", "resolution": "720p"},
        });
        let answer = json!({"code": 200, "data": {"taskId": task}});
        exchange(&format!("POST {CREATE_TASK}"), Some(body), 200, answer)
    };
    let finished = |task: &str, credits: f64| {
        let url = format!("GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId={task}");
        let data = json!({"taskId": task, "state": "success", "creditsConsumed": credits});
        exchange(&url, None, 200, json!({"code": 200, "data": data}))
    };
    let late = |entry: Value| at_time(entry, "2027-01-01T00:00:00.000Z");
    let films = |folder: &str, polls: [(&str, f64); 2]| {
        let files = ["a", "b"].map(|name| {
            let task = format!("task-{name}-12345678");
            let mut entries = vec![late(submit(&task))];
            entries.extend(
                polls.map(|(poll, credits)| late(finished(&poll.replace("own", &task), credits))),
            );
            (
                format!("work/{folder}/{name}.har"),
                recording("kie", entries),
            )
        });
        with_files(line(&format!("har cost {folder} --json")), &files)
    };
    let one = recording(
        "kie",
        vec![
            late(submit("task-a-12345678")),
            late(finished("task-a-12345678", 90.0)),
            late(finished("task-other-999999", 500.0)),
        ],
    );
    ORACLE.assert_same(
        "polls",
        vec![
            line("har cost one-task.har --json").file("work/one-task.har", &one),
            films("other-task", [("own", 101.0), ("task-other-999999", 500.0)]),
            films("own-task", [("own", 101.0), ("own", 500.0)]),
        ],
    );
}

fn cost_of(name: &str, provider: &str, entries: Vec<Value>) -> Case {
    line(&format!("har cost {name}.har --json"))
        .file(&format!("work/{name}.har"), &recording(provider, entries))
}

/// One xAI picture whose bill is a quarter of a dollar. Its size has no rate,
/// so the bill says what the rate would be, unless the call cannot speak for
/// one.
#[test]
fn har_cost_solves_a_rate_only_from_a_bill_it_can_read() {
    let cent = 100_000_000_u64;
    let picture = |sent: Value, usage: Value| {
        let mut body = json!({"model": "grok-imagine-image-2.0", "prompt": "p", "quality": "low", "resolution": "4k"});
        for (name, value) in sent.as_object().into_iter().flatten() {
            body[name] = value.clone();
        }
        let answer =
            json!({"model": "grok-imagine-image-2.0", "data": [{"url": "u"}], "usage": usage});
        let entry = exchange(
            "POST https://api.x.ai/v1/images/generations",
            Some(body),
            200,
            answer,
        );
        at_time(entry, "2027-01-01T00:00:00.000Z")
    };
    let bill = || json!({"cost_in_usd_ticks": 25 * cent});
    let plain = || picture(json!({}), bill());
    let cost = |name: &str, entries: Vec<Value>| cost_of(name, "xai", entries);
    let tier = changed(
        plain(),
        &[(
            "/response/content/text",
            json!(json!({"model": "grok-imagine-image-2.0", "service_tier": "priority", "usage": bill()}).to_string()),
        )],
    );
    let below = picture(
        json!({"resolution": "1k", "images": ["a", "b", "c", "d", "e"]}),
        json!({"cost_in_usd_ticks": cent}),
    );
    ORACLE.assert_same(
        "one picture",
        vec![
            cost("plain", vec![plain()]),
            cost(
                "tool-fee",
                vec![picture(
                    json!({}),
                    json!({"cost_in_usd_ticks": 25 * cent, "num_server_side_tools_used": 1}),
                )],
            ),
            cost("priority-tier", vec![tier]),
            cost("no-charge", vec![picture(json!({}), json!({}))]),
            cost("no-body", vec![without(plain(), "/request/postData")]),
            cost("no-units", vec![picture(json!({"n": 0}), bill())]),
            cost("no-quality", vec![picture(json!({"quality": 5}), bill())]),
            cost(
                "unknown-extra",
                vec![picture(json!({"images": "a"}), bill())],
            ),
            cost("plain-and-below-extra", vec![plain(), below.clone()]),
            cost("below-extra", vec![below]),
            // A call that only cannot speak leaves the good bill its say.
            cost(
                "plain-and-no-charge",
                vec![plain(), picture(json!({}), json!({}))],
            ),
            cost(
                "plain-and-no-body",
                vec![plain(), without(plain(), "/request/postData")],
            ),
            cost(
                "plain-and-no-units",
                vec![plain(), picture(json!({"n": 0}), bill())],
            ),
            cost(
                "plain-and-no-quality",
                vec![plain(), picture(json!({"quality": 5}), bill())],
            ),
            cost(
                "plain-and-unknown-extra",
                vec![plain(), picture(json!({"images": "a"}), bill())],
            ),
        ],
    );
}

/// Chats on KIE, whose table has no rate for a cached read of this model.
#[test]
fn har_cost_solves_a_cache_rate_and_distrusts_a_wrong_one() {
    let chat = |model: &str, usage: Value, credits: f64| {
        let body = json!({"model": model, "messages": [], "max_tokens": 5});
        let answer = json!({"model": model, "usage": usage, "credits_consumed": credits});
        let entry = exchange(
            "POST https://api.kie.ai/claude/v1/messages",
            Some(body),
            200,
            answer,
        );
        at_time(entry, "2027-01-01T00:00:00.000Z")
    };
    let cached = |tokens: u32, credits: f64| {
        let usage =
            json!({"input_tokens": 1000, "output_tokens": 1000, "cache_read_input_tokens": tokens});
        chat("claude-opus-5-5", usage, credits)
    };
    let cost = |name: &str, entries: Vec<Value>| cost_of(name, "kie", entries);
    ORACLE.assert_same(
        "chats",
        vec![
            cost("possible", vec![cached(1_000_000, 42.0)]),
            cost("impossible", vec![cached(100, 42.0)]),
            cost(
                "possible-and-impossible",
                vec![cached(1_000_000, 42.0), cached(100, 42.0)],
            ),
        ],
    );
}

// ---- cost-recording-accuracy ----------------------------------------------------

/// Where a provider states a charge in a recording, as the vitest file has it.
const STATED_CHARGES: [&str; 7] = [
    "cost_in_usd_ticks",
    "credits_consumed",
    "creditsConsumed",
    "net_cost_micros",
    "generation_cost_micros",
    "fiat-cost-before-overages",
    r#"\"cost\""#,
];

/// Each recorded bill by itself: a command for the whole folder names the
/// model of a bill the tables contradict, and not the recording.
#[test]
fn har_cost_judges_every_recorded_bill() {
    let mut folders = vec![repo_root().join("tests/recordings")];
    let mut bills = Vec::new();
    while let Some(folder) = folders.pop() {
        for entry in fs::read_dir(folder).expect("a readable folder").flatten() {
            let path = entry.path();
            if path.is_dir() {
                folders.push(path);
            } else if path.extension().is_some_and(|kind| kind == "har") {
                let text = fs::read_to_string(&path).expect("a recording is text");
                if STATED_CHARGES.iter().any(|field| text.contains(field)) {
                    bills.push(path);
                }
            }
        }
    }
    bills.sort();
    assert!(bills.len() > 100, "{} bills", bills.len());
    let cost =
        |path: &std::path::PathBuf| case(&["har", "cost", &path.to_string_lossy(), "--json"]);
    ORACLE.assert_same_batched("recorded bills", bills.iter().map(cost).collect());
}

// ---- captured-failures ----------------------------------------------------------

/// The recordings of requests a provider has refused, by provider and name.
fn captured_failures() -> Vec<(String, String, Value)> {
    let root = repo_root().join("tests/failures");
    let mut failures = Vec::new();
    for provider in fs::read_dir(&root).expect("a readable folder").flatten() {
        for file in fs::read_dir(provider.path())
            .into_iter()
            .flatten()
            .flatten()
        {
            let provider = provider.file_name().to_string_lossy().into_owned();
            let name = file.file_name().to_string_lossy().into_owned();
            if let Some(name) = name.strip_suffix(".har") {
                let text = fs::read_to_string(file.path()).expect("a readable failure");
                let har = serde_json::from_str(&text).expect("a recording is JSON");
                failures.push((provider, name.to_string(), har));
            }
        }
    }
    failures.sort_by(|a, b| (&a.0, &a.1).cmp(&(&b.0, &b.1)));
    assert!(failures.len() > 30, "{} failures", failures.len());
    failures
}

/// The endpoints that hold a request against its rules when they are called.
/// Of every other one the schema is there to be asked.
const ASKS_WHEN_CALLED: [&str; 2] = [
    "kie POST api.v1.jobs.createTask",
    "xai POST v1.videos.generations",
];

/// What is held against a body before anything is sent: `None` when it would
/// go out.
fn refused_here(provider: &str, method: &str, dot_path: &str, body: &Value) -> Option<String> {
    let place = format!("{provider} {method} {dot_path}");
    let (spec, endpoint) =
        apicity_spec::endpoint(provider, method, dot_path).unwrap_or_else(|| panic!("no {place}"));
    if ASKS_WHEN_CALLED.contains(&place.as_str()) {
        let input = Input::new(Default::default(), Some(body.clone()));
        // A call that starts has its request ready; one that does not never
        // had any.
        let started = CoreCall::start(spec, endpoint, input, Context::with_credential("test-key"));
        return started.err().map(|refusal| refusal.message);
    }
    let schemas = spec.schemas.expect("the provider has schemas");
    let schemas = schemas.schemas().expect("they can be read");
    let schema = schemas.endpoint(&format!("{method} {dot_path}"));
    let schema = schema.unwrap_or_else(|| panic!("{place} has no schema"));
    let verdict = schemas.judge_told(schema, Some(body));
    let issues = verdict.expect("the schema can be asked").err()?;
    let said = issues.iter().map(|issue| {
        let step = |step: &Value| step.as_str().map_or(step.to_string(), str::to_string);
        let steps: Vec<String> = issue.path().iter().map(step).collect();
        format!("{}: {}", steps.join("."), issue.message())
    });
    Some(said.collect::<Vec<_>>().join("; "))
}

/// Every refusal of a provider is foreseen: its request is stopped here, with
/// the words of the file beside the recording, or the recording is on the
/// list of those that nobody can foresee, and its request is not stopped.
#[test]
fn a_captured_failure_is_stopped_here_or_on_the_list() {
    let root = repo_root().join("tests/failures");
    let read = |file: &str| -> Value {
        let text = fs::read_to_string(root.join(file));
        let text = text.unwrap_or_else(|error| panic!("{file}: {error}"));
        serde_json::from_str(&text).unwrap_or_else(|error| panic!("{file}: {error}"))
    };
    let list = read("passthrough.json");
    let listed: Vec<&str> = list
        .as_array()
        .expect("a list")
        .iter()
        .filter_map(|entry| entry["file"].as_str())
        .collect();
    let (mut stopped, mut passed) = (0, 0);
    for (provider, name, har) in captured_failures() {
        let file = format!("{provider}/{name}.har");
        let entries = har["log"]["entries"].as_array().expect("its exchanges");
        let failed: Vec<&Value> = entries
            .iter()
            .filter(|entry| !apicity_har::outcome::exchange_succeeded(&provider, entry))
            .collect();
        let [entry] = failed[..] else {
            panic!("{file} holds {} failed exchanges", failed.len());
        };
        let text = entry["request"]["postData"]["text"].as_str();
        let mut body: Value = serde_json::from_str(text.expect("it sent a body")).expect("JSON");
        if body["_multipart"] == true {
            let fields = body.as_object_mut().expect("the fields of a form");
            fields.shift_remove("_multipart");
        }
        let beside = read(&format!("{provider}/{name}.expect.json"));
        let dot_path = beside["endpoint"].as_str().expect("an endpoint");
        assert!(beside["source"].is_string(), "{file} says where it is from");
        let method = entry["request"]["method"].as_str().expect("a method");
        let said = refused_here(&provider, method, dot_path, &body);
        if listed.contains(&file.as_str()) {
            assert_eq!(said, None, "{file} is on the list");
            passed += 1;
            continue;
        }
        let rule = beside["rule"].as_str().expect("a rule");
        let said = said.unwrap_or_else(|| panic!("{file}: the request would be sent"));
        assert!(said.contains(rule), "{file}: {said:?} lacks {rule:?}");
        stopped += 1;
    }
    assert_eq!(passed, listed.len(), "each of the list is there");
    assert!(stopped > passed, "{stopped} are stopped, {passed} are not");
}

/// The guard of xAI's videos, from both sides of its rule.
#[test]
fn a_video_too_long_for_its_model_is_stopped_here() {
    let asked = |duration: u64| {
        let body = json!({
            "model": "grok-imagine-video",
            "prompt": "A red panda waves once.",
            "reference_images": [{"url": "https://example.com/panda.png"}],
            "duration": duration,
        });
        refused_here("xai", "POST", "v1.videos.generations", &body)
    };
    let rule = "duration must be at most 10 seconds for legacy reference-to-video";
    assert_eq!(asked(12).as_deref(), Some(rule));
    assert_eq!(asked(8), None);
}

/// Each refusal twice: as it was recorded, and below `taken/` as if it had
/// been answered. Of an answered request the report says what the endpoint's
/// own schema holds against it.
#[test]
fn har_report_finds_the_rule_of_every_captured_failure() {
    let report = |folder: &str, name: &str, har: &Value| {
        let file = format!("{folder}/{name}.har");
        line(&format!("har report {file} --no-baseline --json"))
            .file(&format!("work/{file}"), &har.to_string())
    };
    let cases = captured_failures().into_iter().flat_map(|(_, name, har)| {
        let answered = changed(
            har.clone(),
            &[
                ("/log/entries/0/response/status", json!(200)),
                ("/log/entries/0/response/content/text", json!("{}")),
            ],
        );
        [
            report("refused", &name, &har),
            report("taken", &name, &answered),
        ]
    });
    ORACLE.assert_same_batched("captured failures", cases.collect());
}

#[test]
fn har_scrub_finds_nothing_in_a_captured_failure() {
    let root = repo_root().join("tests/failures");
    let check = captured_failures().into_iter().fold(
        line("har scrub --check --json"),
        |check, (provider, name, _)| {
            check.arg(
                &root
                    .join(format!("{provider}/{name}.har"))
                    .to_string_lossy(),
            )
        },
    );
    ORACLE.assert_same("failures", vec![check]);
}

/// The two refusals of KIE's task guard, from the calls themselves.
#[test]
fn a_captured_failure_of_a_guarded_call_is_not_sent() {
    let failures = [
        "pixverse-v6-image-to-video-multi-image-without-template",
        "seedance-2-uppercase-4k-resolution",
    ];
    let calls = captured_failures()
        .into_iter()
        .filter(|(_, name, _)| failures.contains(&name.as_str()))
        .map(|(_, _, har)| {
            let body = har["log"]["entries"][0]["request"]["postData"]["text"].as_str();
            let case = to_server(line("kie api.v1.jobs.createTask"))
                .env("KIE_API_KEY", "test-key")
                .arg("--data")
                .arg(body.expect("a body"));
            Call::new(case, ok())
        });
    ORACLE.assert_same_calls("guarded calls", calls.collect());
}

// ---- cli-paygate, -coverage, -grant and -replay --------------------------------

const SECRET_FILE: &str = "work/secret.txt";
const GRANTS: &str = "home/.config/apicity/paygate-grants";

/// Tell the program where the secret is, as its caller does.
fn armed(case: Case) -> Case {
    case.file(SECRET_FILE, &format!("{SECRET}\n"))
        .arg("--paygate-secret-file")
        .arg("secret.txt")
}

/// A good grant for one provider.
struct Grant {
    owner: String,
    token: String,
}

fn grant_for(owner: &str) -> Grant {
    Grant {
        owner: owner.to_string(),
        token: grant(&grant_payload(owner, now_seconds())),
    }
}

/// Put a grant in the file that `provider`'s calls look for. In a stored
/// answer its text is a placeholder, so an output that quotes the grant shows
/// `{grant:…}`.
fn with_grant(case: Case, provider: &str, grant: &Grant) -> Case {
    with_grant_at(case, &format!("{GRANTS}/{provider}.grant"), grant)
}

fn with_grant_at(case: Case, path: &str, grant: &Grant) -> Case {
    case.file(path, &format!("{}\n", grant.token))
        .bind(&format!("{{grant:{}}}", grant.owner), &grant.token)
}

/// One endpoint of the vitest files, with its request in order of its keys.
struct Gated {
    command: &'static str,
    body: &'static str,
    /// What a password is bound to.
    bound: &'static str,
}

/// Checked inside the provider's package by the TypeScript program.
const TASK: Gated = Gated {
    command: "kie api.v1.jobs.createTask --data-file req.json",
    body: r#"{"model":"veo3_lite","prompt":"a cat","aspectRatio":"16:9"}"#,
    bound: r#"{"aspectRatio":"16:9","model":"veo3_lite","prompt":"a cat"}"#,
};

const EMBEDDINGS: Gated = Gated {
    command: "openai v1.embeddings --data-file req.json",
    body: r#"{"model":"text-embedding-3-small","input":"hello"}"#,
    bound: r#"{"input":"hello","model":"text-embedding-3-small"}"#,
};

const INTERACTIONS: Gated = Gated {
    command: "nunchux v1.google.v1beta.interactions --data-file req.json",
    body: r#"{"model":"gemini-nano-banana-2.1","input":"A red boat"}"#,
    bound: r#"{"input":"A red boat","model":"gemini-nano-banana-2.1"}"#,
};

const SPEECH: Gated = Gated {
    command: "elevenlabs v1.textToSpeech --voiceId voice-a --data-file req.json",
    body: r#"{"text":"hello"}"#,
    bound: r#"{"body":{"text":"hello"},"path":{"voiceId":"voice-a"}}"#,
};

impl Gated {
    fn provider(&self) -> &'static str {
        self.command.split(' ').next().unwrap_or_default()
    }

    fn call(&self) -> Case {
        let call = to_server(line(self.command)).file("work/req.json", self.body);
        with_credentials(call, self.provider())
    }

    /// A password for a request to this endpoint.
    fn password(&self, bound: &str) -> String {
        let dot_path = self.command.split(' ').nth(1).unwrap_or_default();
        otp(&otp_payload(self.provider(), "POST", dot_path, bound))
    }
}

fn with_password(case: Case, token: &str) -> Case {
    case.arg("--otp").arg(token)
}

fn all_answered(cases: Vec<Case>) -> Vec<Call> {
    let accepted = || Answer::json(r#"{"code":200,"msg":"success","data":{"taskId":"task_1"}}"#);
    cases
        .into_iter()
        .map(|case| {
            let loose = common::vectors::loose_headers(&case.args[0]);
            Call::new(case, accepted()).loose(loose)
        })
        .collect()
}

#[test]
fn the_gate_lets_a_call_through_or_says_what_is_missing() {
    let mut cases = Vec::new();
    for target in [&TASK, &EMBEDDINGS, &INTERACTIONS, &SPEECH] {
        cases.extend([
            target.call(),
            with_password(target.call(), "not-a-token"),
            armed(target.call()),
            target
                .call()
                .file(SECRET_FILE, &format!("{SECRET}\n"))
                .env("APICITY_PAYGATE_SECRET_FILE", "secret.txt"),
            with_password(armed(target.call()), &target.password(target.bound)),
        ]);
    }
    for target in [&TASK, &EMBEDDINGS] {
        let empty = target.call().file(SECRET_FILE, "\n");
        let named = |call: Case, file: &str| call.arg("--paygate-secret-file").arg(file);
        cases.extend([
            named(empty, "secret.txt"),
            named(target.call(), "/nope/missing.secret"),
        ]);
    }
    ORACLE.assert_same_calls("the gate", all_answered(cases));
}

/// A password is good for its request, its endpoint and its path alone.
#[test]
fn a_password_opens_no_other_call() {
    let other_cat = TASK.bound.replace("a cat", "a different cat");
    let other_input = EMBEDDINGS.bound.replace("hello", "other");
    let other_endpoint = otp(&otp_payload(
        "openai",
        "POST",
        "v1.chat.completions",
        EMBEDDINGS.bound,
    ));
    let mut other_voice = SPEECH.call();
    for arg in other_voice.args.iter_mut().filter(|arg| *arg == "voice-a") {
        *arg = "voice-b".to_string();
    }
    let object = |bucket: &str| {
        let call = to_server(line("s3 objects.get --method GET --key k"));
        with_credentials(call.arg("--bucket").arg(bucket), "s3")
    };
    let of_bucket_b = otp(&otp_payload(
        "s3",
        "GET",
        "objects.get",
        r#"{"bucket":"b","key":"k"}"#,
    ));
    let cases = vec![
        with_password(armed(TASK.call()), &TASK.password(&other_cat)),
        with_password(armed(EMBEDDINGS.call()), &EMBEDDINGS.password(&other_input)),
        with_password(armed(EMBEDDINGS.call()), &other_endpoint),
        with_password(armed(other_voice), &SPEECH.password(SPEECH.bound)),
        armed(object("b")),
        with_password(armed(object("b")), &of_bucket_b),
        with_password(armed(object("other")), &of_bucket_b),
    ];
    ORACLE.assert_same_calls("passwords of other calls", all_answered(cases));
}

/// Where a grant is looked for, what it opens and what it never opens; and
/// that only a password leaves a ledger behind.
#[test]
fn a_grant_opens_the_calls_of_its_provider() {
    let embeddings = || armed(EMBEDDINGS.call());
    let for_openai = grant_for("openai");
    let granted = || with_grant(embeddings(), "openai", &for_openai);
    let kept_in = |case: Case, folder: &str| {
        with_grant_at(case, &format!("{folder}/openai.grant"), &for_openai)
    };
    let folders = |case: Case| {
        case.env("APICITY_PAYGATE_GRANT_DIR", "grants")
            .env("APICITY_PAYGATE_LEDGER_DIR", "ledger")
    };
    let for_kie = grant_for("kie");
    let odd_id = with_field(
        &otp_payload("openai", "POST", "v1.embeddings", EMBEDDINGS.bound),
        "jti",
        json!("../../../outside/escape\\win"),
    );
    let cases = vec![
        folders(embeddings()),
        folders(EMBEDDINGS.call()),
        folders(kept_in(embeddings(), "work/grants")),
        folders(with_password(
            kept_in(embeddings(), "work/grants"),
            &for_openai.token,
        )),
        folders(with_password(embeddings(), &otp(&odd_id))),
        kept_in(embeddings(), "work/from-env-file").file(
            "home/.config/apicity/.env",
            "APICITY_PAYGATE_GRANT_DIR=from-env-file\n",
        ),
        with_password(granted(), &EMBEDDINGS.password(EMBEDDINGS.bound)),
        with_password(
            granted(),
            &EMBEDDINGS.password(&EMBEDDINGS.bound.replace("hello", "different")),
        ),
        with_grant(armed(TASK.call()), "kie", &for_kie),
        with_password(
            with_grant(armed(TASK.call()), "kie", &for_kie),
            &for_kie.token,
        ),
        // Nobody can write to its records.
        granted().arrange(|root| {
            use std::os::unix::fs::PermissionsExt;
            let uses = root.join(GRANTS).join("uses.jsonl");
            fs::write(&uses, "").expect("the records can be started");
            fs::set_permissions(uses, fs::Permissions::from_mode(0o444)).expect("and locked");
        }),
    ];
    ORACLE.assert_same_calls("grants", all_answered(cases));
}

/// Several runs over one home: a password is good once, whichever kind of
/// endpoint it opens, and a grant until it ends, each use on record. What one
/// run says is compared with the other program in the tests above.
#[test]
fn an_approval_is_kept_from_one_run_to_the_next() {
    common::require_network_jail();
    let server = Server::start(always(Answer::json(r#"{"code":200,"data":{}}"#)));
    for target in [&TASK, &EMBEDDINGS] {
        let sandbox = Sandbox::with_server(&server.origin());
        let call = with_password(armed(target.call()), &target.password(target.bound));
        let first = run_in(Cli::Rust, &call, &sandbox);
        assert_eq!(first.code, 0, "{}", first.stderr);
        assert_eq!(server.take_seen().len(), 1);
        let second = run_in(Cli::Rust, &call, &sandbox);
        assert_eq!(second.code, 4, "{}", second.stdout);
        assert!(second.stderr.contains("otp-replayed"), "{}", second.stderr);
        assert_eq!(server.take_seen().len(), 0);
    }

    let sandbox = Sandbox::with_server(&server.origin());
    let approval = grant_for("openai");
    let call = armed(EMBEDDINGS.call());
    let folder = sandbox.root.join(GRANTS);
    let refused = run_in(Cli::Rust, &call, &sandbox);
    assert_eq!(refused.code, 4, "{}", refused.stdout);
    assert_eq!(server.take_seen().len(), 0);
    // `the_printed_command_makes_a_grant_that_opens_the_gate`, a test of the
    // minting program, runs this very line. It leaves the file written here.
    let advice: Value = serde_json::from_str(&refused.stderr).expect("JSON");
    let printed = "; or grant openai for a time window with: ";
    let advice = advice["hint"].as_str().unwrap_or_default();
    let (_, mint) = advice.split_once(printed).expect("the command is printed");
    let line = "apicity-paygate grant mint --secret-file secret.txt --provider openai --grant-dir";
    assert_eq!(mint, format!("{line} <SANDBOX>/{GRANTS}"));
    fs::create_dir_all(&folder).expect("a folder for grants");
    fs::write(folder.join("openai.grant"), format!("{}\n", approval.token)).expect("the grant");
    for _ in 0..3 {
        let outcome = run_in(Cli::Rust, &call, &sandbox);
        assert_eq!(outcome.code, 0, "{}", outcome.stderr);
        let said = outcome.stdout + &outcome.stderr;
        assert!(
            !said.contains(&approval.token) && !said.contains(SECRET),
            "{said}"
        );
    }
    assert_eq!(server.take_seen().len(), 3);
    let uses = fs::read_to_string(folder.join("uses.jsonl"));
    let uses = uses.expect("each use is on record");
    assert_eq!(uses.lines().count(), 3, "{uses}");
    assert!(!uses.contains(&approval.token), "{uses}");
    assert!(!sandbox
        .home()
        .join(".config/apicity/paygate-consumed")
        .exists());
}

/// What the provider answers is the data of the envelope, with no wrapper of
/// the command line's own around it, whether an approval was needed or not.
#[test]
fn a_paid_call_prints_the_answer_as_it_is() {
    let answer = || Answer::json(r#"{"taskId":"task_1"}"#);
    let approved = with_password(armed(TASK.call()), &TASK.password(TASK.bound));
    let calls = vec![
        Call::new(TASK.call(), answer()),
        Call::new(approved, answer()),
    ];
    ORACLE.assert_same_calls("the answer of a paid call", calls);
}

/// These credentials miss a part, which only the making of the provider
/// notices. So where the secret is not good, no provider was made.
#[test]
fn a_secret_is_read_before_a_provider_is_made() {
    let call = || {
        line("polymarket gamma.tags --method GET --id 1").env(
            "POLYMARKET_ADDRESS",
            "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
        )
    };
    let named = |call: Case, file: &str| call.arg("--paygate-secret-file").arg(file);
    ORACLE.assert_same(
        "when the secret is read",
        vec![
            call(),
            armed(call()),
            named(call().file(SECRET_FILE, "\n"), "secret.txt"),
            named(call(), "/nope/missing.secret"),
        ],
    );
}

/// JSON with the keys of every object in order.
fn in_order(value: &Value) -> String {
    match value {
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort_by_key(|key| key.encode_utf16().collect::<Vec<u16>>());
            let members = keys
                .iter()
                .map(|key| format!("{}:{}", json!(key), in_order(&map[*key])));
            format!("{{{}}}", members.collect::<Vec<_>>().join(","))
        }
        Value::Array(items) => {
            let items: Vec<String> = items.iter().map(in_order).collect();
            format!("[{}]", items.join(","))
        }
        other => other.to_string(),
    }
}

/// A call that takes files is given one. The catalog's own calls have a text
/// there, and the program refuses them before the gate.
fn with_a_file(mut call: Case) -> Case {
    for (text, file) in [
        (r#""file":"file text""#, r#""file":{"$file":"a.txt"}"#),
        (
            r#""files":{"probe":"zz_files"}"#,
            r#""files":[{"$file":"a.txt"}]"#,
        ),
    ] {
        for arg in &mut call.args {
            *arg = arg.replace(text, file);
        }
    }
    let takes_one = call.args.iter().any(|arg| arg.contains("$file"));
    match takes_one {
        true => call.file("work/a.txt", "hello"),
        false => call,
    }
}

/// The password that opens one call of the catalog: bound to its request and,
/// where the endpoint's path has parameters, to those it was given.
fn password_of(call: &Case) -> String {
    let endpoint = common::calls::endpoint_of(call).expect("a call of the catalog");
    let data = call.args.iter().position(|arg| arg == "--data");
    let body = data.map(|at| serde_json::from_str(&call.args[at + 1]).expect("JSON"));
    let mut body: Value = body.unwrap_or_else(|| json!({}));
    if let Some(file) = body.pointer_mut("/file/$file") {
        // The password is for what the file holds, wherever it is.
        let hash = request_hash("hello").replace("sha256:", "");
        *file = json!({"sha256": hash, "bytes": 5, "name": "a.txt", "type": "text/plain"});
    }
    let given = |name: &String| {
        let flag = format!("--{name}=");
        let value = call.args.iter().find_map(|arg| arg.strip_prefix(&flag))?;
        Some((name.clone(), json!(value)))
    };
    let path: serde_json::Map<String, Value> =
        endpoint.path_params.iter().filter_map(given).collect();
    let bound = match endpoint.path_params.is_empty() {
        true => in_order(&body),
        false => in_order(&json!({"path": path, "body": body})),
    };
    otp(&otp_payload(
        &endpoint.provider,
        &endpoint.method,
        &endpoint.dot_path,
        &bound,
    ))
}

/// Every call of the catalog behind one kind of gate, changed by `prepare`.
fn every_call(gates: &[&str], prepare: impl Fn(Case) -> Case) -> Vec<Swept> {
    let mut calls = calls_named("min", &[ordinary_answer()]);
    calls.retain(|call| {
        let endpoint = common::calls::endpoint_of(&call.case);
        endpoint.is_some_and(|endpoint| gates.contains(&endpoint.gate.as_str()))
    });
    for call in &mut calls {
        call.case = prepare(with_a_file(call.case.clone()));
    }
    calls
}

/// The folder holds a grant, for another provider: no call may use it.
#[test]
fn every_gated_call_needs_an_approval() {
    let stranger = grant_for("other-provider");
    ORACLE.assert_same_sweep(
        "armed, not approved",
        every_call(&["cli"], |call| {
            with_grant(armed(call), "other-provider", &stranger)
        }),
    );
    ORACLE.assert_same_sweep(
        "armed, with a grant of another provider",
        every_call(&["cli"], |call| {
            let provider = call.args[0].clone();
            with_grant(armed(call), &provider, &stranger)
        }),
    );
    ORACLE.assert_same_sweep(
        "a password where no secret is known",
        every_call(&["cli"], |call| with_password(call, "not-a-token")),
    );
}

#[test]
fn every_gated_call_opens_with_an_approval() {
    ORACLE.assert_same_sweep(
        "armed, with a password",
        every_call(&["cli"], |call| {
            let password = password_of(&call);
            with_password(armed(call), &password)
        }),
    );
    ORACLE.assert_same_sweep(
        "armed, with a grant",
        every_call(&["cli"], |call| {
            let provider = call.args[0].clone();
            with_grant(armed(call), &provider, &grant_for(&provider))
        }),
    );
}

/// A call that costs nothing asks for no approval, and where no secret is
/// known nothing does. Neither looks at a grant.
#[test]
fn every_other_call_ignores_the_gate() {
    ORACLE.assert_same_sweep_except(
        "armed, free",
        every_call(&["none"], |call| {
            let provider = call.args[0].clone();
            with_grant(armed(call), &provider, &grant_for(&provider))
        }),
        &[LOOKS_TWO_THINGS_UP],
    );
    ORACLE.assert_same_sweep_except(
        "not armed",
        every_call(&["cli", "sdk", "none"], |call| {
            let spoilt = format!("{GRANTS}/{}.grant", call.args[0]);
            call.file(&spoilt, "garbage")
        }),
        &[LOOKS_TWO_THINGS_UP],
    );
}

/// The one endpoint that the sweeps above let differ, as its two programs
/// record a different number of look-ups. Its call goes out, and neither a
/// good grant nor a spoilt one is touched.
#[test]
fn an_order_goes_out_and_uses_no_grant() {
    common::require_network_jail();
    let (owner, dot_path) = LOOKS_TWO_THINGS_UP;
    let mut orders = every_call(&["none"], |call| call);
    orders.retain(|call| call.case.args[..2] == [owner, dot_path]);
    assert!(!orders.is_empty(), "the catalog has the endpoint");
    for order in orders {
        let good = grant_for(owner);
        let held = |case: Case, text: &str| case.file(&format!("{GRANTS}/{owner}.grant"), text);
        for (call, text) in [
            (armed(order.case.clone()), good.token.as_str()),
            (order.case.clone(), "garbage"),
            (armed(order.case.clone()), "garbage"),
        ] {
            let sandbox = Sandbox::new();
            let outcome = run_in(Cli::Rust, &held(call.env(MODE, "all"), text), &sandbox);
            assert!(!outcome.stderr.contains("paygate"), "{}", outcome.stderr);
            let recording = har_files(&sandbox.root.join("home/.config/apicity/har"));
            let recording = fs::read_to_string(&recording[0]).expect("the call is recorded");
            let recording: Value = serde_json::from_str(&recording).expect("JSON");
            let first = &recording["log"]["entries"][0]["request"]["url"];
            let first = first.as_str().unwrap_or_default();
            assert!(first.starts_with("https://clob.polymarket.com/"), "{first}");
            let folder = fs::read_dir(sandbox.root.join(GRANTS)).expect("the grants");
            let names: Vec<_> = folder
                .map(|file| file.expect("a file").file_name())
                .collect();
            assert_eq!(names, [format!("{owner}.grant").as_str()]);
            let spent = sandbox.home().join(".config/apicity/paygate-consumed");
            assert!(!spent.exists());
        }
    }
}

/// The program verifies approvals and makes none, and it sends from one
/// place, which the gate comes before. This reads the source, as the vitest
/// test does: no output shows that a function is missing.
#[test]
fn the_program_makes_no_approval_and_sends_from_one_place() {
    let source = repo_root().join("rust/crates/apicity-cli/src");
    let mut folders = vec![source.clone()];
    let mut callers = Vec::new();
    while let Some(folder) = folders.pop() {
        for entry in fs::read_dir(folder).expect("the source is there") {
            let path = entry.expect("an entry").path();
            if path.is_dir() {
                folders.push(path);
                continue;
            }
            let text = fs::read_to_string(&path).expect("source is text");
            for minting in ["mint_otp", "mint_grant"] {
                assert!(!text.contains(minting), "{} mints", path.display());
            }
            let calls = text.matches("call_endpoint(").count();
            let declared = text.matches("fn call_endpoint(").count();
            callers.extend(vec![path; calls - declared]);
        }
    }
    assert_eq!(callers, [source.join("endpoint.rs")]);
    let text = fs::read_to_string(&callers[0]).expect("source is text");
    let gate = text
        .find("pass_gate(GatedCall {")
        .expect("the gate is asked");
    let refused = text[gate..].find("classify_paygate(&refusal, context))?;");
    let sends = text[gate..].find("call_endpoint(").expect("after the gate");
    assert!(refused.is_some_and(|refused| refused < sends));
}
