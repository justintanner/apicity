//! Reading a HAR file and writing one back the way each TypeScript writer
//! does.
//!
//! Two writers produce the files this crate has to reproduce byte for byte:
//!
//! - Polly's file persister, behind every recording under `tests/recordings`:
//!   `JSON.stringify(JSON.parse(stableStringify(har)), null, 2) + "\n"`, which
//!   sorts every object's keys;
//! - the capture writer and `apicity har scrub`:
//!   `JSON.stringify(har, null, 2) + "\n"`, which keeps keys as inserted.
//!
//! A document can be held as the typed [`Har`] or as a `serde_json::Value`.
//! The typed form is what the replay code reads. The value form keeps every
//! key in its original place, which the scrub rules and the capture writer
//! need.

use std::path::Path;

use serde_json::Value;

use crate::error::HarError;
use crate::js::json;
use crate::types::Har;

/// Reads a HAR document into the typed model.
pub fn parse_har(bytes: &[u8]) -> Result<Har, HarError> {
    Ok(serde_json::from_slice(bytes)?)
}

/// Reads a HAR file into the typed model.
pub fn read_har(path: &Path) -> Result<Har, HarError> {
    let bytes = std::fs::read(path)
        .map_err(|error| HarError::Io(format!("{}: {error}", path.display())))?;
    parse_har(&bytes).map_err(|error| HarError::Json(format!("{}: {error}", path.display())))
}

/// `JSON.parse(text)`: a HAR document as a value, keys in JavaScript order.
pub fn parse_document(text: &str) -> Result<Value, HarError> {
    Ok(json::parse(text)?)
}

/// The typed model as a value, for the rules that work on values.
pub fn har_to_value(har: &Har) -> Result<Value, HarError> {
    Ok(serde_json::to_value(har)?)
}

/// A value read back into the typed model.
pub fn har_from_value(value: Value) -> Result<Har, HarError> {
    Ok(serde_json::from_value(value)?)
}

/// What Polly's file persister writes for a document: keys sorted, two-space
/// indent, one trailing newline.
pub fn write_polly_document(document: &Value) -> String {
    let mut text = json::stable_stringify_pretty(document);
    text.push('\n');
    text
}

/// What the capture writer and `apicity har scrub` write for a document: keys
/// as they stand, two-space indent, one trailing newline.
pub fn write_capture_document(document: &Value) -> String {
    let mut text = json::stringify_pretty(document);
    text.push('\n');
    text
}

/// The typed model written the way Polly's file persister writes it.
pub fn write_polly_har(har: &Har) -> Result<String, HarError> {
    Ok(write_polly_document(&har_to_value(har)?))
}

/// The typed model written the way the capture writer writes it. Keys come
/// out in the model's field order, which is the order `exchangeToEntry`
/// builds an entry in.
pub fn write_capture_har(har: &Har) -> Result<String, HarError> {
    Ok(write_capture_document(&har_to_value(har)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SMALL: &str = r#"{"log":{"_recordingName":"a/b","creator":{"comment":"persister:fs","name":"Polly.JS","version":"6.0.6"},"entries":[{"_id":"x","_order":0,"cache":{},"request":{"bodySize":0,"cookies":[],"headers":[{"name":"a","value":"b","_fromType":"array"}],"headersSize":10,"httpVersion":"HTTP/1.1","method":"GET","queryString":[],"url":"https://a.b/"},"response":{"bodySize":2,"content":{"mimeType":"text/plain","size":2,"text":"ok"},"cookies":[],"headers":[],"headersSize":0,"httpVersion":"HTTP/1.1","redirectURL":"","status":200,"statusText":"OK"},"startedDateTime":"2026-01-01T00:00:00.000Z","time":12,"timings":{"blocked":-1,"connect":-1,"dns":-1,"receive":0,"send":0,"ssl":-1,"wait":12}}],"pages":[],"version":"1.2"}}"#;

    #[test]
    fn a_typed_round_trip_keeps_every_key() {
        let har = parse_har(SMALL.as_bytes()).unwrap();
        assert_eq!(har.log.recording_name.as_deref(), Some("a/b"));
        assert_eq!(har.log.entries[0].order, Some(0));
        let written = write_polly_har(&har).unwrap();
        let original = parse_document(SMALL).unwrap();
        assert_eq!(written, write_polly_document(&original));
        assert!(written.ends_with("}\n"));
        assert!(written.contains("\"_fromType\": \"array\""));
        assert!(written.contains("\"time\": 12,"));
    }

    #[test]
    fn the_capture_writer_keeps_key_order() {
        let document =
            parse_document(r#"{"log":{"version":"1.2","entries":[]},"b":1,"a":2}"#).unwrap();
        assert_eq!(
            write_capture_document(&document),
            "{\n  \"log\": {\n    \"version\": \"1.2\",\n    \"entries\": []\n  },\n  \"b\": 1,\n  \"a\": 2\n}\n"
        );
        assert_eq!(
            write_polly_document(&document),
            "{\n  \"a\": 2,\n  \"b\": 1,\n  \"log\": {\n    \"entries\": [],\n    \"version\": \"1.2\"\n  }\n}\n"
        );
    }
}
