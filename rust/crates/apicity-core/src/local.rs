//! Functions of a package that send nothing: what they return, they work out
//! by themselves. S3's presigned URLs are the only ones so far.

use serde_json::Value;

use crate::drivers::s3;
use crate::error::Result;
use crate::request::{Context, Input};
use crate::spec::EndpointSpec;

/// Whether `endpoint` is such a function. No [`crate::Call`] can be made of
/// one: ask [`answer`].
pub fn is_local(endpoint: &EndpointSpec) -> bool {
    endpoint.transport == "local"
}

/// What the function `endpoint` returns for `input`, or the error it raises.
pub fn answer(endpoint: &EndpointSpec, input: &Input, context: &Context) -> Result<Value> {
    s3::presign(endpoint, input, context)
}
