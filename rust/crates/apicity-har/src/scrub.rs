//! The scrub rules, applied to one entry or to a whole recording.

use serde_json::{json, Map, Value};
use url::Url;

use crate::js::json::{parse, stringify};
use crate::persist::redact_persisted_har_secrets;

/// What a value a rule cannot name is scrubbed as: some rules only apply to
/// one provider's host.
const LOCAL_URL: &str = "https://local.invalid/";

/// JavaScript's truthiness, of a member that may be missing.
pub fn is_truthy(value: Option<&Value>) -> bool {
    match value {
        None | Some(Value::Null | Value::Bool(false)) => false,
        Some(Value::Number(number)) => number.as_f64() != Some(0.0),
        Some(Value::String(text)) => !text.is_empty(),
        Some(_) => true,
    }
}

/// What reading `member` of a value that has no members says.
pub fn unreadable(value: Option<&Value>, member: &str) -> String {
    let what = if value.is_some() { "null" } else { "undefined" };
    format!("Cannot read properties of {what} (reading '{member}')")
}

/// `new URL(url).searchParams` as HAR name and value pairs.
pub fn query_pairs(url: &str) -> Result<Value, String> {
    let parsed = Url::parse(url).map_err(|_| "Invalid URL".to_string())?;
    let pairs = parsed
        .query_pairs()
        .map(|(name, value)| json!({"name": name, "value": value}))
        .collect();
    Ok(Value::Array(pairs))
}

/// Scrub one entry in place. Its query list is read again from the scrubbed
/// URL, so the two never disagree.
pub fn scrub_entry(entry: &mut Value) -> Result<(), String> {
    redact_persisted_har_secrets(entry);
    let Some(request) = entry.get_mut("request").and_then(Value::as_object_mut) else {
        return Ok(());
    };
    let url = request
        .get("url")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if url.is_empty() || !is_truthy(request.get("queryString")) {
        return Ok(());
    }
    let pairs = query_pairs(url)?;
    request.insert("queryString".to_string(), pairs);
    Ok(())
}

/// The URL alone, scrubbed the way a recording's is.
pub fn scrub_url(url: &str) -> String {
    let mut entry = json!({"request": {"url": url}});
    redact_persisted_har_secrets(&mut entry);
    entry["request"]["url"].as_str().unwrap_or(url).to_string()
}

fn text_at<'a>(entry: &'a Value, pointer: &str) -> &'a str {
    entry
        .pointer(pointer)
        .and_then(Value::as_str)
        .unwrap_or_default()
}

/// Scrub a value as if it had been sent to `url`, and then as if it had been
/// the answer: call input is a request body, and an error can quote either.
fn scrub_value(value: &mut Value, url: &Value) -> Result<(), String> {
    let mut entry = json!({"request": {"url": url, "postData": {"text": stringify(value)}}});
    scrub_entry(&mut entry)?;
    let sent = text_at(&entry, "/request/postData/text").to_string();
    entry["response"] = json!({"content": {"text": sent}});
    scrub_entry(&mut entry)?;
    *value = parse(text_at(&entry, "/response/content/text"))
        .map_err(|error| error.message.to_string())?;
    Ok(())
}

fn log_of(har: &mut Value) -> Result<&mut Map<String, Value>, String> {
    if har.is_null() {
        return Err(unreadable(Some(har), "log"));
    }
    match har.get_mut("log") {
        Some(Value::Object(log)) => Ok(log),
        Some(Value::Null) => Err(unreadable(Some(&Value::Null), "entries")),
        Some(_) => Err("har.log.entries is not iterable".to_string()),
        None => Err(unreadable(None, "entries")),
    }
}

/// The entries of a recording, or what JavaScript says of one without any.
pub fn entries_of(har: &mut Value) -> Result<&mut Vec<Value>, String> {
    match log_of(har)?.get_mut("entries") {
        Some(Value::Array(entries)) => Ok(entries),
        _ => Err("har.log.entries is not iterable".to_string()),
    }
}

/// The URL whose rules the call's own metadata is scrubbed by.
fn metadata_url(provider: Option<&str>, entries: &[Value]) -> Value {
    match provider {
        Some("telegram") => return json!("https://api.telegram.org/bot***/call"),
        Some("polymarket") => return json!("https://clob.polymarket.com/"),
        _ => {}
    }
    let first = entries
        .first()
        .and_then(|entry| entry.pointer("/request/url"));
    first
        .filter(|url| !url.is_null())
        .cloned()
        .unwrap_or_else(|| json!(LOCAL_URL))
}

/// Scrub a recording in place: every entry, then what the capture noted
/// about the call, its input included.
pub fn scrub_har(har: &mut Value) -> Result<(), String> {
    let entries = entries_of(har)?;
    entries.iter_mut().try_for_each(scrub_entry)?;
    let provider = har
        .pointer("/log/_apicity/provider")
        .and_then(Value::as_str);
    let entries = har["log"]["entries"]
        .as_array()
        .map_or(&[][..], Vec::as_slice);
    let url = metadata_url(provider, entries);

    let Some(meta) = har
        .pointer_mut("/log/_apicity")
        .and_then(Value::as_object_mut)
    else {
        return Ok(());
    };
    if let Some(input) = meta.get_mut("input") {
        scrub_value(input, &url)?;
    }
    for field in ["estimate", "context", "error"] {
        if let Some(value) = meta.get_mut(field).filter(|value| is_truthy(Some(value))) {
            scrub_value(value, &url)?;
        }
    }
    for entry in entries_of(har)? {
        let error = entry.pointer_mut("/_apicity/error");
        if let Some(error) = error.filter(|error| is_truthy(Some(error))) {
            scrub_value(error, &url)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_entry_loses_its_signature_from_the_url_and_the_query_list() {
        let mut entry = json!({"request": {
            "url": "https://bucket.s3.amazonaws.com/a?X-Amz-Signature=abc&x=1",
            "queryString": [{"name": "X-Amz-Signature", "value": "abc"}],
        }});
        scrub_entry(&mut entry).unwrap();
        assert_eq!(
            entry["request"]["url"],
            "https://bucket.s3.amazonaws.com/a?x=1"
        );
        assert_eq!(
            entry["request"]["queryString"],
            json!([{"name": "x", "value": "1"}])
        );
    }

    #[test]
    fn call_input_is_scrubbed_like_a_body() {
        let mut har = json!({"log": {
            "_apicity": {"provider": "openai", "input": {"api_key": "sk-1", "n": 1}},
            "entries": [],
        }});
        scrub_har(&mut har).unwrap();
        assert_eq!(
            har["log"]["_apicity"]["input"],
            json!({"api_key": "***", "n": 1})
        );
    }

    #[test]
    fn a_file_that_is_no_recording_is_refused_in_javascript_words() {
        let refused = |mut har: Value| scrub_har(&mut har).unwrap_err();
        assert_eq!(
            refused(json!(null)),
            "Cannot read properties of null (reading 'log')"
        );
        assert_eq!(
            refused(json!({})),
            "Cannot read properties of undefined (reading 'entries')"
        );
        assert_eq!(
            refused(json!({"log": {}})),
            "har.log.entries is not iterable"
        );
    }
}
