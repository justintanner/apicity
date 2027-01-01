//! How Polly reads a request URL: `url-parse` 1.5.10 with `qs` for the query.
//!
//! Polly does not use the WHATWG URL parser. It keeps a request's URL as
//! `url-parse` splits it, which neither percent-encodes nor resolves `..`,
//! and that text is what it hashes and writes to the HAR. This module ports
//! the `url-parse` constructor and `toString`, and the `@pollyjs/utils` URL
//! class that swaps `qs` in for the query.
//!
//! Only absolute URLs are handled. Polly resolves a relative one against
//! `window.location`, which a Node test run does not have.

use crate::error::HarError;
use crate::js::text::lower;
use crate::js::uri::{decode_uri_component, encode_uri_component};
use crate::polly_query::{
    array_format, parse_query, sort_keys, stringify_query, ArrayFormat, QueryMap,
};

/// A URL as `url-parse` splits it. Every part is text; an absent part is
/// empty.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct ParsedUrl {
    /// True when `//` follows the protocol, or the protocol is a special one.
    pub slashes: bool,
    /// The scheme with its colon, lower-cased: `https:`.
    pub protocol: String,
    /// The fragment with its `#`.
    pub hash: String,
    /// The query with its `?`, as written.
    pub query: String,
    pub pathname: String,
    pub auth: String,
    /// Host name and port, lower-cased; the port is dropped when it is the
    /// protocol's default.
    pub host: String,
    pub port: String,
    pub hostname: String,
    pub username: String,
    pub password: String,
}

/// The protocol, and what follows it, of an address.
struct Extracted {
    protocol: String,
    slashes: bool,
    slashes_count: usize,
    rest: String,
}

/// True for the characters `url-parse` strips from the front of an address:
/// C0 controls, the space, and the Unicode spaces.
fn is_leading_junk(ch: char) -> bool {
    matches!(
        ch,
        '\u{0}'..='\u{20}'
            | '\u{a0}'
            | '\u{1680}'
            | '\u{2000}'..='\u{200a}'
            | '\u{2028}'
            | '\u{2029}'
            | '\u{202f}'
            | '\u{205f}'
            | '\u{3000}'
            | '\u{feff}'
    )
}

/// `url-parse`'s first two steps: trim the front, drop every CR, LF and TAB.
fn clean_address(address: &str) -> String {
    address
        .trim_start_matches(is_leading_junk)
        .chars()
        .filter(|ch| !matches!(ch, '\n' | '\r' | '\t'))
        .collect()
}

/// True for the schemes the URL standard calls special.
fn is_special(protocol: &str) -> bool {
    matches!(
        protocol,
        "file:" | "ftp:" | "http:" | "https:" | "ws:" | "wss:"
    )
}

/// The length of a leading `scheme:`, when the address has one: a letter,
/// then letters, digits, `.`, `+` or `-`, then a colon.
fn scheme_length(address: &str) -> Option<usize> {
    let bytes = address.as_bytes();
    if !bytes.first()?.is_ascii_alphabetic() {
        return None;
    }
    let run = bytes
        .iter()
        .take_while(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'+' | b'-'))
        .count();
    (bytes.get(run) == Some(&b':')).then_some(run + 1)
}

/// `url-parse`'s `extractProtocol`, for an address with no base location.
fn extract_protocol(address: &str) -> Extracted {
    let scheme = scheme_length(address).unwrap_or(0);
    let protocol = lower(&address[..scheme]);
    let after = &address[scheme..];
    let forward = after.starts_with("//");
    let after_forward = if forward { &after[2..] } else { after };
    let other = after_forward
        .bytes()
        .take_while(|byte| matches!(byte, b'/' | b'\\'))
        .count();
    let slashes_count = if forward { 2 + other } else { other };
    let rest = if protocol == "file:" {
        if slashes_count >= 2 {
            &after[2..]
        } else {
            after
        }
    } else if is_special(&protocol) {
        &after_forward[other..]
    } else if !protocol.is_empty() && forward {
        &after[2..]
    } else {
        after
    };
    Extracted {
        slashes: forward || is_special(&protocol),
        protocol,
        slashes_count,
        rest: rest.to_string(),
    }
}

/// True when the address starts with a Windows drive letter: `C:`.
fn starts_with_drive_letter(address: &str) -> bool {
    let bytes = address.as_bytes();
    bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':'
}

/// Splits `host:port` at a final colon followed only by digits.
fn split_port(address: &str) -> Option<(&str, &str)> {
    let colon = address.rfind(':')?;
    let digits = &address[colon + 1..];
    digits
        .bytes()
        .all(|byte| byte.is_ascii_digit())
        .then_some((&address[..colon], digits))
}

/// `requires-port`: true when `port` is not the protocol's default and has to
/// be written.
fn port_is_required(port: &str, protocol: &str) -> bool {
    let number: f64 = if port.is_empty() {
        0.0
    } else {
        port.parse().unwrap_or(f64::NAN)
    };
    if number == 0.0 || number.is_nan() {
        return false;
    }
    match protocol.split(':').next().unwrap_or("") {
        "http" | "ws" => number != 80.0,
        "https" | "wss" => number != 443.0,
        "ftp" => number != 21.0,
        "gopher" => number != 70.0,
        "file" => false,
        _ => true,
    }
}

/// `encodeURIComponent(decodeURIComponent(text))`, which `url-parse` runs
/// over the user name and the password.
fn recode(text: &str) -> Result<String, HarError> {
    decode_uri_component(text)
        .map(|decoded| encode_uri_component(&decoded))
        .map_err(|_| HarError::Url(format!("malformed escape in the URL's credentials: {text}")))
}

impl ParsedUrl {
    /// `new Url(address)` with no base location and no query parser.
    pub fn parse(address: &str) -> Result<ParsedUrl, HarError> {
        let cleaned = clean_address(address);
        let extracted = extract_protocol(&cleaned);
        let mut url = ParsedUrl {
            slashes: extracted.slashes,
            protocol: extracted.protocol,
            ..ParsedUrl::default()
        };
        let mut rest = extracted.rest;
        // With no authority, everything up to the query is the path.
        let path_only = (url.protocol == "file:"
            && (extracted.slashes_count != 2 || starts_with_drive_letter(&rest)))
            || (!extracted.slashes
                && (!url.protocol.is_empty()
                    || extracted.slashes_count < 2
                    || !is_special(&url.protocol)));
        if let Some(at) = rest.find('#') {
            url.hash = rest.split_off(at);
        }
        if let Some(at) = rest.find('?') {
            url.query = rest.split_off(at);
        }
        if is_special(&url.protocol) {
            rest = rest.replace('\\', "/");
        }
        if path_only {
            // The rule is the regular expression `(.*)`, whose dot stops at a
            // line terminator.
            let end = rest
                .find(['\n', '\r', '\u{2028}', '\u{2029}'])
                .unwrap_or(rest.len());
            rest.truncate(end);
            url.pathname = std::mem::take(&mut rest);
        } else if let Some(at) = rest.find('/') {
            url.pathname = rest.split_off(at);
        }
        if let Some(at) = rest.rfind('@') {
            url.auth = rest[..at].to_string();
            rest = rest[at + 1..].to_string();
        }
        url.host = lower(&rest);
        if let Some((before, digits)) = split_port(&rest) {
            url.port = digits.to_string();
            rest = before.to_string();
        }
        url.hostname = lower(&rest);
        if !url.pathname.starts_with('/') && is_special(&url.protocol) {
            url.pathname.insert(0, '/');
        }
        if !port_is_required(&url.port, &url.protocol) {
            url.host = url.hostname.clone();
            url.port.clear();
        }
        url.read_auth()?;
        Ok(url)
    }

    /// Splits `auth` into the user name and the password, re-encoding both.
    fn read_auth(&mut self) -> Result<(), HarError> {
        if self.auth.is_empty() {
            return Ok(());
        }
        match self.auth.split_once(':') {
            Some((username, password)) => {
                self.username = recode(username)?;
                self.password = recode(password)?;
            }
            None => self.username = recode(&self.auth)?,
        }
        self.auth = if self.password.is_empty() {
            self.username.clone()
        } else {
            format!("{}:{}", self.username, self.password)
        };
        Ok(())
    }

    /// `url.toString(stringify)`, with `query` being what `stringify` made of
    /// the parsed query: empty, or text starting with `?`.
    pub fn to_string_with(&self, query: &str) -> String {
        let mut out = String::with_capacity(
            self.host.len() + self.pathname.len() + query.len() + self.hash.len() + 16,
        );
        out.push_str(&self.protocol);
        if !self.protocol.is_empty() && !self.protocol.ends_with(':') {
            out.push(':');
        }
        if (!self.protocol.is_empty() && self.slashes) || is_special(&self.protocol) {
            out.push_str("//");
        }
        if !self.username.is_empty() {
            out.push_str(&self.username);
            if !self.password.is_empty() {
                out.push(':');
                out.push_str(&self.password);
            }
            out.push('@');
        } else if !self.password.is_empty() {
            out.push(':');
            out.push_str(&self.password);
            out.push('@');
        } else if self.protocol != "file:"
            && is_special(&self.protocol)
            && self.host.is_empty()
            && self.pathname != "/"
        {
            // `url-parse` writes an empty userinfo here so the path cannot be
            // read back as a host.
            out.push('@');
        }
        out.push_str(&self.host);
        let hostname_has_port =
            split_port(&self.hostname).is_some_and(|(_, digits)| !digits.is_empty());
        if self.host.ends_with(':') || (hostname_has_port && self.port.is_empty()) {
            out.push(':');
        }
        out.push_str(&self.pathname);
        if !query.is_empty() {
            if !query.starts_with('?') {
                out.push('?');
            }
            out.push_str(query);
        }
        out.push_str(&self.hash);
        out
    }
}

/// `is-absolute-url`: a scheme and a colon lead, and it is not a Windows
/// path such as `c:\`.
pub fn is_absolute_url(url: &str) -> bool {
    let bytes = url.as_bytes();
    let windows_path =
        bytes.len() >= 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && bytes[2] == b'\\';
    !windows_path && scheme_length(url).is_some()
}

/// The `@pollyjs/utils` URL: a `url-parse` URL whose query `qs` parsed, with
/// the array format the query was written in.
#[derive(Debug, Clone, PartialEq)]
pub struct PollyUrl {
    pub parts: ParsedUrl,
    pub query: QueryMap,
    pub array_format: Option<ArrayFormat>,
}

impl PollyUrl {
    /// Polly's `parseUrl(url, true)` for an absolute URL.
    pub fn parse(url: &str) -> Result<PollyUrl, HarError> {
        if !is_absolute_url(url) {
            return Err(HarError::Url(format!("not an absolute URL: {url}")));
        }
        let parts = ParsedUrl::parse(url)?;
        let (query, format) = if parts.query.is_empty() {
            (QueryMap::default(), None)
        } else {
            (parse_query(&parts.query), array_format(&parts.query))
        };
        Ok(PollyUrl {
            parts,
            query,
            array_format: format,
        })
    }

    /// The URL written back, as Polly's `toString` override writes it.
    pub fn href(&self) -> String {
        self.parts
            .to_string_with(&stringify_query(&self.query, self.array_format))
    }
}

/// The URL Polly keeps on a request (`PollyRequest.url`), which is also the
/// URL it writes to the HAR entry.
pub fn polly_request_url(url: &str) -> Result<String, HarError> {
    Ok(PollyUrl::parse(url)?.href())
}

/// The URL Polly hashes into a request's identity: the kept URL parsed again,
/// without its fragment and with its query keys sorted.
pub fn polly_identity_url(url: &str) -> Result<String, HarError> {
    let mut parsed = PollyUrl::parse(&polly_request_url(url)?)?;
    parsed.parts.hash.clear();
    parsed.query = sort_keys(parsed.query);
    Ok(parsed.href())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kept(url: &str) -> String {
        polly_request_url(url).unwrap()
    }

    #[test]
    fn default_ports_and_case_are_normalized() {
        assert_eq!(
            kept("HTTPS://API.Example.com:443/V1/x"),
            "https://api.example.com/V1/x"
        );
        assert_eq!(kept("http://a.b:8080"), "http://a.b:8080/");
        assert_eq!(kept("https://a.b"), "https://a.b/");
        assert_eq!(kept("https://a.b/p?x=1#frag"), "https://a.b/p?x=1#frag");
    }

    #[test]
    fn the_path_is_kept_as_written() {
        assert_eq!(kept("https://a.b/x/../y z"), "https://a.b/x/../y z");
        assert_eq!(kept("https://a.b\\x\\y"), "https://a.b/x/y");
        assert_eq!(kept("https://a.b/\tx\n"), "https://a.b/x");
        // A leading space hides the scheme from `is-absolute-url`.
        assert!(polly_request_url("  https://a.b/").is_err());
    }

    #[test]
    fn credentials_are_re_encoded() {
        assert_eq!(
            kept("https://us er:p%40ss@a.b/"),
            "https://us%20er:p%40ss@a.b/"
        );
        assert!(polly_request_url("https://%E9@a.b/").is_err());
    }

    #[test]
    fn identity_drops_the_fragment_and_sorts_the_query() {
        assert_eq!(
            polly_identity_url("https://a.b/p?b=2&a=1#frag").unwrap(),
            "https://a.b/p?a=1&b=2"
        );
        assert!(polly_identity_url("/relative").is_err());
        assert!(!is_absolute_url("c:\\x"));
        assert!(is_absolute_url("mailto:x"));
    }
}
