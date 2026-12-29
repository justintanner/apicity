//! As much of the WHATWG URL Standard as `new URL(...)` needs here.
//!
//! The provider signs the path `new URL(url).pathname` returns, and builds
//! the two market-metadata URLs of an order through `URL.searchParams`.
//! With the default host both are plain. With a caller's `clobBaseURL` the
//! answer is whatever the standard's parser makes of that text (dot
//! segments, backslashes, percent-encoding, a query that swallows the path),
//! and a signature over any other path is refused by the exchange. So the
//! parser for `http:`-like URLs is written out, state by state.
//!
//! Two things are left out and say so: a host that needs IDNA mapping
//! (non-ASCII), and a URL whose scheme is `file:` or is not one of the
//! standard's special ones (`foo:bar`). The provider would read a path from
//! those as well; no request to them can be sent, so [`special`] refuses
//! them instead of signing a path this module did not parse. A host that is
//! already in punycode (`xn--…`) is taken as written, so a malformed one,
//! which the standard refuses, passes here and fails when it is looked up.

use crate::error::{Error, Result};

use super::host::parse_host;
use super::SearchParams;

/// A parsed `http:`-like URL.
#[derive(Debug, Clone, PartialEq)]
pub struct Url {
    scheme: String,
    username: String,
    password: String,
    host: String,
    port: Option<u16>,
    path: Vec<String>,
    query: Option<String>,
    fragment: Option<String>,
}

/// What `new URL(text)` made of a text.
#[derive(Debug, Clone, PartialEq)]
pub enum Parsed {
    /// `http:`, `https:`, `ws:`, `wss:` or `ftp:`: parsed in full.
    Special(Url),
    /// `file:` or a scheme the standard does not know: a URL, not parsed.
    Other,
}

/// `new URL` throws `TypeError: Invalid URL`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Invalid;

/// The default port of a special scheme other than `file:`.
fn default_port(scheme: &str) -> Option<u16> {
    match scheme {
        "http" | "ws" => Some(80),
        "https" | "wss" => Some(443),
        "ftp" => Some(21),
        _ => None,
    }
}

/// Strip leading and trailing C0 controls and spaces, and drop every tab
/// and newline, as the parser does before it reads anything.
fn clean(input: &str) -> String {
    input
        .trim_matches(|ch: char| ch <= ' ')
        .chars()
        .filter(|ch| !matches!(ch, '\t' | '\n' | '\r'))
        .collect()
}

/// The scheme and what follows its colon; `None` when the text does not
/// start with one.
fn split_scheme(text: &str) -> Option<(String, &str)> {
    let colon = text.find(':')?;
    let scheme = &text[..colon];
    let mut chars = scheme.chars();
    if !chars.next()?.is_ascii_alphabetic() {
        return None;
    }
    if !chars.all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '+' | '-' | '.')) {
        return None;
    }
    Some((scheme.to_ascii_lowercase(), &text[colon + 1..]))
}

fn is_c0_or_beyond_ascii(byte: u8) -> bool {
    !(0x20..=0x7e).contains(&byte)
}

fn in_fragment_set(byte: u8) -> bool {
    is_c0_or_beyond_ascii(byte) || matches!(byte, b' ' | b'"' | b'<' | b'>' | b'`')
}

fn in_query_set(byte: u8) -> bool {
    is_c0_or_beyond_ascii(byte) || matches!(byte, b' ' | b'"' | b'#' | b'<' | b'>')
}

/// The query set of a special scheme: the apostrophe joins it.
fn in_special_query_set(byte: u8) -> bool {
    in_query_set(byte) || byte == b'\''
}

/// The path set as Node 22 applies it: `^` is not escaped.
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

/// Percent-encode the bytes of `text` that `escape` names; a `%` already
/// there is left alone.
fn percent_encode(text: &str, escape: fn(u8) -> bool) -> String {
    let mut out = String::with_capacity(text.len());
    for &byte in text.as_bytes() {
        if escape(byte) {
            out.push_str(&format!("%{byte:02X}"));
        } else {
            out.push(byte as char);
        }
    }
    out
}

/// The port after a host's colon: digits only, at most 65535, and nothing
/// at all when it is the scheme's default.
fn parse_port(text: &str, default: Option<u16>) -> std::result::Result<Option<u16>, Invalid> {
    if text.is_empty() {
        return Ok(None);
    }
    if !text.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err(Invalid);
    }
    // Leading zeros are fine; more than five significant digits are not.
    let significant = text.trim_start_matches('0');
    if significant.len() > 5 {
        return Err(Invalid);
    }
    let port: u32 = significant.parse().unwrap_or(0);
    let port = u16::try_from(port).map_err(|_| Invalid)?;
    Ok(Some(port).filter(|port| Some(*port) != default))
}

/// Split `host:port` at the first colon outside square brackets.
fn split_port(text: &str) -> (&str, Option<&str>) {
    let mut inside_brackets = false;
    for (index, ch) in text.char_indices() {
        match ch {
            '[' => inside_brackets = true,
            ']' => inside_brackets = false,
            ':' if !inside_brackets => return (&text[..index], Some(&text[index + 1..])),
            _ => {}
        }
    }
    (text, None)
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

/// The path of a special URL: segments split at `/` and `\`, dot segments
/// resolved, everything else percent-encoded.
fn parse_path(text: &str) -> Vec<String> {
    let rest = text.strip_prefix(['/', '\\']).unwrap_or(text);
    let segments: Vec<&str> = rest.split(['/', '\\']).collect();
    let last_index = segments.len() - 1;
    let mut path: Vec<String> = Vec::new();
    for (index, segment) in segments.iter().enumerate() {
        let is_last = index == last_index;
        if is_double_dot(segment) {
            path.pop();
            if is_last {
                path.push(String::new());
            }
        } else if is_single_dot(segment) {
            if is_last {
                path.push(String::new());
            }
        } else {
            path.push(percent_encode(segment, in_path_set));
        }
    }
    path
}

/// The authority of a special URL: credentials, host and port.
fn parse_authority(text: &str, scheme: &str, url: &mut Url) -> std::result::Result<(), Invalid> {
    let (userinfo, host_and_port) = match text.rfind('@') {
        Some(at) => (Some(&text[..at]), &text[at + 1..]),
        None => (None, text),
    };
    if let Some(userinfo) = userinfo {
        let (username, password) = userinfo.split_once(':').unwrap_or((userinfo, ""));
        url.username = percent_encode(username, in_userinfo_set);
        url.password = percent_encode(password, in_userinfo_set);
    }
    let (host, port) = split_port(host_and_port);
    if host.is_empty() {
        return Err(Invalid);
    }
    url.host = parse_host(host).ok_or(Invalid)?;
    url.port = parse_port(port.unwrap_or(""), default_port(scheme))?;
    Ok(())
}

/// Parse a special URL after its scheme.
fn parse_special(scheme: &str, rest: &str) -> std::result::Result<Url, Invalid> {
    // However many slashes or backslashes follow the colon, the authority
    // starts after them.
    let rest = rest.trim_start_matches(['/', '\\']);
    let authority_end = rest.find(['/', '\\', '?', '#']).unwrap_or(rest.len());
    let mut url = Url {
        scheme: scheme.to_string(),
        username: String::new(),
        password: String::new(),
        host: String::new(),
        port: None,
        path: Vec::new(),
        query: None,
        fragment: None,
    };
    parse_authority(&rest[..authority_end], scheme, &mut url)?;
    let tail = &rest[authority_end..];
    let (before_fragment, fragment) = match tail.split_once('#') {
        Some((before, fragment)) => (before, Some(fragment)),
        None => (tail, None),
    };
    let (path, query) = match before_fragment.split_once('?') {
        Some((path, query)) => (path, Some(query)),
        None => (before_fragment, None),
    };
    url.path = parse_path(path);
    url.query = query.map(|query| percent_encode(query, in_special_query_set));
    url.fragment = fragment.map(|fragment| percent_encode(fragment, in_fragment_set));
    Ok(url)
}

/// `new URL(input)`.
pub fn parse(input: &str) -> std::result::Result<Parsed, Invalid> {
    let text = clean(input);
    let (scheme, rest) = split_scheme(&text).ok_or(Invalid)?;
    if default_port(&scheme).is_none() {
        return Ok(Parsed::Other);
    }
    Ok(Parsed::Special(parse_special(&scheme, rest)?))
}

/// `new URL(input)` for a URL the provider reads a path from: the parsed
/// URL, the `TypeError` Node raises for a text that is no URL, or a plain
/// refusal for the two kinds of URL this module does not parse.
pub fn special(input: &str) -> Result<Url> {
    match parse(input) {
        Ok(Parsed::Special(url)) => Ok(url),
        Ok(Parsed::Other) => Err(Error::unsupported(format!(
            "only an http:, https:, ws:, wss: or ftp: URL can be read here, and this is none: {input}"
        ))),
        Err(Invalid) => Err(invalid_url(input)),
    }
}

/// What `new URL(input)` raises on text that is not a URL.
pub fn invalid_url(input: &str) -> Error {
    Error::type_error("Invalid URL")
        .with_code("ERR_INVALID_URL".into())
        .with_extra("input", input.into())
}

impl Url {
    /// `url.protocol`, its colon included.
    pub fn protocol(&self) -> String {
        format!("{}:", self.scheme)
    }

    /// `url.origin`.
    pub fn origin(&self) -> String {
        let port = self.port.map_or(String::new(), |port| format!(":{port}"));
        format!("{}://{}{port}", self.scheme, self.host)
    }

    /// `url.search`: empty for a query with nothing in it.
    pub fn search(&self) -> String {
        match self.query.as_deref() {
            None | Some("") => String::new(),
            Some(query) => format!("?{query}"),
        }
    }

    /// `url.pathname`.
    pub fn pathname(&self) -> String {
        format!("/{}", self.path.join("/"))
    }

    /// `url.host`: the port is part of it when it is not the scheme's own.
    pub fn host(&self) -> String {
        let port = self.port.map_or(String::new(), |port| format!(":{port}"));
        format!("{}{port}", self.host)
    }

    /// `url.searchParams.set(name, value)`.
    pub fn set_search_param(&mut self, name: &str, value: String) {
        self.edit_search(|search| search.set(name, value));
    }

    /// Change `url.searchParams`: the query is then re-serialized from its
    /// pairs, form-encoded, and gone when there are none.
    pub fn edit_search(&mut self, change: impl FnOnce(&mut SearchParams)) {
        let mut search = SearchParams::parse(self.query.as_deref().unwrap_or(""));
        change(&mut search);
        self.query = (!search.is_empty()).then(|| search.to_text());
    }

    /// `url.href`.
    pub fn href(&self) -> String {
        let mut out = format!("{}://", self.scheme);
        if !self.username.is_empty() || !self.password.is_empty() {
            out.push_str(&self.username);
            if !self.password.is_empty() {
                out.push(':');
                out.push_str(&self.password);
            }
            out.push('@');
        }
        out.push_str(&self.host);
        if let Some(port) = self.port {
            out.push_str(&format!(":{port}"));
        }
        out.push_str(&self.pathname());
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

    fn web(input: &str) -> Url {
        match parse(input) {
            Ok(Parsed::Special(url)) => url,
            other => panic!("{input}: {other:?}"),
        }
    }

    /// Each row is an input, then `new URL(input).href` and `.pathname` in
    /// Node 22.
    #[test]
    fn parsing_matches_node() {
        let rows = [
            (
                "https://clob.polymarket.com/order",
                "https://clob.polymarket.com/order",
                "/order",
            ),
            ("http://h", "http://h/", "/"),
            ("http://h?x", "http://h/?x", "/"),
            (
                "HTTP://LocalHost:80/a/../b/./c d",
                "http://localhost/b/c%20d",
                "/b/c%20d",
            ),
            (
                "https://user:pa ss@Example.COM:443/x",
                "https://user:pa%20ss@example.com/x",
                "/x",
            ),
            (
                "http://localhost:8080//tick-size",
                "http://localhost:8080//tick-size",
                "//tick-size",
            ),
            ("http:\\\\h\\a\\b", "http://h/a/b", "/a/b"),
            ("http:h/a", "http://h/a", "/a"),
            ("http:///h/a", "http://h/a", "/a"),
            ("  http://h/a\tb\n ", "http://h/ab", "/ab"),
            ("http://h/a/b/..", "http://h/a/", "/a/"),
            ("http://h/a/b/.", "http://h/a/b/", "/a/b/"),
            ("http://h/a/%2e%2E/b", "http://h/b", "/b"),
            ("http://h/../../a", "http://h/a", "/a"),
            (
                "http://h/%zz/é/{x}/^`\"<>",
                "http://h/%zz/%C3%A9/%7Bx%7D/^%60%22%3C%3E",
                "/%zz/%C3%A9/%7Bx%7D/^%60%22%3C%3E",
            ),
            (
                "http://h/p?a b'\"<>#f g`",
                "http://h/p?a%20b%27%22%3C%3E#f%20g%60",
                "/p",
            ),
            ("http://127.1/", "http://127.0.0.1/", "/"),
            ("http://0x7f.1/", "http://127.0.0.1/", "/"),
            ("http://1.2.3.4./", "http://1.2.3.4/", "/"),
            ("http://EXAMPLE%2ECOM/", "http://example.com/", "/"),
            ("http://[0:0:0:0:0:0:0:1]:8080/", "http://[::1]:8080/", "/"),
            (
                "http://[2001:DB8:0:0:1:0:0:1]/",
                "http://[2001:db8::1:0:0:1]/",
                "/",
            ),
            ("http://[::ffff:1.2.3.4]/", "http://[::ffff:102:304]/", "/"),
            ("http://[1:0:0:2::]/", "http://[1:0:0:2::]/", "/"),
            ("http://h:0080/", "http://h/", "/"),
            ("http://h:/", "http://h/", "/"),
            ("https://h:80/", "https://h:80/", "/"),
            ("http://a@b@h/", "http://a%40b@h/", "/"),
            ("http://:pw@h/", "http://:pw@h/", "/"),
            ("http://u:@h/", "http://u@h/", "/"),
            (
                "https://clob.polymarket.com/auth/ban-status/closed-only",
                "https://clob.polymarket.com/auth/ban-status/closed-only",
                "/auth/ban-status/closed-only",
            ),
            (
                "https://clob.polymarket.com/data/orders?zz=1",
                "https://clob.polymarket.com/data/orders?zz=1",
                "/data/orders",
            ),
            (
                "http://localhost:8080//auth/ban-status/closed-only",
                "http://localhost:8080//auth/ban-status/closed-only",
                "//auth/ban-status/closed-only",
            ),
            (
                "HTTP://LocalHost:80/a/../b/./c d/auth/ban-status/closed-only",
                "http://localhost/b/c%20d/auth/ban-status/closed-only",
                "/b/c%20d/auth/ban-status/closed-only",
            ),
            (
                "http://h/p?x=1/auth/ban-status/closed-only",
                "http://h/p?x=1/auth/ban-status/closed-only",
                "/p",
            ),
            (
                "https://clob.polymarket.com/data/order/.",
                "https://clob.polymarket.com/data/order/",
                "/data/order/",
            ),
            (
                "https://clob.polymarket.com/data/order/..",
                "https://clob.polymarket.com/data/",
                "/data/",
            ),
            (
                "https://clob.polymarket.com/data/order/a!~*'()b%20c%2Fd%3Fe%23f%25g",
                "https://clob.polymarket.com/data/order/a!~*'()b%20c%2Fd%3Fe%23f%25g",
                "/data/order/a!~*'()b%20c%2Fd%3Fe%23f%25g",
            ),
            (
                "https://clob.polymarket.com/data/order/%C3%A9%E2%82%AC",
                "https://clob.polymarket.com/data/order/%C3%A9%E2%82%AC",
                "/data/order/%C3%A9%E2%82%AC",
            ),
            ("ftp://h/x", "ftp://h/x", "/x"),
            ("ws://h/x", "ws://h/x", "/x"),
            ("http://h/a?b#c?d#e", "http://h/a?b#c?d#e", "/a"),
            ("http://h\\a?b\\c#d\\e", "http://h/a?b\\c#d\\e", "/a"),
            (
                "http://h/a;b=c,d|e~f[g]h@i:j$k&l+m",
                "http://h/a;b=c,d|e~f[g]h@i:j$k&l+m",
                "/a;b=c,d|e~f[g]h@i:j$k&l+m",
            ),
            ("http://h/\u{1}\u{7f}", "http://h/%01%7F", "/%01%7F"),
            ("http://h:65535/", "http://h:65535/", "/"),
            ("http://h:000000080/", "http://h/", "/"),
            ("http://h:00000000000065535/", "http://h:65535/", "/"),
            ("http://[::]/", "http://[::]/", "/"),
            ("http://[::1]/", "http://[::1]/", "/"),
            ("http://[1::]/", "http://[1::]/", "/"),
            (
                "http://[1:2:3:4:5:6:7::]/",
                "http://[1:2:3:4:5:6:7:0]/",
                "/",
            ),
            (
                "http://[::2:3:4:5:6:7:8]/",
                "http://[0:2:3:4:5:6:7:8]/",
                "/",
            ),
            ("http://[1:2:3:4:5:6::8]/", "http://[1:2:3:4:5:6:0:8]/", "/"),
            ("http://[1:0:0:0:0:0:0:8]/", "http://[1::8]/", "/"),
            ("http://[0:0:1:0:0:0:1:0]/", "http://[0:0:1::1:0]/", "/"),
            ("http://[1:2::3:4]/", "http://[1:2::3:4]/", "/"),
            ("http://[::1.2.3.4]/", "http://[::102:304]/", "/"),
            (
                "http://[1:2:3:4:5:6:1.2.3.4]/",
                "http://[1:2:3:4:5:6:102:304]/",
                "/",
            ),
            ("http://[::1]:80/", "http://[::1]/", "/"),
            ("http://[::1]:81/", "http://[::1]:81/", "/"),
            ("http://1/", "http://0.0.0.1/", "/"),
            ("http://1.2/", "http://1.0.0.2/", "/"),
            ("http://1.2.3/", "http://1.2.0.3/", "/"),
            ("http://4294967295/", "http://255.255.255.255/", "/"),
            ("http://0/", "http://0.0.0.0/", "/"),
            ("http://00/", "http://0.0.0.0/", "/"),
            ("http://0x/", "http://0.0.0.0/", "/"),
            ("http://0x.0x/", "http://0.0.0.0/", "/"),
            ("http://1.0x/", "http://1.0.0.0/", "/"),
            ("http://1.2.3.4.a/", "http://1.2.3.4.a/", "/"),
            ("http://a.b.c.d.e/", "http://a.b.c.d.e/", "/"),
            ("http://1./", "http://0.0.0.1/", "/"),
            ("http://1../", "http://1../", "/"),
            ("http://a../", "http://a../", "/"),
            ("http://./", "http://./", "/"),
            ("http://../", "http://../", "/"),
            ("http://h./", "http://h./", "/"),
            ("http://H.Example./a", "http://h.example./a", "/a"),
            ("http://a_b/", "http://a_b/", "/"),
            ("http://a!b/", "http://a!b/", "/"),
            ("http://a\"b/", "http://a\"b/", "/"),
            ("http://a$b/", "http://a$b/", "/"),
            ("http://a&b/", "http://a&b/", "/"),
            ("http://a'b/", "http://a'b/", "/"),
            ("http://a(b)/", "http://a(b)/", "/"),
            ("http://a*b/", "http://a*b/", "/"),
            ("http://a+b/", "http://a+b/", "/"),
            ("http://a,b/", "http://a,b/", "/"),
            ("http://a;b/", "http://a;b/", "/"),
            ("http://a=b/", "http://a=b/", "/"),
            ("http://a`b/", "http://a`b/", "/"),
            ("http://a{b}/", "http://a{b}/", "/"),
            ("http://a~b/", "http://a~b/", "/"),
            ("http://a%41b/", "http://aab/", "/"),
            ("http://%41/", "http://a/", "/"),
            ("http://u:p:q@h/", "http://u:p%3Aq@h/", "/"),
            ("http://u%40:p@h/", "http://u%40:p@h/", "/"),
            (
                "http://u;=[]^|:p@h/",
                "http://u%3B%3D%5B%5D%5E%7C:p@h/",
                "/",
            ),
            ("http://@h/", "http://h/", "/"),
            ("http://:@h/", "http://h/", "/"),
            (
                "http://h/a b?c d#e f",
                "http://h/a%20b?c%20d#e%20f",
                "/a%20b",
            ),
            ("http://h/?", "http://h/?", "/"),
            ("http://h/#", "http://h/#", "/"),
            ("http://h?#", "http://h/?#", "/"),
            ("http://h/a?", "http://h/a?", "/a"),
            ("http://h/a#", "http://h/a#", "/a"),
            ("http:/h/a", "http://h/a", "/a"),
            ("http:/\\h", "http://h/", "/"),
            ("http:h", "http://h/", "/"),
            ("HtTpS://H/", "https://h/", "/"),
            ("https://h:443/", "https://h/", "/"),
            ("https://h:0443/", "https://h/", "/"),
            ("http://h:443/", "http://h:443/", "/"),
            ("ws://h:80/", "ws://h/", "/"),
            ("wss://h/", "wss://h/", "/"),
            ("http://h/a%2Fb/%2e/c", "http://h/a%2Fb/c", "/a%2Fb/c"),
            ("http://h/a/./b/../c/%2E%2e/d", "http://h/a/d", "/a/d"),
            ("http://h/a/b/%2e", "http://h/a/b/", "/a/b/"),
            ("http://h/a/b/%2e%2e", "http://h/a/", "/a/"),
            ("http://h/a/b/.%2E/", "http://h/a/", "/a/"),
            ("http://h/..", "http://h/", "/"),
            ("http://h/.", "http://h/", "/"),
            ("http://h//", "http://h//", "//"),
            ("http://h///a//b/", "http://h///a//b/", "///a//b/"),
            ("http://h/a\\..\\b", "http://h/b", "/b"),
            ("http://h/😀", "http://h/%F0%9F%98%80", "/%F0%9F%98%80"),
            (
                "http://h/a?😀#😀",
                "http://h/a?%F0%9F%98%80#%F0%9F%98%80",
                "/a",
            ),
            ("http://h/a^b?c^d#e^f", "http://h/a^b?c^d#e^f", "/a^b"),
            ("http://h/a|b?c|d#e|f", "http://h/a|b?c|d#e|f", "/a|b"),
            (
                "http://h/a[b]?c[d]#e[f]",
                "http://h/a[b]?c[d]#e[f]",
                "/a[b]",
            ),
            ("\u{0}http://h/", "http://h/", "/"),
            ("http://h/\u{0}", "http://h/", "/"),
            ("\u{1f}http://h/\u{1f}", "http://h/", "/"),
            ("http://h/a\rb", "http://h/ab", "/ab"),
            ("ht\ntp://h/", "http://h/", "/"),
            ("http://h/ a ", "http://h/%20a", "/%20a"),
            ("http://h/a%", "http://h/a%", "/a%"),
            ("http://h/a%1", "http://h/a%1", "/a%1"),
            ("http://h/a%1g", "http://h/a%1g", "/a%1g"),
            ("http://h/tick-size", "http://h/tick-size", "/tick-size"),
            (
                "http://xn--exmple-cua.com/",
                "http://xn--exmple-cua.com/",
                "/",
            ),
            (
                "http://EXAMPLE.com:8080/Path?Q=1#F",
                "http://example.com:8080/Path?Q=1#F",
                "/Path",
            ),
            ("http://0xffffffff/", "http://255.255.255.255/", "/"),
            ("http://0300.0250.1/", "http://192.168.0.1/", "/"),
            ("http://192.168.0.1.", "http://192.168.0.1/", "/"),
            ("http://192.168.0.1../", "http://192.168.0.1../", "/"),
            ("http://a.1a/", "http://a.1a/", "/"),
            ("http://1.a/", "http://1.a/", "/"),
            ("http://256/", "http://0.0.1.0/", "/"),
            ("http://1.256/", "http://1.0.1.0/", "/"),
            ("http://1.65536/", "http://1.1.0.0/", "/"),
            ("http://1.2.65535/", "http://1.2.255.255/", "/"),
            ("http://1.16777215/", "http://1.255.255.255/", "/"),
            ("http://0x1.0x2.0x3.0x4/", "http://1.2.3.4/", "/"),
            ("http://0X1.0X2/", "http://1.0.0.2/", "/"),
        ];
        for (input, href, pathname) in rows {
            let url = web(input);
            assert_eq!(url.href(), href, "href of {input:?}");
            assert_eq!(url.pathname(), pathname, "pathname of {input:?}");
        }
    }

    /// Every input here makes `new URL(input)` throw in Node 22.
    #[test]
    fn what_node_refuses_is_refused() {
        let invalid = [
            "",
            "not a url",
            "5/order",
            "/relative",
            "http://",
            "http://:80/",
            "http://user@/",
            "http://h:99999/",
            "http://h:8a/",
            "http://a b/",
            "http://a%20b/",
            "http://[::1/",
            "http://[1::2::3]/",
            "http://[12345::]/",
            "http://1.2.3.4.5/",
            "http://256.1.1.1/",
            "http://foo.1/",
            "http://h^x/",
            "1http://h/",
            "http://[1:2:3:4:5:6:7:8:9]/",
            "http://[::1.2.3]/",
            "http://0x100000000/",
            "ftp://",
            "http://h:65536/",
            "http://[1:2:3:4:5:6:7:1.2.3.4]/",
            "http://[::01.2.3.4]/",
            "http://[::1.2.3.4.5]/",
            "http://[::1.2.3.256]/",
            "http://[1::2:]/",
            "http://[:1]/",
            "http://[1:2:3:4:5:6:7]/",
            "http://[g::]/",
            "http://[::1]x/",
            "http://4294967296/",
            "http://09/",
            "http://1.09/",
            "http://a.09/",
            "http://1..2/",
            "http://.1/",
            "http://a|b/",
            "http://a%2fb/",
            "http://a%3ab/",
            "http://a%00b/",
            "http://a%7Fb/",
            "http://a%25b/",
            "http://%zz/",
            "http://a%/",
            "http://u s:p/q@h/",
            "http://h:80:80/",
            "http://h: 80/",
            "http://h:+80/",
            "http://h:-1/",
            "http:",
            "http",
            "http://h\u{0}/",
            "http://1.1.1.1.1/",
            "http://0.0.0.0x100/",
            "http://0xfffffffff/",
            "http://1.2.3.0400/",
            "http://a.1./",
            "http://a.0x1/",
            "http://a.0x/",
            "http://a.01/",
            "http://1.2.65536/",
            "http://1.16777216/",
            "http://999999999999999999999999/",
            "http://1.999999999999999999999999/",
            "http://1.2.3.08/",
            "http://08/",
            "http://0.0.0.08/",
            "http://a.08/",
            // Bytes that are no UTF-8.
            "http://a%c9b/",
            "http://h%80/",
            "http://1.1.1.1%99/",
            "http://a\u{fffd}/",
        ];
        for input in invalid {
            assert_eq!(parse(input), Err(Invalid), "{input:?}");
            let error = special(input).unwrap_err();
            assert_eq!(error.name.as_deref(), Some("TypeError"));
            assert_eq!(error.message, "Invalid URL");
            assert_eq!(error.code, Some(serde_json::json!("ERR_INVALID_URL")));
        }
    }

    /// Node parses these; this module says it does not.
    #[test]
    fn a_url_this_module_does_not_parse_is_refused_plainly() {
        let other = ["file:///x", "foo:bar", "data:text/plain,x", "mailto:a@b"];
        for input in other {
            assert_eq!(parse(input), Ok(Parsed::Other), "{input:?}");
            assert_eq!(
                special(input).unwrap_err().kind,
                crate::error::ErrorKind::Unsupported
            );
        }
    }

    /// `new URL(base + "/tick-size")` then `searchParams.set("token_id", …)`,
    /// as the oracle sent it for each base.
    #[test]
    fn a_search_param_is_set_as_the_dom_sets_it() {
        let rows = [
            (
                "https://clob.polymarket.com",
                "https://clob.polymarket.com/tick-size?token_id=1234567890",
            ),
            (
                "http://localhost:8080/proxy",
                "http://localhost:8080/proxy/tick-size?token_id=1234567890",
            ),
            (
                "http://localhost:8080/",
                "http://localhost:8080//tick-size?token_id=1234567890",
            ),
            (
                "HTTP://LocalHost:80/a/../b/./c d",
                "http://localhost/b/c%20d/tick-size?token_id=1234567890",
            ),
            (
                "http://h/p?x=1&token_id=9",
                "http://h/p?x=1&token_id=1234567890",
            ),
            (
                "http://h/p#frag",
                "http://h/p?token_id=1234567890#frag/tick-size",
            ),
            (
                "https://user:pa ss@Example.COM:443/x",
                "https://user:pa%20ss@example.com/x/tick-size?token_id=1234567890",
            ),
        ];
        for (base, expected) in rows {
            let mut url = web(&format!("{base}/tick-size"));
            url.set_search_param("token_id", "1234567890".to_string());
            assert_eq!(url.href(), expected, "{base}");
        }
    }

    /// Each row is a URL, a value, and the `href` Node gives after
    /// `searchParams.set("token_id", value)`: the whole query is rewritten.
    #[test]
    fn setting_a_param_rewrites_the_whole_query() {
        let rows = [
            (
                "http://h/p?a=1&token_id=9+9&b=+x+y&c=&=d&e=%25zz",
                "zz q&r",
                "http://h/p?a=1&token_id=zz+q%26r&b=+x+y&c=&=d&e=%25zz",
            ),
            (
                "http://h/p?a=1&token_id=9+9&b=+x+y&c=&=d&e=%25zz#f g",
                "zz q&r",
                "http://h/p?a=1&token_id=zz+q%26r&b=+x+y&c=&=d&e=%25zz#f%20g",
            ),
            (
                "http://h/p?x=%zz&y=%41&z=a%20b&w=\u{e9}&v='~!*()",
                "1",
                "http://h/p?x=%25zz&y=A&z=a+b&w=%C3%A9&v=%27%7E%21*%28%29&token_id=1",
            ),
            ("http://h/p?=&=x&a", "1", "http://h/p?=&=x&a=&token_id=1"),
            ("http://h/p?token_id", "1", "http://h/p?token_id=1"),
            (
                "http://h/p?token_id=1&token_id=2&x=3&token_id=4",
                "9",
                "http://h/p?token_id=9&x=3",
            ),
            (
                "http://h/p?a=b=c&d==e",
                "1",
                "http://h/p?a=b%3Dc&d=%3De&token_id=1",
            ),
            (
                "http://h/p?a=%F0%9F%98%80&b=%ff&c=%C3%28",
                "1",
                "http://h/p?a=%F0%9F%98%80&b=%EF%BF%BD&c=%EF%BF%BD%28&token_id=1",
            ),
            (
                "http://h/p?a+b=c+d&e%20f=g%2Bh",
                "1",
                "http://h/p?a+b=c+d&e+f=g%2Bh&token_id=1",
            ),
            (
                "http://h/p?",
                "\u{e9}\u{20ac} ~!'()*-._",
                "http://h/p?token_id=%C3%A9%E2%82%AC+%7E%21%27%28%29*-._",
            ),
            ("http://h/p", "undefined", "http://h/p?token_id=undefined"),
        ];
        for (input, value, expected) in rows {
            let mut url = web(input);
            url.set_search_param("token_id", value.to_string());
            assert_eq!(url.href(), expected, "{input}");
        }
    }
}
