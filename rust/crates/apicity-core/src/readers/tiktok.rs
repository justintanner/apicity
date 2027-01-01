//! TikTok's Creative Center: its ids are JSON numbers JavaScript cannot
//! hold, and its failures come inside HTTP 200.

use serde_json::Value;

use super::Answer;
use crate::error::Result;
use crate::json::js_coerce;
use crate::response::Output;
use crate::v8_json;

const ID_FIELDS: [&str; 3] = ["\"itemID\"", "\"authorID\"", "\"creatorID\""];

/// Where the number after an id field begins and ends in `text`, which
/// starts right after the field's name: `\s*:\s*-?\d+`.
fn number_after(text: &str) -> Option<(usize, usize)> {
    let rest = text.trim_start().strip_prefix(':')?.trim_start();
    let start = text.len() - rest.len();
    let digits = rest.strip_prefix('-').unwrap_or(rest);
    let count = digits.bytes().take_while(u8::is_ascii_digit).count();
    let end = start + (rest.len() - digits.len()) + count;
    (count > 0).then_some((start, end))
}

/// tiktokCreativeCenter.ts `parseKeepingIds`: the large ids as text, so no
/// reader rounds them.
fn with_ids_quoted(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 64);
    let mut rest = text;
    loop {
        let next = ID_FIELDS
            .iter()
            .filter_map(|field| Some((rest.find(field)?, field.len())))
            .min();
        let Some((at, length)) = next else {
            break;
        };
        let (before, after) = rest.split_at(at + length);
        out.push_str(before);
        rest = after;
        if let Some((start, end)) = number_after(after) {
            out.push_str(&after[..start]);
            out.push_str(&format!("\"{}\"", &after[start..end]));
            rest = &after[end..];
        }
    }
    out.push_str(rest);
    out
}

/// tiktokCreativeCenter.ts `getRequest`
pub(super) fn envelope(answer: &Answer) -> Result<Output> {
    let status = answer.response.status;
    let raw = answer.response.text();
    let body = v8_json::parse(&with_ids_quoted(&raw)).unwrap_or(Value::String(raw));
    if !answer.response.is_success() {
        return Err(answer.refusal().with_body(body));
    }
    let base = body.get("BaseResp");
    let Some(code) = base
        .and_then(|base| base.get("StatusCode"))
        .filter(|code| code.is_number())
    else {
        let message = "TikTok Creative Center answered without BaseResp.StatusCode";
        return Err(answer.error(message, status).with_body(body));
    };
    if code.as_f64() == Some(0.0) {
        return Ok(Output::Json(body));
    }
    let told = base
        .and_then(|base| base.get("StatusMessage"))
        .map_or("undefined".to_string(), js_coerce);
    let message = format!("TikTok Creative Center error {}: {told}", js_coerce(code));
    let code = code.clone();
    let error = answer.error(message, status).with_extra("statusCode", code);
    Err(error.with_body(body))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_id_fields_become_text() {
        let text = r#"{"itemID":7412345678901234567,"authorID" : -9,"x":"\"itemID\":1","itemID":"a","n":5}"#;
        assert_eq!(
            with_ids_quoted(text),
            r#"{"itemID":"7412345678901234567","authorID" : "-9","x":"\"itemID\":1","itemID":"a","n":5}"#
        );
    }
}
