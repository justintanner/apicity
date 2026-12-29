//! One endpoint call as a state machine: a request out, an answer in, until
//! the result is known. No I/O: a transport carries each request.

use serde_json::Value;

use crate::drivers;
use crate::error::{Error, Result};
use crate::guard_headers::{address_refusal, as_written, refusal};
use crate::redact::{discreet, hidden_key, key_of, redacted};
use crate::refusal::admitted;
use crate::request::{build_request, Context, Input, PreparedRequest};
use crate::response::{interpret, stream_decoder, HttpResponse, Output};
use crate::silence::{failed, raw, worded, Raised, Silence, StatusLine, Timer, LONGEST_MS};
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
    pub scratch: Value,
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
            scratch: Value::Null,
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
        let mut call = Call { state, driver };
        match call.guarded(Step::Send(request))? {
            Step::Send(request) => Ok((call, request)),
            Step::Done(_) => Err(Error::unsupported("a call that is over before it asks")),
        }
    }

    /// Hand the answer to the request that is out.
    pub fn advance(&mut self, response: HttpResponse) -> Result<Step> {
        let key = hidden_key(self.state.provider, &self.state.context, response.status);
        let response = redacted(response, key);
        let step = self.read(response).map_err(|error| self.discreet(error))?;
        self.note(&step);
        self.guarded(step)
    }

    /// `step`, or what comes of it when the package refuses to send its
    /// request: that ends the call as a lost connection does.
    fn guarded(&mut self, mut step: Step) -> Result<Step> {
        while let Some(refusal) = self.own_refusal(&step) {
            step = self.instead_of(Silence::Lost, Raised::type_error(&refusal))?;
        }
        Ok(step)
    }

    /// What the package has against the request in `step`: a header that
    /// HTTP does not allow, or a step in the path of its address.
    fn own_refusal(&self, step: &Step) -> Option<String> {
        self.state.provider.guarded_headers.as_ref()?;
        let Step::Send(request) = step else {
            return None;
        };
        let in_address = || address_refusal(&request.url).map(str::to_string);
        self.header_refusal(&request.headers).or_else(in_address)
    }

    fn header_refusal(&self, headers: &[(String, String)]) -> Option<String> {
        let names = self
            .state
            .provider
            .guarded_headers
            .as_deref()
            .unwrap_or_default();
        refusal(as_written(headers, names))
    }

    /// Apply the same guard to headers supplied after the request was built.
    /// A transport's own rejection can quote the signed value.
    pub fn check_signed_headers(&self, headers: &[(String, String)]) -> Result<()> {
        if let Some(message) = self.header_refusal(headers) {
            return Err(self.silent_error(Silence::Lost, Raised::type_error(&message)));
        }
        Ok(())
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
        let rule = self.silence_rule()?;
        let own = f64::from(rule.timeout_ms?);
        let asked = self.state.context.options.get("timeout");
        let asked = asked.and_then(Value::as_f64);
        let ms = match asked {
            Some(ms) if rule.zero_is_none && ms <= 0.0 => LONGEST_MS,
            _ => asked.unwrap_or(own) + self.held_ms(),
        };
        Some(Timer {
            ms: ms.min(LONGEST_MS),
            whole: rule.times_body,
            shared: self.state.endpoint.one_timer,
            yields: rule.yields && asked.is_none(),
        })
    }

    /// How long the server may hold the request before it answers, which the
    /// package waits on top: the request says it in seconds.
    fn held_ms(&self) -> f64 {
        let CallState {
            endpoint, input, ..
        } = &self.state;
        let field = endpoint.held_by.as_ref();
        let seconds = field.and_then(|field| input.body.as_ref()?.get(field)?.as_f64());
        seconds.unwrap_or(0.0) * 1000.0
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
        let step = self.instead_of(silence, raised)?;
        self.guarded(step)
    }

    /// The `fetch` that the package was given raised an error of the
    /// package's own class: see [`Call::unanswered`].
    pub fn raised(&mut self, own: Error) -> Result<Step> {
        if self.silence_rule().is_some_and(|rule| rule.wraps_own) {
            let name = own.name.as_deref().unwrap_or_default();
            let message = own.message.as_str();
            return self.unanswered(Silence::Lost, Raised { name, message });
        }
        let step = self.instead(Silence::Lost, own)?;
        self.guarded(step)
    }

    fn instead_of(&mut self, silence: Silence, raised: Raised) -> Result<Step> {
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
        let step = self.instead(silence, error)?;
        self.guarded(step)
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
    /// request it could not send: it may quote an address with the key in it.
    pub fn without_key(&self, text: &str) -> String {
        match key_of(&self.state.context) {
            Some(key) => discreet(text, key, self.state.provider),
            None => text.to_string(),
        }
    }
}
