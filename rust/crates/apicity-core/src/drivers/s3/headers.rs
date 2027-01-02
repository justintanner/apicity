//! Request and response headers, as the JavaScript objects that carry them.
//!
//! Three shapes matter. An endpoint builds a plain object of headers
//! ([`HeaderBag`]); `fetch` turns that object into a `Headers` list, which
//! validates, lower-cases, combines and sorts ([`fetch_headers`]); and the
//! provider reads an answer's `Headers` back by name ([`ResponseHeaders`]).

use serde_json::{Map, Value};

use super::js::{self, Js};

/// The `headers` object an endpoint fills in: property order is insertion
/// order, assigning an existing name keeps its place, and a value is whatever
/// the caller passed, a string or not.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct HeaderBag {
    entries: Vec<(String, Option<Value>)>,
}

impl HeaderBag {
    pub fn new() -> Self {
        Self::default()
    }

    /// `headers[name] = value`.
    pub fn set(&mut self, name: &str, value: Js) {
        let value = value.cloned();
        match self.entries.iter_mut().find(|(key, _)| key == name) {
            Some(entry) => entry.1 = value,
            None => self.entries.push((name.to_string(), value)),
        }
    }

    /// `headers[name] = text` for text the driver wrote itself.
    pub fn set_text(&mut self, name: &str, text: impl Into<String>) {
        self.set(name, Some(&Value::String(text.into())));
    }

    /// `if (value) headers[name] = value`.
    pub fn set_if_truthy(&mut self, name: &str, value: Js) {
        if js::truthy(value) {
            self.set(name, value);
        }
    }

    /// `if (value !== undefined) headers[name] = String(value)`.
    pub fn set_text_if_defined(&mut self, name: &str, value: Js) {
        if value.is_some() {
            self.set_text(name, js::text(value));
        }
    }

    /// `{ ...headers, ...other }`.
    pub fn extend(&mut self, other: &HeaderBag) {
        for (name, value) in &other.entries {
            self.set(name, value.as_ref());
        }
    }

    pub fn entries(&self) -> &[(String, Option<Value>)] {
        &self.entries
    }
}

/// Whether every UTF-16 code unit of `text` fits in a `ByteString`.
fn is_byte_string(text: &str) -> bool {
    text.chars().all(|ch| (ch as u32) <= 255)
}

/// An HTTP token character: what a header name is made of.
fn is_token_char(ch: char) -> bool {
    ch.is_ascii_alphanumeric()
        || matches!(
            ch,
            '!' | '#'
                | '$'
                | '%'
                | '&'
                | '\''
                | '*'
                | '+'
                | '-'
                | '.'
                | '^'
                | '_'
                | '`'
                | '|'
                | '~'
        )
}

fn is_valid_name(name: &str) -> bool {
    !name.is_empty() && name.chars().all(is_token_char)
}

/// The bytes `Headers` strips from both ends of a value.
fn is_http_whitespace(ch: char) -> bool {
    matches!(ch, '\t' | '\n' | '\r' | ' ')
}

fn normalize_value(value: &str) -> &str {
    value.trim_matches(is_http_whitespace)
}

fn is_valid_value(value: &str) -> bool {
    !value.contains(['\0', '\n', '\r'])
}

/// Add one pair to a header list: a name already there (compared without
/// case) takes the new value after `", "`.
fn combine(list: &mut Vec<(String, String)>, name: String, value: &str) {
    match list.iter_mut().find(|(key, _)| *key == name) {
        Some(entry) => {
            entry.1.push_str(", ");
            entry.1.push_str(value);
        }
        None => list.push((name, value.to_string())),
    }
}

/// `[...new Headers(object)]`: what `fetch` is handed, as the vectors record
/// it. Names are lower-cased, same-named values are joined, and the list is
/// sorted by name; returns `None` if `Headers` would refuse a name or value,
/// so the caller can leave the raw pairs for `fetch` to refuse.
pub fn fetch_headers(pairs: &[(String, String)]) -> Option<Vec<(String, String)>> {
    if pairs
        .iter()
        .any(|(name, value)| !is_byte_string(name) || !is_byte_string(value))
    {
        return None;
    }
    let mut list: Vec<(String, String)> = Vec::new();
    for (name, value) in pairs {
        let value = normalize_value(value);
        if !is_valid_name(name) || !is_valid_value(value) {
            return None;
        }
        combine(&mut list, name.to_ascii_lowercase(), value);
    }
    list.sort_by(|a, b| a.0.cmp(&b.0));
    Some(list)
}

/// An answer's `Headers`: lower-case names, values as the server sent them.
#[derive(Debug, Clone)]
pub struct ResponseHeaders {
    /// Sorted by name; same-named values joined, except `set-cookie`.
    entries: Vec<(String, String)>,
}

impl ResponseHeaders {
    pub fn new(headers: &[(String, String)]) -> Self {
        let mut entries: Vec<(String, String)> = Vec::new();
        for (name, value) in headers {
            let name = name.to_ascii_lowercase();
            let value = normalize_value(value);
            if name == "set-cookie" {
                entries.push((name, value.to_string()));
                continue;
            }
            combine(&mut entries, name, value);
        }
        // A stable sort keeps `set-cookie` values in the order they came.
        entries.sort_by(|a, b| a.0.cmp(&b.0));
        Self { entries }
    }

    /// `headers.get(name)`: every value under `name`, joined by `", "`.
    pub fn get(&self, name: &str) -> Option<String> {
        let values: Vec<&str> = self
            .entries
            .iter()
            .filter(|(key, _)| key == name)
            .map(|(_, value)| value.as_str())
            .collect();
        if values.is_empty() {
            return None;
        }
        Some(values.join(", "))
    }

    /// `getHeader(headers, name)` as a JSON value.
    pub fn text(&self, name: &str) -> Option<Value> {
        self.get(name).map(Value::String)
    }

    /// `numberHeader(headers, name)`: a finite number, or nothing.
    pub fn number(&self, name: &str) -> Option<Value> {
        let value = self.get(name)?;
        if value.is_empty() {
            return None;
        }
        let parsed = js::number(&value)?;
        parsed.is_finite().then(|| js::number_value(parsed))
    }

    /// `booleanHeader(headers, name)`: whether the value is exactly `true`.
    pub fn boolean(&self, name: &str) -> Option<Value> {
        self.get(name).map(|value| Value::Bool(value == "true"))
    }

    /// `collectHeaders(headers)`: every header as a property, the last value
    /// winning where `forEach` visits a name twice.
    pub fn collect(&self) -> Value {
        let mut out: Map<String, Value> = Map::new();
        for (name, value) in &self.entries {
            out.insert(name.clone(), Value::String(value.clone()));
        }
        js_object(out)
    }

    /// `metadataHeaders(headers)`: the `x-amz-meta-*` headers, prefix removed.
    pub fn metadata(&self) -> Value {
        const PREFIX: &str = "x-amz-meta-";
        let mut out: Map<String, Value> = Map::new();
        for (name, value) in &self.entries {
            if let Some(key) = name.strip_prefix(PREFIX) {
                out.insert(key.to_string(), Value::String(value.clone()));
            }
        }
        js_object(out)
    }
}

/// An object with its properties in the order JavaScript enumerates them:
/// array-index names first, ascending.
fn js_object(map: Map<String, Value>) -> Value {
    let ordered: Map<String, Value> = crate::json::js_ordered(&map)
        .into_iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect();
    Value::Object(ordered)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn pairs(items: &[(&str, &str)]) -> Vec<(String, String)> {
        items
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect()
    }

    fn fetched(items: &[(&str, &str)]) -> Option<Vec<(String, String)>> {
        fetch_headers(&pairs(items))
    }

    #[test]
    fn a_bag_keeps_javascript_object_order() {
        let mut bag = HeaderBag::new();
        bag.set_text("Content-MD5", "one");
        bag.set_text("Content-Type", "application/xml");
        bag.set_text("Content-MD5", "two");
        bag.set_if_truthy("x-skipped", Some(&json!("")));
        bag.set_if_truthy("x-kept", Some(&json!("v")));
        bag.set_text_if_defined("x-null", Some(&json!(null)));
        bag.set_text_if_defined("x-absent", None);
        let names: Vec<&str> = bag.entries().iter().map(|entry| entry.0.as_str()).collect();
        assert_eq!(names, ["Content-MD5", "Content-Type", "x-kept", "x-null"]);
        assert_eq!(bag.entries()[0].1, Some(json!("two")));
        assert_eq!(bag.entries()[3].1, Some(json!("null")));
    }

    /// Each expectation is `[...new Headers(object)]` in Node 22.
    #[test]
    fn fetch_headers_lower_case_combine_and_sort() {
        assert_eq!(
            fetched(&[
                ("Content-Type", "a"),
                ("content-type", "b"),
                ("X-B", "1"),
                ("x-a", "2")
            ]),
            Some(pairs(&[
                ("content-type", "a, b"),
                ("x-a", "2"),
                ("x-b", "1")
            ]))
        );
        assert_eq!(
            fetched(&[
                ("X-A", "1"),
                ("x-a", "2"),
                ("x-A", "3"),
                ("b", ""),
                ("B", "z")
            ]),
            Some(pairs(&[("b", ", z"), ("x-a", "1, 2, 3")]))
        );
        assert_eq!(
            fetched(&[("x", " \t a b \r\n")]),
            Some(pairs(&[("x", "a b")]))
        );
        assert_eq!(
            fetched(&[("a", "\u{b}x\u{c}"), ("b", "a \t b"), ("c", "\u{e9}\u{ff}")]),
            Some(pairs(&[
                ("a", "\u{b}x\u{c}"),
                ("b", "a \t b"),
                ("c", "\u{e9}\u{ff}")
            ]))
        );
        assert_eq!(
            fetched(&[("!#$%&'*+-.^_`|~09AZaz", "v")]),
            Some(pairs(&[("!#$%&'*+-.^_`|~09azaz", "v")]))
        );
    }

    /// Pairs `new Headers(object)` refuses are left unnormalized (`None`) so
    /// the transport and HAR capture refuse them in Node's words.
    #[test]
    fn fetch_headers_reject_what_the_headers_class_rejects() {
        for bad in [
            vec![("x y", "v")],
            vec![("", "v")],
            vec![("x-\u{e9}", "v")],
            vec![("a:b", "v")],
            vec![("x", " \ta\0b \n")],
            vec![("a", "x\ny"), ("b c", "v")],
            vec![("b c", "v"), ("z", "\u{4e2d}")],
            vec![("a\u{4e2d}", "\u{4e2d}")],
            vec![("x", "\u{1f600}")],
            vec![("a", "x\u{100}")],
        ] {
            assert_eq!(fetched(&bad), None, "{bad:?}");
        }
    }

    /// Expectations are Node 22 reading
    /// `new Response("x", {headers: [...]}).headers` with these pairs.
    #[test]
    fn response_headers_read_like_the_headers_class() {
        let headers = ResponseHeaders::new(&pairs(&[
            ("x-amz-meta-b", "2"),
            ("X-Amz-Meta-A", " 1 "),
            ("x-amz-meta-a", "3"),
            ("set-cookie", "a=1"),
            ("set-cookie", "b=2"),
            ("0", "zero"),
            ("10", "ten"),
            ("9", "nine"),
            ("ETag", "\"abc\""),
        ]));
        assert_eq!(headers.get("x-amz-meta-a").as_deref(), Some("1, 3"));
        assert_eq!(headers.get("set-cookie").as_deref(), Some("a=1, b=2"));
        assert_eq!(headers.get("nope"), None);
        let collected = headers.collect();
        assert_eq!(
            collected,
            json!({
                "0": "zero", "9": "nine", "10": "ten", "etag": "\"abc\"",
                "set-cookie": "b=2", "x-amz-meta-a": "1, 3", "x-amz-meta-b": "2",
            })
        );
        let keys: Vec<&String> = collected.as_object().unwrap().keys().collect();
        assert_eq!(
            keys,
            [
                "0",
                "9",
                "10",
                "etag",
                "set-cookie",
                "x-amz-meta-a",
                "x-amz-meta-b"
            ]
        );
        assert_eq!(headers.metadata(), json!({"a": "1, 3", "b": "2"}));
    }

    #[test]
    fn typed_header_reads_follow_the_provider_helpers() {
        let headers = ResponseHeaders::new(&pairs(&[
            ("content-length", "1024"),
            ("x-empty", ""),
            ("x-hex", "0x10"),
            ("x-bad", "12abc"),
            ("x-inf", "Infinity"),
            ("x-true", "true"),
            ("x-upper", "TRUE"),
        ]));
        assert_eq!(headers.number("content-length"), Some(json!(1024)));
        assert_eq!(headers.number("x-empty"), None);
        assert_eq!(headers.number("x-hex"), Some(json!(16)));
        assert_eq!(headers.number("x-bad"), None);
        assert_eq!(headers.number("x-inf"), None);
        assert_eq!(headers.number("missing"), None);
        assert_eq!(headers.boolean("x-true"), Some(json!(true)));
        assert_eq!(headers.boolean("x-upper"), Some(json!(false)));
        assert_eq!(headers.boolean("x-empty"), Some(json!(false)));
        assert_eq!(headers.boolean("missing"), None);
        assert_eq!(headers.text("x-empty"), Some(json!("")));
    }
}
