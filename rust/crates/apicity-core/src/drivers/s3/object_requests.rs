//! The requests of the object endpoints, multipart uploads aside.
//!
//! Reads of an object subresource share one shape, which [`ObjectCall`]
//! holds as data; every other endpoint has a function that follows its
//! TypeScript source statement by statement, so that a request with a
//! missing or mistyped field fails at the same step with the same message.

use super::body::{blob_type, encoder_text};
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::options::Options;
use super::request_parts::{
    add_checksum_request, add_metadata, add_object_content, add_optional_document,
    add_owner_and_payer, add_sse_customer, bucket_path, bucket_plan, document_headers, has_length,
    join_list, object_path, object_put_config, owner, owner_and_payer, set_truthy,
};
use super::send::{PlanBody, RequestPlan};
use super::uri::{build_query, encode_copy_source, version_query};
use super::xml_write;
use crate::error::Result;

/// `buildQuery({ versionId: req.versionId }, "&")`: the version, after a
/// subresource name.
fn version_after(req: Js) -> String {
    build_query(&[("versionId", js::get(req, "versionId"))], '&')
}

/// `/{bucket}/{key}?{sub}[&versionId=…]`.
fn sub_path(req: Js, sub: &str) -> Result<String> {
    Ok(format!("{}?{sub}{}", object_path(req)?, version_after(req)))
}

/// A read or delete of an object subresource:
/// `{method} /{bucket}/{key}?{sub}[&versionId=…]`, with no body.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ObjectCall {
    pub method: &'static str,
    pub sub: &'static str,
    /// Whether `x-amz-request-payer` goes out beside the bucket owner.
    pub names_payer: bool,
}

impl ObjectCall {
    /// The plan of this call for one request object.
    pub fn plan<'a>(&self, req: Js<'a>) -> Result<RequestPlan<'a>> {
        let path = sub_path(req, self.sub)?;
        let headers = match self.names_payer {
            true => owner_and_payer(req),
            false => owner(req),
        };
        Ok(bucket_plan(self.method, path, req).headers(headers))
    }
}

/// `objects.listLegacy`: GET `/{bucket}` with the version 1 listing query.
pub fn list_legacy<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let bucket = bucket_path(req)?;
    let query = build_query(
        &[
            ("delimiter", js::get(req, "delimiter")),
            ("encoding-type", js::get(req, "encodingType")),
            ("marker", js::get(req, "marker")),
            ("max-keys", js::get(req, "maxKeys")),
            ("prefix", js::get(req, "prefix")),
        ],
        '?',
    );
    let mut headers = owner_and_payer(req);
    let attributes = js::get(req, "optionalObjectAttributes");
    if has_length(attributes) {
        let joined = join_list(attributes, "req.optionalObjectAttributes")?;
        headers.set_text("x-amz-optional-object-attributes", joined);
    }
    Ok(bucket_plan("GET", format!("{bucket}{query}"), req).headers(headers))
}

/// `objects.list`: GET `/{bucket}?list-type=2`, the version 2 listing.
pub fn list<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let bucket = bucket_path(req)?;
    let query = build_query(
        &[
            ("prefix", js::get(req, "prefix")),
            ("delimiter", js::get(req, "delimiter")),
            ("continuation-token", js::get(req, "continuationToken")),
            ("max-keys", js::get(req, "maxKeys")),
            ("start-after", js::get(req, "startAfter")),
            ("encoding-type", js::get(req, "encodingType")),
            ("fetch-owner", js::get(req, "fetchOwner")),
        ],
        '&',
    );
    Ok(bucket_plan(
        "GET",
        format!("{bucket}?list-type=2{query}"),
        req,
    ))
}

/// `objects.listVersions`: GET `/{bucket}?versions`.
pub fn list_versions<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let bucket = bucket_path(req)?;
    let query = build_query(
        &[
            ("delimiter", js::get(req, "delimiter")),
            ("encoding-type", js::get(req, "encodingType")),
            ("key-marker", js::get(req, "keyMarker")),
            ("max-keys", js::get(req, "maxKeys")),
            ("prefix", js::get(req, "prefix")),
            ("version-id-marker", js::get(req, "versionIdMarker")),
        ],
        '&',
    );
    let path = format!("{bucket}?versions{query}");
    Ok(bucket_plan("GET", path, req).headers(owner_and_payer(req)))
}

/// `objects.put`: PUT `/{bucket}/{key}` with the caller's bytes. A file
/// value's own media type is the content type when the caller names none.
pub fn put<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = object_path(req)?;
    let body = js::get(req, "body");
    let body_type = blob_type(body);
    let content_type = js::or_else(js::get(req, "contentType"), body_type.as_ref());
    let mut headers = HeaderBag::new();
    add_object_content(&mut headers, req, content_type);
    headers.set_if_truthy("x-amz-storage-class", js::get(req, "storageClass"));
    add_metadata(&mut headers, js::get(req, "metadata"));
    add_checksum_request(&mut headers, req);
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::given(body)))
}

/// The properties whose presence makes a copy replace the object's
/// metadata rather than keep the source's.
const REPLACEMENT_PROPERTIES: [&str; 5] = [
    "contentType",
    "cacheControl",
    "contentDisposition",
    "contentEncoding",
    "contentLanguage",
];

/// `hasReplacementMetadata` of `objects.copy`.
fn has_replacement_metadata(req: Js) -> bool {
    REPLACEMENT_PROPERTIES
        .iter()
        .any(|property| js::get(req, property).is_some())
        || !js::entries(js::get(req, "metadata")).is_empty()
}

/// `req.metadataDirective ?? (hasReplacementMetadata ? "REPLACE" : undefined)`,
/// set as a header when it is truthy.
fn add_metadata_directive(headers: &mut HeaderBag, req: Js) {
    let given = js::get(req, "metadataDirective");
    if !js::nullish(given) {
        headers.set_if_truthy("x-amz-metadata-directive", given);
        return;
    }
    if has_replacement_metadata(req) {
        headers.set_text("x-amz-metadata-directive", "REPLACE");
    }
}

/// `objects.copy`: PUT `/{bucket}/{key}` naming the source in a header.
pub fn copy<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = object_path(req)?;
    let source = encode_copy_source(
        js::get(req, "sourceBucket"),
        js::get(req, "sourceKey"),
        js::get(req, "sourceVersionId"),
    )?;
    let mut headers = HeaderBag::new();
    headers.set_text("x-amz-copy-source", source);
    add_object_content(&mut headers, req, js::get(req, "contentType"));
    add_metadata_directive(&mut headers, req);
    set_truthy(
        &mut headers,
        req,
        &[
            ("taggingDirective", "x-amz-tagging-directive"),
            ("storageClass", "x-amz-storage-class"),
            ("expectedBucketOwner", "x-amz-expected-bucket-owner"),
            (
                "sourceExpectedBucketOwner",
                "x-amz-source-expected-bucket-owner",
            ),
        ],
    );
    add_metadata(&mut headers, js::get(req, "metadata"));
    headers.set_if_truthy(
        "x-amz-checksum-algorithm",
        js::get(req, "checksumAlgorithm"),
    );
    Ok(bucket_plan("PUT", path, req).headers(headers))
}

/// `/{bucket}/{key}[?versionId=…]` and the `Range` header: what a GET or
/// HEAD of an object sends.
fn read_plan<'a>(method: &'static str, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let object = object_path(req)?;
    let mut headers = HeaderBag::new();
    headers.set_if_truthy("Range", js::get(req, "range"));
    let path = format!("{object}{}", version_query(js::get(req, "versionId")));
    Ok(bucket_plan(method, path, req).headers(headers))
}

/// `objects.get` and `objects.getStream`: GET `/{bucket}/{key}`.
pub fn get<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    read_plan("GET", req)
}

/// `objects.head`: HEAD `/{bucket}/{key}`.
pub fn head<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    read_plan("HEAD", req)
}

/// `objects.del`: DELETE `/{bucket}/{key}`.
pub fn del<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let object = object_path(req)?;
    let path = format!("{object}{}", version_query(js::get(req, "versionId")));
    Ok(bucket_plan("DELETE", path, req))
}

/// `objects.delMany`: POST `/{bucket}?delete` with the list of keys.
pub fn del_many<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?delete", bucket_path(req)?);
    let document = xml_write::delete_objects(req)?;
    let mut headers = document_headers(req, &document, "application/xml");
    add_owner_and_payer(&mut headers, req);
    headers.set_text_if_defined(
        "x-amz-bypass-governance-retention",
        js::get(req, "bypassGovernanceRetention"),
    );
    set_truthy(
        &mut headers,
        req,
        &[
            ("checksumAlgorithm", "x-amz-sdk-checksum-algorithm"),
            ("mfa", "x-amz-mfa"),
        ],
    );
    Ok(bucket_plan("POST", path, req)
        .headers(headers)
        .body(PlanBody::Text(document)))
}

/// `objects.putTagging`: PUT `/{bucket}/{key}?tagging`.
pub fn put_tagging<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = sub_path(req, "tagging")?;
    let document = xml_write::tagging(js::get(req, "tagSet"))?;
    let mut headers = HeaderBag::new();
    headers.set_text("Content-Type", "application/xml");
    headers.extend(&owner(req));
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::Text(document)))
}

/// `objects.putAcl`: PUT `/{bucket}/{key}?acl`.
pub fn put_acl<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = sub_path(req, "acl")?;
    let policy = js::get(req, "accessControlPolicy");
    let mut headers = owner_and_payer(req);
    set_truthy(
        &mut headers,
        req,
        &[
            ("acl", "x-amz-acl"),
            ("grantFullControl", "x-amz-grant-full-control"),
            ("grantRead", "x-amz-grant-read"),
            ("grantReadAcp", "x-amz-grant-read-acp"),
            ("grantWriteAcp", "x-amz-grant-write-acp"),
        ],
    );
    add_optional_document(&mut headers, req, policy);
    headers.set_if_truthy(
        "x-amz-sdk-checksum-algorithm",
        js::get(req, "checksumAlgorithm"),
    );
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::given(policy)))
}

/// `objects.getAttributes`: GET `/{bucket}/{key}?attributes`, the wanted
/// attributes in a header.
pub fn get_attributes<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let object = object_path(req)?;
    let query = build_query(
        &[
            ("versionId", js::get(req, "versionId")),
            ("max-parts", js::get(req, "maxParts")),
            ("part-number-marker", js::get(req, "partNumberMarker")),
        ],
        '&',
    );
    let mut headers = owner_and_payer(req);
    let attributes = join_list(js::get(req, "objectAttributes"), "req.objectAttributes")?;
    headers.set_text("x-amz-object-attributes", attributes);
    add_sse_customer(&mut headers, req);
    let path = format!("{object}?attributes{query}");
    Ok(bucket_plan("GET", path, req).headers(headers))
}

/// `objects.restore`: POST `/{bucket}/{key}?restore`, with the restore
/// request document when the caller gives one.
pub fn restore<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = sub_path(req, "restore")?;
    let document = js::get(req, "body");
    let mut headers = owner_and_payer(req);
    add_optional_document(&mut headers, req, document);
    headers.set_if_truthy(
        "x-amz-sdk-checksum-algorithm",
        js::get(req, "checksumAlgorithm"),
    );
    Ok(bucket_plan("POST", path, req)
        .headers(headers)
        .body(PlanBody::given(document)))
}

/// `objects.putLegalHold`: PUT `/{bucket}/{key}?legal-hold`.
pub fn put_legal_hold<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = sub_path(req, "legal-hold")?;
    let document = xml_write::legal_hold(req)?;
    let headers = object_put_config(req, &document);
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::Text(document)))
}

/// `objects.putRetention`: PUT `/{bucket}/{key}?retention`.
pub fn put_retention<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = sub_path(req, "retention")?;
    let document = xml_write::retention(req)?;
    let mut headers = object_put_config(req, &document);
    headers.set_text_if_defined(
        "x-amz-bypass-governance-retention",
        js::get(req, "bypassGovernanceRetention"),
    );
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::Text(document)))
}

/// `objects.selectContent`: POST `/{bucket}/{key}?select&select-type=2`.
pub fn select_content<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?select&select-type=2", object_path(req)?);
    let mut headers = HeaderBag::new();
    headers.set_text("Content-Type", "application/xml");
    headers.extend(&owner(req));
    add_sse_customer(&mut headers, req);
    Ok(bucket_plan("POST", path, req)
        .headers(headers)
        .body(PlanBody::given(js::get(req, "body"))))
}

/// `objects.updateEncryption`: PUT `/{bucket}/{key}?encryption`.
pub fn update_encryption<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = sub_path(req, "encryption")?;
    let document = js::get(req, "body");
    let headers = object_put_config(req, &encoder_text(document));
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::given(document)))
}
