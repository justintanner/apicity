//! What Node's `fetch` does with a request before it leaves, and how it lists
//! the headers of the answer.

use std::fmt;
use std::time::Duration;

use apicity_core::HttpResponse;
use url::Url;

use crate::wire::Outgoing;

/// Why a request is not sent at all.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Refused {
    /// Its address cannot be read.
    BadUrl,
    /// Its address names a user or a password.
    CredentialsInUrl,
    /// This header cannot carry its value. `reason` is what Node says about
    /// it, and that quotes the value.
    BadHeader { name: String, reason: String },
    /// The value of this header has letters outside ASCII. `fetch` sends
    /// some of them, as Latin-1; `ureq` 2 sends none.
    NotAscii { name: String },
}

impl Refused {
    /// What the rejected `fetch` says. The text can hold a credential: it
    /// quotes a bad address and a bad header value whole.
    pub fn fetch_message(&self, url: &str) -> String {
        match self {
            Self::BadUrl => format!("Failed to parse URL from {url}"),
            Self::CredentialsInUrl => {
                format!("Request cannot be constructed from a URL that includes credentials: {url}")
            }
            Self::BadHeader { reason, .. } => reason.clone(),
            Self::NotAscii { .. } => self.to_string(),
        }
    }
}

/// The reason without what was refused, which may be a credential.
impl fmt::Display for Refused {
    fn fmt(&self, out: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::BadUrl => write!(out, "the address cannot be read"),
            Self::CredentialsInUrl => write!(out, "the address names a user or a password"),
            Self::BadHeader { name, .. } => {
                write!(out, "the header {name} cannot carry its value")
            }
            Self::NotAscii { name } => write!(
                out,
                "the header {name} has letters outside ASCII, which this client cannot send"
            ),
        }
    }
}

/// A header value as `fetch` sends it: without the white space around it.
fn trimmed(value: &str) -> &str {
    value.trim_matches(['\t', '\n', '\r', ' '])
}

/// Why `guardHeaders` refuses this header value: no line break or NUL inside.
fn guarded_refusal(name: &str, value: &str) -> Option<String> {
    trimmed(value).contains(['\0', '\r', '\n']).then(|| {
        format!(
            "The {name} header was not sent: its value has a line break or NUL character \
             inside, which HTTP does not allow"
        )
    })
}

/// Why `fetch` refuses this header value as a `ByteString`, in Node's words.
fn wide_refusal(value: &str) -> Option<String> {
    let (index, unit) = value
        .encode_utf16()
        .enumerate()
        .find(|(_, unit)| *unit > 255)?;
    Some(format!(
        "Cannot convert argument to a ByteString because the character at index {index} \
         has a value of {unit} which is greater than 255."
    ))
}

/// The first header that is refused. `guardHeaders` runs before `fetch`,
/// refusing line breaks and NULs without quoting the value; `fetch` then
/// converts every value to bytes before sending.
pub fn refused_header(headers: &[(String, String)]) -> Option<Refused> {
    let guarded = headers.iter().find_map(|(name, value)| {
        guarded_refusal(name, value).map(|reason| Refused::BadHeader {
            name: name.clone(),
            reason,
        })
    });
    let wide = || {
        headers.iter().find_map(|(name, value)| {
            wide_refusal(value).map(|reason| Refused::BadHeader {
                name: name.clone(),
                reason,
            })
        })
    };
    let not_ascii = || headers.iter().find(|(_, value)| !value.is_ascii());
    guarded
        .or_else(wide)
        .or_else(|| not_ascii().map(|(name, _)| Refused::NotAscii { name: name.clone() }))
}

/// Why this address is refused before anything else is looked at. One with a
/// scheme `fetch` cannot use is let through: it parses, and fails later.
fn refused_url(url: &str) -> Option<Refused> {
    let Ok(parsed) = Url::parse(url) else {
        return Some(Refused::BadUrl);
    };
    let has_credentials = !parsed.username().is_empty() || parsed.password().is_some();
    has_credentials.then_some(Refused::CredentialsInUrl)
}

/// Headers that make a request conditional; `fetch` then asks every cache on
/// the way for the server's own answer.
const CONDITIONAL_HEADERS: [&str; 5] = [
    "if-match",
    "if-modified-since",
    "if-none-match",
    "if-range",
    "if-unmodified-since",
];

impl Outgoing {
    /// Why this request is not sent at all, if it is not.
    pub fn refusal(&self) -> Option<Refused> {
        refused_url(&self.url).or_else(|| refused_header(&self.headers))
    }

    fn has(&self, wanted: &str) -> bool {
        self.headers
            .iter()
            .any(|(name, _)| name.eq_ignore_ascii_case(wanted))
    }

    /// What `fetch` adds, depending on what the request already carries.
    fn implied_headers(&self) -> Vec<(&'static str, &'static str)> {
        let is_conditional = CONDITIONAL_HEADERS.iter().any(|name| self.has(name));
        // Some servers answer 411 to a method that normally carries a body.
        let is_empty =
            self.body.is_none() && matches!(self.method.as_str(), "POST" | "PUT" | "PATCH");
        [
            ("content-length", "0", is_empty),
            ("cache-control", "no-cache", is_conditional),
            ("pragma", "no-cache", is_conditional),
            // A range counts bytes of the content itself, never of a
            // compressed form of it.
            ("accept-encoding", "identity", self.has("range")),
        ]
        .into_iter()
        .filter(|(name, _, applies)| *applies && !self.has(name))
        .map(|(name, value, _)| (name, value))
        .collect()
    }
}

/// Send one request and wait for the head of its answer, for no longer than
/// `timeout` when there is one. An answer of any status is an answer.
pub fn send_once(
    agent: &ureq::Agent,
    sent: &Outgoing,
    timeout: Option<Duration>,
) -> Result<ureq::Response, Box<ureq::Transport>> {
    let mut call = agent.request(&sent.method, &sent.url);
    if let Some(timeout) = timeout {
        call = call.timeout(timeout);
    }
    for (name, value) in &sent.headers {
        call = call.set(name, trimmed(value));
    }
    for (name, value) in sent.implied_headers() {
        call = call.set(name, value);
    }
    let answer = match &sent.body {
        Some(bytes) => call.send_bytes(bytes),
        None => call.call(),
    };
    match answer {
        Ok(response) | Err(ureq::Error::Status(_, response)) => Ok(response),
        Err(ureq::Error::Transport(error)) => Err(Box::new(error)),
    }
}

/// The answer's headers as `fetch` lists them: each name once, repeated
/// values joined, except that every cookie stays on its own. A value with
/// letters outside ASCII is one `ureq` 2 does not hand over, so that header
/// is left out: a caller must not take it for an empty one.
fn answer_headers(response: &ureq::Response) -> Vec<(String, String)> {
    let mut headers: Vec<(String, String)> = Vec::new();
    for name in response.headers_names() {
        if headers.iter().any(|(known, _)| *known == name) {
            continue;
        }
        let values = response.all(&name);
        if name == "set-cookie" {
            headers.extend(values.iter().map(|value| (name.clone(), value.to_string())));
        } else if !values.is_empty() {
            headers.push((name, values.join(", ")));
        }
    }
    headers
}

/// What is known of an answer before its body is read.
pub fn head_of(response: &ureq::Response) -> HttpResponse {
    HttpResponse::new(response.status(), answer_headers(response), Vec::new())
        .with_status_text(response.status_text())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(method: &str, url: &str, headers: &[(&str, &str)], body: Option<&[u8]>) -> Outgoing {
        let owned = |(name, value): &(&str, &str)| (name.to_string(), value.to_string());
        Outgoing {
            method: method.to_string(),
            url: url.to_string(),
            headers: headers.iter().map(owned).collect(),
            body: body.map(<[u8]>::to_vec),
            stops_at_redirect: false,
        }
    }

    fn refused(url: &str, headers: &[(&str, &str)]) -> Option<String> {
        request("GET", url, headers, None)
            .refusal()
            .map(|refused| refused.fetch_message(url))
    }

    #[test]
    fn an_address_is_refused_in_the_words_of_fetch() {
        for url in ["", "nonsense", "http://", "http://[", "/models"] {
            assert_eq!(
                refused(url, &[]),
                Some(format!("Failed to parse URL from {url}"))
            );
        }
        for url in [
            "http://user:pass@one.example/",
            "http://user@one.example/",
            "http://:p@one.example/",
        ] {
            assert_eq!(
                refused(url, &[]),
                Some(format!(
                    "Request cannot be constructed from a URL that includes credentials: {url}"
                ))
            );
        }
        // These parse. That nobody can send them shows when it is tried.
        for url in [
            "ftp://one.example/x",
            "http://@one.example/",
            "data:text/plain,x",
        ] {
            assert_eq!(refused(url, &[]), None, "{url}");
        }
    }

    #[test]
    fn a_header_value_is_refused_in_the_words_of_fetch() {
        let url = "http://one.example/";
        let said = |value: &str| refused(url, &[("x-key", value)]);
        let guarded = "The x-key header was not sent: its value has a line break or NUL \
                       character inside, which HTTP does not allow";
        assert_eq!(said("a\nb"), Some(guarded.into()));
        assert_eq!(said(" a\0b "), Some(guarded.into()));
        assert_eq!(
            said("ab\u{65e5}"),
            Some(
                "Cannot convert argument to a ByteString because the character at index 2 has a \
                 value of 26085 which is greater than 255."
                    .into()
            )
        );
        for value in ["", " a ", "a\r\n", "\ta", "a\tb"] {
            assert_eq!(said(value), None, "{value:?}");
        }
    }

    #[test]
    fn a_line_break_is_noticed_before_fetch_sees_a_wide_character() {
        let headers = [("one", "a\nb"), ("two", "\u{1f600}")];
        let message = refused("http://one.example/", &headers).unwrap();
        assert!(
            message.contains("The one header was not sent"),
            "{message}"
        );
    }

    #[test]
    fn a_refusal_does_not_repeat_a_credential() {
        let shown = |refused: Option<Refused>| refused.unwrap().to_string();
        let in_header = request(
            "GET",
            "http://one.example/",
            &[("authorization", "Bearer se\ncret")],
            None,
        );
        assert_eq!(
            shown(in_header.refusal()),
            "the header authorization cannot carry its value"
        );
        let in_address = request("GET", "http://user:secret@one.example/", &[], None);
        assert_eq!(
            shown(in_address.refusal()),
            "the address names a user or a password"
        );
    }

    #[test]
    fn letters_this_client_cannot_send_are_said_to_be_so() {
        let accented = request(
            "PUT",
            "http://one.example/",
            &[("x-amz-meta-author", "Jos\u{e9}")],
            None,
        );
        let refused = accented.refusal().unwrap();
        let text =
            "the header x-amz-meta-author has letters outside ASCII, which this client cannot send";
        assert_eq!(
            (
                refused.to_string().as_str(),
                refused.fetch_message("").as_str()
            ),
            (text, text)
        );
    }

    #[test]
    fn headers_are_implied_by_what_is_there() {
        let implied = |method: &str, headers: &[(&str, &str)], body: Option<&[u8]>| {
            request(method, "http://one.example/", headers, body).implied_headers()
        };
        for method in ["POST", "PUT", "PATCH"] {
            assert_eq!(implied(method, &[], None), [("content-length", "0")]);
            assert_eq!(implied(method, &[], Some(b"")), []);
            assert_eq!(implied(method, &[("Content-Length", "0")], None), []);
        }
        assert_eq!(implied("DELETE", &[], None), []);
        assert_eq!(
            implied("GET", &[("Range", "bytes=0-1")], None),
            [("accept-encoding", "identity")]
        );
        assert_eq!(
            implied("GET", &[("if-none-match", "x"), ("pragma", "y")], None),
            [("cache-control", "no-cache")]
        );
    }
}
