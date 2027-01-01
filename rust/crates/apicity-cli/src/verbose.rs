//! `--verbose`: one line on stderr for every HTTP call.
//!
//! Port of `verbose.ts`. A line shows the method, the URL, the status or the
//! name of the error that ended the call, and the time it took. Headers and
//! bodies are never logged, and the URL goes through the same scrubbing a
//! saved recording gets.

use apicity_har::scrub::scrub_url;
use apicity_transport::SendFailure;

/// How `--verbose` shows URLs for one invocation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct VerboseLog {
    /// A custom base can place the provider's credential anywhere in the
    /// URL, where no scrubbing rule would find it: show `***` instead.
    pub hide_url: bool,
}

/// How one HTTP call ended, as the line names it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CallOutcome {
    Status(u16),
    /// The JavaScript error class a failed `fetch` rejects with.
    Error(&'static str),
}

impl CallOutcome {
    /// How a request that got no answer ended.
    pub fn of_failure(failure: &SendFailure) -> Self {
        match failure {
            SendFailure::TimedOut => Self::Error("AbortError"),
            _ => Self::Error("TypeError"),
        }
    }
}

impl VerboseLog {
    /// The line for one call.
    pub fn line(&self, method: &str, url: &str, outcome: CallOutcome, elapsed_ms: u128) -> String {
        let shown = if self.hide_url {
            "***".to_string()
        } else {
            scrub_url(url)
        };
        let ended = match outcome {
            CallOutcome::Status(status) => status.to_string(),
            CallOutcome::Error(name) => name.to_string(),
        };
        format!("[apicity] {method} {shown} \u{2192} {ended} ({elapsed_ms} ms)")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_names_the_call_and_how_it_ended() {
        let log = VerboseLog { hide_url: false };
        assert_eq!(
            log.line(
                "GET",
                "https://api.telegram.org/bot12:ab/getMe",
                CallOutcome::Status(200),
                7
            ),
            "[apicity] GET https://api.telegram.org/bot***/getMe \u{2192} 200 (7 ms)"
        );
        assert_eq!(
            log.line(
                "POST",
                "http://127.0.0.1:1/x",
                CallOutcome::Error("TypeError"),
                0
            ),
            "[apicity] POST http://127.0.0.1:1/x \u{2192} TypeError (0 ms)"
        );
    }

    #[test]
    fn a_hidden_url_is_three_stars() {
        let log = VerboseLog { hide_url: true };
        assert_eq!(
            log.line(
                "GET",
                "http://127.0.0.1:1/secret",
                CallOutcome::Status(204),
                3
            ),
            "[apicity] GET *** \u{2192} 204 (3 ms)"
        );
    }
}
