//! A URL without what is particular to one call, so the same endpoint reads
//! the same in every report.

use apicity_har::js::text::is_space;
use serde::Serialize;
use url::{Position, Url};

use crate::jstext::{js_trim, utf16_len, utf16_prefix};

/// A message longer than this is cut.
const LONGEST_MESSAGE: usize = 300;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MaskedUrl {
    pub host: String,
    pub path: String,
}

fn is_hex(text: &str) -> bool {
    text.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn is_token_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-'
}

/// Letters and digits together, long enough to be an id.
fn is_id_token(text: &str) -> bool {
    text.len() >= 8
        && text.bytes().all(is_token_byte)
        && text.bytes().any(|byte| byte.is_ascii_alphabetic())
        && text.bytes().any(|byte| byte.is_ascii_digit())
}

/// Eight hex digits, a dash, and 27 more hex digits or dashes.
fn is_dashed_id(text: &str) -> bool {
    let bytes = text.as_bytes();
    bytes.len() == 36
        && bytes[8] == b'-'
        && bytes[..8].iter().all(u8::is_ascii_hexdigit)
        && bytes[9..]
            .iter()
            .all(|byte| byte.is_ascii_hexdigit() || *byte == b'-')
}

fn masked_segment(segment: &str) -> &str {
    if !segment.is_empty() && segment.bytes().all(|byte| byte.is_ascii_digit()) {
        return "<n>";
    }
    let is_long_hex = segment.len() >= 16 && is_hex(segment);
    match is_long_hex || is_dashed_id(segment) || is_id_token(segment) {
        true => "<id>",
        false => segment,
    }
}

/// The host and the path of a URL, with every id and number masked.
pub fn masked_url(url: &str) -> MaskedUrl {
    let Ok(parsed) = Url::parse(url) else {
        let path = url.split('?').next().unwrap_or_default();
        return MaskedUrl {
            host: String::new(),
            path: normalized_message(path),
        };
    };
    let host = &parsed[Position::BeforeHost..Position::AfterPort];
    let path: Vec<&str> = parsed.path().split('/').map(masked_segment).collect();
    MaskedUrl {
        host: host.to_lowercase(),
        path: path.join("/"),
    }
}

fn is_word_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

/// Replace every run a rule finds. `find` answers how long a match that
/// starts at a byte is.
fn replace_runs(
    text: &str,
    find: impl Fn(&[u8], usize) -> Option<usize>,
    replacement: impl Fn(&str) -> Option<&'static str>,
) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    while at < bytes.len() {
        let length = find(bytes, at).filter(|length| *length > 0);
        let Some(length) = length else {
            let ch = text[at..]
                .chars()
                .next()
                .expect("a character at a boundary");
            out.push(ch);
            at += ch.len_utf8();
            continue;
        };
        let run = &text[at..at + length];
        out.push_str(replacement(run).unwrap_or(run));
        at += length;
    }
    out
}

/// The run of bytes from `at` that a class holds.
fn run_length(bytes: &[u8], at: usize, is_member: impl Fn(u8) -> bool) -> usize {
    bytes[at..]
        .iter()
        .take_while(|byte| is_member(**byte))
        .count()
}

fn starts_word(bytes: &[u8], at: usize) -> bool {
    at == 0 || !is_word_byte(bytes[at - 1])
}

fn ends_word(bytes: &[u8], end: usize) -> bool {
    bytes.get(end).is_none_or(|byte| !is_word_byte(*byte))
}

/// `https?://` and everything up to a space, a quote or an angle bracket.
fn url_length(bytes: &[u8], at: usize) -> Option<usize> {
    let scheme = ["https://", "http://"]
        .iter()
        .find(|scheme| bytes[at..].starts_with(scheme.as_bytes()))?
        .len();
    let text = std::str::from_utf8(&bytes[at + scheme..]).ok()?;
    let end = text
        .find(|ch: char| is_space(ch) || matches!(ch, '"' | '\'' | '<' | '>'))
        .unwrap_or(text.len());
    (end > 0).then_some(scheme + end)
}

fn uuid_length(bytes: &[u8], at: usize) -> Option<usize> {
    if !starts_word(bytes, at) {
        return None;
    }
    let mut end = at;
    for (index, length) in [8, 4, 4, 4, 12].into_iter().enumerate() {
        if index > 0 {
            if bytes.get(end) != Some(&b'-') {
                return None;
            }
            end += 1;
        }
        let group = bytes.get(end..end + length)?;
        if !group.iter().all(u8::is_ascii_hexdigit) {
            return None;
        }
        end += length;
    }
    ends_word(bytes, end).then_some(end - at)
}

fn long_hex_length(bytes: &[u8], at: usize) -> Option<usize> {
    let length = run_length(bytes, at, |byte| byte.is_ascii_hexdigit());
    (length >= 16 && starts_word(bytes, at) && ends_word(bytes, at + length)).then_some(length)
}

fn token_length(bytes: &[u8], at: usize) -> Option<usize> {
    let length = run_length(bytes, at, is_token_byte);
    (length >= 8).then_some(length)
}

fn digits_length(bytes: &[u8], at: usize) -> Option<usize> {
    Some(run_length(bytes, at, |byte| byte.is_ascii_digit()))
}

fn collapsed_spaces(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut was_space = false;
    for ch in text.chars() {
        let space = is_space(ch);
        if !space {
            out.push(ch);
        } else if !was_space {
            out.push(' ');
        }
        was_space = space;
    }
    out
}

/// An error message without what differs from call to call.
pub fn normalized_message(message: &str) -> String {
    let text = collapsed_spaces(message);
    let text = replace_runs(js_trim(&text), url_length, |_| Some("<url>"));
    let text = replace_runs(&text, uuid_length, |_| Some("<id>"));
    let text = replace_runs(&text, long_hex_length, |_| Some("<id>"));
    let text = replace_runs(&text, token_length, |run| {
        is_id_token(run).then_some("<id>")
    });
    let text = replace_runs(&text, digits_length, |_| Some("<n>"));
    if utf16_len(&text) > LONGEST_MESSAGE {
        return format!("{}…", utf16_prefix(&text, LONGEST_MESSAGE - 1));
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn masked(url: &str) -> String {
        let MaskedUrl { host, path } = masked_url(url);
        format!("{host} {path}")
    }

    #[test]
    fn a_url_loses_its_ids() {
        assert_eq!(
            masked("https://A.b:8080/v1/files/file_abc123?x=1"),
            "a.b:8080 /v1/files/<id>"
        );
        assert_eq!(masked("https://a.b/tasks/12/x"), "a.b /tasks/<n>/x");
        assert_eq!(masked("https://a.b/0123456789abcdef"), "a.b /<id>");
        assert_eq!(masked("not a url 12?x"), " not a url <n>");
    }

    #[test]
    fn a_message_loses_what_differs() {
        let normal = normalized_message;
        assert_eq!(normal("  a \n b  "), "a b");
        assert_eq!(normal("see https://a.b/c?d=1, now"), "see <url> now");
        assert_eq!(
            normal("task 0f8fad5b-d9cb-469f-a165-70867728950e failed"),
            "task <id> failed"
        );
        assert_eq!(normal("req_12345678 took 12ms"), "<id> took <n>ms");
        assert_eq!(
            normal("invalid_request_error 400"),
            "invalid_request_error <n>"
        );
        assert_eq!(utf16_len(&normal(&"x ".repeat(400))), 300);
    }
}
