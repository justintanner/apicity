//! One HTTP exchange as a HAR entry.

use serde_json::{json, Map, Value};
use url::Url;

use crate::body::KeptBody;
use crate::persist::OCTET_STREAM;
use crate::scrub::{query_pairs, scrub_entry};

/// Headers in the order they are recorded.
pub type Headers = Vec<(String, String)>;

/// The headers as a `Headers` object lists them: sorted by name, repeated
/// ones joined.
pub fn sorted_headers(headers: &[(String, String)]) -> Headers {
    let mut sorted: Headers = Vec::new();
    for (name, value) in headers {
        let name = name.to_lowercase();
        let value = value.trim_matches(['\t', '\n', '\r', ' ']);
        let known = sorted.iter_mut().find(|(known, _)| *known == name);
        match known.filter(|_| name != "set-cookie") {
            Some((_, joined)) => *joined = format!("{joined}, {value}"),
            None => sorted.push((name, value.to_string())),
        }
    }
    sorted.sort_by(|left, right| left.0.cmp(&right.0));
    sorted
}

/// The value of a header whose name is in lower case.
pub fn header<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(known, _)| known == name)
        .map(|(_, value)| value.as_str())
}

fn headers_json(headers: &[(String, String)]) -> Value {
    let list = headers
        .iter()
        .map(|(name, value)| json!({"name": name, "value": value}));
    Value::Array(list.collect())
}

/// The URL as a `Request` shows it, or `None` where the constructor throws:
/// a URL that does not parse, or one that carries a user name or a password.
pub fn request_url(url: &str) -> Option<String> {
    let parsed = Url::parse(url).ok()?;
    let has_credentials = !parsed.username().is_empty() || parsed.password().is_some();
    (!has_credentials).then(|| parsed.to_string())
}

/// What was sent.
#[derive(Debug, Clone, Default)]
pub struct Sent {
    pub method: String,
    pub url: String,
    pub headers: Headers,
    /// `None` for a request without a body.
    pub body: Option<KeptBody>,
}

/// What came back.
#[derive(Debug, Clone, Default)]
pub struct Answered {
    pub status: u16,
    pub status_text: String,
    pub headers: Headers,
    pub body: KeptBody,
}

/// One exchange, whose bodies have been read.
#[derive(Debug, Clone)]
pub struct Exchange<'a> {
    pub sent: &'a Sent,
    /// `None` when no answer came.
    pub answered: Option<&'a Answered>,
    pub is_streamed: bool,
    /// What the exchange is for: `create`, `poll` and the like.
    pub role: Option<&'a str>,
    /// When it began, as an ISO timestamp.
    pub started_at: &'a str,
    /// How long it took, in milliseconds.
    pub duration: Value,
}

fn request_json(sent: &Sent) -> Value {
    let size = sent.body.as_ref().map_or(0, |body| body.bytes);
    let mut out = json!({
        "method": sent.method,
        "url": sent.url,
        "httpVersion": "HTTP/1.1",
        "cookies": [],
        "headers": headers_json(&sent.headers),
        "queryString": query_pairs(&sent.url).unwrap_or_else(|_| json!([])),
        "headersSize": -1,
        "bodySize": size,
    });
    if let Some(body) = &sent.body {
        let kind = header(&sent.headers, "content-type").unwrap_or(OCTET_STREAM);
        out["postData"] = json!({"mimeType": kind, "text": body.text});
    }
    out
}

fn response_json(answered: &Answered) -> Value {
    json!({
        "status": answered.status,
        "statusText": answered.status_text,
        "httpVersion": "HTTP/1.1",
        "cookies": [],
        "headers": headers_json(&answered.headers),
        "content": {
            "size": answered.body.bytes,
            "mimeType": header(&answered.headers, "content-type").unwrap_or_default(),
            "text": answered.body.text,
        },
        "redirectURL": header(&answered.headers, "location").unwrap_or_default(),
        "headersSize": -1,
        "bodySize": answered.body.bytes,
    })
}

/// What the reader of a recording must know about how much of it is there.
fn notes(exchange: &Exchange, answered: &Answered) -> Value {
    let is_request_cut = exchange
        .sent
        .body
        .as_ref()
        .is_some_and(|body| body.is_truncated);
    let mut notes = Map::new();
    notes.insert("kind".to_string(), json!("http"));
    if let Some(role) = exchange.role {
        notes.insert("role".to_string(), json!(role));
    }
    for (name, applies) in [
        ("streamed", exchange.is_streamed),
        (
            "bodyTruncated",
            is_request_cut || answered.body.is_truncated,
        ),
        ("responseCut", answered.body.has_failed),
        ("streamIncomplete", answered.body.is_incomplete),
    ] {
        if applies {
            notes.insert(name.to_string(), json!(true));
        }
    }
    Value::Object(notes)
}

/// The exchange as an entry, with every credential taken out of it.
pub fn entry_of(exchange: &Exchange) -> Result<Value, String> {
    let nothing = Answered::default();
    let answered = exchange.answered.unwrap_or(&nothing);
    let mut entry = json!({
        "startedDateTime": exchange.started_at,
        "time": exchange.duration,
        "request": request_json(exchange.sent),
        "response": response_json(answered),
        "cache": {},
        "timings": {"send": 0, "wait": exchange.duration, "receive": 0},
        "_apicity": notes(exchange, answered),
    });
    scrub_entry(&mut entry)?;
    // Some rules rewrite the text and its size; this stays the wire count.
    entry["request"]["bodySize"] = json!(exchange.sent.body.as_ref().map_or(0, |body| body.bytes));
    Ok(entry)
}

/// Equal for two polls that got the same answer.
pub fn fingerprint(exchange: &Exchange) -> String {
    let status = exchange.answered.map_or(0, |answered| answered.status);
    let sha256 = exchange
        .answered
        .map_or("", |answered| &answered.body.sha256);
    json!([exchange.sent.method, exchange.sent.url, status, sha256]).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pair(name: &str, value: &str) -> (String, String) {
        (name.to_string(), value.to_string())
    }

    #[test]
    fn headers_are_listed_as_a_headers_object_lists_them() {
        let headers = [
            pair("X-B", " 1 "),
            pair("a", "2"),
            pair("x-b", "3"),
            pair("Set-Cookie", "p"),
            pair("set-cookie", "q"),
        ];
        let expected = [
            pair("a", "2"),
            pair("set-cookie", "p"),
            pair("set-cookie", "q"),
            pair("x-b", "1, 3"),
        ];
        assert_eq!(sorted_headers(&headers), expected);
    }

    #[test]
    fn a_url_with_credentials_is_no_request() {
        assert_eq!(
            request_url("https://a.b?x=1").as_deref(),
            Some("https://a.b/?x=1")
        );
        assert_eq!(request_url("https://u@a.b/"), None);
        assert_eq!(request_url("https://:p@a.b/"), None);
        assert_eq!(request_url("a.b"), None);
    }

    #[test]
    fn an_entry_says_what_is_missing_from_it() {
        let sent = Sent {
            method: "POST".to_string(),
            url: "https://a.b/v1?x=1".to_string(),
            headers: vec![pair("authorization", "Bearer secret")],
            body: Some(KeptBody {
                bytes: 9,
                is_truncated: true,
                ..KeptBody::default()
            }),
        };
        let exchange = Exchange {
            sent: &sent,
            answered: None,
            is_streamed: false,
            role: Some("create"),
            started_at: "2026-01-02T03:04:05.678Z",
            duration: json!(12),
        };
        let entry = entry_of(&exchange).unwrap();
        assert_eq!(
            entry["_apicity"],
            json!({"kind": "http", "role": "create", "bodyTruncated": true})
        );
        assert_eq!(entry["request"]["headers"][0]["value"], "Bearer ***");
        assert_eq!(entry["request"]["bodySize"], 9);
        assert_eq!(
            entry["request"]["queryString"],
            json!([{"name": "x", "value": "1"}])
        );
        assert_eq!(entry["response"]["status"], 0);
        assert_eq!(
            fingerprint(&exchange),
            "[\"POST\",\"https://a.b/v1?x=1\",0,\"\"]"
        );
    }
}
