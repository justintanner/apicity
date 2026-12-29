//! Follow a redirect the way `fetch` does.
//!
//! `ureq` has rules of its own: it never sends a body twice, so a `POST`
//! that is answered 307 ends there, and it turns a redirected `PUT` into a
//! `GET`. [`follow`] therefore asks for one answer at a time, from an agent
//! that follows nothing, and decides what to ask next.
//!
//! One difference is left: `ureq` cannot read a header value outside ASCII,
//! so a `Location` a server did not encode counts as none.
//!
//! Two faults of Node are not copied. A body that has to be sent again goes
//! out unchanged here, as the standard says. Node 22.17 fails such a request
//! when the body is bytes (24 does not), and both write a new boundary into a
//! form while its header still names the old one.

use std::fmt;

use url::Url;

use crate::wire::Outgoing;

/// `fetch` follows this many redirects for one request.
const MOST_REDIRECTS: usize = 20;

/// The headers that describe a body, dropped together with it.
const BODY_HEADERS: [&str; 5] = [
    "content-encoding",
    "content-language",
    "content-length",
    "content-location",
    "content-type",
];

/// The headers meant for one origin only.
const ORIGIN_HEADERS: [&str; 4] = ["authorization", "cookie", "host", "proxy-authorization"];

/// Why `fetch` gives up at a redirect.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NotFollowed {
    /// It names no address a request can go to.
    NoAddress,
    /// It is one too many.
    TooMany,
}

impl fmt::Display for NotFollowed {
    fn fmt(&self, out: &mut fmt::Formatter) -> fmt::Result {
        out.write_str(match self {
            Self::NoAddress => "the redirect names no address a request can go to",
            Self::TooMany => "too many redirects",
        })
    }
}

/// The page an answer sends its reader to. A redirect that names none is an
/// answer like any other.
fn target(from: &str, status: u16, location: Option<&str>) -> Option<Result<Url, NotFollowed>> {
    if !matches!(status, 301 | 302 | 303 | 307 | 308) {
        return None;
    }
    let base = Url::parse(from).ok();
    let joined = base.and_then(|base| base.join(location?).ok());
    let is_usable = |url: &Url| {
        matches!(url.scheme(), "http" | "https")
            && url.username().is_empty()
            && url.password().is_none()
    };
    location.map(|_| joined.filter(is_usable).ok_or(NotFollowed::NoAddress))
}

/// True when the redirected request asks for the page with a `GET`, whatever
/// the first one was.
fn becomes_get(method: &str, status: u16) -> bool {
    match status {
        301 | 302 => method == "POST",
        303 => !matches!(method, "GET" | "HEAD"),
        _ => false,
    }
}

fn is_same_origin(from: &str, to: &Url) -> bool {
    Url::parse(from).is_ok_and(|from| from.origin() == to.origin())
}

/// The request that follows `sent` when it was answered `status` with this
/// `location`; `None` when that answer is the last one. `followed` counts
/// the redirects before this one.
fn next_request(
    sent: &Outgoing,
    status: u16,
    location: Option<&str>,
    followed: usize,
) -> Result<Option<Outgoing>, NotFollowed> {
    if sent.stops_at_redirect {
        return Ok(None);
    }
    let Some(target) = target(&sent.url, status, location) else {
        return Ok(None);
    };
    let target = target?;
    if followed >= MOST_REDIRECTS {
        return Err(NotFollowed::TooMany);
    }
    let is_get_now = becomes_get(&sent.method, status);
    let is_elsewhere = !is_same_origin(&sent.url, &target);
    let is_dropped = |name: &str| {
        let is_one_of = |names: &[&str]| names.iter().any(|known| name.eq_ignore_ascii_case(known));
        (is_get_now && is_one_of(&BODY_HEADERS)) || (is_elsewhere && is_one_of(&ORIGIN_HEADERS))
    };
    let headers = sent
        .headers
        .iter()
        .filter(|(name, _)| !is_dropped(name))
        .cloned()
        .collect();
    Ok(Some(Outgoing {
        method: if is_get_now {
            "GET".to_string()
        } else {
            sent.method.clone()
        },
        url: target.into(),
        headers,
        body: sent.body.clone().filter(|_| !is_get_now),
        stops_at_redirect: sent.stops_at_redirect,
    }))
}

/// Send `first` and whatever its redirects ask for, to the answer that is
/// none. `send` carries one request, with redirects turned off.
pub fn follow<Failure: From<NotFollowed>>(
    first: &Outgoing,
    mut send: impl FnMut(&Outgoing) -> Result<ureq::Response, Failure>,
) -> Result<ureq::Response, Failure> {
    let mut response = send(first)?;
    let mut last: Option<Outgoing> = None;
    for followed in 0.. {
        let sent = last.as_ref().unwrap_or(first);
        let next = next_request(
            sent,
            response.status(),
            response.header("location"),
            followed,
        )?;
        let Some(next) = next else { break };
        response = send(&next)?;
        last = Some(next);
    }
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sent(method: &str) -> Outgoing {
        let header = |name: &str| (name.to_string(), "x".to_string());
        Outgoing {
            method: method.to_string(),
            url: "https://one.example/a/b?q=1".to_string(),
            headers: vec![
                header("authorization"),
                header("content-type"),
                header("x-api-key"),
            ],
            body: Some(b"body".to_vec()),
            stops_at_redirect: false,
        }
    }

    fn next(method: &str, status: u16, location: &str) -> Outgoing {
        next_request(&sent(method), status, Some(location), 0)
            .unwrap()
            .unwrap()
    }

    fn names(request: &Outgoing) -> Vec<&str> {
        request
            .headers
            .iter()
            .map(|(name, _)| name.as_str())
            .collect()
    }

    #[test]
    fn a_post_becomes_a_get_except_after_307_and_308() {
        for status in [301, 302, 303] {
            let request = next("POST", status, "/c");
            assert_eq!(
                (request.method.as_str(), request.body.is_none()),
                ("GET", true)
            );
            assert_eq!(names(&request), ["authorization", "x-api-key"]);
        }
        for status in [307, 308] {
            let request = next("POST", status, "/c");
            assert_eq!(
                (request.method.as_str(), request.body.is_some()),
                ("POST", true)
            );
        }
    }

    #[test]
    fn a_put_keeps_its_body_except_after_303() {
        assert_eq!(next("PUT", 302, "/c").method, "PUT");
        assert_eq!(next("PUT", 303, "/c").method, "GET");
        assert_eq!(next("HEAD", 303, "/c").method, "HEAD");
    }

    #[test]
    fn another_origin_does_not_get_the_credentials() {
        let elsewhere = next("GET", 302, "https://two.example/x");
        assert_eq!(names(&elsewhere), ["content-type", "x-api-key"]);
        let other_port = next("GET", 302, "https://one.example:444/x");
        assert_eq!(names(&other_port), ["content-type", "x-api-key"]);
        assert_eq!(next("GET", 302, "c").url, "https://one.example/a/c");
    }

    #[test]
    fn a_redirect_nobody_can_follow_is_no_answer() {
        let refused = |location: &str| next_request(&sent("GET"), 302, Some(location), 0);
        for location in [
            "ftp://x/y",
            "https://",
            "https://u:p@one.example/",
            "https://u@one.example/",
        ] {
            assert_eq!(refused(location), Err(NotFollowed::NoAddress), "{location}");
        }
        assert_eq!(
            next_request(&sent("GET"), 302, Some("/c"), 20),
            Err(NotFollowed::TooMany)
        );
    }

    #[test]
    fn an_answer_without_a_place_to_go_is_the_last() {
        assert_eq!(next_request(&sent("GET"), 302, None, 0), Ok(None));
        assert_eq!(next_request(&sent("GET"), 200, Some("/c"), 0), Ok(None));
        assert_eq!(next_request(&sent("GET"), 300, Some("/c"), 0), Ok(None));
        let stops = Outgoing {
            stops_at_redirect: true,
            ..sent("GET")
        };
        assert_eq!(next_request(&stops, 302, Some("/c"), 0), Ok(None));
    }
}
