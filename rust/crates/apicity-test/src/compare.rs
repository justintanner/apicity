//! Compare a request the core built with one the TypeScript oracle sent.

use apicity_core::{Blob, Body, Part, Piece, PreparedRequest};
use base64::Engine;
use serde_json::Value;
use sha2::{Digest, Sha256};

fn clip(text: &str) -> String {
    text.chars().take(240).collect()
}

fn recorded_headers(recorded: &Value) -> Vec<(String, String)> {
    recorded
        .get("headers")
        .and_then(Value::as_array)
        .map(|pairs| {
            pairs
                .iter()
                .filter_map(|pair| {
                    let name = pair.get(0)?.as_str()?;
                    let value = pair.get(1)?.as_str()?;
                    Some((name.to_string(), value.to_string()))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// How the media type of a file differs from the oracle's; a file without
/// one has an empty type in JavaScript.
fn diff_type(want: &Value, blob: &Blob) -> Option<String> {
    let want = want.get("type").and_then(Value::as_str).unwrap_or("");
    let got = blob.content_type.as_deref().unwrap_or("");
    (want != got).then(|| format!("type {got:?} != {want:?}"))
}

fn diff_multipart(expected: &[Value], actual: &[Part]) -> Option<String> {
    if expected.len() != actual.len() {
        return Some(format!(
            "multipart has {} parts, expected {}",
            actual.len(),
            expected.len()
        ));
    }
    for (want, got) in expected.iter().zip(actual) {
        let want_name = want.get("name").and_then(Value::as_str).unwrap_or("");
        match got {
            Part::Text { name, value } => {
                if name != want_name {
                    return Some(format!("part {name} != {want_name}"));
                }
                let Some(want_value) = want.get("value").and_then(Value::as_str) else {
                    return Some(format!("part {name} is text, expected a file"));
                };
                if value != want_value {
                    return Some(format!(
                        "part {name}: {} != {}",
                        clip(value),
                        clip(want_value)
                    ));
                }
            }
            Part::File { name, blob } => {
                if name != want_name {
                    return Some(format!("part {name} != {want_name}"));
                }
                let Some(file) = want.get("file") else {
                    return Some(format!("part {name} is a file, expected text"));
                };
                let want_sha = file.get("sha256").and_then(Value::as_str);
                if blob_digest(blob).as_deref() != want_sha {
                    return Some(format!("part {name}: file bytes differ"));
                }
                // `FormData` calls a file without a name `blob`.
                let filename = blob.filename.as_deref().unwrap_or("blob");
                let want_filename = file.get("filename").and_then(Value::as_str);
                if Some(filename) != want_filename {
                    return Some(format!(
                        "part {name}: filename {filename:?} != {want_filename:?}"
                    ));
                }
                if let Some(diff) = diff_type(file, blob) {
                    return Some(format!("part {name}: {diff}"));
                }
            }
        }
    }
    None
}

/// The bytes a file carries itself.
fn inlined_bytes(blob: &Blob) -> Option<Vec<u8>> {
    base64::engine::general_purpose::STANDARD
        .decode(blob.base64.as_deref()?)
        .ok()
}

/// The digest of a file: the one it is known by, or that of its own bytes.
fn blob_digest(blob: &Blob) -> Option<String> {
    let computed = || Some(hex::encode(Sha256::digest(inlined_bytes(blob)?)));
    blob.sha256.clone().or_else(computed)
}

/// The digest of a joined body, when every file in it carries its bytes.
fn joined_digest(pieces: &[Piece]) -> Option<String> {
    let mut digest = Sha256::new();
    for piece in pieces {
        match piece {
            Piece::Text(text) => digest.update(text.as_bytes()),
            Piece::File(blob) => digest.update(inlined_bytes(blob)?),
        }
    }
    Some(hex::encode(digest.finalize()))
}

/// Why `actual` differs from the recorded request, or `None`.
pub fn diff_request(recorded: &Value, actual: &PreparedRequest) -> Option<String> {
    let method = recorded.get("method").and_then(Value::as_str).unwrap_or("");
    if method != actual.method {
        return Some(format!("method {} != {method}", actual.method));
    }
    let url = recorded.get("url").and_then(Value::as_str).unwrap_or("");
    if url != actual.url {
        return Some(format!("url {} != {url}", actual.url));
    }
    let headers = recorded_headers(recorded);
    if headers != actual.headers {
        return Some(format!("headers {:?} != {:?}", actual.headers, headers));
    }
    let body = recorded.get("body").cloned().unwrap_or(Value::Null);
    let kind = body.get("kind").and_then(Value::as_str).unwrap_or("none");
    match (&actual.body, kind) {
        (Body::None, "none") => None,
        (Body::Text(text), "text" | "urlencoded") => {
            let want = body.get("text").and_then(Value::as_str).unwrap_or("");
            if text == want {
                None
            } else {
                Some(format!("body {} != {}", clip(text), clip(want)))
            }
        }
        (Body::Multipart(parts), "multipart") => {
            let want = body.get("parts").and_then(Value::as_array);
            diff_multipart(want.map(Vec::as_slice).unwrap_or(&[]), parts)
        }
        (Body::Bytes(blob), "bytes") => {
            let want = body.get("bytes").unwrap_or(&Value::Null);
            let digest = want.get("sha256").and_then(Value::as_str);
            if blob.sha256.is_some() && blob.sha256.as_deref() != digest {
                Some("body bytes differ".to_string())
            } else {
                diff_type(want, blob).map(|diff| format!("body {diff}"))
            }
        }
        (Body::Joined(pieces), "bytes") => {
            let want = body.pointer("/bytes/sha256").and_then(Value::as_str);
            let got = joined_digest(pieces);
            (got.as_deref() != want).then(|| "joined body differs".to_string())
        }
        (actual_body, kind) => Some(format!("body {actual_body:?} is not {kind}")),
    }
}
