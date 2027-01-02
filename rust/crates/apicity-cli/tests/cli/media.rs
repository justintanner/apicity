//! Tier 3, differential: media in a JSON result. Links, inline base64 and
//! `gs://` URIs are saved into the output directory, and the result printed
//! gets a `<key>_savedTo` beside each. The local server serves the files, so
//! both CLIs really download them.

#![cfg(unix)]

use std::sync::Arc;

use crate::common;
use common::calls::{location, to_server, with_media, Call, NamedResponder};
use common::oracle::Oracle;
use common::server::{Answer, Pace, Seen};
use common::{case, line, Case};

static ORACLE: Oracle = Oracle::new(module_path!());

const FAKE: &str = "test-key";

/// The files below `/media/`, by name.
fn media(name: &str) -> Answer {
    match name {
        "a.png" => Answer::new(200, "image/png", b"\x89PNG not really"),
        "b.jpg" => Answer::new(200, "image/jpeg; charset=binary", b"\xff\xd8\xff"),
        "c.mp4" => Answer::new(200, "video/mp4", b"\x00\x00\x00\x18ftypmp42"),
        "d.mp3" => Answer::new(200, "audio/mpeg", b"ID3"),
        "e.pdf" => Answer::new(200, "application/pdf", b"%PDF-1.4"),
        "octet.webm" => Answer::new(200, "application/octet-stream", b"webm"),
        "untyped.gif" => Answer::new(200, "", b"GIF89a"),
        "noext" => Answer::new(200, "application/octet-stream", b"raw"),
        "longext.filename" => Answer::new(200, "application/octet-stream", b"raw"),
        "svg" => Answer::new(200, "image/svg+xml", b"<svg/>"),
        "empty.png" => Answer::new(200, "image/png", b""),
        "page" => Answer::new(200, "text/html; charset=utf-8", b"<html></html>"),
        "xhtml" => Answer::new(200, "application/xhtml+xml", b"<html/>"),
        "json.json" => Answer::json("{\"a\":1}"),
        "missing.png" => Answer::new(404, "text/plain", b"gone"),
        "broken.png" => Answer::new(500, "text/plain", b"boom"),
        "moved.png" => Answer::new(302, "", b"").header("location", "{server}/media/a.png"),
        "dropped.png" => Answer::new(200, "image/png", b"x").pace(Pace::Dropped),
        "cut.png" => Answer::new(200, "image/png", b"0123456789").pace(Pace::BrokenOff),
        _ => Answer::new(404, "text/plain", b"no such file"),
    }
}

fn wavespeed(result: &str, extra: &str) -> Call {
    let mut case = to_server(line("wavespeed api.v3.predictions.result --id abc"))
        .env("WAVESPEED_API_KEY", FAKE);
    for word in extra.split_whitespace() {
        case = case.arg(word);
    }
    Call::with(case, with_media(Answer::json(result), media))
}

#[test]
fn links_in_a_result_are_saved_the_same() {
    let results = [
        r#"{"url":"{server}/media/a.png"}"#,
        r#"{"data":{"outputs":["{server}/media/a.png","{server}/media/c.mp4"]}}"#,
        r#"{"outputs":["{server}/media/a.png","{server}/media/a.png",7,null,"text"]}"#,
        r#"{"outputs":[]}"#,
        r#"{"outputs":"{server}/media/a.png"}"#,
        r#"[{"audio_url":"{server}/media/d.mp3"},{"video_url":"{server}/media/c.mp4"}]"#,
        r#"{"image":{"url":"{server}/media/b.jpg"},"file_url":"{server}/media/e.pdf"}"#,
        r#"[{"url":"{server}/media/a.png"},{"url":"{server}/media/b.jpg"}]"#,
        r#"{"url":"{server}/media/octet.webm"}"#,
        r#"{"url":"{server}/media/untyped.gif?sig=abc"}"#,
        r#"{"url":"{server}/media/noext"}"#,
        r#"{"url":"{server}/media/longext.filename"}"#,
        r#"{"url":"{server}/media/svg"}"#,
        r#"{"url":"{server}/media/empty.png"}"#,
        r#"{"url":"{server}/media/page"}"#,
        r#"{"url":"{server}/media/xhtml"}"#,
        r#"{"url":"{server}/media/json.json"}"#,
        r#"{"url":"{server}/media/missing.png"}"#,
        r#"{"url":"{server}/media/broken.png"}"#,
        r#"{"url":"{server}/media/moved.png"}"#,
        r#"{"url":"{server}/media/dropped.png"}"#,
        r#"{"url":"{server}/media/cut.png"}"#,
        r#"{"url":"http://127.0.0.1:9/closed.png"}"#,
        r#"{"url":"https://"}"#,
        r#"{"url":"ftp://127.0.0.1/x.png"}"#,
        r#"{"url":""}"#,
        r#"{"upload_url":"{server}/media/up","url":"{server}/media/a.png"}"#,
        r#"{"image_urls":["{server}/media/a.png"]}"#,
        r#"{"resultUrls":["{server}/media/a.png","{server}/media/missing.png","{server}/media/page"]}"#,
        r#"{"resultJson":"{\"resultUrls\":[\"{server}/media/a.png\",\"{server}/media/b.jpg\"]}"}"#,
        r#"{"resultJson":"not json"}"#,
        r#"{"resultJson":"{\"video_url\":\"{server}/media/c.mp4\",\"n\":{\"url\":\"{server}/media/c.mp4\"}}"}"#,
        r#"{"fileData":{"fileUri":"{server}/media/noext","mimeType":"video/mp4"}}"#,
        r#"{"fileData":{"fileUri":"{server}/media/a.png"}}"#,
        r#"{"url":"{server}/media/a.png","nested":{"url":"{server}/media/a.png"},"2":{"url":"{server}/media/b.jpg"}}"#,
        r#"[{"maskUrl":"{server}/media/a.png"},{"downloadUrl":"{server}/media/b.jpg"},{"download_url":"{server}/media/c.mp4"},{"imageUrl":"{server}/media/a.png?2"},{"fileUrl":"{server}/media/e.pdf"}]"#,
    ];
    let mut calls: Vec<Call> = results.iter().map(|result| wavespeed(result, "")).collect();
    // One link per object: the TypeScript CLI writes the `_savedTo` keys of
    // one object in the order its downloads end, which no two runs share.
    let several = r#"{"outputs":["{server}/media/a.png","{server}/media/c.mp4"],"extra":{"url":"{server}/media/missing.png"}}"#;
    calls.push(wavespeed(several, "--quiet"));
    calls.push(wavespeed(several, "--output-dir out"));
    calls.push(wavespeed(several, "").tty());
    calls.push(wavespeed(several, "--output-dir {sandbox}/work/taken/x"));
    let mut blocked = wavespeed(several, "--output-dir taken");
    blocked.case = blocked.case.file("work/taken", "a file, not a directory");
    calls.push(blocked);
    ORACLE.assert_same_calls("links in a result", calls);
}

#[test]
fn verbose_lists_the_downloads_too() {
    // One link each: parallel downloads end in no fixed order.
    let calls = vec![
        wavespeed(r#"{"url":"{server}/media/a.png"}"#, "--verbose"),
        wavespeed(r#"{"url":"{server}/media/missing.png"}"#, "--verbose"),
        wavespeed(r#"{"url":"{server}/media/dropped.png"}"#, "--verbose"),
        wavespeed(
            r#"{"url":"{server}/media/a.png?X-Amz-Signature=abc&x=1"}"#,
            "--verbose",
        ),
        // A base URL beside a credential in the path hides every URL.
        Call::with(
            to_server(line("telegram getFile --verbose --data")).env("TELEGRAM_BOT_KEY", "123:abc"),
            with_media(Answer::json(r#"{"ok":true,"result":{}}"#), media),
        ),
        Call::with(
            to_server(line("telegram getMe --verbose").env("TELEGRAM_BOT_KEY", "123:abc")),
            with_media(
                Answer::json(r#"{"ok":true,"result":{"url":"{server}/media/a.png"}}"#),
                media,
            ),
        ),
    ];
    ORACLE.assert_same_calls("downloads under --verbose", calls);
}

/// The same rules as for a call (`calls.rs`), with other words for what goes
/// wrong.
#[test]
fn a_link_that_moved_is_saved_the_same() {
    let mut calls = Vec::new();
    let places = [
        "/media/a.png",
        "a.png",
        "http://{elsewhere}/media/a.png",
        "",
        "//",
        "ftp://x/a.png",
        "http://{here}/media/moved",
        "http://user:pass@{here}/media/a.png",
        "http://127.0.0.1:9/a.png",
    ];
    for status in [301, 302, 303, 307, 308] {
        for place in places {
            let answer = move |seen: &Seen| match seen.path().strip_prefix("/media/") {
                Some("moved") => {
                    Answer::new(status, "", b"").header("location", &location(place, seen))
                }
                Some(name) => media(name),
                None => Answer::json(r#"{"url":"{server}/media/moved"}"#),
            };
            let verbose = if status == 302 { "--verbose" } else { "" };
            let case = wavespeed("{}", verbose).case;
            calls.push(Call::with(
                case,
                NamedResponder::new(format!("moved:{status}:{place}"), Arc::new(answer)),
            ));
        }
    }
    let links = [
        "http://user:pass@{server-host}/media/a.png",
        "http://",
        "http://[",
        "https://:80/a.png",
    ];
    calls.extend(links.map(|link| {
        let case = wavespeed("{}", "").case;
        let answer = move |seen: &Seen| {
            let host = seen.header("host").unwrap_or("");
            Answer::json(&format!(
                r#"{{"url":"{}"}}"#,
                link.replace("{server-host}", host)
            ))
        };
        Call::with(
            case,
            NamedResponder::new(format!("link:{link}"), Arc::new(answer)),
        )
    }));
    ORACLE.assert_same_calls("links that moved", calls);
}

fn openai_images(result: &str, request: &str) -> Call {
    let case = to_server(case(&[
        "openai",
        "v1.images.generations",
        "--data",
        request,
    ]))
    .env("OPENAI_API_KEY", FAKE);
    Call::new(case, Answer::json(result))
}

#[test]
fn inline_media_is_saved_the_same() {
    let request = r#"{"model":"m","prompt":"p"}"#;
    let mut calls = vec![
        openai_images(r#"{"data":[{"b64_json":"aGVsbG8="}]}"#, request),
        openai_images(
            r#"{"output_format":"webp","data":[{"b64_json":"aGVsbG8="}]}"#,
            request,
        ),
        openai_images(
            r#"{"data":[{"b64_json":"aGVsbG8=","mime_type":"image/jpeg"}]}"#,
            request,
        ),
        openai_images(
            r#"{"data":[{"b64_json":"aGVsbG8="},{"b64_json":"d29ybGQ="}]}"#,
            request,
        ),
        openai_images(r#"{"data":[{"b64_json":"!!not base64!!"}]}"#, request),
        openai_images(r#"{"data":[{"b64_json":""}]}"#, request),
        openai_images(r#"{"data":[{"b64_json":17}]}"#, request),
        openai_images(
            r#"{"data":[{"b64_json":"aGVsbG8="}]}"#,
            r#"{"model":"m","prompt":"p","output_format":"jpeg"}"#,
        ),
    ];
    let google = |result: &str| {
        Call::new(
            to_server(case(&[
                "google",
                "v1.publishers.google.models.generateContent",
                "--model",
                "gemini-x",
                "--data",
                r#"{"contents":[]}"#,
            ]))
            .env("GOOGLE_API_KEY", FAKE),
            Answer::json(result),
        )
    };
    // The download goes to Google's own host, so only its line shows where.
    let google_object = |result: &str| {
        let mut call = google(result);
        call.case = call.case.arg("--verbose").env("GOOGLE_OAUTH_TOKEN", FAKE);
        call
    };
    calls.extend([
        google(r#"{"candidates":[{"content":{"parts":[{"inlineData":{"mimeType":"image/png","data":"aGk="}}]}}]}"#),
        google(r#"{"candidates":[{"content":{"parts":[{"inlineData":{"mimeType":"text/plain","data":"aGk="}}]}}]}"#),
        google(r#"{"candidates":[{"content":{"parts":[{"inlineData":{"data":"aGk="}}]}}]}"#),
        google(r#"{"outputs":[{"type":"image","mime_type":"image/webp","data":"aGk="},{"type":"text","mime_type":"image/webp","data":"aGk="}]}"#),
        google(r#"{"predictions":[{"bytesBase64Encoded":"aGk=","mimeType":"video/mp4"}]}"#),
        google_object(r#"{"response":{"gcsUri":"gs://bucket/dir/clip.mp4"}}"#),
        google_object(r#"{"response":{"gcsUri":"gs://bucket"}}"#),
    ]);
    let eleven = |result: &str, request: &str| {
        Call::new(
            to_server(case(&[
                "elevenlabs",
                "v1.textToSpeech.withTimestamps",
                "--voiceId",
                "v1",
                "--data",
                request,
            ]))
            .env("ELEVENLABS_API_KEY", FAKE),
            Answer::json(result),
        )
    };
    calls.extend([
        eleven(
            r#"{"audio_base64":"aGk=","alignment":null}"#,
            r#"{"text":"x"}"#,
        ),
        eleven(
            r#"{"audio_base64":"aGk="}"#,
            r#"{"text":"x","output_format":"pcm_16000"}"#,
        ),
        eleven(
            r#"{"previews":[{"audio_base_64":"aGk=","media_type":"audio/wav"}]}"#,
            r#"{"text":"x"}"#,
        ),
    ]);
    ORACLE.assert_same_calls("inline media", calls);
}

/// Endless rows link to web pages; the CLI requests none of them.
#[test]
fn a_provider_of_page_links_downloads_nothing() {
    let answer = with_media(
        Answer::json(r#"{"trends":[{"url":"{server}/media/a.png"}]}"#),
        media,
    );
    let call: Case = to_server(line("endless social.trends.public --region US"));
    ORACLE.assert_same_calls("page links", vec![Call::with(call, answer)]);
}
