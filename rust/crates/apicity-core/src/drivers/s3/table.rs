//! Every endpoint of the two providers: how its request is planned and how
//! its answer is read.
//!
//! `b2` serves a subset of these under the same names: its TypeScript is a
//! generated copy of the `s3` source behind a different factory.

use super::answer::Reader;
use super::bucket_answers as bucket_answer;
use super::bucket_requests::{self as bucket_request, BucketCall, SubQuery};
use super::express;
use super::js::Js;
use super::lambda;
use super::multipart_requests as multipart;
use super::object_answers as object_answer;
use super::object_requests::{self as object_request, ObjectCall};
use super::options::Options;
use super::send::RequestPlan;
use crate::error::Result;

/// An endpoint function up to its `makeSignedRequest` call: the plan of the
/// request, or the error the function throws while building it.
pub type Builder = for<'a> fn(&Options, Js<'a>) -> Result<RequestPlan<'a>>;

/// How an endpoint's request is planned.
#[derive(Clone, Copy)]
pub enum RequestKind {
    /// The common bucket shape, as data.
    Bucket(BucketCall),
    /// The common object-subresource shape, as data.
    Object(ObjectCall),
    /// A function of its own.
    Custom(Builder),
}

impl RequestKind {
    /// The plan for one request object.
    pub fn plan<'a>(&self, options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
        match self {
            RequestKind::Bucket(call) => call.plan(req),
            RequestKind::Object(call) => call.plan(req),
            RequestKind::Custom(build) => build(options, req),
        }
    }
}

/// One endpoint.
#[derive(Clone, Copy)]
pub struct Operation {
    pub dot_path: &'static str,
    pub request: RequestKind,
    pub answer: Reader,
}

/// A bucket call without a body.
const fn bucket(
    dot_path: &'static str,
    method: &'static str,
    suffix: &'static str,
    query: SubQuery,
    answer: Reader,
) -> Operation {
    let call = BucketCall {
        method,
        suffix,
        query,
        sends_document: false,
    };
    Operation {
        dot_path,
        request: RequestKind::Bucket(call),
        answer,
    }
}

/// GET a bucket subresource: the document comes back as it is.
const fn get_config(dot_path: &'static str, suffix: &'static str) -> Operation {
    bucket(
        dot_path,
        "GET",
        suffix,
        SubQuery::None,
        bucket_answer::xml_config,
    )
}

/// GET a bucket subresource whose answer has a reader of its own.
const fn get_parsed(dot_path: &'static str, suffix: &'static str, answer: Reader) -> Operation {
    bucket(dot_path, "GET", suffix, SubQuery::None, answer)
}

/// DELETE a bucket subresource.
const fn del_config(dot_path: &'static str, suffix: &'static str) -> Operation {
    bucket(
        dot_path,
        "DELETE",
        suffix,
        SubQuery::None,
        bucket_answer::headers_only,
    )
}

/// Send the caller's XML document to a bucket subresource.
const fn send_config(
    dot_path: &'static str,
    method: &'static str,
    suffix: &'static str,
    query: SubQuery,
) -> Operation {
    let call = BucketCall {
        method,
        suffix,
        query,
        sends_document: true,
    };
    Operation {
        dot_path,
        request: RequestKind::Bucket(call),
        answer: bucket_answer::headers_only,
    }
}

/// PUT the caller's XML document to a bucket subresource.
const fn put_config(dot_path: &'static str, suffix: &'static str) -> Operation {
    send_config(dot_path, "PUT", suffix, SubQuery::None)
}

/// GET one page of the configurations of a kind a bucket has several of.
const fn list_items(dot_path: &'static str, suffix: &'static str) -> Operation {
    bucket(
        dot_path,
        "GET",
        suffix,
        SubQuery::ContinuationToken,
        bucket_answer::xml_config,
    )
}

/// GET one configuration by its id.
const fn get_item(dot_path: &'static str, suffix: &'static str) -> Operation {
    bucket(
        dot_path,
        "GET",
        suffix,
        SubQuery::Id,
        bucket_answer::xml_config,
    )
}

/// PUT one configuration by its id.
const fn put_item(dot_path: &'static str, suffix: &'static str) -> Operation {
    send_config(dot_path, "PUT", suffix, SubQuery::Id)
}

/// DELETE one configuration by its id.
const fn del_item(dot_path: &'static str, suffix: &'static str) -> Operation {
    bucket(
        dot_path,
        "DELETE",
        suffix,
        SubQuery::Id,
        bucket_answer::headers_only,
    )
}

/// Read or delete an object subresource.
const fn object(
    dot_path: &'static str,
    method: &'static str,
    sub: &'static str,
    names_payer: bool,
    answer: Reader,
) -> Operation {
    let call = ObjectCall {
        method,
        sub,
        names_payer,
    };
    Operation {
        dot_path,
        request: RequestKind::Object(call),
        answer,
    }
}

/// An endpoint with a request function of its own.
const fn custom(dot_path: &'static str, build: Builder, answer: Reader) -> Operation {
    Operation {
        dot_path,
        request: RequestKind::Custom(build),
        answer,
    }
}

/// The endpoints, in the order the provider declares them.
static OPERATIONS: [Operation; 112] = [
    // Buckets.
    custom(
        "buckets.list",
        bucket_request::list,
        bucket_answer::list_buckets,
    ),
    custom(
        "buckets.listDirectory",
        express::list_directory,
        bucket_answer::list_directory_buckets,
    ),
    custom(
        "buckets.create",
        bucket_request::create,
        bucket_answer::created,
    ),
    custom(
        "buckets.createSession",
        express::create_session,
        bucket_answer::create_session,
    ),
    bucket(
        "buckets.del",
        "DELETE",
        "",
        SubQuery::None,
        bucket_answer::headers_only,
    ),
    bucket(
        "buckets.head",
        "HEAD",
        "",
        SubQuery::None,
        bucket_answer::head,
    ),
    get_parsed("buckets.location", "?location", bucket_answer::location),
    get_parsed(
        "buckets.getVersioning",
        "?versioning",
        bucket_answer::versioning,
    ),
    custom(
        "buckets.putVersioning",
        bucket_request::put_versioning,
        object_answer::config,
    ),
    get_parsed(
        "buckets.getObjectLockConfiguration",
        "?object-lock",
        bucket_answer::object_lock_configuration,
    ),
    custom(
        "buckets.putObjectLockConfiguration",
        bucket_request::put_object_lock_configuration,
        bucket_answer::headers_only,
    ),
    get_config("buckets.getCors", "?cors"),
    put_config("buckets.putCors", "?cors"),
    del_config("buckets.delCors", "?cors"),
    get_config("buckets.getLifecycle", "?lifecycle"),
    put_config("buckets.putLifecycle", "?lifecycle"),
    get_config("buckets.getLifecycleLegacy", "?lifecycle"),
    put_config("buckets.putLifecycleLegacy", "?lifecycle"),
    del_config("buckets.delLifecycle", "?lifecycle"),
    get_config("buckets.getEncryption", "?encryption"),
    put_config("buckets.putEncryption", "?encryption"),
    del_config("buckets.delEncryption", "?encryption"),
    get_parsed("buckets.getPolicy", "?policy", bucket_answer::policy),
    custom(
        "buckets.putPolicy",
        bucket_request::put_policy,
        bucket_answer::headers_only,
    ),
    del_config("buckets.delPolicy", "?policy"),
    get_parsed(
        "buckets.getPolicyStatus",
        "?policyStatus",
        bucket_answer::policy_status,
    ),
    get_parsed("buckets.getTagging", "?tagging", bucket_answer::tagging),
    custom(
        "buckets.putTagging",
        bucket_request::put_tagging,
        bucket_answer::headers_only,
    ),
    del_config("buckets.delTagging", "?tagging"),
    get_config("buckets.getPublicAccessBlock", "?publicAccessBlock"),
    put_config("buckets.putPublicAccessBlock", "?publicAccessBlock"),
    del_config("buckets.delPublicAccessBlock", "?publicAccessBlock"),
    get_config("buckets.getOwnershipControls", "?ownershipControls"),
    put_config("buckets.putOwnershipControls", "?ownershipControls"),
    del_config("buckets.delOwnershipControls", "?ownershipControls"),
    get_config("buckets.getWebsite", "?website"),
    put_config("buckets.putWebsite", "?website"),
    del_config("buckets.delWebsite", "?website"),
    get_config("buckets.getLogging", "?logging"),
    put_config("buckets.putLogging", "?logging"),
    get_config("buckets.getNotification", "?notification"),
    put_config("buckets.putNotification", "?notification"),
    get_config("buckets.getNotificationLegacy", "?notification"),
    put_config("buckets.putNotificationLegacy", "?notification"),
    get_config("buckets.getReplication", "?replication"),
    put_config("buckets.putReplication", "?replication"),
    del_config("buckets.delReplication", "?replication"),
    get_parsed(
        "buckets.getRequestPayment",
        "?requestPayment",
        bucket_answer::request_payment,
    ),
    custom(
        "buckets.putRequestPayment",
        bucket_request::put_request_payment,
        bucket_answer::headers_only,
    ),
    get_parsed("buckets.getAbac", "?abac", bucket_answer::status_config),
    put_config("buckets.putAbac", "?abac"),
    custom(
        "buckets.getAccelerateConfiguration",
        bucket_request::get_accelerate_configuration,
        bucket_answer::status_config,
    ),
    put_config("buckets.putAccelerateConfiguration", "?accelerate"),
    get_parsed("buckets.getAcl", "?acl", bucket_answer::acl),
    custom(
        "buckets.putAcl",
        bucket_request::put_acl,
        bucket_answer::headers_only,
    ),
    send_config(
        "buckets.createMetadataConfiguration",
        "POST",
        "?metadataConfiguration",
        SubQuery::None,
    ),
    get_config("buckets.getMetadataConfiguration", "?metadataConfiguration"),
    del_config("buckets.delMetadataConfiguration", "?metadataConfiguration"),
    send_config(
        "buckets.createMetadataTableConfiguration",
        "POST",
        "?metadataTable",
        SubQuery::None,
    ),
    get_config("buckets.getMetadataTableConfiguration", "?metadataTable"),
    del_config("buckets.delMetadataTableConfiguration", "?metadataTable"),
    put_config(
        "buckets.updateMetadataInventoryTable",
        "?metadataInventoryTable",
    ),
    put_config(
        "buckets.updateMetadataJournalTable",
        "?metadataJournalTable",
    ),
    list_items("buckets.listIntelligentTiering", "?intelligent-tiering"),
    get_item("buckets.getIntelligentTiering", "?intelligent-tiering"),
    put_item("buckets.putIntelligentTiering", "?intelligent-tiering"),
    del_item("buckets.delIntelligentTiering", "?intelligent-tiering"),
    list_items("buckets.listMetrics", "?metrics"),
    get_item("buckets.getMetrics", "?metrics"),
    put_item("buckets.putMetrics", "?metrics"),
    del_item("buckets.delMetrics", "?metrics"),
    list_items("buckets.listInventory", "?inventory"),
    get_item("buckets.getInventory", "?inventory"),
    put_item("buckets.putInventory", "?inventory"),
    del_item("buckets.delInventory", "?inventory"),
    list_items("buckets.listAnalytics", "?analytics"),
    get_item("buckets.getAnalytics", "?analytics"),
    put_item("buckets.putAnalytics", "?analytics"),
    del_item("buckets.delAnalytics", "?analytics"),
    // Objects.
    custom(
        "objects.listLegacy",
        object_request::list_legacy,
        object_answer::list_legacy,
    ),
    custom("objects.list", object_request::list, object_answer::list_v2),
    custom(
        "objects.listVersions",
        object_request::list_versions,
        object_answer::list_versions,
    ),
    custom("objects.put", object_request::put, object_answer::put),
    custom("objects.copy", object_request::copy, object_answer::copy),
    custom("objects.rename", express::rename, object_answer::config),
    custom(
        "objects.createMultipartUpload",
        multipart::create,
        object_answer::multipart_created,
    ),
    custom(
        "objects.uploadPart",
        multipart::upload_part,
        object_answer::part_uploaded,
    ),
    custom(
        "objects.uploadPartCopy",
        multipart::upload_part_copy,
        object_answer::part_copied,
    ),
    custom(
        "objects.completeMultipartUpload",
        multipart::complete,
        object_answer::multipart_completed,
    ),
    custom(
        "objects.abortMultipartUpload",
        multipart::abort,
        object_answer::config,
    ),
    custom(
        "objects.listParts",
        multipart::list_parts,
        object_answer::list_parts,
    ),
    custom(
        "objects.listMultipartUploads",
        multipart::list_uploads,
        object_answer::list_multipart_uploads,
    ),
    custom("objects.get", object_request::get, object_answer::get),
    custom(
        "objects.getStream",
        object_request::get,
        object_answer::get_stream,
    ),
    custom("objects.head", object_request::head, object_answer::head),
    custom("objects.del", object_request::del, object_answer::deleted),
    custom(
        "objects.delMany",
        object_request::del_many,
        object_answer::deleted_many,
    ),
    object(
        "objects.getTagging",
        "GET",
        "tagging",
        false,
        object_answer::tagging,
    ),
    custom(
        "objects.putTagging",
        object_request::put_tagging,
        object_answer::version_only,
    ),
    object(
        "objects.delTagging",
        "DELETE",
        "tagging",
        false,
        object_answer::version_only,
    ),
    object("objects.getAcl", "GET", "acl", true, object_answer::acl),
    custom(
        "objects.putAcl",
        object_request::put_acl,
        object_answer::config,
    ),
    custom(
        "objects.getAttributes",
        object_request::get_attributes,
        object_answer::attributes,
    ),
    custom(
        "objects.restore",
        object_request::restore,
        object_answer::config,
    ),
    object(
        "objects.getLegalHold",
        "GET",
        "legal-hold",
        true,
        object_answer::legal_hold,
    ),
    custom(
        "objects.putLegalHold",
        object_request::put_legal_hold,
        object_answer::config,
    ),
    object(
        "objects.getRetention",
        "GET",
        "retention",
        true,
        object_answer::retention,
    ),
    custom(
        "objects.putRetention",
        object_request::put_retention,
        object_answer::config,
    ),
    object(
        "objects.getTorrent",
        "GET",
        "torrent",
        true,
        object_answer::config_with_body,
    ),
    custom(
        "objects.selectContent",
        object_request::select_content,
        object_answer::config_with_body,
    ),
    custom(
        "objects.updateEncryption",
        object_request::update_encryption,
        object_answer::config,
    ),
    // Object Lambda.
    custom(
        "objectLambda.writeGetObjectResponse",
        lambda::write_get_object_response,
        object_answer::config,
    ),
];

/// The operation behind a dot path, when this driver has one.
pub fn find(dot_path: &str) -> Option<&'static Operation> {
    OPERATIONS
        .iter()
        .find(|operation| operation.dot_path == dot_path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn every_dot_path_is_listed_once() {
        let names: HashSet<&str> = OPERATIONS
            .iter()
            .map(|operation| operation.dot_path)
            .collect();
        assert_eq!(names.len(), OPERATIONS.len());
        assert!(find("buckets.getCors").is_some());
        assert!(find("objectLambda.writeGetObjectResponse").is_some());
        assert!(find("presign.getObject").is_none());
        assert!(find("buckets.nope").is_none());
    }
}
