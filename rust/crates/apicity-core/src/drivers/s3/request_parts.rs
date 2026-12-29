//! The pieces the endpoint functions share when they plan a request: where
//! a bucket or object lives in the path, and the header sets the TypeScript
//! builds with its `add…Headers` helpers.
//!
//! Nothing here validates. A header is set when the caller's property is
//! truthy and carries whatever value that property holds, string or not; the
//! signer is where a value of the wrong type fails, as in the JavaScript.

use serde_json::Value;

use super::body::{content_md5, encoder_text};
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::send::RequestPlan;
use super::uri::{aws_encode_value, encode_key};
use crate::error::Result;

/// The request object of an endpoint function. Reading `first`, the first
/// property the function reads, off `undefined` or `null` throws.
pub fn request<'a>(req: Js<'a>, first: &str) -> Result<Js<'a>> {
    if js::nullish(req) {
        return Err(js::cannot_read(req, first));
    }
    Ok(req)
}

/// `/${awsEncode(req.bucket)}`: where every bucket call starts.
pub fn bucket_path(req: Js) -> Result<String> {
    let req = request(req, "bucket")?;
    Ok(format!("/{}", aws_encode_value(js::get(req, "bucket"))))
}

/// `/${awsEncode(req.bucket)}/${encodeS3Key(req.key)}`.
pub fn object_path(req: Js) -> Result<String> {
    let bucket = bucket_path(req)?;
    Ok(format!("{bucket}/{}", encode_key(js::get(req, "key"))?))
}

/// A call on the caller's bucket: `config.bucket` is `req.bucket`.
pub fn bucket_plan<'a>(method: &'static str, path: String, req: Js<'a>) -> RequestPlan<'a> {
    RequestPlan::new(method, path).bucket(js::get(req, "bucket"))
}

/// `if (req[property]) headers[name] = req[property]`, for each pair in
/// order.
pub fn set_truthy(headers: &mut HeaderBag, req: Js, pairs: &[(&str, &str)]) {
    for (property, name) in pairs {
        headers.set_if_truthy(name, js::get(req, property));
    }
}

/// `bucketRequestHeaders(req.expectedBucketOwner)`, which is also
/// `bucketConfigHeaders(req)`.
pub fn owner(req: Js) -> HeaderBag {
    let mut headers = HeaderBag::new();
    headers.set_if_truthy(
        "x-amz-expected-bucket-owner",
        js::get(req, "expectedBucketOwner"),
    );
    headers
}

/// `addOwnerAndPayerHeaders(headers, req.expectedBucketOwner,
/// req.requestPayer)`.
pub fn add_owner_and_payer(headers: &mut HeaderBag, req: Js) {
    set_truthy(
        headers,
        req,
        &[
            ("expectedBucketOwner", "x-amz-expected-bucket-owner"),
            ("requestPayer", "x-amz-request-payer"),
        ],
    );
}

/// `objectGovernanceHeaders(req)`, which is also
/// `bucketConfigWithPayerHeaders(req)`.
pub fn owner_and_payer(req: Js) -> HeaderBag {
    let mut headers = HeaderBag::new();
    add_owner_and_payer(&mut headers, req);
    headers
}

/// The two headers every document upload starts with: `Content-MD5` (the
/// caller's, or the digest of `text`, which is the document as the encoder
/// sees it) and `Content-Type`.
pub fn document_headers(req: Js, text: &str, content_type: &str) -> HeaderBag {
    let mut headers = HeaderBag::new();
    let digest = content_md5(js::get(req, "contentMD5"), text);
    headers.set("Content-MD5", Some(&digest));
    headers.set_text("Content-Type", content_type);
    headers
}

/// `bucketPutConfigHeaders(req, body, contentType)`.
pub fn bucket_put_config(req: Js, text: &str, content_type: &str) -> HeaderBag {
    let mut headers = document_headers(req, text, content_type);
    set_truthy(
        &mut headers,
        req,
        &[
            ("expectedBucketOwner", "x-amz-expected-bucket-owner"),
            ("checksumAlgorithm", "x-amz-sdk-checksum-algorithm"),
        ],
    );
    headers
}

/// `objectPutConfigHeaders(req, body)`.
pub fn object_put_config(req: Js, text: &str) -> HeaderBag {
    let mut headers = document_headers(req, text, "application/xml");
    add_owner_and_payer(&mut headers, req);
    headers.set_if_truthy(
        "x-amz-sdk-checksum-algorithm",
        js::get(req, "checksumAlgorithm"),
    );
    headers
}

/// The `Content-MD5` and `Content-Type` of a document that may be absent:
/// without one, only a digest the caller gave is sent.
pub fn add_optional_document(headers: &mut HeaderBag, req: Js, document: Js) {
    let given = js::get(req, "contentMD5");
    if document.is_none() {
        headers.set_if_truthy("Content-MD5", given);
        return;
    }
    let digest = content_md5(given, &encoder_text(document));
    headers.set("Content-MD5", Some(&digest));
    headers.set_text("Content-Type", "application/xml");
}

/// `addSseCustomerHeaders(headers, req)`.
pub fn add_sse_customer(headers: &mut HeaderBag, req: Js) {
    set_truthy(
        headers,
        req,
        &[
            (
                "sseCustomerAlgorithm",
                "x-amz-server-side-encryption-customer-algorithm",
            ),
            (
                "sseCustomerKey",
                "x-amz-server-side-encryption-customer-key",
            ),
            (
                "sseCustomerKeyMD5",
                "x-amz-server-side-encryption-customer-key-MD5",
            ),
        ],
    );
}

/// `addObjectContentHeaders(headers, { ...req, contentType })`.
pub fn add_object_content(headers: &mut HeaderBag, req: Js, content_type: Js) {
    headers.set_if_truthy("Content-Type", content_type);
    set_truthy(
        headers,
        req,
        &[
            ("cacheControl", "Cache-Control"),
            ("contentDisposition", "Content-Disposition"),
            ("contentEncoding", "Content-Encoding"),
            ("contentLanguage", "Content-Language"),
        ],
    );
}

/// `addMetadataHeaders(headers, metadata)`: one `x-amz-meta-*` header per
/// entry, its name lower-cased.
pub fn add_metadata(headers: &mut HeaderBag, metadata: Js) {
    for (name, value) in js::entries(metadata) {
        let header = format!("x-amz-meta-{}", name.to_lowercase());
        headers.set(&header, Some(&value));
    }
}

/// `addChecksumRequestHeaders(headers, req)`.
pub fn add_checksum_request(headers: &mut HeaderBag, req: Js) {
    set_truthy(
        headers,
        req,
        &[
            ("contentMD5", "Content-MD5"),
            ("checksumAlgorithm", "x-amz-checksum-algorithm"),
            ("checksumCRC32", "x-amz-checksum-crc32"),
            ("checksumCRC32C", "x-amz-checksum-crc32c"),
            ("checksumCRC64NVME", "x-amz-checksum-crc64nvme"),
            ("checksumMD5", "x-amz-checksum-md5"),
            ("checksumSHA1", "x-amz-checksum-sha1"),
            ("checksumSHA256", "x-amz-checksum-sha256"),
            ("checksumSHA512", "x-amz-checksum-sha512"),
            ("checksumType", "x-amz-checksum-type"),
        ],
    );
}

/// `req[property]?.length`, as a truth value.
pub fn has_length(value: Js) -> bool {
    match value {
        Some(Value::Array(items)) => !items.is_empty(),
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Object(map)) => js::truthy(map.get("length")),
        _ => false,
    }
}

/// `holder.join(",")`: only an array has the method. `expression` is how
/// the source spells the holder.
pub fn join_list(holder: Js, expression: &str) -> Result<String> {
    match holder {
        Some(Value::Array(items)) => Ok(js::join(items, ",")),
        other => Err(js::type_error(js::not_callable_message(
            other, expression, "join",
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn pairs(headers: &HeaderBag) -> Vec<(String, Value)> {
        headers
            .entries()
            .iter()
            .map(|(name, value)| (name.clone(), value.clone().unwrap_or(Value::Null)))
            .collect()
    }

    fn named(items: &[(&str, Value)]) -> Vec<(String, Value)> {
        items
            .iter()
            .map(|(name, value)| (name.to_string(), value.clone()))
            .collect()
    }

    #[test]
    fn a_missing_request_fails_on_its_first_property() {
        assert_eq!(
            bucket_path(None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'bucket')"
        );
        assert_eq!(
            object_path(Some(&json!(null))).unwrap_err().message,
            "Cannot read properties of null (reading 'bucket')"
        );
        assert_eq!(bucket_path(Some(&json!({}))).unwrap(), "/undefined");
        assert_eq!(bucket_path(Some(&json!("text"))).unwrap(), "/undefined");
        assert_eq!(
            object_path(Some(&json!({"bucket": "a b", "key": "x/y z"}))).unwrap(),
            "/a%20b/x/y%20z"
        );
        assert_eq!(
            object_path(Some(&json!({"bucket": "b"})))
                .unwrap_err()
                .message,
            "Cannot read properties of undefined (reading 'split')"
        );
    }

    #[test]
    fn owner_and_payer_are_sent_when_truthy() {
        let req = json!({"expectedBucketOwner": "111", "requestPayer": "requester"});
        assert_eq!(
            pairs(&owner_and_payer(Some(&req))),
            named(&[
                ("x-amz-expected-bucket-owner", json!("111")),
                ("x-amz-request-payer", json!("requester")),
            ])
        );
        assert_eq!(
            pairs(&owner(Some(&req))),
            named(&[("x-amz-expected-bucket-owner", json!("111"))])
        );
        let falsy = json!({"expectedBucketOwner": "", "requestPayer": 0});
        assert!(pairs(&owner_and_payer(Some(&falsy))).is_empty());
        let odd = json!({"expectedBucketOwner": 5});
        assert_eq!(
            pairs(&owner(Some(&odd))),
            named(&[("x-amz-expected-bucket-owner", json!(5))])
        );
    }

    #[test]
    fn a_document_upload_carries_its_digest() {
        let req = json!({"expectedBucketOwner": "111", "checksumAlgorithm": "SHA256"});
        assert_eq!(
            pairs(&bucket_put_config(Some(&req), "<a/>", "application/xml")),
            named(&[
                ("Content-MD5", json!("8BnumgOXiv+fm3jQ3fPttw==")),
                ("Content-Type", json!("application/xml")),
                ("x-amz-expected-bucket-owner", json!("111")),
                ("x-amz-sdk-checksum-algorithm", json!("SHA256")),
            ])
        );
        let given = json!({"contentMD5": "mine", "requestPayer": "requester"});
        assert_eq!(
            pairs(&object_put_config(Some(&given), "<a/>")),
            named(&[
                ("Content-MD5", json!("mine")),
                ("Content-Type", json!("application/xml")),
                ("x-amz-request-payer", json!("requester")),
            ])
        );
    }

    #[test]
    fn an_absent_document_sends_only_a_given_digest() {
        let mut none = HeaderBag::new();
        add_optional_document(&mut none, Some(&json!({})), None);
        assert!(pairs(&none).is_empty());

        let mut given = HeaderBag::new();
        add_optional_document(&mut given, Some(&json!({"contentMD5": "mine"})), None);
        assert_eq!(pairs(&given), named(&[("Content-MD5", json!("mine"))]));

        let mut with_document = HeaderBag::new();
        let document = json!("<a/>");
        add_optional_document(&mut with_document, Some(&json!({})), Some(&document));
        assert_eq!(
            pairs(&with_document),
            named(&[
                ("Content-MD5", json!("8BnumgOXiv+fm3jQ3fPttw==")),
                ("Content-Type", json!("application/xml")),
            ])
        );
    }

    #[test]
    fn metadata_names_are_lower_cased() {
        let mut headers = HeaderBag::new();
        add_metadata(&mut headers, Some(&json!({"Owner-Team": "a", "x": 5})));
        assert_eq!(
            pairs(&headers),
            named(&[
                ("x-amz-meta-owner-team", json!("a")),
                ("x-amz-meta-x", json!(5))
            ])
        );
        let mut none = HeaderBag::new();
        add_metadata(&mut none, Some(&json!(null)));
        add_metadata(&mut none, None);
        assert!(pairs(&none).is_empty());
    }

    #[test]
    fn lists_join_like_javascript() {
        assert!(has_length(Some(&json!(["a"]))));
        assert!(has_length(Some(&json!("a"))));
        assert!(!has_length(Some(&json!([]))));
        assert!(!has_length(Some(&json!(5))));
        assert!(!has_length(None));
        assert_eq!(
            join_list(Some(&json!(["ETag", "ObjectSize"])), "x").unwrap(),
            "ETag,ObjectSize"
        );
        assert_eq!(
            join_list(Some(&json!("ETag")), "req.objectAttributes")
                .unwrap_err()
                .message,
            "req.objectAttributes.join is not a function"
        );
        assert_eq!(
            join_list(None, "req.objectAttributes").unwrap_err().message,
            "Cannot read properties of undefined (reading 'join')"
        );
    }
}
