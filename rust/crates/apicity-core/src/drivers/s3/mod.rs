//! S3-compatible object storage: the `s3` provider and `b2`, Backblaze B2
//! through the same code.
//!
//! Every request is signed with AWS Signature Version 4 and most answers
//! are XML, so nothing here fits the declarative binding. The driver keeps
//! to the TypeScript provider statement by statement, because the golden
//! vectors compare whole requests, signature included:
//!
//! - [`table`] names every endpoint with how its request is planned
//!   (`*_requests`, [`express`], [`lambda`]) and how its answer is read
//!   (`*_answers`);
//! - [`send`] turns a plan into the signed request, using [`url`] and
//!   [`host`] for the JavaScript `URL` class, [`sign`] for the signature,
//!   [`body`] for the payload and [`headers`] for what `fetch` does to a
//!   header list;
//! - [`xml_write`] and [`xml_read`] are the provider's own string templates
//!   and regular expressions, not an XML library;
//! - [`presign`] signs a URL for the caller to use, and sends nothing;
//! - [`js`] holds the JavaScript rules (truthiness, coercion, error texts)
//!   the rest leans on, and [`fault`] the errors the provider raises.
//!
//! A call is one request, or two when the bucket lives in another region:
//! the first answer then names the region and the request is signed again
//! for it.

mod answer;
mod body;
mod bucket_answers;
mod bucket_requests;
mod express;
mod fault;
mod headers;
mod js;
mod lambda;
mod md5;
mod multipart_requests;
mod object_answers;
mod object_requests;
mod options;
mod presign;
mod request_parts;
mod send;
mod sign;
mod table;
mod uri;
mod url;
mod xml_read;
mod xml_write;

use crate::call::{CallState, Driver, Step};
use crate::error::{Error, Result};
use crate::request::PreparedRequest;
use crate::response::{HttpResponse, Output};
use crate::spec::EndpointSpec;

use answer::Answer;
use fault::Failure;
use options::{Flavor, Options};
use send::RequestPlan;
use table::Operation;

pub use presign::presign;

/// The driver of every `s3` and `b2` endpoint.
struct S3Driver;

static DRIVER: S3Driver = S3Driver;

/// The driver for one endpoint of this transport: every endpoint the table
/// names has it.
pub fn driver(endpoint: &EndpointSpec) -> Option<&'static dyn Driver> {
    table::find(&endpoint.dot_path)?;
    Some(&DRIVER)
}

/// The operation of the endpoint a call is for.
fn operation_of(endpoint: &EndpointSpec) -> Result<&'static Operation> {
    table::find(&endpoint.dot_path)
        .ok_or_else(|| Error::unsupported(format!("{} has no S3 driver operation", endpoint.key())))
}

/// What the provider factory and the endpoint function do before anything
/// is signed: read the options and plan the request. Both steps are pure,
/// so `advance` repeats them instead of carrying state between steps.
fn plan_of<'a>(state: &'a CallState) -> Result<(Options, RequestPlan<'a>)> {
    let options = Options::read(Flavor::of(&state.endpoint.provider), &state.context)?;
    let operation = operation_of(state.endpoint)?;
    let plan = operation
        .request
        .plan(&options, state.input.body.as_ref())?;
    Ok((options, plan))
}

impl Driver for S3Driver {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let (options, plan) = plan_of(state)?;
        send::first_request(&options, &plan, state.context.now_ms).map_err(Failure::into_error)
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let (options, plan) = plan_of(state)?;
        let answer = Answer::new(&response);
        let retry = match state.step {
            0 => send::retry_region(&options, &plan, &answer),
            _ => None,
        };
        if let Some(region) = retry {
            let request = send::region_request(&options, &plan, &region, state.context.now_ms)
                .map_err(Failure::into_error)?;
            return Ok(Step::Send(request));
        }
        if !answer.is_ok() {
            return Err(fault::from_answer(answer.status(), &answer.text()));
        }
        let operation = operation_of(state.endpoint)?;
        Ok(Step::Done(Output::Json((operation.answer)(&answer))))
    }
}
