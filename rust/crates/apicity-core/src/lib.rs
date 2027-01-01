//! Apicity's runtime, without I/O.
//!
//! Every provider endpoint is described by a declarative spec
//! ([`spec::EndpointSpec`]). [`prepare`] turns one call into the exact HTTP
//! request the TypeScript providers send; a transport sends it; the response
//! half reads the answer. Nothing in this crate opens a socket, which is what
//! lets the same code serve the CLI, the Rust bindings, the WebAssembly build
//! behind the JavaScript bindings, and the replay test runner.

mod body;
pub mod call;
pub mod catalog;
pub mod drivers;
pub mod encode;
pub mod error;
mod faults;
mod guard_headers;
mod headers;
pub mod helpers;
pub mod json;
pub mod jsonerr;
pub mod local;
pub mod node_base64;
pub mod number;
pub mod paygate;
mod query;
mod readers;
mod redact;
mod refusal;
pub mod request;
pub mod response;
mod rewrite;
pub mod session;
pub mod silence;
pub mod spec;
pub mod sse;
mod template;
mod url_path;
pub mod v8_json;
mod validate;
pub mod web;
pub mod webhook;
pub mod wire;

pub use call::{Call, CallState, Driver, Step};
pub use catalog::Catalog;
pub use error::{Error, ErrorKind, Result};
pub use request::{build_request, Blob, Body, Context, Input, Part, Piece, PreparedRequest};
pub use response::{HttpResponse, Output, Payload};
pub use silence::{Raised, Silence, Timer};
pub use spec::{EndpointSpec, HttpBinding, ProviderSpec};
pub use sse::StreamDecoder;
pub use validate::{document, safe_parse};

/// Build the request for one call of `endpoint`.
///
/// The declarative binding handles an endpoint that has one; anything else
/// needs a driver, and says which.
pub fn prepare(
    endpoint: &EndpointSpec,
    input: &Input,
    context: &Context,
) -> Result<PreparedRequest> {
    if let Some(binding) = &endpoint.http {
        return build_request(binding, input, context);
    }
    Err(Error::unsupported(format!(
        "{} has no request binding (transport {})",
        endpoint.key(),
        endpoint.transport
    )))
}
