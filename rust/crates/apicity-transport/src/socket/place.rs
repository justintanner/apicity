//! Where a socket goes, and the request that asks for it.

use apicity_core::session::Handshake;
use apicity_core::{Error, Result};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use url::{Host, Url};

/// The place a WebSocket URL names.
pub(super) struct Place {
    pub is_secure: bool,
    /// A name or an address, an IPv6 one without its brackets.
    pub host: String,
    pub port: u16,
    /// What the `Host` header says.
    authority: String,
    /// The path and the query.
    path: String,
    /// The `Authorization` of a URL that names a user.
    user: Option<String>,
}

fn syntax_error(message: impl Into<String>) -> Error {
    Error::js("SyntaxError", message)
}

fn is_secure(url: &Url) -> Result<bool> {
    match url.scheme() {
        "wss" | "https" => Ok(true),
        "ws" | "http" => Ok(false),
        _ => Err(syntax_error(
            "The URL's protocol must be one of \"ws:\", \"wss:\", \"http:\" or \"https:\"",
        )),
    }
}

/// The text a part of a URL stands for.
fn decoded(part: &str) -> String {
    let pairs = url::form_urlencoded::parse(part.as_bytes());
    pairs.map(|(text, _)| text.into_owned()).collect()
}

fn user_of(url: &Url) -> Option<String> {
    let (name, password) = (url.username(), url.password().unwrap_or_default());
    let is_named = !name.is_empty() || !password.is_empty();
    let user = || format!("{}:{}", decoded(name), decoded(password));
    is_named.then(|| format!("Basic {}", BASE64.encode(user())))
}

impl Place {
    pub fn of(url: &str) -> Result<Self> {
        let parsed = Url::parse(url).map_err(|_| syntax_error(format!("Invalid URL: {url}")))?;
        let is_secure = is_secure(&parsed)?;
        if parsed
            .fragment()
            .is_some_and(|fragment| !fragment.is_empty())
        {
            return Err(syntax_error("The URL contains a fragment identifier"));
        }
        let host = match parsed.host() {
            Some(Host::Ipv6(address)) => address.to_string(),
            Some(host) => host.to_string(),
            None => return Err(syntax_error(format!("Invalid URL: {url}"))),
        };
        let query = parsed.query().filter(|query| !query.is_empty());
        let name = parsed.host_str().unwrap_or_default();
        Ok(Self {
            is_secure,
            host,
            port: parsed.port_or_known_default().unwrap_or_default(),
            authority: match parsed.port() {
                Some(port) => format!("{name}:{port}"),
                None => name.to_string(),
            },
            path: match query {
                Some(query) => format!("{}?{query}", parsed.path()),
                None => parsed.path().to_string(),
            },
            user: user_of(&parsed),
        })
    }

    /// The request that asks this place for a socket, with `key` to know the
    /// answer by.
    pub fn request(&self, handshake: &Handshake, key: &str) -> Result<Vec<u8>> {
        let mut headers = Headers::default();
        for (name, value) in &handshake.headers {
            headers.set(name, value);
        }
        headers.set("Sec-WebSocket-Version", "13");
        headers.set("Sec-WebSocket-Key", key);
        headers.set("Connection", "Upgrade");
        headers.set("Upgrade", "websocket");
        if !handshake.protocols.is_empty() {
            headers.set("Sec-WebSocket-Protocol", &handshake.protocols.join(", "));
        }
        headers.fill_in("Host", &self.authority);
        if let Some(user) = &self.user {
            headers.fill_in("Authorization", user);
        }
        headers.check()?;
        Ok(headers.after(&format!("GET {} HTTP/1.1", self.path)))
    }
}

/// Headers by name, where two names that differ only in case are one.
#[derive(Default)]
struct Headers(Vec<(String, String)>);

/// Whether a header may be called this.
fn is_token(name: &str) -> bool {
    let is_letter = |byte: u8| byte.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&byte);
    !name.is_empty() && name.bytes().all(is_letter)
}

/// Whether a header can carry this letter; one goes out as one byte.
fn is_carried(letter: char) -> bool {
    matches!(letter, '\t' | ' '..='~' | '\u{80}'..='\u{ff}')
}

fn refused(message: String, code: &str) -> Error {
    Error::type_error(message).with_code(code.into())
}

impl Headers {
    /// The later of two headers counts, in the place of the first.
    fn set(&mut self, name: &str, value: &str) {
        let given = (name.to_string(), value.to_string());
        match self
            .0
            .iter_mut()
            .find(|(known, _)| known.eq_ignore_ascii_case(name))
        {
            Some(known) => *known = given,
            None => self.0.push(given),
        }
    }

    /// Set a header that nobody set.
    fn fill_in(&mut self, name: &str, value: &str) {
        if !self
            .0
            .iter()
            .any(|(known, _)| known.eq_ignore_ascii_case(name))
        {
            self.set(name, value);
        }
    }

    /// Refuse, in Node's words, what no request can carry.
    fn check(&self) -> Result<()> {
        for (name, value) in &self.0 {
            if !is_token(name) {
                let message = format!("Header name must be a valid HTTP token [\"{name}\"]");
                return Err(refused(message, "ERR_INVALID_HTTP_TOKEN"));
            }
            if !value.chars().all(is_carried) {
                let message = format!("Invalid character in header content [\"{name}\"]");
                return Err(refused(message, "ERR_INVALID_CHAR"));
            }
        }
        Ok(())
    }

    /// The bytes of a request that begins with this line.
    fn after(&self, first: &str) -> Vec<u8> {
        let lines = self
            .0
            .iter()
            .map(|(name, value)| format!("{name}: {value}"));
        let lines = std::iter::once(first.to_string()).chain(lines);
        let text: String = lines
            .map(|line| line + "\r\n")
            .chain(["\r\n".to_string()])
            .collect();
        text.chars().map(|letter| letter as u8).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn request(url: &str, headers: &[(&str, &str)]) -> Result<String> {
        let own = |(name, value): &(&str, &str)| (name.to_string(), value.to_string());
        let handshake = Handshake {
            url: url.to_string(),
            headers: headers.iter().map(own).collect(),
            protocols: Vec::new(),
            without_headers: Vec::new(),
            timeout: Value::Null,
            max_payload: 0,
            reads_refusals: false,
        };
        let bytes = Place::of(url)?.request(&handshake, "a2V5")?;
        Ok(bytes.iter().map(|byte| char::from(*byte)).collect())
    }

    #[test]
    fn a_request_says_what_a_socket_needs() {
        let text = request(
            "wss://example.com/v1/live?model=a%20b",
            &[("Authorization", "Bearer x")],
        );
        assert_eq!(
            text.expect("a request"),
            "GET /v1/live?model=a%20b HTTP/1.1\r\nAuthorization: Bearer x\r\n\
             Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: a2V5\r\nConnection: Upgrade\r\n\
             Upgrade: websocket\r\nHost: example.com\r\n\r\n"
        );
    }

    #[test]
    fn a_place_knows_its_port_and_its_name() {
        let place = Place::of("ws://[::1]:8080").expect("a place");
        assert_eq!((place.host.as_str(), place.port), ("::1", 8080));
        assert_eq!(
            (place.authority.as_str(), place.path.as_str()),
            ("[::1]:8080", "/")
        );
        let place = Place::of("https://example.com:443/a?").expect("a place");
        assert!(place.is_secure);
        assert_eq!((place.port, place.authority.as_str()), (443, "example.com"));
        assert_eq!(place.path, "/a");
    }

    #[test]
    fn a_header_of_the_caller_is_kept_or_replaced() {
        let own = [
            ("host", "other"),
            ("upgrade", "h2c"),
            ("X-Tag", "caf\u{e9}"),
            ("x-tag", "2"),
        ];
        let text = request("ws://user:p%40ss@example.com/", &own).expect("a request");
        assert!(
            text.contains("host: other\r\nUpgrade: websocket\r\nx-tag: 2\r\n"),
            "{text}"
        );
        assert!(
            text.ends_with("Authorization: Basic dXNlcjpwQHNz\r\n\r\n"),
            "{text}"
        );
        assert!(!text.contains("Host:"));
    }

    #[test]
    fn what_no_request_can_carry_is_refused() {
        let message = |url: &str, headers: &[(&str, &str)]| {
            request(url, headers).expect_err("a refusal").message
        };
        let url = "ws://example.com/";
        assert_eq!(
            message(url, &[("Authorization", "Bearer a\nb")]),
            "Invalid character in header content [\"Authorization\"]"
        );
        assert_eq!(
            message(url, &[("a b", "c")]),
            "Header name must be a valid HTTP token [\"a b\"]"
        );
        assert_eq!(message("nowhere", &[]), "Invalid URL: nowhere");
        assert_eq!(
            message("ws://a/#b", &[]),
            "The URL contains a fragment identifier"
        );
        assert!(message("ftp://a/", &[]).starts_with("The URL's protocol must be one of"));
    }
}
