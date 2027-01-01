//! OpenAI: a WebRTC call answers with SDP and names itself in a header.

use serde_json::{json, Value};

use super::Answer;
use crate::error::Result;
use crate::response::Output;

/// `/^rtc_[a-zA-Z0-9_-]+$/`
fn is_call_id(text: &str) -> bool {
    text.strip_prefix("rtc_").is_some_and(|rest| {
        !rest.is_empty()
            && rest
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    })
}

/// openai.ts `realtime.calls`: the call id is the last step of `location`.
pub(super) fn realtime_call(answer: &Answer) -> Result<Output> {
    answer.accepted()?;
    let location = answer.response.header("location");
    let id = location
        .and_then(|location| location.rsplit('/').next())
        .filter(|id| is_call_id(id));
    let Some(id) = id else {
        let message = "Realtime call response omitted its call ID";
        return Err(answer.error(message, 502).with_body(Value::Null));
    };
    Ok(Output::Json(
        json!({ "sdp": answer.response.text(), "callId": id }),
    ))
}
