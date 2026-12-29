//! KIE's callbacks: whether one really comes from KIE.
//!
//! The signature is the base64 HMAC-SHA256 of the task's id, a dot and the
//! time in seconds, keyed by the secret of the account's settings page.
//! See <https://docs.kie.ai/common-api/webhook-verification>.

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use hmac::{Hmac, Mac};
use serde_json::Value;
use sha2::Sha256;

use crate::paygate::constant_time_equal;

const TIMESTAMP: &str = "x-webhook-timestamp";
const SIGNATURE: &str = "x-webhook-signature";

/// The signature of the callback for `task_id` sent at `timestamp`.
pub fn sign(task_id: &str, timestamp: &str, secret: &str) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("HMAC takes any key");
    mac.update(format!("{task_id}.{timestamp}").as_bytes());
    STANDARD.encode(mac.finalize().into_bytes())
}

/// Whether `signature` is the one [`sign`] makes; never so without a secret.
pub fn is_signed(task_id: &str, timestamp: &str, signature: &str, secret: &str) -> bool {
    if [secret, task_id, signature]
        .iter()
        .any(|text| text.is_empty())
    {
        return false;
    }
    let expected = sign(task_id, timestamp, secret);
    constant_time_equal(expected.as_bytes(), signature.as_bytes())
}

/// The task a callback is about: `taskId`, `data.taskId` or `data.task_id`.
pub fn task_id(body: &Value) -> Option<&str> {
    let data = body.get("data");
    let places = [
        body.get("taskId"),
        data.and_then(|data| data.get("taskId")),
        data.and_then(|data| data.get("task_id")),
    ];
    let texts = places.into_iter().flatten().filter_map(Value::as_str);
    texts.into_iter().find(|text| !text.is_empty())
}

/// The value of the first header called `name`, in any case.
fn header<'a>(headers: &[(&str, &'a str)], name: &str) -> Option<&'a str> {
    let found = headers
        .iter()
        .find(|(key, _)| key.eq_ignore_ascii_case(name));
    found
        .map(|(_, value)| *value)
        .filter(|value| !value.is_empty())
}

/// Whether a callback with these headers and this body is KIE's own.
pub fn is_genuine(headers: &[(&str, &str)], body: &Value, secret: &str) -> bool {
    let facts = (
        task_id(body),
        header(headers, TIMESTAMP),
        header(headers, SIGNATURE),
    );
    let (Some(task_id), Some(timestamp), Some(signature)) = facts else {
        return false;
    };
    is_signed(task_id, timestamp, signature, secret)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const SECRET: &str = "whsec";

    #[test]
    fn a_callback_is_genuine_with_its_own_signature_only() {
        let signature = sign("task-1", "1700000000", SECRET);
        let body = json!({ "data": { "task_id": "task-1" } });
        let headers = [
            ("X-Webhook-Timestamp", "1700000000"),
            ("X-Webhook-Signature", signature.as_str()),
        ];
        assert!(is_genuine(&headers, &body, SECRET));
        assert!(!is_genuine(&headers, &body, "another"));
        assert!(!is_genuine(&headers, &body, ""));
        assert!(!is_genuine(
            &headers,
            &json!({ "taskId": "task-2" }),
            SECRET
        ));
        assert!(!is_genuine(&headers[..1], &body, SECRET));
    }

    #[test]
    fn the_task_is_found_where_the_docs_put_it() {
        assert_eq!(
            task_id(&json!({ "taskId": "a", "data": { "taskId": "b" } })),
            Some("a")
        );
        assert_eq!(
            task_id(&json!({ "taskId": "", "data": { "taskId": "b" } })),
            Some("b")
        );
        assert_eq!(
            task_id(&json!({ "data": { "taskId": 5, "task_id": "c" } })),
            Some("c")
        );
        assert_eq!(task_id(&json!("task")), None);
    }
}
