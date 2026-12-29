//! Requests that get no answer: the connection fails, the timer runs out,
//! the caller gives up, or the answer breaks off half way. Every package has
//! its own words for that and its own timer; the spec says which.

use std::fmt;

use serde_json::Value;

use crate::error::{Error, ErrorKind};
use crate::spec::{Refusal, SilenceRule};
use crate::template::fill;

/// The timer of the request that is out.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Timer {
    pub ms: f64,
    /// It runs until the body is read, not only until the head is there.
    pub whole: bool,
    /// It started with the first request of the call and goes on.
    pub shared: bool,
    /// It is off for a caller with a signal of its own to end the call.
    pub yields: bool,
}

/// The longest a timer of JavaScript waits, about 25 days: one set for longer
/// would run out at once.
pub(crate) const LONGEST_MS: f64 = 2_147_483_647.0;

/// Why there is no answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Silence {
    /// The connection failed.
    Lost,
    /// The timer ran out, before the head or in the body.
    Late,
    /// The caller gave up.
    Stopped,
    /// The connection broke in the body.
    Cut,
}

/// What `fetch` raised: the class of its error and its message.
#[derive(Debug, Clone, Copy)]
pub struct Raised<'a> {
    pub name: &'a str,
    pub message: &'a str,
}

impl fmt::Display for Raised<'_> {
    /// `String(error)`
    fn fmt(&self, out: &mut fmt::Formatter) -> fmt::Result {
        match (self.name, self.message) {
            ("", message) => out.write_str(message),
            (name, "") => out.write_str(name),
            (name, message) => write!(out, "{name}: {message}"),
        }
    }
}

impl<'a> Raised<'a> {
    /// A `TypeError`, which is what every failure of the network is.
    pub fn type_error(message: &'a str) -> Self {
        let name = "TypeError";
        Raised { name, message }
    }

    /// What an aborted `fetch` raises.
    pub fn aborted() -> Self {
        Raised {
            name: "AbortError",
            message: "This operation was aborted",
        }
    }
}

impl Silence {
    fn kind(self) -> ErrorKind {
        match self {
            Silence::Late => ErrorKind::Timeout,
            Silence::Lost | Silence::Stopped | Silence::Cut => ErrorKind::Network,
        }
    }

    fn wording(self, rule: &SilenceRule) -> Option<&Refusal> {
        match self {
            Silence::Lost => rule.lost.as_ref(),
            Silence::Late => rule.late.as_ref(),
            Silence::Stopped => rule.stopped.as_ref(),
            Silence::Cut => rule.cut.as_ref(),
        }
    }
}

/// The code of a `DOMException` named `AbortError`.
const ABORT_CODE: u32 = 20;

/// The error of `fetch`, which the package lets through.
pub(crate) fn raw(silence: Silence, raised: Raised) -> Error {
    let error = Error::new(silence.kind(), raised.message).with_name(raised.name);
    if raised.name == "AbortError" {
        return error.with_code(Value::from(ABORT_CODE));
    }
    error
}

/// The status line of the answer that broke off.
#[derive(Debug, Clone, Copy)]
pub(crate) struct StatusLine<'a> {
    pub status: u16,
    pub text: &'a str,
}

/// What the message of an error may quote.
struct Quoted<'a> {
    raised: Raised<'a>,
    url: &'a str,
    line: Option<StatusLine<'a>>,
}

fn error_of(wording: &Refusal, kind: ErrorKind, quoted: &Quoted) -> Error {
    let message = fill(&wording.message, |place| match place {
        "error" => Some(quoted.raised.to_string()),
        "reason" => Some(quoted.raised.message.to_string()),
        "url" => Some(quoted.url.to_string()),
        "status" => quoted.line.map(|line| line.status.to_string()),
        "statusText" => quoted.line.map(|line| line.text.to_string()),
        _ => None,
    });
    Error {
        status: wording.status.or(quoted.line.map(|line| line.status)),
        body: wording.body.clone(),
        extra: wording.extra.clone().unwrap_or_default(),
        ..Error::new(kind, message).with_name(wording.name.clone())
    }
}

/// The package's error for a request to `url` that got no answer.
pub(crate) fn worded(rule: &SilenceRule, silence: Silence, raised: Raised, url: &str) -> Error {
    let Some(wording) = silence.wording(rule) else {
        return raw(silence, raised);
    };
    let line = None;
    let error = error_of(wording, silence.kind(), &Quoted { raised, url, line });
    match rule.raised_is_body && silence != Silence::Cut {
        true => error.with_raised(raised.name, raised.message),
        false => error,
    }
}

/// What `JSON.stringify` makes of an error of a package's own class.
fn as_body(error: Error) -> Value {
    let told = [
        ("status", error.status.map(Value::from)),
        ("code", error.code),
        ("body", error.body),
        ("name", error.name.map(Value::from)),
    ];
    let told = told
        .into_iter()
        .filter_map(|(name, value)| Some((name.to_string(), value?)));
    Value::Object(told.chain(error.extra).collect())
}

/// What the package makes of an error of its own class that `fetch` raised
/// for a request to `url`.
pub(crate) fn reworded(rule: &SilenceRule, own: Error, url: &str) -> Error {
    if rule.wraps_own {
        let name = own.name.as_deref().unwrap_or_default();
        let message = &own.message;
        let lost = worded(rule, Silence::Lost, Raised { name, message }, url);
        return match rule.raised_is_body {
            true => lost.with_body(as_body(own)),
            false => lost,
        };
    }
    let Some(message) = &rule.own_message else {
        return own;
    };
    let status = own.status.map(|status| status.to_string());
    let message = fill(message, |place| match place {
        "status" => Some(status.clone().unwrap_or("undefined".to_string())),
        _ => None,
    });
    Error { message, ..own }
}

/// The package's error for an error answer that broke off, when it is not the
/// one for a good answer.
pub(crate) fn failed(
    rule: &SilenceRule,
    line: StatusLine,
    raised: Raised,
    url: &str,
) -> Option<Error> {
    let wording = rule.failed.as_ref()?;
    let line = Some(line);
    Some(error_of(
        wording,
        ErrorKind::Api,
        &Quoted { raised, url, line },
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn rule() -> SilenceRule {
        serde_json::from_value(json!({
            "timeoutMs": 30000,
            "lost": { "name": "PError", "message": "P failed: {error}", "status": 500, "body": null },
            "late": { "name": "PError", "message": "P: no answer from {url}: {reason}" },
        }))
        .expect("rule")
    }

    #[test]
    fn a_failure_is_worded_as_the_rule_says() {
        let lost = worded(
            &rule(),
            Silence::Lost,
            Raised::type_error("fetch failed"),
            "u",
        );
        assert_eq!(lost.message, "P failed: TypeError: fetch failed");
        assert_eq!((lost.status, lost.body), (Some(500), Some(Value::Null)));
        let late = worded(&rule(), Silence::Late, Raised::aborted(), "http://h/");
        assert_eq!(
            late.message,
            "P: no answer from http://h/: This operation was aborted"
        );
        assert_eq!((late.kind, late.status), (ErrorKind::Timeout, None));
    }

    fn own() -> Error {
        Error::js("PError", "busy")
            .with_status(429)
            .with_body(json!({ "a": 1 }))
    }

    #[test]
    fn an_error_of_the_packages_own_is_let_through() {
        let error = reworded(&rule(), own(), "u");
        assert_eq!((error.message, error.status), (own().message, Some(429)));
    }

    #[test]
    fn an_error_of_the_packages_own_may_get_another_message() {
        let own_message = Some("Failed to look: {status}".to_string());
        let rule = SilenceRule {
            own_message,
            ..rule()
        };
        let error = reworded(&rule, own(), "u");
        assert_eq!(error.message, "Failed to look: 429");
        assert_eq!((error.status, error.body), (Some(429), own().body));
    }

    #[test]
    fn an_error_of_the_packages_own_may_become_the_body_of_another() {
        let rule = SilenceRule {
            wraps_own: true,
            raised_is_body: true,
            ..rule()
        };
        let error = reworded(&rule, own(), "u");
        assert_eq!(error.message, "P failed: PError: busy");
        let body = json!({ "status": 429, "body": { "a": 1 }, "name": "PError" });
        assert_eq!((error.status, error.body), (Some(500), Some(body)));
        let raised = ("PError".to_string(), "busy".to_string());
        assert_eq!(error.raised, Some(raised));
    }

    #[test]
    fn an_answer_that_breaks_off_does_not_become_a_body() {
        let rule = SilenceRule {
            raised_is_body: true,
            cut: rule().lost,
            ..rule()
        };
        let said = |silence| worded(&rule, silence, Raised::type_error("no"), "u").raised;
        assert!(said(Silence::Lost).is_some() && said(Silence::Late).is_some());
        assert_eq!(said(Silence::Cut), None);
    }

    #[test]
    fn an_error_answer_that_breaks_off_keeps_its_status() {
        let failed_rule: SilenceRule = serde_json::from_value(json!({
            "failed": { "name": "PError", "message": "P: {status} {statusText}", "body": null },
        }))
        .expect("rule");
        let raised = Raised::type_error("terminated");
        let line = StatusLine {
            status: 503,
            text: "Not Now",
        };
        let error = failed(&failed_rule, line, raised, "u").expect("an error");
        assert_eq!(error.message, "P: 503 Not Now");
        assert_eq!(error.status, Some(503));
        assert!(failed(&rule(), line, raised, "u").is_none());
    }

    #[test]
    fn an_error_reads_as_javascript_prints_it() {
        let text = |name, message| Raised { name, message }.to_string();
        assert_eq!(text("TypeError", "fetch failed"), "TypeError: fetch failed");
        assert_eq!(text("", "no error at all"), "no error at all");
        assert_eq!(text("Error", ""), "Error");
    }

    #[test]
    fn what_the_rule_leaves_out_is_raised_as_it_came() {
        let error = worded(&rule(), Silence::Stopped, Raised::aborted(), "u");
        assert_eq!(error.name.as_deref(), Some("AbortError"));
        assert_eq!(error.code, Some(json!(20)));
    }
}
