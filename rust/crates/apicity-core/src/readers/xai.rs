//! xAI: a deferred completion that may not be ready yet.

use serde_json::json;

use super::Answer;
use crate::error::Result;
use crate::response::Output;

/// xai.ts `deferredCompletion`: 202 says to ask again later.
pub(super) fn deferred_completion(answer: &Answer) -> Result<Output> {
    if answer.response.status == 202 {
        return Ok(Output::Json(json!({ "ready": false, "data": null })));
    }
    Ok(Output::Json(
        json!({ "ready": true, "data": answer.json()? }),
    ))
}
