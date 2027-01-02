//! Tier 3, differential: calling an endpoint. Both CLIs call one real local
//! server with the same arguments; what they print, how they exit, the files
//! they write and the requests the server receives must be equal. The
//! normalisations are listed in `common/calls.rs`.

#![cfg(unix)]

use std::sync::Arc;
use std::time::Instant;

use crate::common;
use common::calls::{location, run_call, to_server, Call, NamedResponder};
use common::oracle::Oracle;
use common::server::{Answer, Pace, Seen, Server, LINGER, SILENCE};
use common::{case, line, Case, Cli};

static ORACLE: Oracle = Oracle::new(module_path!());

/// A provider key no provider ever issued.
const FAKE: &str = "test-key";

fn openai(text: &str) -> Case {
    to_server(line(text)).env("OPENAI_API_KEY", FAKE)
}

/// Every way to print a result or a failure.
fn in_every_form(case: &Case, answer: &Answer) -> Vec<Call> {
    let plain = Call::new(case.clone(), answer.clone());
    vec![
        plain.clone(),
        plain.clone().tty(),
        Call::new(case.clone().arg("--json"), answer.clone()).tty(),
        Call::new(case.clone().arg("--quiet"), answer.clone()),
        Call::new(case.clone().arg("--quiet"), answer.clone()).tty(),
        Call::new(case.clone().arg("--json").arg("--quiet"), answer.clone()),
    ]
}

const JSON_RESULT: &str = r#"{"ok":true,"id":"abc","n":1.50,"big":12345678901234567890,"list":[1,2],"data":{"id":"d1","2":"two","1":"one"},"empty":{},"none":null}"#;

#[test]
fn a_json_answer_prints_the_same_in_every_form() {
    let case = openai("openai v1.models --method GET");
    let mut calls = in_every_form(&case, &Answer::json(JSON_RESULT));
    for body in [
        "[]",
        "{}",
        "null",
        "true",
        "17",
        "\"text\"",
        "[1,[2,[3]]]",
        "1e400",
        "-0",
    ] {
        calls.push(Call::new(case.clone(), Answer::json(body)));
        calls.push(Call::new(case.clone().arg("--quiet"), Answer::json(body)).tty());
    }
    ORACLE.assert_same_calls("a JSON answer", calls);
}

#[test]
fn an_error_status_prints_the_same_in_every_form() {
    let case = openai("openai v1.models --method GET");
    let provider_error = r#"{"error":{"message":"bad thing","type":"invalid","code":"x"},"message":"top message","code":4001}"#;
    let mut calls = Vec::new();
    for status in [400, 401, 402, 403, 404, 408, 409, 422, 429, 500, 502, 503] {
        let answer = Answer::status_json(status, provider_error);
        calls.push(Call::new(case.clone(), answer.clone()));
        calls.push(Call::new(case.clone(), answer).tty());
    }
    calls.extend(in_every_form(
        &case,
        &Answer::status_json(404, provider_error),
    ));
    for (content_type, body) in [
        ("text/plain", "boom"),
        ("text/html", "<html><body>Bad gateway</body></html>"),
        ("application/json", "{not json"),
        ("application/json", ""),
        ("application/json", "[]"),
        ("application/json", "null"),
        ("application/json", "\"just text\""),
        ("application/json", r#"{"error":"a string"}"#),
        ("application/json", r#"{"error":{"code":17}}"#),
        ("application/json", r#"{"detail":"why"}"#),
        (
            "application/json",
            r#"{"detail":[{"msg":"why","loc":["a"]}]}"#,
        ),
        ("application/json", r#"{"msg":"why"}"#),
        ("application/json", r#"{"errors":["a","b"]}"#),
        ("", "untyped"),
    ] {
        calls.push(Call::new(
            case.clone(),
            Answer::new(500, content_type, body.as_bytes()),
        ));
        calls.push(Call::new(
            case.clone(),
            Answer::new(400, content_type, body.as_bytes()),
        ));
    }
    ORACLE.assert_same_calls("an error status", calls);
}

#[test]
fn an_answer_that_is_not_json_ends_the_same() {
    let case = openai("openai v1.models --method GET");
    let mut calls = Vec::new();
    for (status, content_type, body) in [
        (200, "text/plain", &b"hello plain"[..]),
        (200, "text/html", b"<html></html>"),
        (200, "application/json", b"{\"cut\": "),
        (200, "application/json", b""),
        (200, "application/octet-stream", b"\x00\x01\xff\xfe"),
        (200, "", b"untyped"),
        (200, "application/json", b"\xef\xbb\xbf{\"bom\":1}"),
        (204, "", b""),
        (201, "application/json", b"{\"created\":true}"),
    ] {
        let answer = Answer::new(status, content_type, body);
        calls.push(Call::new(case.clone(), answer.clone()));
        calls.push(Call::new(case.clone(), answer).tty());
    }
    ORACLE.assert_same_calls("an answer that is not JSON", calls);
}

/// This function hands back the answer itself, so an error status is no
/// failure, and nothing of the body is shown or saved.
#[test]
fn an_answer_handed_back_whole_prints_the_same() {
    let body =
        r#"{"upload_url":"{server}/up/a%20b?sig=1#x","parts":[{"partNumber":1,"etag":"e"}]}"#;
    let case = line("fal storage.upload.completeMultipart --data").arg(body);
    let answers = [
        Answer::json(JSON_RESULT),
        Answer::new(200, "application/octet-stream", b"\x00\x01\xff\xfe"),
        Answer::new(200, "", b""),
        Answer::new(404, "text/html", b"<html></html>"),
        Answer::status_json(500, r#"{"error":"a string"}"#),
        Answer::json(JSON_RESULT).pace(Pace::Dropped),
    ];
    let calls = answers
        .iter()
        .flat_map(|answer| in_every_form(&case, answer))
        .collect();
    ORACLE.assert_same_calls("an answer handed back whole", calls);
}

/// `fetch` trims a header value, and refuses one that no header can carry.
#[test]
fn a_header_value_is_trimmed_or_refused_the_same() {
    let mut calls = Vec::new();
    for key in [
        "sk-x\n",
        " sk-x\r\n",
        "\tsk-x ",
        "\n",
        " ",
        "sk x",
        "sk\u{2028}x",
        "\u{65e5}\u{672c}",
        "sk-one\nsk-two",
        "\nsk-one\r\n\r\nsk-two\n",
    ] {
        for command in [
            "openai v1.models --method GET",
            "elevenlabs v1.models",
            "telegram getMe",
            "fal v1.models.pricing --endpoint-id x",
            "binance api.v3.ping",
            "s3 buckets.list --region us-east-1",
        ] {
            let case = line(&format!("{command} --base-url {{server}}"))
                .env("OPENAI_API_KEY", key)
                .env("ELEVENLABS_API_KEY", key)
                .env("TELEGRAM_BOT_KEY", key)
                .env("FAL_ADMIN_API_KEY", key)
                .env("FAL_API_KEY", key)
                .env("S3_ACCESS_KEY_ID", key)
                .env("S3_SECRET_ACCESS_KEY", FAKE)
                .env("S3_ENDPOINT", "{server}");
            calls.push(Call::new(case, Answer::json(JSON_RESULT)));
        }
    }
    let put = |metadata: &str| {
        let body = format!(r#"{{"bucket":"b","key":"k","body":"text","metadata":{metadata}}}"#);
        let case = line("s3 objects.put --base-url {server} --data")
            .arg(&body)
            .env("S3_ACCESS_KEY_ID", "AKIAFAKE")
            .env("S3_SECRET_ACCESS_KEY", FAKE)
            .env("S3_ENDPOINT", "{server}");
        Call::new(case, Answer::json(JSON_RESULT)).loose(&["authorization"])
    };
    let metadata = [
        r#"{"a":" x "}"#,
        r#"{"a":""}"#,
        r#"{"A-b":"1"}"#,
        r#"{"a b":"1"}"#,
        r#"{"":"1"}"#,
        r#"{"a:b":"1"}"#,
        r#"{"\u00e9":"1"}"#,
        r#"{"a":"x\ny"}"#,
        r#"{"a":"\u65e5"}"#,
    ];
    calls.extend(metadata.map(put));
    ORACLE.assert_same_calls("a header value", calls);
}

#[test]
fn a_server_that_fails_to_answer_ends_the_same() {
    let get = openai("openai v1.models --method GET");
    let post = openai("openai v1.embeddings --json")
        .arg("--data")
        .arg(r#"{"model":"m","input":"x"}"#);
    let json = Answer::json(JSON_RESULT);
    let quick = |case: &Case| case.clone().arg("--timeout").arg("1500");
    let mut calls = vec![
        Call::new(quick(&get), json.clone().pace(Pace::Silent)),
        Call::new(quick(&get), json.clone().pace(Pace::Silent)).tty(),
        Call::new(quick(&post), json.clone().pace(Pace::Silent)),
        Call::new(get.clone(), json.clone().pace(Pace::Dropped)),
        Call::new(post.clone(), json.clone().pace(Pace::Dropped)),
        Call::new(get.clone(), json.clone().pace(Pace::BrokenOff)),
        Call::new(
            get.clone(),
            Answer::status_json(500, JSON_RESULT).pace(Pace::BrokenOff),
        ),
    ];
    // The packages that time the body as well as the headers.
    for command in [
        "telegram getMe",
        "wavespeed api.v3.predictions.result --id x",
        "quo v1.messages --data {\"content\":\"x\",\"from\":\"+15555550100\",\"to\":[\"+15555550101\"]}",
    ] {
        let case = line(&format!("{command} --timeout 700 --base-url {{server}}"))
            .env("TELEGRAM_BOT_KEY", FAKE)
            .env("WAVESPEED_API_KEY", FAKE)
            .env("QUO_API_KEY", FAKE);
        calls.push(Call::new(case.clone(), json.clone().pace(Pace::HeadOnly)));
        calls.push(Call::new(case, Answer::status_json(500, JSON_RESULT).pace(Pace::HeadOnly)));
    }
    // A port nothing listens on, and URLs that are not URLs.
    for base in [
        "http://127.0.0.1:9",
        "http://127.0.0.1:9/",
        "nonsense",
        "",
        "ftp://127.0.0.1/",
        "http://",
    ] {
        // No server sees these, so `--verbose` has to show where they went.
        let case = line("openai v1.models --method GET --verbose --base-url")
            .arg(base)
            .env("OPENAI_API_KEY", FAKE);
        calls.push(Call::new(case, json.clone()));
    }
    ORACLE.assert_same_calls("a server that fails to answer", calls);
}

/// An upload is done when the headers say so, and an object whose stream is
/// handed on is not downloaded first. This server sends the headers and then
/// nothing for longer than the test may take.
#[test]
fn a_body_nobody_reads_is_not_waited_for() {
    let object = r#"{"bucket":"b","key":"k","body":"text"}"#;
    let calls = ["objects.put", "objects.getStream", "objects.del"].map(|dot_path| {
        let case = to_server(line("s3").arg(dot_path).arg("--data").arg(object))
            .env("S3_ACCESS_KEY_ID", "AKIAFAKE")
            .env("S3_SECRET_ACCESS_KEY", FAKE)
            .env("S3_ENDPOINT", "{server}");
        let answer = Answer::json(JSON_RESULT)
            .header("etag", "\"x\"")
            .pace(Pace::HeadOnly);
        Call::new(case, answer).loose(&["authorization"])
    });
    ORACLE.assert_same_calls("a body nobody reads", calls.to_vec());
    for call in calls {
        let server = Server::start(call.respond.clone());
        let started = Instant::now();
        run_call(Cli::Rust, &call, &server);
        assert!(
            started.elapsed() < SILENCE,
            "{} waits for the body",
            call.case.label()
        );
    }
}

#[test]
fn a_request_is_built_and_refused_the_same() {
    let ok = Answer::json(r#"{"done":1}"#);
    let body = r#"{"model":"m","messages":[{"role":"user","content":"h\u00e9 \ud83d\ude00"}]}"#;
    let post = |extra: &[&str]| {
        let mut case = openai("openai v1.chat.completions --method POST");
        for word in extra {
            case = case.arg(word);
        }
        case
    };
    let cases = vec![
        post(&["--data", body]),
        post(&[
            "--data",
            r#"{"model":"m","n":1.50,"seed":12345678901234567890,"2":"b","1":"a"}"#,
        ]),
        post(&["--data", "{}"]),
        post(&[]),
        post(&["--data", ""]),
        post(&["--data", "   "]),
        post(&["--data", "notjson"]),
        post(&["--data", "{\"a\":1,}"]),
        post(&["--data", "[1]"]),
        post(&["--data", "null"]),
        post(&["--data", "\"text\""]),
        post(&["--data", "17"]),
        post(&["--data", body, "--data-file", "body.json"]).file("work/body.json", body),
        post(&["--data-file", "body.json"]).file("work/body.json", body),
        post(&["--data-file", "{sandbox}/work/body.json"]).file("work/body.json", body),
        post(&["--data-file", "missing.json"]),
        post(&["--data-file", "{sandbox}/work"]),
        post(&["--data-file", "empty.json"]).file("work/empty.json", ""),
        post(&["--data-file", "bad.json"]).file("work/bad.json", "{\n  \"a\": x\n}"),
        post(&["--data", "-"]).stdin(body),
        post(&["--data-file", "-"]).stdin(body),
        post(&["--data", "-"]).stdin(""),
        post(&["--data", "-"]).stdin("{"),
        post(&["--data", "-"]),
        post(&["--data", body, "--model", "other"]),
        post(&["--data", body, "extra"]),
        post(&["--data", body, "--nope"]),
        post(&["--data", body, "--nope", "x"]),
        post(&["--data", body, "--timeout", "abc"]),
        post(&["--data", body, "--timeout", "0"]),
        post(&["--data", body, "--timeout", "-5"]),
        post(&["--data", body, "--timeout", "Infinity"]),
        post(&["--data", body, "--timeout", "0x4e20"]),
        post(&["--data", body, "--timeout", " 20000 "]),
        post(&["--data", body, "--timeout"]),
        post(&["--data", body, "--method", "PATCH"]),
        post(&["--data", body, "--otp", "abc.def"]),
        post(&["--data", body, "--no-such=1"]),
    ];
    let mut calls: Vec<Call> = Vec::new();
    for case in cases {
        calls.push(Call::new(case.clone(), ok.clone()));
        calls.push(Call::new(case, ok.clone()).tty());
    }
    ORACLE.assert_same_calls("building a request", calls);
}

#[test]
fn path_parameters_and_fields_bind_the_same() {
    let ok = Answer::json(r#"{"done":1}"#);
    let mut calls = Vec::new();
    for text in [
        "openai v1.models --method GET --model gpt",
        "openai v1.models --method GET gpt",
        "openai v1.models --method GET --id gpt",
        "openai v1.models --method GET --data {}",
        "openai v1.models --method DELETE",
        "openai v1.models --method DELETE --id m1",
        "openai v1.models --method DELETE --id=m1",
        "openai v1.models --method DELETE --id",
        "openai v1.models --method DELETE --id m/1?x=y#z",
        "openai v1.models --method DELETE m1",
        "openai v1.models --method DELETE --id m1 --extra x",
        "openai v1.models --method DELETE --id m1 --data {}",
        "openai v1.files --method GET",
        "openai v1.files --method GET --limit 5",
        "openai v1.files --method GET --data {\"limit\":5,\"after\":\"x\"}",
        "openai v1.files --method GET --id f1",
        "openai v1.files --method DELETE --id f1",
        "openai v1.batches --method GET --id b1",
        "openai v1.batches --method GET --data {\"limit\":2}",
        "openai v1.chat.completions --method GET --id c1",
        "openai v1.chat.completions --method GET --completion_id c1",
        "openai v1.chat.completions --method DELETE --id c1",
        "openai v1.chat.completions",
        "openai v1.nope --method GET",
        "openai v1.realtime --method WS",
        "openai --base-url x",
        "openai --help",
        "openai v1.models --help",
        "openai v1.models --help --method DELETE",
        "openai v1.chat.completions --help",
        "openai v1.chat.completions --help --quiet",
    ] {
        calls.push(Call::new(openai(text), ok.clone()));
        calls.push(Call::new(openai(text), ok.clone()).tty());
    }
    ORACLE.assert_same_calls("binding path parameters and fields", calls);
}

#[test]
fn a_streamed_answer_is_collected_the_same() {
    let sse = "data: {\"a\":1}\n\ndata: {\"a\":2}\n\ndata: [DONE]\n\n";
    let stream = Answer::new(200, "text/event-stream", sse.as_bytes());
    let openai_body = r#"{"model":"m","stream":true,"messages":[]}"#;
    let calls = vec![
        Call::new(
            openai("openai v1.chat.completions --method POST").arg("--data").arg(openai_body),
            stream.clone(),
        ),
        Call::new(
            openai("openai v1.responses --method POST")
                .arg("--data")
                .arg(r#"{"model":"m","stream":true,"input":"x"}"#),
            stream.clone(),
        ),
        Call::new(
            to_server(line("anthropic v1.messages"))
                .env("ANTHROPIC_API_KEY", FAKE)
                .arg("--data")
                .arg(r#"{"model":"m","max_tokens":5,"stream":true,"messages":[]}"#),
            Answer::new(
                200,
                "text/event-stream",
                b"event: message_start\ndata: {\"type\":\"message_start\"}\n\nevent: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
            ),
        ),
        Call::new(
            to_server(line("kie api.v1.responses"))
                .env("KIE_API_KEY", FAKE)
                .arg("--data")
                .arg(r#"{"model":"m","stream":true,"input":"x"}"#),
            stream.clone(),
        ),
        Call::new(
            to_server(line("flow2api v1.chat.completions"))
                .env("FLOW2API_API_KEY", FAKE)
                .arg("--data")
                .arg(r#"{"model":"m","stream":true,"messages":[]}"#),
            stream.clone(),
        ),
        Call::new(
            to_server(line("fireworks inference.v1.chat.completions"))
                .env("FIREWORKS_API_KEY", FAKE)
                .arg("--data")
                .arg(r#"{"model":"m","stream":true,"messages":[]}"#),
            stream,
        ),
    ];
    ORACLE.assert_same_calls("a streamed answer", calls);
}

/// The commands of a stream that is over at its end marker, and of two that
/// go on behind it.
fn streaming_commands() -> Vec<Case> {
    let chat = r#"{"model":"m","stream":true,"messages":[]}"#;
    [
        ("kie gemini3Pro.v1.chat.completions", chat),
        (
            "kie api.v1.responses",
            r#"{"model":"m","stream":true,"input":"x"}"#,
        ),
        ("flow2api v1.chat.completions", chat),
    ]
    .into_iter()
    .map(|(command, body)| {
        to_server(line(command))
            .env("KIE_API_KEY", FAKE)
            .env("FLOW2API_API_KEY", FAKE)
            .arg("--data")
            .arg(body)
    })
    .collect()
}

/// What a server sends, or fails to send, behind the end marker. A recording
/// has all of it, whatever the call made of it.
#[test]
fn a_stream_ends_the_same() {
    let marked = "data: {\"a\":1}\n\ndata: [DONE]\n\n";
    let stream = |text: &str| Answer::new(200, "text/event-stream", text.as_bytes());
    let answers = [
        stream(&format!("{marked}data: {{\"a\":2}}\n\n")),
        // Half of it, then the connection breaks.
        stream(&marked.repeat(2)).pace(Pace::BrokenOff),
        stream("data: {\"a\":1}\n\ndata: {\"a\":2}\n\n").pace(Pace::BrokenOff),
        stream(marked).pace(Pace::Open),
    ];
    let recorded = |case: &Case| case.clone().env("APICITY_HAR_CAPTURE", "all");
    let commands = streaming_commands();
    let commands: Vec<Case> = commands
        .iter()
        .flat_map(|case| [case.clone(), recorded(case)])
        .collect();
    let calls = answers.iter().flat_map(|answer| {
        commands
            .iter()
            .map(|case| Call::new(case.clone(), answer.clone()))
    });
    ORACLE.assert_same_calls("the end of a stream", calls.collect());
}

/// The end marker is enough: nobody waits for the server to hang up.
#[test]
fn a_marked_stream_is_not_waited_for() {
    let marked = "data: {\"a\":1}\n\ndata: [DONE]\n\n";
    let answer = Answer::new(200, "text/event-stream", marked.as_bytes()).pace(Pace::Open);
    let call = Call::new(streaming_commands().remove(0), answer);
    let server = Server::start(call.respond.clone());
    let started = Instant::now();
    run_call(Cli::Rust, &call, &server);
    assert!(
        started.elapsed() < LINGER,
        "waits for the end of the connection"
    );
}

#[test]
fn verbose_logs_the_same_lines() {
    let calls = vec![
        Call::new(
            openai("openai v1.models --method GET --verbose"),
            Answer::json("{}"),
        ),
        Call::new(
            openai("openai v1.models --method GET --verbose"),
            Answer::json("{}"),
        )
        .tty(),
        Call::new(
            openai("openai v1.models --method GET --verbose"),
            Answer::status_json(401, r#"{"error":{"message":"no key"}}"#),
        ),
        Call::new(
            to_server(line("telegram getMe --verbose")).env("TELEGRAM_BOT_KEY", "123:abc"),
            Answer::json(r#"{"ok":true,"result":{}}"#),
        ),
        Call::new(
            line("openai v1.models --method GET --verbose --base-url http://127.0.0.1:9")
                .env("OPENAI_API_KEY", FAKE),
            Answer::json("{}"),
        ),
        Call::new(
            openai("openai v1.models --method GET --verbose --timeout 1500"),
            Answer::json("{}").pace(Pace::Silent),
        ),
    ];
    ORACLE.assert_same_calls("--verbose", calls);
}

#[test]
fn a_binary_answer_is_saved_the_same() {
    let bytes: Vec<u8> = (0..=255).collect();
    let audio = Answer::new(200, "audio/mpeg", &bytes);
    let speech = r#"{"model":"m","input":"hi","voice":"v"}"#;
    let openai_speech = || openai("openai v1.audio.speech").arg("--data").arg(speech);
    let eleven = |body: &str| {
        to_server(case(&["elevenlabs", "v1.soundGeneration", "--data", body]))
            .env("ELEVENLABS_API_KEY", FAKE)
    };
    let mut calls = vec![
        Call::new(openai_speech(), audio.clone()),
        Call::new(openai_speech(), audio.clone()).tty(),
        Call::new(openai_speech().arg("--quiet").arg("--json"), audio.clone()),
        Call::new(
            openai_speech().arg("--output-dir").arg("out/deep"),
            audio.clone(),
        ),
        Call::new(
            openai_speech().arg("--output-dir").arg("{sandbox}/home/x"),
            audio.clone(),
        ),
        Call::new(openai_speech().arg("--output-dir").arg(""), audio.clone()),
        Call::new(
            openai_speech().env("APICITY_OUTPUT_DIR", "{sandbox}/work/o"),
            audio.clone(),
        ),
        Call::new(
            openai_speech().env("CLAUDE_PROJECT_DIR", "{sandbox}/work/p"),
            audio.clone(),
        ),
        Call::new(
            openai_speech()
                .env("APICITY_OUTPUT_DIR", "{sandbox}/work/o")
                .env("CLAUDE_PROJECT_DIR", "{sandbox}/work/p"),
            audio.clone(),
        ),
        Call::new(
            openai_speech()
                .arg("--output-dir")
                .arg("{sandbox}/work/f")
                .env("APICITY_OUTPUT_DIR", "{sandbox}/work/o"),
            audio.clone(),
        ),
        // An output directory that is a file.
        Call::new(
            openai_speech()
                .arg("--output-dir")
                .arg("taken")
                .file("work/taken", "x"),
            audio.clone(),
        ),
        Call::new(
            openai_speech()
                .arg("--output-dir")
                .arg("taken/below")
                .file("work/taken", "x"),
            audio.clone(),
        ),
        Call::new(openai_speech(), Answer::new(200, "audio/mpeg", b"")),
        Call::new(
            openai_speech(),
            Answer::status_json(400, r#"{"error":{"message":"no"}}"#),
        ),
        Call::new(eleven(r#"{"text":"x"}"#), audio.clone()),
        Call::new(
            eleven(r#"{"text":"x","output_format":"pcm_16000"}"#),
            audio.clone(),
        ),
        Call::new(
            eleven(r#"{"text":"x","output_format":"opus_48000_32"}"#),
            audio.clone(),
        ),
    ];
    calls.push(Call::new(
        to_server(line("anthropic v1.files.content --fileId f1")).env("ANTHROPIC_API_KEY", FAKE),
        Answer::new(200, "application/pdf", &bytes),
    ));
    ORACLE.assert_same_calls("a binary answer", calls);
}

/// Answers `status` with a [`location`] of `place` to the first request, and
/// JSON to every request that has been sent on.
fn sends_on(status: u16, place: &'static str) -> NamedResponder {
    NamedResponder::new(
        format!("sends_on:{status}:{place}"),
        Arc::new(move |seen: &Seen| {
            if seen.target.contains("sent-on") {
                return Answer::json(r#"{"id":"arrived"}"#);
            }
            Answer::status_json(status, r#"{"error":{"message":"moved"}}"#)
                .header("location", &location(place, seen))
        }),
    )
}

#[test]
fn a_redirect_is_followed_the_same() {
    let get = || openai("openai v1.models --method GET");
    let post = || {
        openai("openai v1.embeddings")
            .arg("--data")
            .arg(r#"{"model":"m","input":"x"}"#)
    };
    let delete = || openai("openai v1.files --method DELETE --id f1");
    let patch = || {
        to_server(line(
            "elevenlabs v1.pronunciationDictionaries.update --id d1 --data",
        ))
        .arg(r#"{"name":"n"}"#)
        .env("ELEVENLABS_API_KEY", FAKE)
    };
    let mut calls = Vec::new();
    for status in [300, 301, 302, 303, 304, 307, 308] {
        for case in [get(), post(), delete(), patch()] {
            for place in ["/sent-on", "http://{elsewhere}/sent-on?q=1#part"] {
                calls.push(Call::with(case.clone(), sends_on(status, place)));
            }
        }
    }
    for place in [
        "",
        "sent-on",
        "?sent-on",
        "//",
        "https://",
        "ftp://x/sent-on",
        "http://{here}/loop",
        "http://user:pass@{here}/sent-on",
        "http://user@{elsewhere}/sent-on",
        "http:sent-on",
        "//{here}/sent-on",
        "\\sent-on",
        "http://127.0.0.1:9/closed",
        "/sent on",
    ] {
        calls.push(Call::with(get(), sends_on(302, place)));
        calls.push(Call::with(post().arg("--verbose"), sends_on(307, place)));
    }
    calls.push(Call::new(
        get(),
        Answer::status_json(302, r#"{"error":{"message":"nowhere"}}"#),
    ));
    ORACLE.assert_same_calls("redirects", calls);
}

#[test]
fn a_redirect_that_is_the_answer_is_not_followed() {
    let docs = || to_server(line("elevenlabs docs")).env("ELEVENLABS_API_KEY", FAKE);
    let calls = [301, 302, 307]
        .iter()
        .map(|status| Call::with(docs(), sends_on(*status, "/sent-on")))
        .chain([
            Call::new(docs(), Answer::json("{}")),
            Call::new(docs(), Answer::status_json(404, "{}")),
        ])
        .collect();
    ORACLE.assert_same_calls("a redirect that is the answer", calls);
}

/// A gzip stream cut short is left out: `src/http.rs` says why it ends
/// differently.
#[test]
fn a_compressed_answer_is_read_the_same() {
    let models = || openai("openai v1.models --method GET");
    let speech =
        || openai("openai v1.audio.speech --data").arg(r#"{"model":"m","input":"x","voice":"v"}"#);
    let stream = || {
        openai("openai v1.chat.completions --data")
            .arg(r#"{"model":"m","stream":true,"messages":[]}"#)
    };
    let events = b"data: {\"a\":1}\n\ndata: {\"b\":2}\n\ndata: [DONE]\n\n";
    let lies = Answer::json("{\"plain\":1}").header("content-encoding", "gzip");
    let calls = vec![
        Call::new(models(), Answer::json(JSON_RESULT).gzipped()),
        Call::new(
            models(),
            Answer::status_json(422, r#"{"error":{"message":"no"}}"#).gzipped(),
        ),
        Call::new(models(), Answer::json("").gzipped()),
        Call::new(
            speech(),
            Answer::new(200, "audio/mpeg", b"ID3 not really").gzipped(),
        ),
        Call::new(
            stream(),
            Answer::new(200, "text/event-stream", events).gzipped(),
        ),
        Call::new(
            models(),
            Answer::json(JSON_RESULT).header("content-encoding", "identity"),
        ),
        Call::new(models(), lies),
    ];
    ORACLE.assert_same_calls("compressed answers", calls);
}
