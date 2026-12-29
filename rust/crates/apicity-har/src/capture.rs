//! A captured call as the files it is kept in: the recording, and its row in
//! the index of the capture directory.

use serde_json::{json, Map, Value};

use crate::js::json::{stringify, stringify_pretty};
use crate::js::uri::encode_uri_component;
use crate::scrub::{is_truthy, scrub_har};

/// The entry of one exchange, on its way into a recording.
#[derive(Debug, Clone)]
pub struct Captured {
    pub entry: Value,
    /// Equal for two polls that got the same answer.
    pub fingerprint: Option<String>,
}

/// What to write, and where in the capture directory.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CaptureFiles {
    /// The recording's path.
    pub file: String,
    pub text: String,
    /// The line to add to `index.jsonl`.
    pub row: String,
}

/// A name as one path segment: no separator, and no dot to climb with.
fn segment(name: &str) -> String {
    encode_uri_component(name).replace('.', "%2E")
}

/// A dot path as one segment that still reads as a dot path.
fn endpoint_segment(dot_path: &str) -> String {
    let parts: Vec<String> = dot_path
        .split('.')
        .map(|part| match part.is_empty() {
            true => "%2E".to_string(),
            false => segment(part),
        })
        .collect();
    parts.join(".")
}

/// The entries, with a run of polls that got the same answer counted on its
/// first one. Only a GET is a poll: two equal submissions are two calls.
fn without_repeated_polls(exchanges: Vec<Captured>) -> Vec<Value> {
    let mut entries: Vec<Value> = Vec::new();
    let mut last: Option<String> = None;
    for Captured { entry, fingerprint } in exchanges {
        let is_poll = entry["request"]["method"] == "GET";
        let is_repeat = is_poll && fingerprint.is_some() && fingerprint == last;
        last = fingerprint;
        match entries.last_mut().filter(|_| is_repeat) {
            Some(first) => {
                let count = first["_apicity"]["pollRepeat"].as_u64().unwrap_or(0);
                first["_apicity"]["pollRepeat"] = json!(count + 1);
            }
            None => entries.push(entry),
        }
    }
    entries
}

fn text_of<'a>(meta: &'a Value, name: &str) -> &'a str {
    meta.get(name).and_then(Value::as_str).unwrap_or_default()
}

fn index_row(meta: &Value, file: &str) -> Value {
    let mut row = Map::new();
    let mut set = |name: &str, value: Option<&Value>| {
        if let Some(value) = value {
            row.insert(name.to_string(), value.clone());
        }
    };
    set("ts", meta.get("startedAt"));
    for field in ["callId", "provider", "endpoint", "outcome", "status"] {
        set(field, meta.get(field));
    }
    set("file", Some(&json!(file)));
    set("context", meta.get("context"));
    if let Some(estimate) = meta
        .get("estimate")
        .filter(|estimate| is_truthy(Some(estimate)))
    {
        set("estimateUsd", estimate.get("usd"));
    }
    Value::Object(row)
}

/// The files of one call. `meta` is what the capture noted about the call as
/// a whole; only scrubbed text comes out.
pub fn capture_files(
    version: &str,
    meta: Value,
    exchanges: Vec<Captured>,
) -> Result<CaptureFiles, String> {
    let mut har = json!({"log": {
        "version": "1.2",
        "creator": {"name": "apicity", "version": version},
        "_apicity": meta,
        "entries": without_repeated_polls(exchanges),
    }});
    scrub_har(&mut har)?;
    let meta = &har["log"]["_apicity"];
    let file = format!(
        "{}/{}/{}-{}.har",
        segment(text_of(meta, "provider")),
        endpoint_segment(text_of(meta, "endpoint")),
        text_of(meta, "startedAt").replace(':', "-"),
        segment(text_of(meta, "callId")),
    );
    Ok(CaptureFiles {
        text: format!("{}\n", stringify_pretty(&har)),
        row: format!("{}\n", stringify(&index_row(meta, &file))),
        file,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn captured(method: &str, fingerprint: &str) -> Captured {
        Captured {
            entry: json!({"request": {"method": method, "url": "https://a.b/"}, "_apicity": {}}),
            fingerprint: Some(fingerprint.to_string()),
        }
    }

    fn repeats(exchanges: Vec<Captured>) -> Vec<Value> {
        let entries = without_repeated_polls(exchanges);
        entries
            .iter()
            .map(|entry| entry["_apicity"]["pollRepeat"].clone())
            .collect()
    }

    #[test]
    fn only_equal_reads_in_a_row_are_polls() {
        let get = |fingerprint: &str| captured("GET", fingerprint);
        assert_eq!(
            repeats(vec![get("a"), get("a"), get("a"), get("b"), get("a")]),
            [json!(2), Value::Null, Value::Null,]
        );
        let post = || captured("POST", "a");
        assert_eq!(repeats(vec![post(), post()]), [Value::Null, Value::Null]);
    }

    #[test]
    fn a_name_cannot_leave_its_directory() {
        assert_eq!(segment("../a b"), "%2E%2E%2Fa%20b");
        assert_eq!(endpoint_segment("v1..chat/x"), "v1.%2E.chat%2Fx");
    }

    #[test]
    fn a_call_is_kept_as_a_file_and_a_row() {
        let meta = json!({
            "provider": "openai",
            "endpoint": "v1.chat",
            "input": {"api_key": "sk-1"},
            "callId": "id",
            "outcome": "ok",
            "context": {"run": 1},
            "startedAt": "2026-01-02T03:04:05.678Z",
            "estimate": {"usd": 0.5},
        });
        let files = capture_files("1.2.3", meta, vec![captured("GET", "a")]).unwrap();
        assert_eq!(files.file, "openai/v1.chat/2026-01-02T03-04-05.678Z-id.har");
        assert_eq!(
            files.row,
            "{\"ts\":\"2026-01-02T03:04:05.678Z\",\"callId\":\"id\",\"provider\":\"openai\",\
             \"endpoint\":\"v1.chat\",\"outcome\":\"ok\",\"file\":\
             \"openai/v1.chat/2026-01-02T03-04-05.678Z-id.har\",\"context\":{\"run\":1},\
             \"estimateUsd\":0.5}\n"
        );
        assert!(files.text.contains("\"api_key\": \"***\""));
        assert!(files.text.ends_with("}\n"));
    }
}
