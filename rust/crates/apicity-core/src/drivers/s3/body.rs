//! The bytes a request carries and the two digests taken of them.
//!
//! `bodyToBytes` turns whatever an endpoint was handed into bytes, the
//! SHA-256 of those bytes goes into the signature, and some endpoints also
//! send a `Content-MD5` of the body text.

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::Value;

use super::fault::Failure;
use super::js::{self, Js};
use super::md5;
use super::sign::{sha256_hex, EMPTY_HASH};
use crate::error::Error;
use crate::request::Blob;

/// The body of one request and the hash the signature covers.
#[derive(Debug, Clone, PartialEq)]
pub struct Payload {
    /// The bytes to send; `None` when the request has no body.
    pub blob: Option<Blob>,
    /// The hex SHA-256 of the body, or of nothing.
    pub hash: String,
}

impl Payload {
    fn none() -> Self {
        Payload {
            blob: None,
            hash: EMPTY_HASH.to_string(),
        }
    }

    /// Bytes this driver holds itself: sent inline, hashed here.
    fn from_bytes(bytes: &[u8]) -> Self {
        let hash = sha256_hex(bytes);
        let blob = Blob {
            base64: Some(STANDARD.encode(bytes)),
            sha256: Some(hash.clone()),
            size: Some(bytes.len() as u64),
            ..Blob::default()
        };
        Payload {
            blob: Some(blob),
            hash,
        }
    }
}

/// True for a hex SHA-256: sixty-four hexadecimal digits.
fn is_sha256_hex(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// A file value whose bytes stay with the caller: a path or a handle. The
/// signature needs their SHA-256, which only the caller can compute.
fn from_held_blob(blob: Blob) -> Result<Payload, Failure> {
    let Some(hash) = blob.sha256.as_deref().filter(|hash| is_sha256_hex(hash)) else {
        return Err(Failure::local(Error::usage(
            "an S3 request signs the SHA-256 of its body: give the file value its bytes \
             (base64) or its sha256 (64 hex digits)",
        )));
    };
    let hash = hash.to_ascii_lowercase();
    // No content type or name: the provider sends bytes alone, and a
    // transport would add a `content-type` header the signature leaves out.
    let held = Blob {
        path: blob.path,
        handle: blob.handle,
        sha256: Some(hash.clone()),
        size: blob.size,
        ..Blob::default()
    };
    Ok(Payload {
        blob: Some(held),
        hash,
    })
}

fn from_blob(blob: Blob) -> Result<Payload, Failure> {
    let Some(encoded) = &blob.base64 else {
        return from_held_blob(blob);
    };
    let bytes = STANDARD.decode(encoded).map_err(|error| {
        Failure::local(Error::usage(format!("file value is not base64: {error}")))
    })?;
    Ok(Payload::from_bytes(&bytes))
}

/// `bodyToBytes(config.body)` and the payload hash.
///
/// A string is its UTF-8 bytes and a `{"$blob": …}` value is a `Blob`.
/// Anything else has no `arrayBuffer` method, and fails as that call does.
pub fn payload(body: Js) -> Result<Payload, Failure> {
    let Some(value) = body else {
        return Ok(Payload::none());
    };
    if let Value::String(text) = value {
        return Ok(Payload::from_bytes(text.as_bytes()));
    }
    if let Some(blob) = Blob::from_value(value) {
        return from_blob(blob);
    }
    Err(Failure::type_error(js::not_callable_message(
        body,
        "body",
        "arrayBuffer",
    )))
}

/// The payload of text this driver wrote itself: its UTF-8 bytes.
pub fn text_payload(text: &str) -> Payload {
    Payload::from_bytes(text.as_bytes())
}

/// `body instanceof Blob ? body.type : undefined`: the media type of a file
/// value, empty when it has none.
pub fn blob_type(body: Js) -> Option<Value> {
    let blob = Blob::from_value(body?)?;
    Some(Value::String(blob.content_type.unwrap_or_default()))
}

/// The text `new TextEncoder().encode(value)` encodes: nothing for
/// `undefined`, and `String(value)` for anything that is not a string. A
/// file value prints as JavaScript prints a `File` or a `Blob`.
pub fn encoder_text(value: Js) -> String {
    let Some(value) = value else {
        return String::new();
    };
    match Blob::from_value(value) {
        Some(blob) if blob.filename.is_some() => "[object File]".to_string(),
        Some(_) => "[object Blob]".to_string(),
        None => js::text(Some(value)),
    }
}

/// `md5Base64(new TextEncoder().encode(text))`.
pub fn md5_base64(text: &str) -> String {
    STANDARD.encode(md5::digest(text.as_bytes()))
}

/// `req.contentMD5 ?? md5Base64(new TextEncoder().encode(body))`: the
/// caller's digest when it gave one, else the digest of `text`, which is
/// what the encoder is handed.
pub fn content_md5(given: Js, text: &str) -> Value {
    if !js::nullish(given) {
        return given.cloned().unwrap_or(Value::Null);
    }
    Value::String(md5_base64(text))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn thrown(failure: Failure) -> String {
        match failure {
            Failure::Thrown(text) => text,
            Failure::Local(error) => format!("local: {error}"),
        }
    }

    #[test]
    fn no_body_hashes_as_nothing() {
        let payload = payload(None).unwrap();
        assert_eq!(payload.blob, None);
        assert_eq!(payload.hash, EMPTY_HASH);
    }

    #[test]
    fn a_string_is_sent_as_its_utf8_bytes() {
        let payload = payload(Some(&json!("Welcome to Amazon S3."))).unwrap();
        assert_eq!(
            payload.hash,
            "44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072"
        );
        let blob = payload.blob.unwrap();
        assert_eq!(blob.base64.as_deref(), Some("V2VsY29tZSB0byBBbWF6b24gUzMu"));
        assert_eq!(blob.size, Some(21));
        assert_eq!(blob.sha256.as_deref(), Some(payload.hash.as_str()));
        assert_eq!(blob.content_type, None);
    }

    #[test]
    fn an_empty_string_is_still_a_body() {
        let payload = payload(Some(&json!(""))).unwrap();
        assert_eq!(payload.hash, EMPTY_HASH);
        assert_eq!(payload.blob.unwrap().size, Some(0));
    }

    #[test]
    fn inline_file_bytes_are_hashed_here() {
        let value = json!({"$blob": {"filename": "a.bin", "type": "image/png", "base64": "aGk="}});
        let payload = payload(Some(&value)).unwrap();
        assert_eq!(
            payload.hash,
            "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4"
        );
        let blob = payload.blob.unwrap();
        assert_eq!(blob.base64.as_deref(), Some("aGk="));
        assert_eq!(blob.content_type, None);
        assert_eq!(blob.filename, None);
    }

    #[test]
    fn a_file_the_caller_holds_needs_its_hash() {
        let hash = "8F434346648F6B96DF89DDA901C5176B10A6D83961DD3C1AC88B59B2DC327AA4";
        let held =
            json!({"$blob": {"path": "/tmp/a.bin", "sha256": hash, "size": 2, "type": "x/y"}});
        let payload_held = payload(Some(&held)).unwrap();
        assert_eq!(payload_held.hash, hash.to_ascii_lowercase());
        let blob = payload_held.blob.unwrap();
        assert_eq!(blob.path.as_deref(), Some("/tmp/a.bin"));
        assert_eq!(blob.size, Some(2));
        assert_eq!(blob.content_type, None);

        let unhashed = json!({"$blob": {"handle": 0, "size": 2}});
        let message = thrown(payload(Some(&unhashed)).unwrap_err());
        assert!(
            message.starts_with("local: an S3 request signs the SHA-256"),
            "{message}"
        );

        let bad_hash = json!({"$blob": {"path": "/tmp/a.bin", "sha256": "abc"}});
        assert!(thrown(payload(Some(&bad_hash)).unwrap_err()).starts_with("local: "));

        let bad_base64 = json!({"$blob": {"base64": "***"}});
        assert!(thrown(payload(Some(&bad_base64)).unwrap_err())
            .starts_with("local: file value is not base64"));
    }

    /// The messages are V8's for `await body.arrayBuffer()`.
    #[test]
    fn anything_else_fails_like_array_buffer() {
        assert_eq!(
            thrown(payload(Some(&json!(null))).unwrap_err()),
            "TypeError: Cannot read properties of null (reading 'arrayBuffer')"
        );
        for value in [json!(5), json!(true), json!([1]), json!({"a": 1})] {
            assert_eq!(
                thrown(payload(Some(&value)).unwrap_err()),
                "TypeError: body.arrayBuffer is not a function"
            );
        }
    }

    /// Expectations are Node 22: `md5Base64(new TextEncoder().encode(x))`.
    #[test]
    fn content_md5_digests_the_text_javascript_encodes() {
        assert_eq!(md5_base64(""), "1B2M2Y8AsgTpgAmY7PhCfg==");
        assert_eq!(content_md5(None, ""), json!("1B2M2Y8AsgTpgAmY7PhCfg=="));
        assert_eq!(
            content_md5(Some(&json!(null)), "<a/>"),
            json!(md5_base64("<a/>"))
        );
        assert_eq!(content_md5(Some(&json!("given")), "<a/>"), json!("given"));
        assert_eq!(content_md5(Some(&json!("")), ""), json!(""));
        assert_eq!(content_md5(Some(&json!(7)), ""), json!(7));
        assert_eq!(encoder_text(None), "");
        assert_eq!(encoder_text(Some(&json!(null))), "null");
        assert_eq!(encoder_text(Some(&json!(5))), "5");
        assert_eq!(encoder_text(Some(&json!({"a": 1}))), "[object Object]");
        assert_eq!(encoder_text(Some(&json!([1, [2, 3]]))), "1,2,3");
        assert_eq!(
            encoder_text(Some(&json!({"$blob": {"base64": "aGk="}}))),
            "[object Blob]"
        );
        assert_eq!(
            encoder_text(Some(
                &json!({"$blob": {"filename": "f.bin", "base64": "aGk="}})
            )),
            "[object File]"
        );
        assert_eq!(md5_base64("[object Blob]"), "DAfpTWC/gd2Ew1CS2cJDpw==");
    }

    #[test]
    fn only_a_file_value_has_a_media_type() {
        assert_eq!(
            blob_type(Some(&json!({"$blob": {"type": "image/png"}}))),
            Some(json!("image/png"))
        );
        assert_eq!(blob_type(Some(&json!({"$blob": {}}))), Some(json!("")));
        assert_eq!(blob_type(Some(&json!("text"))), None);
        assert_eq!(blob_type(None), None);
    }
}
