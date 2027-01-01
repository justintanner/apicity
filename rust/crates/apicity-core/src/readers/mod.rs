//! Hand-written answer readers, for the endpoints whose result is not the
//! answer itself: a header in place of the body, one JSON value per line, a
//! field the package adds.
//!
//! A response rule names its reader; everything else in the rule still
//! holds, how its errors are made above all.

mod dropbox;
mod elevenlabs;
mod openai;
mod polymarket;
mod quo;
mod tiktok;
mod xai;

use serde_json::Value;

use crate::error::{Error, Result};
use crate::faults::Faults;
use crate::response::{read_as_told, HttpResponse, Output};
use crate::spec::ResponseSpec;
use crate::v8_json;

/// An answer, and how its endpoint makes an error of one.
pub(crate) struct Answer<'a> {
    pub spec: &'a ResponseSpec,
    pub faults: Faults<'a>,
    /// The caller's key, unless it is empty.
    pub key: Option<&'a str>,
    pub response: HttpResponse,
}

impl Answer<'_> {
    /// What the rest of the rule makes of the answer.
    fn usual(&self) -> Result<Output> {
        read_as_told(self.spec, self.faults, self.response.clone())
    }

    /// The error of a non-2xx answer.
    fn refusal(&self) -> Error {
        self.faults.refused(&self.response)
    }

    /// An error of the package's own, raised under its error class.
    fn error(&self, message: impl Into<String>, status: u16) -> Error {
        Error::api(&self.faults.profile.name, message, status)
    }

    /// The answer of a 2xx response, or its error.
    fn accepted(&self) -> Result<()> {
        match self.response.is_success() {
            true => Ok(()),
            false => Err(self.refusal()),
        }
    }

    /// The JSON of a 2xx response, or the error it stands for.
    fn json(&self) -> Result<Value> {
        self.accepted()?;
        let text = self.response.text();
        v8_json::parse(&text).map_err(|_| self.faults.invalid(&self.response, &text))
    }
}

/// Reads one endpoint's answers, refusals included.
pub(crate) type Reader = fn(&Answer) -> Result<Output>;

/// The reader a response rule calls `name`.
pub(crate) fn lookup(name: &str) -> Option<Reader> {
    Some(match name {
        "dropbox-download" => dropbox::download,
        "elevenlabs-redirect" => elevenlabs::redirect,
        "elevenlabs-lines" => elevenlabs::json_lines,
        "elevenlabs-subscription" => elevenlabs::subscription,
        "openai-realtime-call" => openai::realtime_call,
        "polymarket-answer" => polymarket::answer,
        "polymarket-bytes" => polymarket::bytes,
        "polymarket-time" => polymarket::time,
        "quo" => quo::answer,
        "tiktok-envelope" => tiktok::envelope,
        "xai-deferred" => xai::deferred_completion,
        _ => return None,
    })
}
