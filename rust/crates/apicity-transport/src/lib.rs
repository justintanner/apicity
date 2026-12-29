//! Carry a call: send each request `apicity-core` asks for over HTTPS and
//! hand the answers back until the call is done.
//!
//! The core says what a provider's package would do, down to its timers and
//! its words for a request nobody answered. This crate does what `fetch`
//! would do for it, on a blocking client, and what the `ws` package would do
//! for a WebSocket session.

mod agent;
mod carry;
mod environment;
mod exchange;
mod fetch;
mod redirect;
mod socket;
mod unanswered;
mod wire;

use std::sync::Arc;

use apicity_core::{
    Call, Context, EndpointSpec, Input, Output, PreparedRequest, ProviderSpec, Result,
};

pub use agent::agent_builder;
pub use carry::{HeaderSigner, Hooks};
pub use environment::with_environment;
pub use exchange::{Exchange, SendFailure};
pub use fetch::{head_of, refused_header, send_once, Refused};
pub use redirect::{follow, NotFollowed};
pub use socket::{Closed, Connection, Events, Quiet, Transcription};
pub use unanswered::fetch_reason;
pub use wire::{encode_body, EncodedBody, Outgoing};

/// A blocking HTTP client that carries calls.
///
/// How long a call waits is up to its package. A caller changes that with the
/// option `timeout` of its [`Context`], in milliseconds.
#[derive(Clone)]
pub struct Transport {
    agent: ureq::Agent,
    /// Whom a socket trusts, when it is not the usual authorities.
    tls: Option<Arc<ureq::rustls::ClientConfig>>,
}

impl Transport {
    /// A client that goes through the proxy the environment names, if any.
    pub fn new() -> Self {
        Self::with_agent(agent_builder().try_proxy_from_env(true).build())
    }

    /// A client on connections of the caller's making: build them with
    /// [`agent_builder`]. WebSockets do not go through it.
    pub fn with_agent(agent: ureq::Agent) -> Self {
        Self { agent, tls: None }
    }

    /// A client that encrypts its connections and its sockets this way, for
    /// one that trusts other certificates.
    pub fn with_tls(tls: Arc<ureq::rustls::ClientConfig>) -> Self {
        let agent = agent_builder()
            .try_proxy_from_env(true)
            .tls_config(Arc::clone(&tls));
        Self {
            agent: agent.build(),
            tls: Some(tls),
        }
    }

    /// Send one request that belongs to no call, and read its whole answer.
    /// It has no timer.
    pub fn send<'a>(&self, request: &'a PreparedRequest) -> Result<Exchange<'a>> {
        exchange::whole(&self.agent, request)
    }

    /// Run one call to its end.
    pub fn run_with(
        &self,
        provider: &ProviderSpec,
        endpoint: &EndpointSpec,
        input: Input,
        context: Context,
        hooks: &mut Hooks,
    ) -> Result<Output> {
        self.run_with_signer(provider, endpoint, input, context, hooks, None)
    }

    /// Run a call with a callback for the requests the core leaves unsigned.
    pub fn run_with_signer(
        &self,
        provider: &ProviderSpec,
        endpoint: &EndpointSpec,
        input: Input,
        context: Context,
        hooks: &mut Hooks,
        signer: Option<&HeaderSigner>,
    ) -> Result<Output> {
        let context = with_environment(context);
        let (call, first) = Call::start(provider, endpoint, input, context)?;
        carry::carry(&self.agent, call, first, hooks, signer)
    }

    /// Run one call to its end, telling `observe` about every exchange.
    pub fn run_observed(
        &self,
        provider: &ProviderSpec,
        endpoint: &EndpointSpec,
        input: Input,
        context: Context,
        observe: &mut dyn FnMut(&Exchange),
    ) -> Result<Output> {
        let mut hooks = Hooks {
            on_exchange: Some(observe),
            ..Hooks::default()
        };
        self.run_with(provider, endpoint, input, context, &mut hooks)
    }

    /// Run one call to its end.
    pub fn run(
        &self,
        provider: &ProviderSpec,
        endpoint: &EndpointSpec,
        input: Input,
        context: Context,
    ) -> Result<Output> {
        self.run_with(provider, endpoint, input, context, &mut Hooks::default())
    }
}

impl Default for Transport {
    fn default() -> Self {
        Self::new()
    }
}
