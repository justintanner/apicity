//! One endpoint call as a state machine: a request out, an answer in, until
//! the result is known. No I/O: a transport carries each request.

use crate::drivers;
use crate::error::{Error, Result};
use crate::redact::{hidden_key, hide_secrets, key_of, redacted, secrets_of};
use crate::refusal::admitted;
use crate::request::{build_request, Context, Input, PreparedRequest};
use crate::response::{interpret, stream_decoder, HttpResponse, Output};
use crate::silence::{failed, raw, worded, Raised, Silence, StatusLine, Timer};
use crate::spec::{EndpointSpec, ProviderSpec, SilenceRule};
use crate::sse::StreamDecoder;

/// What a call needs next. A step is made and taken apart at once, so the
/// request in it is not boxed.
#[allow(clippy::large_enum_variant)]
#[derive(Debug, Clone, PartialEq)]
pub enum Step {
    /// Send this request and hand its answer to [`Call::advance`].
    Send(PreparedRequest),
    /// The call is over.
    Done(Output),
}

/// Everything a driver may read or keep between steps of one call.
#[derive(Debug)]
pub struct CallState<'a> {
    pub provider: &'a ProviderSpec,
    pub endpoint: &'a EndpointSpec,
    pub input: Input,
    pub context: Context,
    /// How many answers have come back so far.
    pub step: usize,
    /// The request that is out, for a driver that signs or retries.
    pub last_request: Option<PreparedRequest>,
    /// Whatever a multi-step driver has to remember.
    pub scratch: serde_json::Value,
}

/// A provider or endpoint the declarative binding cannot describe.
pub trait Driver: Sync + Send {
    /// The first request of the call.
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest>;

    /// The answer to the last request: another request, or the result.
    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step>;

    /// The last request got no answer, which ends the call with `error`
    /// unless another request goes out in its place.
    fn unanswered(&self, _state: &mut CallState, error: Error) -> Result<Step> {
        Err(error)
    }
}

/// One call in flight.
pub struct Call<'a> {
    state: CallState<'a>,
    driver: Option<&'static dyn Driver>,
}

impl<'a> Call<'a> {
    /// Begin a call: returns the call and its first request, or the error the
    /// package raises before it sends anything.
    pub fn start(
        provider: &'a ProviderSpec,
        endpoint: &'a EndpointSpec,
        input: Input,
        context: Context,
    ) -> Result<(Call<'a>, PreparedRequest)> {
        let input = admitted(provider, endpoint, input, &context)?;
        let mut state = CallState {
            provider,
            endpoint,
            input,
            context,
            step: 0,
            last_request: None,
            scratch: serde_json::Value::Null,
        };
        let driver = drivers::lookup(endpoint);
        let request = match driver {
            Some(driver) => driver.start(&mut state)?,
            None => match &endpoint.http {
                Some(binding) => build_request(binding, &state.input, &state.context)?,
                None => {
                    return Err(Error::unsupported(format!(
                        "{} has no request binding (transport {})",
                        endpoint.key(),
                        endpoint.transport
                    )))
                }
            },
        };
        state.last_request = Some(request.clone());
        Ok((Call { state, driver }, request))
    }

    /// Hand the answer to the request that is out.
    pub fn advance(&mut self, response: HttpResponse) -> Result<Step> {
        let key = hidden_key(self.state.provider, &self.state.context, response.status);
        let response = redacted(response, key);
        let step = self.read(response).map_err(|error| self.discreet(error))?;
        self.note(&step);
        Ok(step)
    }

    /// Remember where the call stands after `step`.
    fn note(&mut self, step: &Step) {
        self.state.step += 1;
        if let Step::Send(request) = step {
            self.state.last_request = Some(request.clone());
        }
    }

    fn read(&mut self, response: HttpResponse) -> Result<Step> {
        if let Some(driver) = self.driver {
            return driver.advance(&mut self.state, response);
        }
        let output = interpret(
            self.state.provider,
            self.state.endpoint,
            &self.state.input,
            key_of(&self.state.context),
            response,
        )?;
        Ok(Step::Done(output))
    }

    /// `error` as a package that hides its caller's key words it: an answer
    /// that is not what it should be is quoted, whatever its status.
    fn discreet(&self, mut error: Error) -> Error {
        if self.state.provider.hides_key.is_some() {
            error.message = self.without_key(&error.message);
        }
        error
    }

    /// The rule for the request that is out, should it get no answer.
    fn silence_rule(&self) -> Option<&'a SilenceRule> {
        let places = &self.state.endpoint.silence;
        let place = places.get(self.state.step).or(places.last());
        self.state
            .provider
            .silences
            .get(place.copied().unwrap_or(0))
    }

    /// The timer of the request that is out, `None` when it has none: the
    /// client's `timeout`, or how long the package waits by itself.
    pub fn timer(&self) -> Option<Timer> {
        /// About 25 days. For a longer delay, `setTimeout` fires at once.
        const MAX_DELAY_MS: f64 = 2_147_483_647.0;

        let rule = self.silence_rule()?;
        let own = f64::from(rule.timeout_ms?);
        let asked = self.state.context.options.get("timeout");
        let (ms, optional_with_signal) = match self.state.provider.provider.as_str() {
            "telegram" => {
                let held_ms = if self.state.endpoint.dot_path == "getUpdates" {
                    self.state
                        .input
                        .body
                        .as_ref()
                        .and_then(|body| body.get("timeout"))
                        .and_then(serde_json::Value::as_f64)
                        .filter(|seconds| seconds.is_finite())
                        .map_or(0.0, |seconds| seconds * 1000.0)
                } else {
                    0.0
                };
                let base = match asked {
                    None => own,
                    Some(value) => value.as_f64().unwrap_or(MAX_DELAY_MS),
                };
                ((base + held_ms).min(MAX_DELAY_MS), asked.is_none())
            }
            "zaicoding" => {
                let ms = match asked {
                    None => own,
                    Some(value) => match value.as_f64() {
                        Some(delay) if delay > 0.0 => delay.min(MAX_DELAY_MS),
                        _ => MAX_DELAY_MS,
                    },
                };
                (ms, asked.is_none())
            }
            _ => (asked.and_then(serde_json::Value::as_f64).unwrap_or(own), false),
        };
        Some(Timer {
            ms,
            whole: rule.times_body,
            shared: self.state.endpoint.one_timer,
            optional_with_signal,
        })
    }

    /// Where the request that is out went.
    fn url(&self) -> &str {
        self.state
            .last_request
            .as_ref()
            .map_or("", |request| &request.url)
    }

    /// The request that is out gets no answer: the error of that, or the
    /// request the package sends in its place.
    pub fn unanswered(&mut self, silence: Silence, raised: Raised) -> Result<Step> {
        let error = self.silent_error(silence, raised);
        self.instead(silence, error)
    }

    /// What the package does when `silence` made its request end in `error`.
    fn instead(&mut self, silence: Silence, error: Error) -> Result<Step> {
        let Some(driver) = self.driver else {
            return Err(error);
        };
        let step = driver.unanswered(&mut self.state, error)?;
        self.note(&step);
        if silence == Silence::Stopped {
            // The caller gave up: `fetch` refuses the next request as well.
            return Err(self.silent_error(silence, Raised::aborted()));
        }
        Ok(step)
    }

    /// The error for the request that is out: it gets no answer.
    fn silent_error(&self, silence: Silence, raised: Raised) -> Error {
        let message = self.without_key(raised.message);
        let raised = Raised {
            message: &message,
            ..raised
        };
        match self.silence_rule() {
            Some(rule) => worded(rule, silence, raised, self.url()),
            None => raw(silence, raised),
        }
    }

    /// Whether an answer with this status is what the package asked for: a
    /// success, or a redirect where that is the answer.
    fn is_good(&self, status: u16) -> bool {
        let stops = self
            .state
            .last_request
            .as_ref()
            .is_some_and(|sent| sent.stops_at_redirect);
        (200..300).contains(&status) || (stops && (300..400).contains(&status))
    }

    /// Whether the package reads the body of an answer with this status. Do
    /// not wait for one it does not read: give [`Call::advance`] the answer
    /// without it.
    pub fn reads_body(&self, status: u16) -> bool {
        !(self.state.endpoint.unread && self.is_good(status))
    }

    /// The answer whose status and headers are `head` has no whole body: the
    /// connection broke (`Cut`), the timer ran out (`Late`) or the caller gave
    /// up (`Stopped`) before it was read. That is as good as no answer, unless
    /// the package never reads the body.
    pub fn broken_off(
        &mut self,
        head: HttpResponse,
        silence: Silence,
        raised: Raised,
    ) -> Result<Step> {
        let bare = HttpResponse {
            body: Vec::new(),
            ..head
        };
        let status = bare.status;
        if !self.reads_body(status) {
            return self.advance(bare);
        }
        let is_good = self.is_good(status);
        if is_good && self.state.endpoint.head_first {
            self.read(bare.clone())
                .map_err(|error| self.discreet(error))?;
        }
        let text = bare.status_text.as_str();
        let rule = self.silence_rule().filter(|_| !is_good);
        let line = StatusLine { status, text };
        let own = rule.and_then(|rule| failed(rule, line, raised, self.url()));
        let error = own.unwrap_or_else(|| self.silent_error(self.noticed(silence), raised));
        self.instead(silence, error)
    }

    /// Whether the package reads the body where it also waits for the head: a
    /// caller who gives up is noticed there, and told so.
    fn reads_while_waiting(&self) -> bool {
        self.silence_rule().is_some_and(|rule| rule.times_body)
    }

    /// What the package takes `silence` for in the body of an answer: one that
    /// reads it elsewhere cannot tell a caller who gives up from a connection
    /// that breaks.
    fn noticed(&self, silence: Silence) -> Silence {
        match silence {
            Silence::Stopped if !self.reads_while_waiting() => Silence::Cut,
            _ => silence,
        }
    }

    /// The error for an answer that broke off, whose timer ran out or whose
    /// caller gave up while it was read as a stream.
    pub fn stream_broken_off(&self, silence: Silence, raised: Raised) -> Error {
        let noticed = self.noticed(silence);
        if noticed == Silence::Cut && !self.state.endpoint.wraps_cut {
            return raw(silence, raised);
        }
        self.silent_error(noticed, raised)
    }

    pub fn endpoint(&self) -> &'a EndpointSpec {
        self.state.endpoint
    }

    /// When the answer whose status and headers are `head` is a stream this
    /// call yields item by item, the decoder for its body: feed it the bytes
    /// as they arrive and the call is over when the body ends. `None` means
    /// read the whole body and give it to [`Call::advance`].
    pub fn stream(&self, head: &HttpResponse) -> Option<StreamDecoder> {
        if self.driver.is_some() {
            return None;
        }
        let CallState {
            provider,
            endpoint,
            input,
            ..
        } = &self.state;
        let decoder = stream_decoder(provider, endpoint, input, head)?;
        let key = hidden_key(self.state.provider, &self.state.context, head.status);
        Some(decoder.hiding(key.map(str::to_string)))
    }

    /// `text` without the caller's key, for what a transport says of a
    /// request it could not send: a header that is no header quotes the key.
    /// Some packages print it there; no caller of this crate should.
    pub fn without_key(&self, text: &str) -> String {
        let secrets = secrets_of(&self.state.context);
        hide_secrets(text, &secrets)
    }
}
