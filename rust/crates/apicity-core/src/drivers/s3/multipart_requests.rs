//! The requests of a multipart upload: start it, send or copy its parts,
//! complete or abort it, and list what is in flight.

use super::headers::HeaderBag;
use super::js::{self, Js};
use super::options::Options;
use super::request_parts::{
    add_checksum_request, add_metadata, add_object_content, add_owner_and_payer, bucket_path,
    bucket_plan, object_path, owner_and_payer, set_truthy,
};
use super::send::{PlanBody, RequestPlan};
use super::uri::{build_query, encode_copy_source};
use super::xml_write;
use crate::error::Result;

/// `objects.createMultipartUpload`: POST `/{bucket}/{key}?uploads`, with
/// everything the finished object will carry in headers.
pub fn create<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?uploads", object_path(req)?);
    let mut headers = HeaderBag::new();
    add_object_content(&mut headers, req, js::get(req, "contentType"));
    add_metadata(&mut headers, js::get(req, "metadata"));
    add_owner_and_payer(&mut headers, req);
    add_checksum_request(&mut headers, req);
    headers.set_if_truthy("x-amz-acl", js::get(req, "acl"));
    headers.set_text_if_defined(
        "x-amz-server-side-encryption-bucket-key-enabled",
        js::get(req, "bucketKeyEnabled"),
    );
    set_truthy(
        &mut headers,
        req,
        &[
            ("objectLockLegalHold", "x-amz-object-lock-legal-hold"),
            ("objectLockMode", "x-amz-object-lock-mode"),
            (
                "objectLockRetainUntilDate",
                "x-amz-object-lock-retain-until-date",
            ),
            ("serverSideEncryption", "x-amz-server-side-encryption"),
            (
                "sseKmsEncryptionContext",
                "x-amz-server-side-encryption-context",
            ),
            ("sseKmsKeyId", "x-amz-server-side-encryption-aws-kms-key-id"),
            ("storageClass", "x-amz-storage-class"),
            ("tagging", "x-amz-tagging"),
            ("websiteRedirectLocation", "x-amz-website-redirect-location"),
        ],
    );
    Ok(bucket_plan("POST", path, req).headers(headers))
}

/// `/{bucket}/{key}?partNumber=…&uploadId=…`: one part of an upload.
fn part_path(req: Js) -> Result<String> {
    let object = object_path(req)?;
    let query = build_query(
        &[
            ("partNumber", js::get(req, "partNumber")),
            ("uploadId", js::get(req, "uploadId")),
        ],
        '?',
    );
    Ok(format!("{object}{query}"))
}

/// `/{bucket}/{key}?uploadId=…`: a whole upload.
fn upload_path(req: Js) -> Result<String> {
    let object = object_path(req)?;
    let query = build_query(&[("uploadId", js::get(req, "uploadId"))], '?');
    Ok(format!("{object}{query}"))
}

/// `objects.uploadPart`: PUT one part's bytes.
pub fn upload_part<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = part_path(req)?;
    let mut headers = owner_and_payer(req);
    add_checksum_request(&mut headers, req);
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::given(js::get(req, "body"))))
}

/// `objects.uploadPartCopy`: PUT one part, its bytes taken from another
/// object named in a header.
pub fn upload_part_copy<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = part_path(req)?;
    let source = encode_copy_source(
        js::get(req, "sourceBucket"),
        js::get(req, "sourceKey"),
        js::get(req, "sourceVersionId"),
    )?;
    let mut headers = HeaderBag::new();
    headers.set_text("x-amz-copy-source", source);
    add_owner_and_payer(&mut headers, req);
    set_truthy(
        &mut headers,
        req,
        &[
            ("copySourceIfMatch", "x-amz-copy-source-if-match"),
            (
                "copySourceIfModifiedSince",
                "x-amz-copy-source-if-modified-since",
            ),
            ("copySourceIfNoneMatch", "x-amz-copy-source-if-none-match"),
            (
                "copySourceIfUnmodifiedSince",
                "x-amz-copy-source-if-unmodified-since",
            ),
            ("copySourceRange", "x-amz-copy-source-range"),
            (
                "sourceExpectedBucketOwner",
                "x-amz-source-expected-bucket-owner",
            ),
        ],
    );
    Ok(bucket_plan("PUT", path, req).headers(headers))
}

/// `objects.completeMultipartUpload`: POST the list of parts.
pub fn complete<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = upload_path(req)?;
    let mut headers = HeaderBag::new();
    headers.set_text("Content-Type", "application/xml");
    add_owner_and_payer(&mut headers, req);
    add_checksum_request(&mut headers, req);
    set_truthy(
        &mut headers,
        req,
        &[("ifMatch", "If-Match"), ("ifNoneMatch", "If-None-Match")],
    );
    headers.set_text_if_defined("x-amz-mp-object-size", js::get(req, "mpuObjectSize"));
    let document = xml_write::complete_multipart_upload(js::get(req, "parts"))?;
    Ok(bucket_plan("POST", path, req)
        .headers(headers)
        .body(PlanBody::Text(document)))
}

/// `objects.abortMultipartUpload`: DELETE the upload.
pub fn abort<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = upload_path(req)?;
    Ok(bucket_plan("DELETE", path, req).headers(owner_and_payer(req)))
}

/// `objects.listParts`: GET the parts uploaded so far.
pub fn list_parts<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let object = object_path(req)?;
    let query = build_query(
        &[
            ("uploadId", js::get(req, "uploadId")),
            ("max-parts", js::get(req, "maxParts")),
            ("part-number-marker", js::get(req, "partNumberMarker")),
        ],
        '?',
    );
    let path = format!("{object}{query}");
    Ok(bucket_plan("GET", path, req).headers(owner_and_payer(req)))
}

/// `objects.listMultipartUploads`: GET `/{bucket}?uploads`.
pub fn list_uploads<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let bucket = bucket_path(req)?;
    let query = build_query(
        &[
            ("delimiter", js::get(req, "delimiter")),
            ("encoding-type", js::get(req, "encodingType")),
            ("key-marker", js::get(req, "keyMarker")),
            ("max-uploads", js::get(req, "maxUploads")),
            ("prefix", js::get(req, "prefix")),
            ("upload-id-marker", js::get(req, "uploadIdMarker")),
        ],
        '&',
    );
    let path = format!("{bucket}?uploads{query}");
    Ok(bucket_plan("GET", path, req).headers(owner_and_payer(req)))
}
