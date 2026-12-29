//! The requests of the bucket endpoints.
//!
//! Most of them are one shape: a method on `/{bucket}?{subresource}`, with
//! the bucket owner in a header and, for a write, the caller's XML document
//! as the body. [`BucketCall`] is that shape as data; the endpoints that do
//! more each have a function.

use serde_json::Value;

use super::body::encoder_text;
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::options::Options;
use super::request_parts::{
    add_optional_document, bucket_path, bucket_plan, bucket_put_config, object_put_config, owner,
    owner_and_payer, set_truthy,
};
use super::send::{PlanBody, RequestPlan};
use super::uri::build_query;
use super::xml_write;
use crate::error::Result;

/// The one query parameter some bucket subresources take after their name.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SubQuery {
    None,
    /// `&id=…`, from `req.id`: one configuration of several.
    Id,
    /// `&continuation-token=…`, from `req.continuationToken`: the next page.
    ContinuationToken,
}

/// A call on a bucket or one of its subresources:
/// `{method} /{bucket}{suffix}{query}`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BucketCall {
    pub method: &'static str,
    /// `?cors` and the like, or nothing for the bucket itself.
    pub suffix: &'static str,
    pub query: SubQuery,
    /// Whether `req.body` is sent, as an XML document with its digest.
    pub sends_document: bool,
}

impl BucketCall {
    fn query(&self, req: Js) -> String {
        match self.query {
            SubQuery::None => String::new(),
            SubQuery::Id => build_query(&[("id", js::get(req, "id"))], '&'),
            SubQuery::ContinuationToken => build_query(
                &[("continuation-token", js::get(req, "continuationToken"))],
                '&',
            ),
        }
    }

    /// The plan of this call for one request object.
    pub fn plan<'a>(&self, req: Js<'a>) -> Result<RequestPlan<'a>> {
        let path = format!("{}{}{}", bucket_path(req)?, self.suffix, self.query(req));
        let plan = bucket_plan(self.method, path, req);
        if !self.sends_document {
            return Ok(plan.headers(owner(req)));
        }
        let document = js::get(req, "body");
        let headers = bucket_put_config(req, &encoder_text(document), "application/xml");
        Ok(plan.headers(headers).body(PlanBody::given(document)))
    }
}

/// `buckets.list`: GET `/`, whatever the request holds.
pub fn list<'a>(_options: &Options, _req: Js<'a>) -> Result<RequestPlan<'a>> {
    Ok(RequestPlan::new("GET", "/".to_string()))
}

/// The location a new bucket is created in when the caller names none:
/// the factory's region, unless that is `us-east-1`, which S3 wants unsaid.
fn default_location(options: &Options) -> Option<&Value> {
    options
        .region
        .as_ref()
        .filter(|region| region.as_str() != Some("us-east-1"))
}

/// `buckets.create`: PUT `/{bucket}`, with a location document unless the
/// bucket goes to `us-east-1`.
pub fn create<'a>(options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = bucket_path(req)?;
    let location = js::or_else(
        js::get(req, "locationConstraint"),
        default_location(options),
    );
    let document = xml_write::create_bucket(location)?;
    let mut headers = HeaderBag::new();
    if !document.is_empty() {
        headers.set_text("Content-Type", "application/xml");
    }
    set_truthy(
        &mut headers,
        req,
        &[
            ("acl", "x-amz-acl"),
            ("objectOwnership", "x-amz-object-ownership"),
        ],
    );
    headers.set_text_if_defined(
        "x-amz-bucket-object-lock-enabled",
        js::get(req, "objectLockEnabledForBucket"),
    );
    let body = match document.is_empty() {
        true => PlanBody::None,
        false => PlanBody::Text(document),
    };
    Ok(bucket_plan("PUT", path, req).headers(headers).body(body))
}

/// `buckets.putVersioning`: PUT `/{bucket}?versioning`.
pub fn put_versioning<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?versioning", bucket_path(req)?);
    let document = xml_write::bucket_versioning(req)?;
    let mut plan = put_written(req, path, document);
    plan.headers.set_if_truthy("x-amz-mfa", js::get(req, "mfa"));
    Ok(plan)
}

/// `buckets.putObjectLockConfiguration`: PUT `/{bucket}?object-lock`.
pub fn put_object_lock_configuration<'a>(
    _options: &Options,
    req: Js<'a>,
) -> Result<RequestPlan<'a>> {
    let path = format!("{}?object-lock", bucket_path(req)?);
    let document = js::get(req, "body");
    let mut headers = object_put_config(req, &encoder_text(document));
    headers.set_if_truthy(
        "x-amz-bucket-object-lock-token",
        js::get(req, "objectLockToken"),
    );
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::given(document)))
}

/// `buckets.putPolicy`: PUT `/{bucket}?policy`, the policy as JSON text.
pub fn put_policy<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?policy", bucket_path(req)?);
    let policy = js::get(req, "policy");
    let mut headers = bucket_put_config(req, &encoder_text(policy), "application/json");
    headers.set_text_if_defined(
        "x-amz-confirm-remove-self-bucket-access",
        js::get(req, "confirmRemoveSelfBucketAccess"),
    );
    Ok(bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::given(policy)))
}

/// A PUT of a document this driver wrote from the request, with the usual
/// configuration headers.
fn put_written<'a>(req: Js<'a>, path: String, document: String) -> RequestPlan<'a> {
    let headers = bucket_put_config(req, &document, "application/xml");
    bucket_plan("PUT", path, req)
        .headers(headers)
        .body(PlanBody::Text(document))
}

/// `buckets.putTagging`: PUT `/{bucket}?tagging`.
pub fn put_tagging<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?tagging", bucket_path(req)?);
    let document = xml_write::tagging(js::get(req, "tagSet"))?;
    Ok(put_written(req, path, document))
}

/// `buckets.putRequestPayment`: PUT `/{bucket}?requestPayment`.
pub fn put_request_payment<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?requestPayment", bucket_path(req)?);
    let document = xml_write::request_payment(req)?;
    Ok(put_written(req, path, document))
}

/// `buckets.getAccelerateConfiguration`: GET `/{bucket}?accelerate`, the
/// one bucket read that also names who pays.
pub fn get_accelerate_configuration<'a>(
    _options: &Options,
    req: Js<'a>,
) -> Result<RequestPlan<'a>> {
    let path = format!("{}?accelerate", bucket_path(req)?);
    Ok(bucket_plan("GET", path, req).headers(owner_and_payer(req)))
}

/// `buckets.putAcl`: PUT `/{bucket}?acl`, the list as grant headers, as a
/// policy document, or both.
pub fn put_acl<'a>(_options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let path = format!("{}?acl", bucket_path(req)?);
    let policy = js::get(req, "accessControlPolicy");
    let mut headers = owner(req);
    set_truthy(
        &mut headers,
        req,
        &[
            ("acl", "x-amz-acl"),
            ("grantFullControl", "x-amz-grant-full-control"),
            ("grantRead", "x-amz-grant-read"),
            ("grantReadAcp", "x-amz-grant-read-acp"),
            ("grantWrite", "x-amz-grant-write"),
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::request::Context;
    use serde_json::json;

    use super::super::options::Flavor;

    fn options(value: Value) -> Options {
        let context = Context {
            options: value.as_object().cloned().unwrap_or_default(),
            ..Context::default()
        };
        Options::read(Flavor::S3, &context).unwrap()
    }

    fn header_names(plan: &RequestPlan) -> Vec<String> {
        plan.headers
            .entries()
            .iter()
            .map(|(name, _)| name.clone())
            .collect()
    }

    #[test]
    fn a_read_names_the_subresource_and_the_owner() {
        let call = BucketCall {
            method: "GET",
            suffix: "?cors",
            query: SubQuery::None,
            sends_document: false,
        };
        let req = json!({"bucket": "my bucket", "expectedBucketOwner": "111"});
        let plan = call.plan(Some(&req)).unwrap();
        assert_eq!(plan.method, "GET");
        assert_eq!(plan.path, "/my%20bucket?cors");
        assert_eq!(plan.bucket, Some(&json!("my bucket")));
        assert_eq!(plan.body, PlanBody::None);
        assert_eq!(header_names(&plan), ["x-amz-expected-bucket-owner"]);
        assert_eq!(
            call.plan(None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'bucket')"
        );
    }

    #[test]
    fn a_write_sends_the_document_with_its_digest() {
        let call = BucketCall {
            method: "PUT",
            suffix: "?metrics",
            query: SubQuery::Id,
            sends_document: true,
        };
        let req = json!({"bucket": "b", "id": "all objects", "body": "<a/>"});
        let plan = call.plan(Some(&req)).unwrap();
        assert_eq!(plan.path, "/b?metrics&id=all%20objects");
        assert_eq!(plan.body, PlanBody::Given(&json!("<a/>")));
        assert_eq!(
            plan.headers.entries(),
            [
                (
                    "Content-MD5".to_string(),
                    Some(json!("8BnumgOXiv+fm3jQ3fPttw=="))
                ),
                ("Content-Type".to_string(), Some(json!("application/xml"))),
            ]
        );
        let bare = json!({"bucket": "b"});
        let no_document = call.plan(Some(&bare)).unwrap();
        assert_eq!(no_document.path, "/b?metrics");
        assert_eq!(no_document.body, PlanBody::None);
        assert_eq!(
            no_document.headers.entries()[0],
            (
                "Content-MD5".to_string(),
                Some(json!("1B2M2Y8AsgTpgAmY7PhCfg=="))
            )
        );
    }

    #[test]
    fn a_page_token_follows_the_subresource() {
        let call = BucketCall {
            method: "GET",
            suffix: "?inventory",
            query: SubQuery::ContinuationToken,
            sends_document: false,
        };
        let req = json!({"bucket": "b", "continuationToken": "t/1"});
        assert_eq!(
            call.plan(Some(&req)).unwrap().path,
            "/b?inventory&continuation-token=t%2F1"
        );
    }

    #[test]
    fn a_new_bucket_names_its_region_unless_it_is_us_east_1() {
        let east = options(json!({"region": "us-east-1"}));
        let bare = json!({"bucket": "b"});
        let plain = create(&east, Some(&bare)).unwrap();
        assert_eq!(plain.path, "/b");
        assert_eq!(plain.body, PlanBody::None);
        assert!(header_names(&plain).is_empty());

        let west = options(json!({"region": "eu-west-1"}));
        let req = json!({"bucket": "b", "acl": "private", "objectLockEnabledForBucket": true});
        let located = create(&west, Some(&req)).unwrap();
        assert_eq!(
            located.body,
            PlanBody::Text(
                "<CreateBucketConfiguration xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
                 <LocationConstraint>eu-west-1</LocationConstraint></CreateBucketConfiguration>"
                    .to_string()
            )
        );
        assert_eq!(
            header_names(&located),
            [
                "Content-Type",
                "x-amz-acl",
                "x-amz-bucket-object-lock-enabled"
            ]
        );

        let named = json!({"bucket": "b", "locationConstraint": "ap-south-1"});
        let PlanBody::Text(document) = create(&east, Some(&named)).unwrap().body else {
            panic!("expected a location document");
        };
        assert!(document.contains("<LocationConstraint>ap-south-1</LocationConstraint>"));
    }

    #[test]
    fn written_documents_fail_before_the_request_like_javascript() {
        let east = options(json!({"region": "us-east-1"}));
        assert_eq!(
            put_tagging(&east, Some(&json!({"bucket": "b"})))
                .unwrap_err()
                .message,
            "Cannot read properties of undefined (reading 'map')"
        );
        assert_eq!(
            put_request_payment(&east, Some(&json!({"bucket": "b"})))
                .unwrap_err()
                .message,
            "Cannot read properties of undefined (reading 'replace')"
        );
        assert_eq!(
            put_tagging(&east, None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'bucket')"
        );
    }

    #[test]
    fn an_acl_is_headers_a_document_or_both() {
        let east = options(json!({"region": "us-east-1"}));
        let grants = json!({"bucket": "b", "acl": "public-read", "grantWrite": "id=1"});
        let plan = put_acl(&east, Some(&grants)).unwrap();
        assert_eq!(plan.path, "/b?acl");
        assert_eq!(header_names(&plan), ["x-amz-acl", "x-amz-grant-write"]);
        assert_eq!(plan.body, PlanBody::None);

        let document =
            json!({"bucket": "b", "accessControlPolicy": "<a/>", "checksumAlgorithm": "CRC32"});
        let plan = put_acl(&east, Some(&document)).unwrap();
        assert_eq!(
            header_names(&plan),
            [
                "Content-MD5",
                "Content-Type",
                "x-amz-sdk-checksum-algorithm"
            ]
        );
        assert_eq!(plan.body, PlanBody::Given(&json!("<a/>")));
    }
}
