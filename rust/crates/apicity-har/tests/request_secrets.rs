//! No committed recording or text fixture holds a live request secret.
//!
//! This is the corpus walk of `tests/unit/har-request-secrets.test.ts`.
//! Request headers named in this crate's placeholder table hold exactly that
//! placeholder, and signed-URL parameters named in `SIGNED_URL_QUERY_PARAMS`
//! hold `***` or nothing. Both tables are `har_secrets`'s, which the har
//! vectors hold against `scripts/lib/har-secrets.mjs`. A finding names the
//! file and the header or parameter, and leaves the stored value out.

mod common;

use std::fs;
use std::path::{Path, PathBuf};

use apicity_har::har_secrets::{
    find_live_signed_url_params, find_unredacted_request_secrets,
    persisted_request_header_placeholder, UnredactedRequestSecret, SIGNED_URL_QUERY_PARAMS,
};
use apicity_har::js::json::{self, parse as parse_json};
use common::repo_root;
use serde_json::Value;

/// Extensions the Vitest guard reads. Matched on the file name, case-sensitive.
const TEXT_EXTENSIONS: &[&str] = &[
    ".har", ".json", ".jsonl", ".md", ".ts", ".tsv", ".golden", ".sdp", ".txt", ".html",
];

/// Directories the signed-URL walk reads, relative to the corpus root.
const TEXT_DIRS: &[&str] = &["tests/recordings", "tests/failures", "tests/fixtures"];

/// Header names the bead requires the table to keep. A floor, not a copy of
/// the table: dropping one here fails the walk instead of narrowing it.
const REQUIRED_HEADERS: &[&str] = &[
    "authorization",
    "x-api-key",
    "xi-api-key",
    "x-goog-api-key",
    "x-amz-security-token",
    "api-key",
];

struct Scan {
    leaks: Vec<String>,
    /// `*.har` files under `tests/recordings`.
    recording_hars: usize,
    /// `*.har` files under the three text directories.
    har_files: usize,
    /// Request headers whose names are in the placeholder table.
    guarded_headers: usize,
}

// Unlike common::files_under, fail if even a nested directory cannot be read.
fn text_files(dir: &Path, files: &mut Vec<PathBuf>) {
    let entries = fs::read_dir(dir).unwrap_or_else(|error| panic!("{}: {error}", dir.display()));
    for entry in entries {
        let entry = entry.unwrap_or_else(|error| panic!("{}: {error}", dir.display()));
        if entry.file_type().unwrap().is_dir() {
            text_files(&entry.path(), files);
        } else {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if TEXT_EXTENSIONS
                .iter()
                .any(|extension| name.ends_with(extension))
            {
                files.push(entry.path());
            }
        }
    }
}

fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

fn read_text(path: &Path) -> String {
    match fs::read(path) {
        Ok(bytes) => String::from_utf8_lossy(&bytes).into_owned(),
        Err(error) => panic!("{}: {error}", path.display()),
    }
}

fn header_leaks(root: &Path, path: &Path, har: &Value, leaks: &mut Vec<String>) {
    let file = relative(root, path);
    for leak in find_unredacted_request_secrets(har) {
        let placeholder = json::stringify(&Value::String(leak.placeholder.to_string()));
        leaks.push(format!(
            "{file}: entry {} request header {} is not {placeholder}",
            leak.entry_index, leak.name
        ));
    }
}

fn count_guarded_headers(har: &Value) -> usize {
    let Some(entries) = har
        .get("log")
        .and_then(|log| log.get("entries"))
        .and_then(Value::as_array)
    else {
        return 0;
    };
    let mut guarded = 0;
    for entry in entries {
        let Some(headers) = entry
            .get("request")
            .and_then(|request| request.get("headers"))
            .and_then(Value::as_array)
        else {
            continue;
        };
        for header in headers {
            let name = header.get("name").and_then(Value::as_str).unwrap_or("");
            if persisted_request_header_placeholder(name).is_some() {
                guarded += 1;
            }
        }
    }
    guarded
}

fn signed_url_leaks(root: &Path, path: &Path, document: &Value, leaks: &mut Vec<String>) {
    let file = relative(root, path);
    for leak in find_live_signed_url_params(document) {
        leaks.push(format!(
            "{file}: {} holds a value for {}",
            leak.path, leak.name
        ));
    }
}

/// One read of each text file. A recording HAR is parsed once and checked for
/// both rules; every other text file is checked for signed-URL parameters.
fn scan_corpus(root: &Path) -> Scan {
    let mut leaks = Vec::new();
    let mut recording_hars = 0;
    let mut har_files = 0;
    let mut guarded_headers = 0;

    for &dir in TEXT_DIRS {
        let mut files = Vec::new();
        text_files(&root.join(dir), &mut files);
        assert!(
            !files.is_empty(),
            "the walk reached no text file under {dir}"
        );
        files.sort();
        for path in files {
            let is_har = path.to_string_lossy().ends_with(".har");
            har_files += usize::from(is_har);
            let text = read_text(&path);
            let document = if dir == "tests/recordings" && is_har {
                recording_hars += 1;
                let har = parse_json(&text)
                    .unwrap_or_else(|_| panic!("{}: recording is not JSON", relative(root, &path)));
                header_leaks(root, &path, &har, &mut leaks);
                guarded_headers += count_guarded_headers(&har);
                har
            } else {
                parse_json(&text).unwrap_or_else(|_| Value::String(text))
            };
            signed_url_leaks(root, &path, &document, &mut leaks);
        }
    }

    Scan {
        leaks,
        recording_hars,
        har_files,
        guarded_headers,
    }
}

fn assert_committed_corpus(scan: &Scan) {
    assert!(
        scan.leaks.is_empty(),
        "{} live secret(s):\n{}",
        scan.leaks.len(),
        scan.leaks.join("\n")
    );
    assert!(
        scan.recording_hars > 0,
        "the walk reached no recording under tests/recordings"
    );
    assert!(
        scan.guarded_headers > 0,
        "the walk reached no guarded request header"
    );
    assert!(
        scan.har_files > 1000,
        "expected the committed HAR files, found {}",
        scan.har_files
    );
}

#[test]
fn committed_files_hold_no_live_request_secret() {
    for name in REQUIRED_HEADERS {
        assert!(
            persisted_request_header_placeholder(name).is_some(),
            "{name} left the placeholder table"
        );
    }
    assert_eq!(
        persisted_request_header_placeholder("authorization"),
        Some("Bearer ***")
    );

    assert_committed_corpus(&scan_corpus(&repo_root()));
}

#[test]
fn reports_only_planted_secrets_without_their_values() {
    let root = Path::new(env!("CARGO_TARGET_TMPDIR"))
        .join(format!("request-secrets-{}", std::process::id()));
    fs::create_dir(&root).unwrap();
    for dir in TEXT_DIRS {
        fs::create_dir_all(root.join(dir)).unwrap();
    }

    let har = serde_json::json!({"log": {"entries": [
        {"request": {"headers": [{"name": "authorization", "value": "Bearer ***"}]}},
        {"request": {"headers": [
            {"name": "content-type", "value": "application/json"},
            {"name": "authorization", "value": "Bearer planted-not-a-key"}
        ]}}
    ]}});
    fs::write(root.join("tests/recordings/example.har"), har.to_string()).unwrap();

    // Exercise one parameter from each storage family in both text and JSON.
    let params = [
        "X-Amz-Signature",
        "OSSAccessKeyId",
        "x-oss-security-token",
        "X-Tos-Credential",
        "X-Goog-Signature",
    ];
    for (family, names) in SIGNED_URL_QUERY_PARAMS {
        assert!(
            params
                .iter()
                .any(|param| names.iter().any(|name| name.eq_ignore_ascii_case(param))),
            "missing a control for {family}"
        );
    }
    let query = params
        .map(|name| format!("{name}=planted-not-a-signature"))
        .join("&");
    let url = format!("https://bucket.example/b?{query}");
    fs::write(
        root.join("tests/failures/example.txt"),
        format!("failed to fetch {url}\n"),
    )
    .unwrap();
    let fixture = serde_json::json!({
        "url": "https://bucket.example/a?X-Amz-Signature=***&X-Goog-Signature=",
        "queryString": [{"name": "x-oss-security-token", "value": "***"}],
        "nested": {"url": url}
    });
    fs::write(
        root.join("tests/fixtures/example.json"),
        fixture.to_string(),
    )
    .unwrap();

    let scan = scan_corpus(&root);
    fs::remove_dir_all(root).unwrap();
    assert_eq!(
        find_unredacted_request_secrets(&har),
        [UnredactedRequestSecret {
            entry_index: 1,
            header_index: 1,
            name: "authorization".to_string(),
            placeholder: "Bearer ***",
        }]
    );
    let mut expected = vec![
        r#"tests/recordings/example.har: entry 1 request header authorization is not "Bearer ***""#
            .to_string(),
    ];
    for location in [
        "tests/failures/example.txt: $",
        "tests/fixtures/example.json: $.nested.url",
    ] {
        expected.extend(params.map(|name| format!("{location} holds a value for {name}")));
    }
    assert!(scan
        .leaks
        .iter()
        .all(|finding| !finding.contains("planted-")));
    assert_eq!(scan.leaks, expected);
}
