//! The part of the JavaScript `URL` class the provider uses.
//!
//! `buildRequestUrl` parses the endpoint with `new URL(…)`, then assigns
//! `hostname`, `pathname` and `search`, and the signer reads `host`,
//! `pathname` and `searchParams` back. Each of those follows the WHATWG URL
//! Standard, and its corners are visible on the wire: a `.` segment of a key
//! is dropped, and a bucket name that is no part of a host is noticed by what
//! the host setter makes of it. This module is that behaviour for `http` and
//! `https` URLs, checked against Node.

use crate::encode::{form_decode, form_encode};
use crate::web::host::parse_host;

const HEX: &[u8; 16] = b"0123456789ABCDEF";

/// Why a URL could not be built.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UrlError {
    /// `new URL(…)` throws `TypeError: Invalid URL`.
    Invalid,
    /// A scheme `fetch` cannot send: anything but `http` and `https`.
    NotHttp,
}

/// An `http(s)` URL, held the way the URL Standard serializes it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Url {
    https: bool,
    username: String,
    password: String,
    host: String,
    port: Option<u16>,
    /// Always starts with `/`.
    path: String,
    query: Option<String>,
    fragment: Option<String>,
}

/// A percent-encode set: true for a byte that must be escaped.
type EncodeSet = fn(u8) -> bool;

fn in_c0_control_set(byte: u8) -> bool {
    !(0x20..=0x7e).contains(&byte)
}

fn in_fragment_set(byte: u8) -> bool {
    in_c0_control_set(byte) || matches!(byte, b' ' | b'"' | b'<' | b'>' | b'`')
}

fn in_query_set(byte: u8) -> bool {
    in_c0_control_set(byte) || matches!(byte, b' ' | b'"' | b'#' | b'<' | b'>')
}

fn in_special_query_set(byte: u8) -> bool {
    in_query_set(byte) || byte == b'\''
}

fn in_path_set(byte: u8) -> bool {
    in_query_set(byte) || matches!(byte, b'?' | b'`' | b'{' | b'}')
}

fn in_userinfo_set(byte: u8) -> bool {
    in_path_set(byte)
        || matches!(
            byte,
            b'/' | b':' | b';' | b'=' | b'@' | b'[' | b'\\' | b']' | b'^' | b'|'
        )
}

/// UTF-8 percent-encode `text` with `set`.
fn percent_encode(text: &str, set: EncodeSet) -> String {
    let mut out = String::with_capacity(text.len());
    for &byte in text.as_bytes() {
        if !set(byte) {
            out.push(byte as char);
            continue;
        }
        out.push('%');
        out.push(HEX[(byte >> 4) as usize] as char);
        out.push(HEX[(byte & 0x0f) as usize] as char);
    }
    out
}

/// Drop the ASCII tabs and newlines the URL parser ignores everywhere.
fn without_tabs_and_newlines(text: &str) -> String {
    text.chars()
        .filter(|ch| !matches!(ch, '\t' | '\n' | '\r'))
        .collect()
}

fn is_single_dot(segment: &str) -> bool {
    segment == "." || segment.eq_ignore_ascii_case("%2e")
}

fn is_double_dot(segment: &str) -> bool {
    matches!(
        segment.to_ascii_lowercase().as_str(),
        ".." | ".%2e" | "%2e." | "%2e%2e"
    )
}

/// Close one path segment: `ends_path` is true when the input ended here
/// rather than at a slash.
fn close_segment(segments: &mut Vec<String>, segment: String, ends_path: bool) {
    if is_double_dot(&segment) {
        segments.pop();
        if ends_path {
            segments.push(String::new());
        }
        return;
    }
    if !is_single_dot(&segment) {
        segments.push(segment);
        return;
    }
    if ends_path {
        segments.push(String::new());
    }
}

/// The URL Standard's path state for a special scheme: `\` is a slash, dot
/// segments collapse, and everything else is percent-encoded with the path
/// set. `input` runs to the end of the path.
fn normalize_path(input: &str) -> String {
    let body = input.strip_prefix(['/', '\\']).unwrap_or(input);
    let mut segments: Vec<String> = Vec::new();
    let mut pieces = body.split(['/', '\\']).peekable();
    while let Some(piece) = pieces.next() {
        let segment = percent_encode(piece, in_path_set);
        close_segment(&mut segments, segment, pieces.peek().is_none());
    }
    format!("/{}", segments.join("/"))
}

/// The scheme of `input` and what follows its colon, when it has one.
fn split_scheme(input: &str) -> Option<(String, &str)> {
    let colon = input.find(':')?;
    let scheme = &input[..colon];
    let mut chars = scheme.chars();
    let first = chars.next()?;
    if !first.is_ascii_alphabetic() {
        return None;
    }
    if !chars.all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '+' | '-' | '.')) {
        return None;
    }
    Some((scheme.to_ascii_lowercase(), &input[colon + 1..]))
}

/// The username and password before the last `@` of an authority.
fn parse_credentials(text: &str) -> (String, String) {
    let (username, password) = text.split_once(':').unwrap_or((text, ""));
    (
        percent_encode(username, in_userinfo_set),
        percent_encode(password, in_userinfo_set),
    )
}

/// Where the port's colon sits: the first `:` outside `[…]`.
fn port_colon(host_port: &str) -> Option<usize> {
    let mut inside_brackets = false;
    for (index, ch) in host_port.char_indices() {
        match ch {
            '[' => inside_brackets = true,
            ']' => inside_brackets = false,
            ':' if !inside_brackets => return Some(index),
            _ => {}
        }
    }
    None
}

/// The port state: digits only, at most 65535, `None` for the default.
fn parse_port(text: &str, https: bool) -> Result<Option<u16>, UrlError> {
    if text.is_empty() {
        return Ok(None);
    }
    let mut port: u32 = 0;
    for ch in text.chars() {
        let digit = ch.to_digit(10).ok_or(UrlError::Invalid)?;
        port = port * 10 + digit;
        if port > 65535 {
            return Err(UrlError::Invalid);
        }
    }
    let default = if https { 443 } else { 80 };
    Ok((port != default).then_some(port as u16))
}

/// The host that `url.hostname = value` sets, or `None` when it changes
/// nothing.
fn assigned_host(value: &str) -> Option<String> {
    let cleaned = without_tabs_and_newlines(value);
    let end = cleaned.find(['/', '\\', '?', '#']).unwrap_or(cleaned.len());
    let buffer = &cleaned[..end];
    if buffer.is_empty() || port_colon(buffer).is_some() {
        return None;
    }
    parse_host(buffer)
}

/// `fitsInHost(name, hostname)`: whether a URL can hold `<name>.<hostname>`
/// as it stands. It ignores, cuts or changes any other name, and the request
/// would then go to another bucket or another host.
pub fn fits_in_host(name: &str, hostname: &str) -> bool {
    let host = format!("{name}.{hostname}");
    assigned_host(&host).as_ref() == Some(&host)
}

impl Url {
    /// `new URL(input)` for an absolute `http(s)` URL.
    pub fn parse(input: &str) -> Result<Url, UrlError> {
        let trimmed = input.trim_matches(|ch: char| ch <= ' ');
        let cleaned = without_tabs_and_newlines(trimmed);
        let (scheme, rest) = split_scheme(&cleaned).ok_or(UrlError::Invalid)?;
        let https = match scheme.as_str() {
            "https" => true,
            "http" => false,
            _ => return Err(UrlError::NotHttp),
        };
        let rest = rest.trim_start_matches(['/', '\\']);
        let authority_end = rest.find(['/', '\\', '?', '#']).unwrap_or(rest.len());
        let (authority, tail) = rest.split_at(authority_end);
        let (credentials, host_port) = match authority.rsplit_once('@') {
            Some((credentials, host_port)) => (credentials, host_port),
            None => ("", authority),
        };
        let (username, password) = parse_credentials(credentials);
        let (host_text, port_text) = match port_colon(host_port) {
            Some(colon) => (&host_port[..colon], &host_port[colon + 1..]),
            None => (host_port, ""),
        };
        if host_text.is_empty() {
            return Err(UrlError::Invalid);
        }
        let host = parse_host(host_text).ok_or(UrlError::Invalid)?;
        let port = parse_port(port_text, https)?;
        let (before_fragment, fragment) = match tail.split_once('#') {
            Some((before, fragment)) => (before, Some(fragment)),
            None => (tail, None),
        };
        let (path, query) = match before_fragment.split_once('?') {
            Some((path, query)) => (path, Some(query)),
            None => (before_fragment, None),
        };
        Ok(Url {
            https,
            username,
            password,
            host,
            port,
            path: normalize_path(path),
            query: query.map(|query| percent_encode(query, in_special_query_set)),
            fragment: fragment.map(|fragment| percent_encode(fragment, in_fragment_set)),
        })
    }

    /// `url.hostname`.
    pub fn hostname(&self) -> &str {
        &self.host
    }

    /// `url.host`: the hostname, and the port when it is not the default.
    pub fn host(&self) -> String {
        match self.port {
            Some(port) => format!("{}:{port}", self.host),
            None => self.host.clone(),
        }
    }

    /// `url.pathname`.
    pub fn pathname(&self) -> &str {
        &self.path
    }

    /// True when the URL carries a username or password: `fetch` refuses it.
    pub fn has_credentials(&self) -> bool {
        !self.username.is_empty() || !self.password.is_empty()
    }

    /// `url.hostname = value`. A value the host parser rejects changes
    /// nothing, exactly as the setter does.
    pub fn set_hostname(&mut self, value: &str) {
        if let Some(host) = assigned_host(value) {
            self.host = host;
        }
    }

    /// `url.pathname = value`.
    pub fn set_pathname(&mut self, value: &str) {
        self.path = normalize_path(&without_tabs_and_newlines(value));
    }

    /// `url.search = value`: the empty string removes the query.
    pub fn set_search(&mut self, value: &str) {
        if value.is_empty() {
            self.query = None;
            return;
        }
        let cleaned = without_tabs_and_newlines(value.strip_prefix('?').unwrap_or(value));
        self.query = Some(percent_encode(&cleaned, in_special_query_set));
    }

    /// `[...url.searchParams]`: the query read as form-urlencoded pairs.
    pub fn query_pairs(&self) -> Vec<(String, String)> {
        let Some(query) = &self.query else {
            return Vec::new();
        };
        query
            .split('&')
            .filter(|pair| !pair.is_empty())
            .map(|pair| {
                let (key, value) = pair.split_once('=').unwrap_or((pair, ""));
                (form_decode(key), form_decode(value))
            })
            .collect()
    }

    /// `url.searchParams.set(name, value)`: the whole query is written anew.
    pub fn set_param(&mut self, name: &str, value: &str) {
        let mut pairs = self.query_pairs();
        let first = pairs.iter().position(|(key, _)| key == name);
        let at = first.unwrap_or(pairs.len());
        let later = pairs.split_off(at);
        pairs.push((name.to_string(), value.to_string()));
        pairs.extend(later.into_iter().filter(|(key, _)| key != name));
        let written = pairs
            .iter()
            .map(|(key, value)| format!("{}={}", form_encode(key), form_encode(value)))
            .collect::<Vec<_>>();
        self.query = Some(written.join("&"));
    }

    /// `String(url)`.
    pub fn href(&self) -> String {
        let mut out = String::from(if self.https { "https://" } else { "http://" });
        if self.has_credentials() {
            out.push_str(&self.username);
            if !self.password.is_empty() {
                out.push(':');
                out.push_str(&self.password);
            }
            out.push('@');
        }
        out.push_str(&self.host());
        out.push_str(&self.path);
        if let Some(query) = &self.query {
            out.push('?');
            out.push_str(query);
        }
        if let Some(fragment) = &self.fragment {
            out.push('#');
            out.push_str(fragment);
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn href(input: &str) -> Result<String, UrlError> {
        Url::parse(input).map(|url| url.href())
    }

    /// Expectations are `new URL(input).href` in Node 22.
    #[test]
    fn endpoints_parse_like_the_url_class() {
        let cases: [(&str, &str); 17] = [
            (
                "https://s3.us-east-1.amazonaws.com",
                "https://s3.us-east-1.amazonaws.com/",
            ),
            ("HTTPS://Example.COM:443/Base", "https://example.com/Base"),
            ("http://localhost:9000", "http://localhost:9000/"),
            ("http://localhost:80", "http://localhost/"),
            ("http://127.0.0.1:9000/a/../b", "http://127.0.0.1:9000/b"),
            ("https:example.com", "https://example.com/"),
            ("https:\\\\example.com\\x", "https://example.com/x"),
            (
                "  https://example.com/a b?c d#e f  ",
                "https://example.com/a%20b?c%20d#e%20f",
            ),
            ("https://ex\tample.com/\n", "https://example.com/"),
            ("https://example.com:0080/", "https://example.com:80/"),
            ("https://example.com:/x", "https://example.com/x"),
            ("https://[::1]:9000/x", "https://[::1]:9000/x"),
            (
                "https://user:pa ss@example.com/",
                "https://user:pa%20ss@example.com/",
            ),
            ("https://a@b@example.com/", "https://a%40b@example.com/"),
            (
                "https://example.com/%2e%2E/x/./y/..",
                "https://example.com/x/",
            ),
            (
                "https://example.com/^`{}|\"<>?x'y#z`",
                "https://example.com/^%60%7B%7D|%22%3C%3E?x%27y#z%60",
            ),
            ("https://example.com?q", "https://example.com/?q"),
        ];
        for (input, want) in cases {
            assert_eq!(href(input).as_deref(), Ok(want), "new URL({input:?})");
        }
    }

    /// Inputs `new URL` rejects in Node 22 (`TypeError: Invalid URL`).
    #[test]
    fn broken_endpoints_are_invalid() {
        let cases = [
            "",
            "example.com",
            "/relative",
            "https://",
            "https://:9000",
            "https://example.com:99999",
            "https://example.com:9x",
            "https://exa mple.com",
            "https://user@",
            "https://[::1",
            "1https://example.com",
        ];
        for input in cases {
            assert_eq!(href(input), Err(UrlError::Invalid), "new URL({input:?})");
        }
    }

    #[test]
    fn other_schemes_are_told_apart() {
        assert_eq!(href("localhost:9000"), Err(UrlError::NotHttp));
        assert_eq!(href("ftp://example.com/"), Err(UrlError::NotHttp));
    }

    /// Expectations are Node 22 after `url.hostname = value` on
    /// `https://s3.us-east-1.amazonaws.com/p?q#f`.
    #[test]
    fn the_hostname_setter_accepts_or_ignores() {
        let base = "https://s3.us-east-1.amazonaws.com/p?q#f";
        let cases: [(&str, &str); 12] = [
            (
                "bucket.s3.us-east-1.amazonaws.com",
                "https://bucket.s3.us-east-1.amazonaws.com/p?q#f",
            ),
            ("A_B", "https://a_b/p?q#f"),
            ("a/b.c", "https://a/p?q#f"),
            ("a?b", "https://a/p?q#f"),
            ("a#b", "https://a/p?q#f"),
            ("a\\b", "https://a/p?q#f"),
            ("a\tb", "https://ab/p?q#f"),
            ("1/x", "https://0.0.0.1/p?q#f"),
            ("a:b", base),
            ("/x", base),
            ("zz_bucket q&r=s/t.s3.us-east-1.amazonaws.com", base),
            (" a", base),
        ];
        for (value, want) in cases {
            let mut url = Url::parse(base).unwrap();
            url.set_hostname(value);
            assert_eq!(url.href(), want, "hostname = {value:?}");
        }
    }

    /// Expectations are `fitsInHost(name, hostname)` in Node 22.
    #[test]
    fn a_name_fits_in_a_host_that_the_setter_leaves_alone() {
        let aws = "s3.us-east-1.amazonaws.com";
        for name in ["my-bucket", "a.b", "a_b", "1", "a..b", "xn--bcher-kva"] {
            assert!(fits_in_host(name, aws), "{name:?}");
        }
        for name in [
            "MyBucket",
            "zz bucket",
            "a/b",
            "a?b",
            "a#b",
            "a\\b",
            "a:b",
            "a@b",
            "a%41b",
            "a\tb",
            "b\u{fc}cher",
            "undefined ",
        ] {
            assert!(!fits_in_host(name, aws), "{name:?}");
        }
        assert!(!fits_in_host("b", "127.0.0.1"));
        assert!(!fits_in_host("b", "[::1]"));
        assert!(fits_in_host("b", "localhost"));
    }

    /// Expectations are Node 22 after `url.pathname = value` on
    /// `https://h/old?q`.
    #[test]
    fn the_pathname_setter_collapses_dot_segments() {
        let cases: [(&str, &str); 14] = [
            ("/bucket/key", "/bucket/key"),
            ("/bucket/a/../b", "/bucket/b"),
            ("/bucket/..", "/"),
            ("/bucket/.", "/bucket/"),
            ("/bucket/./x", "/bucket/x"),
            ("/bucket//x", "/bucket//x"),
            ("/bucket/a/", "/bucket/a/"),
            ("/../../x", "/x"),
            ("/a/%2E%2e/b", "/b"),
            ("/a/%252e%252e/b", "/a/%252e%252e/b"),
            ("/a%20b/%E2%82%AC", "/a%20b/%E2%82%AC"),
            ("", "/"),
            ("/", "/"),
            ("x?y#z", "/x%3Fy%23z"),
        ];
        for (value, want) in cases {
            let mut url = Url::parse("https://h/old?q").unwrap();
            url.set_pathname(value);
            assert_eq!(url.pathname(), want, "pathname = {value:?}");
            assert_eq!(url.href(), format!("https://h{want}?q"));
        }
    }

    /// Expectations are Node 22 after `url.search = value` on `https://h/p?old`.
    #[test]
    fn the_search_setter_replaces_or_removes_the_query() {
        let cases: [(&str, &str); 6] = [
            ("?versioning", "https://h/p?versioning"),
            (
                "?list-type=2&prefix=a%20b",
                "https://h/p?list-type=2&prefix=a%20b",
            ),
            ("", "https://h/p"),
            ("?", "https://h/p?"),
            ("a b'c#d", "https://h/p?a%20b%27c%23d"),
            ("??x", "https://h/p??x"),
        ];
        for (value, want) in cases {
            let mut url = Url::parse("https://h/p?old").unwrap();
            url.set_search(value);
            assert_eq!(url.href(), want, "search = {value:?}");
        }
    }

    /// Expectations are `[...new URL(input).searchParams]` in Node 22.
    #[test]
    fn query_pairs_read_like_search_params() {
        let url =
            Url::parse("https://h/p?select&select-type=2&a=b=c&&x=%20y+z&%E2%82%AC=1").unwrap();
        let want = [
            ("select", ""),
            ("select-type", "2"),
            ("a", "b=c"),
            ("x", " y z"),
            ("€", "1"),
        ];
        let pairs = url.query_pairs();
        let got: Vec<(&str, &str)> = pairs
            .iter()
            .map(|(key, value)| (key.as_str(), value.as_str()))
            .collect();
        assert_eq!(got, want);
        assert!(Url::parse("https://h/p").unwrap().query_pairs().is_empty());
    }

    #[test]
    fn host_reads_back_with_a_non_default_port() {
        assert_eq!(Url::parse("https://h:443/").unwrap().host(), "h");
        assert_eq!(Url::parse("https://h:8443/").unwrap().host(), "h:8443");
        assert_eq!(Url::parse("http://[::1]:80/").unwrap().host(), "[::1]");
        assert_eq!(
            Url::parse("http://LOCALHOST:9000").unwrap().hostname(),
            "localhost"
        );
    }
}
