//! No committed recording or text fixture holds a live request secret.
//!
//! This is the corpus walk of `tests/unit/har-request-secrets.test.ts`.
//! Request headers named in this crate's placeholder table hold exactly that
//! placeholder, and signed-URL parameters named in `SIGNED_URL_QUERY_PARAMS`
//! hold `***` or nothing. Both tables are `har_secrets`'s, which the har
//! vectors hold against `scripts/lib/har-secrets.mjs`. A finding names the
//! file and the header or parameter, and leaves the stored value out.
//!
//! `APICITY_SECRETS_CORPUS`, when set, is a scratch tree outside the
//! repository. The committed tree is still checked. The scratch tree is then
//! reported and the test fails, so a planted value can be proved without
//! committing one.

mod common;

use std::path::Path;

use apicity_har::har_secrets::{
    find_live_signed_url_params, find_unredacted_request_secrets,
    persisted_request_header_placeholder,
};
use apicity_har::js::json::{self, parse as parse_json};
use common::{files_under, repo_root};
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

fn is_text_file(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return false;
    };
    TEXT_EXTENSIONS
        .iter()
        .any(|extension| name.ends_with(extension))
}

fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

fn read_text(path: &Path) -> String {
    match std::fs::read(path) {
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

fn document_of(text: &str) -> Value {
    parse_json(text).unwrap_or_else(|_| Value::String(text.to_string()))
}

/// One read of each text file. A recording HAR is parsed once and checked for
/// both rules; every other text file is checked for signed-URL parameters.
fn scan_corpus(root: &Path) -> Scan {
    let mut leaks = Vec::new();
    let mut recording_hars = 0;
    let mut har_files = 0;
    let mut guarded_headers = 0;
    let mut seen = std::collections::BTreeSet::new();

    let recordings = root.join("tests/recordings");
    for path in files_under(&recordings) {
        if path.extension().and_then(|ext| ext.to_str()) != Some("har") {
            continue;
        }
        recording_hars += 1;
        let text = read_text(&path);
        let har = parse_json(&text).unwrap_or_else(|error| {
            panic!("{}: recording is not JSON ({error})", relative(root, &path))
        });
        header_leaks(root, &path, &har, &mut leaks);
        guarded_headers += count_guarded_headers(&har);
        if is_text_file(&path) {
            har_files += 1;
            signed_url_leaks(root, &path, &har, &mut leaks);
            seen.insert(path);
        }
    }

    for dir in TEXT_DIRS {
        for path in files_under(&root.join(dir)) {
            if !is_text_file(&path) || !seen.insert(path.clone()) {
                continue;
            }
            if path.extension().and_then(|ext| ext.to_str()) == Some("har") {
                har_files += 1;
            }
            let text = read_text(&path);
            signed_url_leaks(root, &path, &document_of(&text), &mut leaks);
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

    let root = repo_root();
    assert_committed_corpus(&scan_corpus(&root));

    // Proof hook. Unset on every committed run. A scratch tree lives outside
    // the repository; this panic is the failing output the proof records.
    if let Some(scratch) = std::env::var_os("APICITY_SECRETS_CORPUS") {
        let planted = scan_corpus(Path::new(&scratch));
        let report = if planted.leaks.is_empty() {
            "scratch corpus held no live secret".to_string()
        } else {
            planted.leaks.join("\n")
        };
        panic!("scratch corpus:\n{report}");
    }
}
