//! What the committed recordings and transcripts hold, and what they may not:
//! the guards of `tests/functional/alibaba-live-transport.test.ts`,
//! `tests/integration/free-media-upload-tmpfiles.test.ts`,
//! `tests/integration/machgen-adapters.test.ts` and
//! `tests/integration/polymarket-gamma-events.test.ts`.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{json, Value};

fn tests_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../tests")
}

fn read(path: &Path) -> Value {
    let name = path.display();
    let text = fs::read_to_string(path).unwrap_or_else(|error| panic!("{name}: {error}"));
    serde_json::from_str(&text).unwrap_or_else(|error| panic!("{name}: {error}"))
}

fn entries(recording: &Value) -> &Vec<Value> {
    recording["log"]["entries"].as_array().expect("entries")
}

/// Calls `see` with each member of each object in `value`, at any depth.
fn members<'a>(value: &'a Value, see: &mut impl FnMut(&'a str, &'a Value)) {
    match value {
        Value::Array(items) => items.iter().for_each(|item| members(item, see)),
        Value::Object(object) => {
            for (key, item) in object {
                see(key, item);
                members(item, see);
            }
        }
        _ => {}
    }
}

const WORKSPACE: &str = "llm-xxxxxxxxxxxxxxxx";
const WORKSPACE_HOST: &str = "llm-xxxxxxxxxxxxxxxx.cn-beijing.maas.aliyuncs.com";

/// Whatever in `transcript` tells of a workspace or a key. What is found is
/// not repeated, only what kind of thing it is.
fn of_the_account(transcript: &Value) -> Vec<&'static str> {
    let mut found = Vec::new();
    let text = transcript.to_string();
    let is_key = |char: char| char.is_ascii_alphanumeric() || char == '_' || char == '-';
    let after = |mark: &str| -> Vec<(usize, String)> {
        let places = text.match_indices(mark);
        places
            .map(|(at, _)| (at, text[at + mark.len()..].to_string()))
            .collect()
    };
    for (_, rest) in after("sk-") {
        if rest.chars().take_while(|char| is_key(*char)).count() >= 8 {
            found.push("a key");
        }
    }
    for (_, rest) in after("Bearer") {
        if rest.starts_with(char::is_whitespace) {
            found.push("a bearer token");
        }
    }
    // An id is a word of its own, and may stand in a host or a path.
    // Capital letters make another one of it, and no placeholder.
    for word in text.split(|char: char| !is_key(char)) {
        for mark in ["llm-", "ws-"] {
            for (at, _) in word.to_ascii_lowercase().match_indices(mark) {
                let starts = at == 0 || word.as_bytes()[at - 1] == b'-';
                let rest = word[at + mark.len()..].chars();
                let length = rest.take_while(char::is_ascii_alphanumeric).count();
                let id = &word[at..at + mark.len() + length];
                if starts && length >= 6 && id != WORKSPACE {
                    found.push("a workspace id");
                }
            }
        }
    }
    let is_host = |char: char| char.is_ascii_alphanumeric() || char == '.' || char == '-';
    for host in text.split(|char: char| !is_host(char)) {
        let is_workspace = host.to_ascii_lowercase().contains(".maas.aliyuncs.com");
        if is_workspace && host != WORKSPACE_HOST {
            found.push("a workspace host");
        }
    }
    members(transcript, &mut |key, value| {
        let hash = value.as_str().unwrap_or_default();
        let is_hash = key.to_lowercase().ends_with("workspaceidhash");
        if is_hash && !hash.is_empty() && !hash.eq_ignore_ascii_case("WORKSPACE_ID_HASH") {
            found.push("a workspace hash");
        }
    });
    found
}

#[test]
fn no_transcript_of_qwen_audio_live_tells_of_the_account() {
    for name in ["qwen-audio-4-live", "unknown-model", "auth-error"] {
        let file = format!("fixtures/alibaba-live-{name}.transcript.json");
        let transcript = read(&tests_dir().join(file));
        let source = format!("wss://{WORKSPACE_HOST}/api-ws/v1/live");
        assert_eq!(transcript["source"], source, "{name}");
        let scrubbed = transcript["scrubbed"].as_array().expect("a list");
        assert!(scrubbed.contains(&json!("workspace id")), "{name}");
        assert_eq!(of_the_account(&transcript), [""; 0], "{name}");
    }
    // Made up, each in the place where a live one would be.
    for (planted, kind) in [
        (json!({"a": "sk-abcdefgh"}), "a key"),
        (json!({"a": "Bearer x"}), "a bearer token"),
        (json!({"a": ["llm-abcdef"]}), "a workspace id"),
        (json!({"a": "/ws-ABC123/"}), "a workspace id"),
        (
            json!({"a": "wss://other.cn-beijing.maas.aliyuncs.com/x"}),
            "a workspace host",
        ),
        (
            json!({"a": {"workspaceIdHash": "0f0f"}}),
            "a workspace hash",
        ),
        // Each of these begins like the placeholder, or is it in capitals.
        (
            json!({"a": {"workspaceIdHash": "WORKSPACE_ID_HASH_0f0f"}}),
            "a workspace hash",
        ),
        (json!({"a": "llm-xxxxxxxxxxxxxxxxabc"}), "a workspace id"),
        (json!({"a": "LLM-XXXXXXXXXXXXXXXX"}), "a workspace id"),
        (
            json!({"a": "llm-xxxxxxxxxxxxxxxx.CN-BEIJING.maas.aliyuncs.com"}),
            "a workspace host",
        ),
    ] {
        assert_eq!(of_the_account(&planted), [kind], "{planted}");
    }
    let clean = json!({"a": {"workspaceIdHash": "WORKSPACE_ID_HASH", "b": "sk-short"}});
    assert_eq!(of_the_account(&clean), [""; 0]);
}

#[test]
fn an_upload_is_recorded_as_a_summary_of_its_form() {
    for (recording, filename, content_type, size) in [
        ("upload_4132818341", "test.txt", "text/plain", 16),
        ("upload-image_3924478405", "cat1.jpg", "image/jpeg", 83558),
        ("upload-video_466177323", "jump.mp4", "video/mp4", 1318021),
    ] {
        let path =
            format!("recordings/free-media-upload_1393460724/tmpfiles-{recording}/recording.har");
        let recording = read(&tests_dir().join(path));
        let sent = &entries(&recording)[0]["request"]["postData"];
        assert_eq!(sent["mimeType"], "multipart/form-data", "{filename}");
        let form: Value =
            serde_json::from_str(sent["text"].as_str().expect("a text")).expect("a summary");
        let file = json!({
            "_file": true,
            "filename": filename,
            "contentType": content_type,
            "size": size,
        });
        assert_eq!(form, json!({"_multipart": true, "file": file}));
    }
}

/// An `upload_url` lets its reader write the file, so no more than its origin
/// is kept.
fn is_redacted(url: &Value) -> bool {
    match url {
        Value::Null => true,
        Value::String(url) if url == "***" => true,
        Value::String(url) => url
            .strip_prefix("https://")
            .and_then(|rest| rest.strip_suffix("/***"))
            .is_some_and(|host| !host.is_empty() && !host.contains(['/', '?', '#'])),
        _ => false,
    }
}

/// The address of a session to upload to is the same permission.
fn is_upload_session(url: &str) -> bool {
    url.contains("?upload_id=") || url.contains("&upload_id=")
}

fn recordings_under(dir: &Path, found: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(dir).expect("a directory") {
        let path = entry.expect("an entry").path();
        if path.is_dir() {
            recordings_under(&path, found);
        } else if path.ends_with("recording.har") {
            found.push(path);
        }
    }
}

#[test]
fn no_recording_of_machgen_holds_a_live_upload_url() {
    let mut files = Vec::new();
    for entry in fs::read_dir(tests_dir().join("recordings")).expect("recordings") {
        let entry = entry.expect("an entry");
        if entry.file_name().to_string_lossy().starts_with("machgen_") {
            recordings_under(&entry.path(), &mut files);
        }
    }
    assert!(!files.is_empty());
    let mut redacted = 0;
    for file in &files {
        let recording = read(file);
        for entry in entries(&recording) {
            let address = entry["request"]["url"].as_str().expect("an address");
            assert!(!is_upload_session(address), "{}", file.display());
            let answer = entry["response"]["content"]["text"].as_str();
            let Ok(body) = serde_json::from_str::<Value>(answer.unwrap_or_default()) else {
                continue;
            };
            members(&body, &mut |key, url| {
                if key == "upload_url" {
                    assert!(is_redacted(url), "{}", file.display());
                    redacted += usize::from(!url.is_null());
                }
            });
        }
    }
    // The recording of a reservation has one.
    assert!(redacted > 0);
    for live in [
        "https://a.test/b/***",
        "https://a.test/b?c=d",
        "http://a.test/***",
        "",
    ] {
        assert!(!is_redacted(&json!(live)), "{live}");
    }
    assert!(is_upload_session("https://a.test/b?c=d&upload_id=e"));
}

#[test]
fn the_recorded_event_list_of_polymarket_says_it_is_deprecated() {
    let path = "recordings/polymarket_3782428595/gamma-events-list_3407432115/recording.har";
    let recording = read(&tests_dir().join(path));
    let headers = &entries(&recording)[0]["response"]["headers"];
    let said = |name: &str| {
        let headers = headers.as_array().expect("headers");
        let named = |header: &&Value| {
            let found = header["name"].as_str().expect("a name");
            found.eq_ignore_ascii_case(name)
        };
        headers.iter().rfind(named).map(|header| &header["value"])
    };
    assert_eq!(said("deprecation"), Some(&json!("true")));
    assert_eq!(
        said("sunset"),
        Some(&json!("Fri, 01 May 2026 00:00:00 GMT"))
    );
    assert_eq!(
        said("warning"),
        Some(&json!("299 - \"use /events/keyset\""))
    );
}
