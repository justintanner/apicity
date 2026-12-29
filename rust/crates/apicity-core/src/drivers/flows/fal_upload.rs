//! fal: finish a multipart upload at the address the upload was given.

use serde_json::json;

use super::field_of;
use crate::call::{CallState, Driver, Step};
use crate::error::Result;
use crate::json::{js_coerce, stringify};
use crate::request::{Body, PreparedRequest};
use crate::response::{payload_of, HttpResponse};
use crate::web::url;

/// fal.ts `storageUploadCompleteMultipart`. The signed address is the whole
/// authorization, and whatever comes back is the result.
pub(super) struct CompleteMultipart;

impl Driver for CompleteMultipart {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let address = field_of(state, "upload_url")?.map_or("undefined".to_string(), js_coerce);
        let upload = url::special(&address)?;
        let mut body = json!({});
        if let Some(parts) = field_of(state, "parts")? {
            body["parts"] = parts.clone();
        }
        Ok(PreparedRequest {
            method: "POST".to_string(),
            url: format!(
                "{}{}/complete{}",
                upload.origin(),
                upload.pathname(),
                upload.search()
            ),
            headers: vec![("content-type".to_string(), "application/json".to_string())],
            body: Body::Text(stringify(&body)),
            ..PreparedRequest::default()
        })
    }

    fn advance(&self, _state: &mut CallState, response: HttpResponse) -> Result<Step> {
        Ok(Step::Done(payload_of(response)))
    }
}
