//! Dropbox: a download carries its metadata in a header.

use serde_json::{json, Map, Value};

use super::Answer;
use crate::error::Result;
use crate::response::Output;
use crate::v8_json;
use crate::wire::{headers_value, inline_bytes};

/// dropbox.ts `makeBinaryRequest`: the file, with what the
/// `Dropbox-API-Result` header says about it.
pub(super) fn download(answer: &Answer) -> Result<Output> {
    answer.accepted()?;
    let response = &answer.response;
    let header = response.header("dropbox-api-result").unwrap_or("");
    if header.is_empty() {
        let message = "Dropbox download response is missing Dropbox-API-Result.";
        return Err(answer.error(message, 500).with_body(Value::Null));
    }
    let metadata = v8_json::parse(header).map_err(|reason| {
        let message = format!("Dropbox download metadata parse failed: SyntaxError: {reason}");
        answer.error(message, 500).with_body(json!(header))
    })?;
    let mut file = Map::new();
    file.insert("metadata".to_string(), metadata);
    file.insert(
        "content".to_string(),
        inline_bytes(&response.body, "ArrayBuffer"),
    );
    if let Some(kind) = response.header("content-type") {
        file.insert("contentType".to_string(), json!(kind));
    }
    file.insert("headers".to_string(), headers_value(&response.headers));
    Ok(Output::Json(Value::Object(file)))
}
