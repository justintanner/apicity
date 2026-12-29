//! What `fetch` would have said about a request that got no whole answer.
//! What the provider's package makes of that is in the core: its words, its
//! timers, and which answers can do without their body.

use apicity_core::{Error, ErrorKind, Raised, Silence};

use crate::exchange::SendFailure;

/// The text `fetch` itself gives the failure of a request to `url`. It can
/// hold a credential: a refusal quotes what it refuses.
pub fn fetch_reason(failure: &SendFailure, url: &str) -> String {
    match failure {
        SendFailure::Refused(refused) => refused.fetch_message(url),
        SendFailure::Terminated => "terminated".to_string(),
        SendFailure::TimedOut => "This operation was aborted".to_string(),
        SendFailure::NoAnswer => "fetch failed".to_string(),
    }
}

/// A failure the way the core asks for it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Unanswered {
    pub silence: Silence,
    reason: String,
}

impl Unanswered {
    /// The failure of a request to `url`.
    pub fn new(failure: &SendFailure, url: &str) -> Self {
        let silence = match failure {
            SendFailure::TimedOut => Silence::Late,
            SendFailure::Terminated => Silence::Cut,
            SendFailure::Refused(_) | SendFailure::NoAnswer => Silence::Lost,
        };
        Self {
            silence,
            reason: fetch_reason(failure, url),
        }
    }

    /// The error `fetch` raised.
    pub fn raised(&self) -> Raised<'_> {
        match self.silence {
            Silence::Late | Silence::Stopped => Raised::aborted(),
            Silence::Lost | Silence::Cut => Raised::type_error(&self.reason),
        }
    }
}

/// The error of a request that belongs to no call, so that no package has
/// words for it: `fetch`'s own. Only a refusal is worded here, because
/// `fetch` repeats what it refuses, and that may be a credential.
impl From<&SendFailure> for Error {
    fn from(failure: &SendFailure) -> Self {
        let why = Unanswered::new(failure, "");
        let raised = why.raised();
        let kind = match why.silence {
            Silence::Late => ErrorKind::Timeout,
            _ => ErrorKind::Network,
        };
        let message = match failure {
            SendFailure::Refused(refused) => refused.to_string(),
            _ => raised.message.to_string(),
        };
        Error::new(kind, message).with_name(raised.name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fetch::Refused;

    fn said(failure: SendFailure) -> (Silence, String, String) {
        let unanswered = Unanswered::new(&failure, "http://h/x");
        let raised = unanswered.raised();
        let (name, message) = (raised.name.to_string(), raised.message.to_string());
        (unanswered.silence, name, message)
    }

    #[test]
    fn a_failure_is_what_fetch_raises() {
        let error =
            |silence, name: &str, message: &str| (silence, name.to_string(), message.to_string());
        let bad_url = "Failed to parse URL from http://h/x";
        let aborted = "This operation was aborted";
        for (failure, raised) in [
            (
                SendFailure::NoAnswer,
                error(Silence::Lost, "TypeError", "fetch failed"),
            ),
            (
                SendFailure::Terminated,
                error(Silence::Cut, "TypeError", "terminated"),
            ),
            (
                SendFailure::TimedOut,
                error(Silence::Late, "AbortError", aborted),
            ),
            (
                SendFailure::Refused(Refused::BadUrl),
                error(Silence::Lost, "TypeError", bad_url),
            ),
        ] {
            assert_eq!(said(failure), raised);
        }
    }
}
