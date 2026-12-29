//! The provider's refusals: what each said, and which of them say the same.
//! Port of `har-report-errors.ts`.

use std::cmp::Ordering;
use std::collections::HashSet;

use apicity_core::json::{js_coerce, js_string};
use apicity_har::js::json::{cmp_utf16, js_entries};
use apicity_har::outcome::{content_text, exchange_succeeded, response_object, status_of};
use indexmap::IndexMap;
use serde::Serialize;
use serde_json::{json, Map, Value};

use crate::har::corpus::{Call, MatchedExchange, Outcome};
use crate::har::masked_url::normalized_message;
use crate::har::report::shape::{canonical, compare_numbers, sanitize};
use crate::har::values::{compare_optional, is_truthy, request_body, sorted_unique, timestamp};

/// How many fields a group of errors names.
const LISTED_FIELDS: usize = 20;
/// Refusals that say nothing about the request's body: no key, no money, no
/// right, a proxy, a timeout, too many calls.
const NOT_ABOUT_THE_PAYLOAD: [f64; 6] = [401.0, 402.0, 403.0, 407.0, 408.0, 429.0];

/// Where the words of an error come from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ErrorSource {
    ResponseBody,
    CallError,
    HttpStatus,
}

/// The request behind an error, or the input of a call that kept none.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SampleBody {
    source: &'static str,
    mime_type: Option<String>,
    value: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Sample {
    file: String,
    entry: Option<usize>,
    method: Option<String>,
    url: Option<String>,
    body: Option<SampleBody>,
}

/// Errors that say the same.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorGroup {
    pub status: f64,
    pub code: Option<String>,
    pub message: String,
    source: ErrorSource,
    pub payload_relevant: bool,
    count: usize,
    first_seen: Option<String>,
    last_seen: Option<String>,
    fields: Vec<String>,
    files: Vec<String>,
    sample: Sample,
}

/// One refusal.
#[derive(Debug, Clone)]
pub struct Failure<'a> {
    pub group: ErrorGroup,
    pub call: &'a Call,
    /// The exchange that failed; none when the capture only noted a failure.
    pub exchange: Option<&'a MatchedExchange>,
}

fn string_code(value: Option<&Value>) -> Option<String> {
    value
        .filter(|value| value.is_string() || value.is_number())
        .map(js_string)
}

/// The text between two tags of an XML answer.
fn between<'a>(text: &'a str, open: &str, close: &str) -> Option<&'a str> {
    let start = text.find(open)? + open.len();
    let length = text[start..].find(close)?;
    Some(&text[start..start + length])
}

/// What an answer says went wrong.
struct ErrorBody {
    raw: String,
    source: ErrorSource,
    code: Option<String>,
    /// The status the failure amounts to: a provider that answers 200 says
    /// it in the body.
    effective: f64,
    /// Where in the request the provider found fault.
    locations: Vec<String>,
}

/// The objects of a list.
fn objects(value: Option<&Value>) -> Vec<&Map<String, Value>> {
    let items = value.and_then(Value::as_array).into_iter().flatten();
    items.filter_map(Value::as_object).collect()
}

/// The first text the answer offers, by the places providers put one.
fn message_in(body: &Map<String, Value>) -> Option<String> {
    let text = |value: Option<&Value>| value.and_then(Value::as_str).map(str::to_string);
    let inside = |name: &str| text(body.get(name)?.as_object()?.get("message"));
    let from_details = || {
        let details = objects(body.get("detail"));
        let messages: Vec<&str> = details
            .iter()
            .filter_map(|detail| detail.get("msg")?.as_str())
            .collect();
        Some(messages.join("; ")).filter(|message| !message.is_empty())
    };
    let first_error = || text(objects(body.get("errors")).first()?.get("message"));
    inside("error")
        .or_else(|| text(body.get("error")))
        .or_else(|| text(body.get("detail")))
        .or_else(|| inside("detail"))
        .or_else(from_details)
        .or_else(|| text(body.get("message")))
        .or_else(|| text(body.get("msg")))
        .or_else(first_error)
        .or_else(|| text(body.get("title")))
}

/// The message of an XML answer, its code in front.
fn message_in_xml(entry: &Value) -> Option<String> {
    let text = entry.pointer("/response/content").and_then(content_text)?;
    let message = between(&text, "<Message>", "</Message>").filter(|text| !text.is_empty())?;
    let code = between(&text, "<Code>", "</Code>").filter(|code| !code.is_empty());
    Some(code.map_or(String::new(), |code| format!("{code}: ")) + message)
}

fn status_line(entry: &Value) -> String {
    let status = entry
        .pointer("/response/status")
        .map_or(String::new(), js_coerce);
    match entry
        .pointer("/response/statusText")
        .filter(|text| is_truthy(text))
    {
        Some(text) => format!("HTTP {status} {}", js_coerce(text)),
        None => format!("HTTP {status}"),
    }
}

/// `body.prompt` as a path into the request: `prompt`.
fn location(detail: &Map<String, Value>) -> Option<String> {
    let steps = detail.get("loc")?.as_array()?;
    let is_part = |step: &Value| ["body", "query", "path"].contains(&js_coerce(step).as_str());
    let own = steps
        .iter()
        .enumerate()
        .filter(|(index, step)| *index != 0 || !is_part(step));
    let steps: Vec<String> = own
        .map(|(_, step)| {
            if step.is_null() {
                String::new()
            } else {
                js_coerce(step)
            }
        })
        .collect();
    Some(steps.join("."))
}

fn error_body(entry: &Value) -> ErrorBody {
    let body = response_object(entry).unwrap_or_default();
    let inside = |outer: &str, name: &str| {
        string_code(
            body.get(outer)
                .and_then(Value::as_object)
                .and_then(|outer| outer.get(name)),
        )
    };
    let found = message_in(&body).or_else(|| message_in_xml(entry));
    let code = body.get("code").and_then(Value::as_f64);
    let is_status = |code: &f64| code.fract() == 0.0 && (100.0..=599.0).contains(code);
    ErrorBody {
        source: match found {
            Some(_) => ErrorSource::ResponseBody,
            None => ErrorSource::HttpStatus,
        },
        raw: found.unwrap_or_else(|| status_line(entry)),
        code: string_code(body.get("code"))
            .or_else(|| inside("error", "code"))
            .or_else(|| inside("error", "type"))
            .or_else(|| inside("detail", "status"))
            .or_else(|| inside("detail", "code")),
        effective: code.filter(is_status).unwrap_or_else(|| status_of(entry)),
        locations: objects(body.get("detail"))
            .into_iter()
            .filter_map(location)
            .collect(),
    }
}

/// The names in a message: `[A-Za-z_][A-Za-z0-9_]*`.
fn names_in(message: &str) -> HashSet<&str> {
    let is_word = |ch: char| ch.is_ascii_alphanumeric() || ch == '_';
    message
        .split(|ch: char| !is_word(ch))
        .map(|word| word.trim_start_matches(|ch: char| ch.is_ascii_digit()))
        .filter(|word| !word.is_empty())
        .collect()
}

/// Every key of a request that a message names, by its path.
fn named_keys(value: &Value, prefix: &str, message: &str, names: &HashSet<&str>) -> Vec<String> {
    let mut found = Vec::new();
    for (key, child) in value.as_object().into_iter().flat_map(js_entries) {
        let path = if prefix.is_empty() {
            key.clone()
        } else {
            format!("{prefix}.{key}")
        };
        if names.contains(key.as_str()) || (path.contains('.') && message.contains(&path)) {
            found.push(path.clone());
        }
        found.extend(named_keys(child, &path, message, names));
    }
    found
}

/// The fields of the request an error is about.
fn fields(body: Option<&Value>, message: &str, locations: Vec<String>) -> Vec<String> {
    let names = names_in(message);
    let named = body
        .map(|body| named_keys(body, "", message, &names))
        .unwrap_or_default();
    listed(locations.iter().chain(&named))
}

/// The first of several fields, in order.
fn listed<'a>(fields: impl IntoIterator<Item = &'a String>) -> Vec<String> {
    let mut fields = sorted_unique(fields.into_iter().map(String::as_str));
    fields.truncate(LISTED_FIELDS);
    fields
}

fn says_something_about_the_payload(status: f64) -> bool {
    (400.0..500.0).contains(&status) && !NOT_ABOUT_THE_PAYLOAD.contains(&status)
}

/// A member of what the capture noted, `null` counting as nothing.
fn noted<'a>(call: &'a Call, pointer: &str) -> Option<&'a Value> {
    call.meta
        .as_ref()?
        .pointer(pointer)
        .filter(|value| !value.is_null())
}

fn input_sample(call: &Call) -> Option<SampleBody> {
    let input = call.meta.as_ref()?.get("input")?;
    Some(SampleBody {
        source: "input",
        mime_type: None,
        value: sanitize(input),
    })
}

/// A failed exchange as a group of its own.
fn failed_exchange(call: &Call, exchange: &MatchedExchange) -> ErrorGroup {
    let entry = &exchange.exchange.entry;
    let text = |pointer: &str| {
        entry
            .pointer(pointer)
            .and_then(Value::as_str)
            .map(str::to_string)
    };
    let error = error_body(entry);
    let body = request_body(entry).map(Value::Object);
    let time = timestamp(entry.get("startedDateTime"));
    let sent = body.as_ref().map(|body| SampleBody {
        source: "request",
        mime_type: text("/request/postData/mimeType"),
        value: sanitize(body),
    });
    ErrorGroup {
        status: status_of(entry),
        code: error.code,
        message: normalized_message(&error.raw),
        source: error.source,
        payload_relevant: says_something_about_the_payload(error.effective),
        count: 1,
        first_seen: time.clone(),
        last_seen: time,
        fields: fields(body.as_ref(), &error.raw, error.locations),
        files: vec![call.file.clone()],
        sample: Sample {
            file: call.file.clone(),
            entry: Some(exchange.exchange.index),
            method: text("/request/method"),
            url: text("/request/url"),
            body: sent.or_else(|| input_sample(call)),
        },
    }
}

/// A failure the capture noted without a failed exchange to show for it.
fn noted_failure(call: &Call) -> ErrorGroup {
    let message = noted(call, "/error/message").map_or("Provider error".to_string(), js_coerce);
    let status = noted(call, "/error/status").or_else(|| noted(call, "/status"));
    let status = status.and_then(Value::as_f64).unwrap_or(0.0);
    ErrorGroup {
        status,
        code: string_code(noted(call, "/error/code")),
        message: normalized_message(&message),
        source: ErrorSource::CallError,
        payload_relevant: says_something_about_the_payload(status),
        count: 1,
        first_seen: call.time.clone(),
        last_seen: call.time.clone(),
        fields: Vec::new(),
        files: vec![call.file.clone()],
        sample: Sample {
            file: call.file.clone(),
            entry: None,
            method: None,
            url: None,
            body: input_sample(call),
        },
    }
}

fn failures_of(call: &Call) -> Vec<Failure<'_>> {
    let failed: Vec<&MatchedExchange> = call
        .primary
        .iter()
        .filter(|sent| !exchange_succeeded(&call.endpoint.provider, &sent.exchange.entry))
        .collect();
    if failed.is_empty() && call.meta.is_some() && call.outcome == Outcome::ProviderError {
        return vec![Failure {
            group: noted_failure(call),
            call,
            exchange: None,
        }];
    }
    failed
        .into_iter()
        .filter(|sent| status_of(&sent.exchange.entry) != 0.0)
        .map(|sent| Failure {
            group: failed_exchange(call, sent),
            call,
            exchange: Some(sent),
        })
        .collect()
}

/// Every refusal of these calls, oldest first.
pub fn failures<'a>(calls: &[&'a Call]) -> Vec<Failure<'a>> {
    let mut failures: Vec<Failure> = calls.iter().flat_map(|call| failures_of(call)).collect();
    let place = |failure: &Failure| failure.exchange.map(|sent| sent.exchange.index);
    failures.sort_by(|left, right| {
        compare_optional(
            left.group.first_seen.as_deref(),
            right.group.first_seen.as_deref(),
        )
        .then_with(|| cmp_utf16(&left.call.file, &right.call.file))
        .then_with(|| place(left).cmp(&place(right)))
    });
    failures
}

/// What makes two errors the same.
pub fn error_key(group: &ErrorGroup) -> String {
    canonical(&json!([group.status, group.code, group.message]))
}

/// The order of groups that are equally large.
pub fn compare_errors(left: &ErrorGroup, right: &ErrorGroup) -> Ordering {
    compare_numbers(left.status, right.status)
        .then_with(|| compare_optional(left.code.as_deref(), right.code.as_deref()))
        .then_with(|| cmp_utf16(&left.message, &right.message))
}

fn merge(group: &mut ErrorGroup, other: &ErrorGroup) {
    let seen = |left: &Option<String>, right: &Option<String>| {
        let mut times: Vec<String> = left.iter().chain(right).cloned().collect();
        times.sort();
        times
    };
    group.count += 1;
    group.files = sorted_unique(group.files.iter().chain(&other.files).map(String::as_str));
    group.fields = listed(group.fields.iter().chain(&other.fields));
    group.payload_relevant |= other.payload_relevant;
    group.first_seen = seen(&group.first_seen, &other.first_seen).first().cloned();
    group.last_seen = seen(&group.last_seen, &other.last_seen).last().cloned();
}

/// Refusals that say the same, the most frequent first.
pub fn group_errors(failures: &[Failure]) -> Vec<ErrorGroup> {
    let mut groups: IndexMap<String, ErrorGroup> = IndexMap::new();
    for Failure { group, .. } in failures {
        match groups.get_mut(&error_key(group)) {
            Some(known) => merge(known, group),
            None => {
                groups.insert(error_key(group), group.clone());
            }
        }
    }
    let mut groups: Vec<ErrorGroup> = groups.into_values().collect();
    groups.sort_by(|left, right| {
        right
            .count
            .cmp(&left.count)
            .then_with(|| compare_errors(left, right))
    });
    groups
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(body: &str) -> (String, Option<String>, f64) {
        let entry = json!({"response": {
            "status": 422, "statusText": "Unprocessable", "content": {"text": body},
        }});
        let error = error_body(&entry);
        (error.raw, error.code, error.effective)
    }

    #[test]
    fn every_provider_puts_its_message_somewhere() {
        let expect = |body: Value, message: &str, code: Option<&str>| {
            assert_eq!(
                said(&body.to_string()),
                (message.into(), code.map(str::to_string), 422.0)
            );
        };
        expect(
            json!({"error": {"message": "m", "type": "t"}}),
            "m",
            Some("t"),
        );
        expect(json!({"error": "text", "message": "later"}), "text", None);
        expect(
            json!({"detail": {"message": "d", "status": "s"}}),
            "d",
            Some("s"),
        );
        expect(
            json!({"detail": [{"msg": "one"}, {"msg": "two"}, 3]}),
            "one; two",
            None,
        );
        expect(json!({"detail": [], "msg": "short"}), "short", None);
        expect(
            json!({"errors": [{"message": "first"}], "title": "x"}),
            "first",
            None,
        );
        expect(json!({"title": "x", "code": 7}), "x", Some("7"));
        expect(json!({}), "HTTP 422 Unprocessable", None);
    }

    #[test]
    fn an_xml_answer_is_read_for_its_message() {
        let xml = "<Error><Code>NoSuchKey</Code><Message>Not there</Message></Error>";
        assert_eq!(said(xml).0, "NoSuchKey: Not there");
        assert_eq!(said("<Message></Message>").0, "HTTP 422 Unprocessable");
    }

    #[test]
    fn a_status_in_the_body_counts() {
        assert_eq!(said("{\"code\":400,\"msg\":\"no\"}").2, 400.0);
        assert_eq!(said("{\"code\":4000,\"msg\":\"no\"}").2, 422.0);
    }

    #[test]
    fn the_message_names_the_fields() {
        let body = json!({"input": {"size": 1, "seed": 2}, "model": "m", "other": 3});
        let message = "input.size must be 1K, see 9model";
        assert_eq!(
            fields(Some(&body), message, vec!["deep.one".into()]),
            ["deep.one", "input", "input.size", "model"]
        );
        assert_eq!(
            fields(Some(&body), "input.seed", vec![]),
            ["input", "input.seed"]
        );
    }

    #[test]
    fn a_location_is_a_path_into_the_request() {
        let detail = json!({"loc": ["body", "items", 0, "body"]});
        assert_eq!(
            location(detail.as_object().unwrap()).as_deref(),
            Some("items.0.body")
        );
        assert_eq!(location(json!({"loc": "x"}).as_object().unwrap()), None);
    }
}
