//! What the object and multipart endpoints return: each function is one
//! `parse…` of the TypeScript, or the object literal an endpoint builds from
//! the answer's headers.

use serde_json::Value;

use super::answer::{
    array_buffer, body_stream, checksums_from_headers, checksums_from_xml, common_prefixes,
    each_block, object_config, object_xml_config, owner_of, tag_set, Answer, Record,
};
use super::bucket_answers::acl_grants;
use super::js;
use super::xml_read::{bool_of, first_block, number_of, text_of, texts_of};

/// `parseObjectSummary(block)`: one `Contents` entry of a listing.
fn object_summary(block: &str) -> Value {
    Record::new()
        .text_or_empty("key", text_of(block, "Key"))
        .text("lastModified", text_of(block, "LastModified"))
        .text("eTag", text_of(block, "ETag"))
        .number("size", number_of(block, "Size"))
        .text("storageClass", text_of(block, "StorageClass"))
        .field("owner", owner_of(block, "Owner"))
        .build()
}

/// `parseListObjectsV2(xml)`.
pub fn list_v2(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .text("name", text_of(&xml, "Name"))
        .text("prefix", text_of(&xml, "Prefix"))
        .text("delimiter", text_of(&xml, "Delimiter"))
        .number("keyCount", number_of(&xml, "KeyCount"))
        .number("maxKeys", number_of(&xml, "MaxKeys"))
        .value(
            "isTruncated",
            Value::Bool(bool_of(&xml, "IsTruncated").unwrap_or(false)),
        )
        .text(
            "nextContinuationToken",
            text_of(&xml, "NextContinuationToken"),
        )
        .value("contents", each_block(&xml, "Contents", object_summary))
        .value("commonPrefixes", common_prefixes(&xml))
        .value("rawXml", Value::String(xml))
        .build()
}

/// `parseListObjects(xml, headers)`.
pub fn list_legacy(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .text("name", text_of(&xml, "Name"))
        .text("prefix", text_of(&xml, "Prefix"))
        .text("delimiter", text_of(&xml, "Delimiter"))
        .text("marker", text_of(&xml, "Marker"))
        .text("nextMarker", text_of(&xml, "NextMarker"))
        .number("maxKeys", number_of(&xml, "MaxKeys"))
        .text("encodingType", text_of(&xml, "EncodingType"))
        .value(
            "isTruncated",
            Value::Bool(bool_of(&xml, "IsTruncated").unwrap_or(false)),
        )
        .value("contents", each_block(&xml, "Contents", object_summary))
        .value("commonPrefixes", common_prefixes(&xml))
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("rawXml", Value::String(xml))
        .build()
}

/// `parseRestoreStatus(block)`.
fn restore_status(block: &str) -> Value {
    Record::new()
        .flag("isRestoreInProgress", bool_of(block, "IsRestoreInProgress"))
        .text("restoreExpiryDate", text_of(block, "RestoreExpiryDate"))
        .build()
}

/// One `Version` of a version listing.
fn object_version(block: &str) -> Value {
    let restore = first_block(block, "RestoreStatus")
        .filter(|status| !status.is_empty())
        .map(restore_status);
    checksums_from_xml(block)
        .text_or_empty("key", text_of(block, "Key"))
        .text("versionId", text_of(block, "VersionId"))
        .flag("isLatest", bool_of(block, "IsLatest"))
        .text("lastModified", text_of(block, "LastModified"))
        .text("eTag", text_of(block, "ETag"))
        .number("size", number_of(block, "Size"))
        .text("storageClass", text_of(block, "StorageClass"))
        .field("owner", owner_of(block, "Owner"))
        .field("restoreStatus", restore)
        .build()
}

/// One `DeleteMarker` of a version listing.
fn delete_marker(block: &str) -> Value {
    Record::new()
        .text_or_empty("key", text_of(block, "Key"))
        .text("versionId", text_of(block, "VersionId"))
        .flag("isLatest", bool_of(block, "IsLatest"))
        .text("lastModified", text_of(block, "LastModified"))
        .field("owner", owner_of(block, "Owner"))
        .build()
}

/// `parseListObjectVersions(xml, headers)`.
pub fn list_versions(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .text("name", text_of(&xml, "Name"))
        .text("prefix", text_of(&xml, "Prefix"))
        .text("delimiter", text_of(&xml, "Delimiter"))
        .text("keyMarker", text_of(&xml, "KeyMarker"))
        .text("versionIdMarker", text_of(&xml, "VersionIdMarker"))
        .text("nextKeyMarker", text_of(&xml, "NextKeyMarker"))
        .text("nextVersionIdMarker", text_of(&xml, "NextVersionIdMarker"))
        .number("maxKeys", number_of(&xml, "MaxKeys"))
        .text("encodingType", text_of(&xml, "EncodingType"))
        .value(
            "isTruncated",
            Value::Bool(bool_of(&xml, "IsTruncated").unwrap_or(false)),
        )
        .value("versions", each_block(&xml, "Version", object_version))
        .value(
            "deleteMarkers",
            each_block(&xml, "DeleteMarker", delete_marker),
        )
        .value("commonPrefixes", common_prefixes(&xml))
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("rawXml", Value::String(xml))
        .build()
}

/// What `objects.put` returns.
pub fn put(answer: &Answer) -> Value {
    let headers = &answer.headers;
    Record::new()
        .field("eTag", headers.text("etag"))
        .field("versionId", headers.text("x-amz-version-id"))
        .field(
            "serverSideEncryption",
            headers.text("x-amz-server-side-encryption"),
        )
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .build()
}

/// `parseCopyObject(xml, headers)`. Its checksum fields keep their own
/// order, which is not the order of the shared checksum list.
pub fn copy(answer: &Answer) -> Value {
    let xml = answer.text();
    let headers = &answer.headers;
    Record::new()
        .text("eTag", text_of(&xml, "ETag"))
        .text("lastModified", text_of(&xml, "LastModified"))
        .text("checksumCRC32", text_of(&xml, "ChecksumCRC32"))
        .text("checksumCRC32C", text_of(&xml, "ChecksumCRC32C"))
        .text("checksumCRC64NVME", text_of(&xml, "ChecksumCRC64NVME"))
        .text("checksumSHA1", text_of(&xml, "ChecksumSHA1"))
        .text("checksumSHA256", text_of(&xml, "ChecksumSHA256"))
        .text("checksumSHA512", text_of(&xml, "ChecksumSHA512"))
        .text("checksumMD5", text_of(&xml, "ChecksumMD5"))
        .text("checksumType", text_of(&xml, "ChecksumType"))
        .field("versionId", headers.text("x-amz-version-id"))
        .field(
            "copySourceVersionId",
            headers.text("x-amz-copy-source-version-id"),
        )
        .field(
            "serverSideEncryption",
            headers.text("x-amz-server-side-encryption"),
        )
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .value("rawXml", Value::String(xml))
        .build()
}

/// `objectHeaders(res)`: what a GET or HEAD of an object says in headers.
fn object_headers(answer: &Answer) -> Record {
    let headers = &answer.headers;
    Record::new()
        .field("acceptRanges", headers.text("accept-ranges"))
        .field("cacheControl", headers.text("cache-control"))
        .field("contentDisposition", headers.text("content-disposition"))
        .field("contentEncoding", headers.text("content-encoding"))
        .field("contentLanguage", headers.text("content-language"))
        .field("contentLength", headers.number("content-length"))
        .field("contentRange", headers.text("content-range"))
        .field("contentType", headers.text("content-type"))
        .field("eTag", headers.text("etag"))
        .field("expires", headers.text("expires"))
        .field("lastModified", headers.text("last-modified"))
        .field("storageClass", headers.text("x-amz-storage-class"))
        .field("versionId", headers.text("x-amz-version-id"))
        .value("metadata", headers.metadata())
        .value("headers", headers.collect())
}

/// What `objects.head` returns.
pub fn head(answer: &Answer) -> Value {
    object_headers(answer).build()
}

/// What `objects.get` returns: the headers and the whole body.
pub fn get(answer: &Answer) -> Value {
    object_headers(answer)
        .value("body", array_buffer(answer.bytes()))
        .build()
}

/// What `objects.getStream` returns: the headers and the body as a stream.
pub fn get_stream(answer: &Answer) -> Value {
    object_headers(answer)
        .value("body", body_stream(answer))
        .build()
}

/// What `objects.del` returns.
pub fn deleted(answer: &Answer) -> Value {
    let headers = &answer.headers;
    Record::new()
        .field("deleteMarker", headers.boolean("x-amz-delete-marker"))
        .field("versionId", headers.text("x-amz-version-id"))
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .build()
}

/// One `Deleted` entry of a `DeleteObjects` answer.
fn deleted_entry(block: &str) -> Value {
    Record::new()
        .text_or_empty("key", text_of(block, "Key"))
        .text("versionId", text_of(block, "VersionId"))
        .flag("deleteMarker", bool_of(block, "DeleteMarker"))
        .text(
            "deleteMarkerVersionId",
            text_of(block, "DeleteMarkerVersionId"),
        )
        .build()
}

/// One `Error` entry of a `DeleteObjects` answer.
fn delete_error(block: &str) -> Value {
    Record::new()
        .text_or_empty("key", text_of(block, "Key"))
        .text("versionId", text_of(block, "VersionId"))
        .text("code", text_of(block, "Code"))
        .text("message", text_of(block, "Message"))
        .build()
}

/// `parseDeleteObjects(xml, headers)`.
pub fn deleted_many(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .value("deleted", each_block(&xml, "Deleted", deleted_entry))
        .value("errors", each_block(&xml, "Error", delete_error))
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("rawXml", Value::String(xml))
        .build()
}

/// `parseObjectTagging(xml, headers)`.
pub fn tagging(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .value("tagSet", tag_set(&xml))
        .field("versionId", answer.headers.text("x-amz-version-id"))
        .value("rawXml", Value::String(xml))
        .build()
}

/// `{ versionId }`: what writing or deleting an object's tags returns.
pub fn version_only(answer: &Answer) -> Value {
    Record::new()
        .field("versionId", answer.headers.text("x-amz-version-id"))
        .build()
}

/// `objectConfigResponse(res)`: the request charge and the headers.
pub fn config(answer: &Answer) -> Value {
    object_config(answer).build()
}

/// `{ ...objectConfigResponse(res), body }`: a torrent file or the event
/// stream of a select, as bytes.
pub fn config_with_body(answer: &Answer) -> Value {
    object_config(answer)
        .value("body", array_buffer(answer.bytes()))
        .build()
}

/// `parseObjectAcl(xml, headers)`.
pub fn acl(answer: &Answer) -> Value {
    let xml = answer.text();
    object_xml_config(answer, &xml)
        .field("owner", owner_of(&xml, "Owner"))
        .value("grants", acl_grants(&xml))
        .build()
}

/// `parseObjectAttributes(xml, headers)`. `objectParts` is the raw content
/// of the element, not a parsed list.
pub fn attributes(answer: &Answer) -> Value {
    let xml = answer.text();
    let headers = &answer.headers;
    let object_parts = first_block(&xml, "ObjectParts").map(str::to_string);
    checksums_from_xml(&xml)
        .field("deleteMarker", headers.boolean("x-amz-delete-marker"))
        .text("eTag", text_of(&xml, "ETag"))
        .field("lastModified", headers.text("last-modified"))
        .text("objectParts", object_parts)
        .number("objectSize", number_of(&xml, "ObjectSize"))
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .text("storageClass", text_of(&xml, "StorageClass"))
        .field("versionId", headers.text("x-amz-version-id"))
        .value("rawXml", Value::String(xml))
        .value("headers", headers.collect())
        .build()
}

/// `parseObjectLegalHold(xml, headers)`.
pub fn legal_hold(answer: &Answer) -> Value {
    let xml = answer.text();
    object_xml_config(answer, &xml)
        .text("status", text_of(&xml, "Status"))
        .build()
}

/// `parseObjectRetention(xml, headers)`.
pub fn retention(answer: &Answer) -> Value {
    let xml = answer.text();
    object_xml_config(answer, &xml)
        .text("mode", text_of(&xml, "Mode"))
        .text("retainUntilDate", text_of(&xml, "RetainUntilDate"))
        .build()
}

/// `parseCreateMultipartUpload(xml, headers)`.
pub fn multipart_created(answer: &Answer) -> Value {
    let xml = answer.text();
    let headers = &answer.headers;
    checksums_from_headers(headers)
        .text("bucket", text_of(&xml, "Bucket"))
        .text("key", text_of(&xml, "Key"))
        .text_or_empty("uploadId", text_of(&xml, "UploadId"))
        .field("abortDate", headers.text("x-amz-abort-date"))
        .field("abortRuleId", headers.text("x-amz-abort-rule-id"))
        .field(
            "bucketKeyEnabled",
            headers.boolean("x-amz-server-side-encryption-bucket-key-enabled"),
        )
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .field(
            "serverSideEncryption",
            headers.text("x-amz-server-side-encryption"),
        )
        .field(
            "sseKmsKeyId",
            headers.text("x-amz-server-side-encryption-aws-kms-key-id"),
        )
        .value("rawXml", Value::String(xml))
        .build()
}

/// What `objects.uploadPart` returns.
pub fn part_uploaded(answer: &Answer) -> Value {
    let headers = &answer.headers;
    checksums_from_headers(headers)
        .field("eTag", headers.text("etag"))
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .field(
            "serverSideEncryption",
            headers.text("x-amz-server-side-encryption"),
        )
        .field(
            "sseKmsKeyId",
            headers.text("x-amz-server-side-encryption-aws-kms-key-id"),
        )
        .build()
}

/// `parseUploadPartCopy(xml, headers)`.
pub fn part_copied(answer: &Answer) -> Value {
    let xml = answer.text();
    checksums_from_xml(&xml)
        .text("eTag", text_of(&xml, "ETag"))
        .text("lastModified", text_of(&xml, "LastModified"))
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("rawXml", Value::String(xml))
        .build()
}

/// `parseCompleteMultipartUpload(xml, headers)`.
pub fn multipart_completed(answer: &Answer) -> Value {
    let xml = answer.text();
    let headers = &answer.headers;
    checksums_from_xml(&xml)
        .text("location", text_of(&xml, "Location"))
        .text("bucket", text_of(&xml, "Bucket"))
        .text("key", text_of(&xml, "Key"))
        .text("eTag", text_of(&xml, "ETag"))
        .field(
            "bucketKeyEnabled",
            headers.boolean("x-amz-server-side-encryption-bucket-key-enabled"),
        )
        .field("expiration", headers.text("x-amz-expiration"))
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .field(
            "serverSideEncryption",
            headers.text("x-amz-server-side-encryption"),
        )
        .field(
            "sseKmsKeyId",
            headers.text("x-amz-server-side-encryption-aws-kms-key-id"),
        )
        .field("versionId", headers.text("x-amz-version-id"))
        .value("rawXml", Value::String(xml))
        .build()
}

/// One `Part` of a part listing.
fn listed_part(block: &str) -> Value {
    checksums_from_xml(block)
        .value(
            "partNumber",
            js::number_value(number_of(block, "PartNumber").unwrap_or(0.0)),
        )
        .text("lastModified", text_of(block, "LastModified"))
        .text("eTag", text_of(block, "ETag"))
        .number("size", number_of(block, "Size"))
        .build()
}

/// `parseListParts(xml, headers)`.
pub fn list_parts(answer: &Answer) -> Value {
    let xml = answer.text();
    let headers = &answer.headers;
    Record::new()
        .text("bucket", text_of(&xml, "Bucket"))
        .text("key", text_of(&xml, "Key"))
        .text("uploadId", text_of(&xml, "UploadId"))
        .number("partNumberMarker", number_of(&xml, "PartNumberMarker"))
        .number(
            "nextPartNumberMarker",
            number_of(&xml, "NextPartNumberMarker"),
        )
        .number("maxParts", number_of(&xml, "MaxParts"))
        .value(
            "isTruncated",
            Value::Bool(bool_of(&xml, "IsTruncated").unwrap_or(false)),
        )
        .field("initiator", owner_of(&xml, "Initiator"))
        .field("owner", owner_of(&xml, "Owner"))
        .text("storageClass", text_of(&xml, "StorageClass"))
        .field("abortDate", headers.text("x-amz-abort-date"))
        .field("abortRuleId", headers.text("x-amz-abort-rule-id"))
        .field("requestCharged", headers.text("x-amz-request-charged"))
        .value("parts", each_block(&xml, "Part", listed_part))
        .value("rawXml", Value::String(xml))
        .build()
}

/// One `Upload` of a multipart upload listing.
fn listed_upload(block: &str) -> Value {
    let algorithms: Vec<Value> = texts_of(block, "ChecksumAlgorithm")
        .into_iter()
        .map(Value::String)
        .collect();
    Record::new()
        .text_or_empty("key", text_of(block, "Key"))
        .text_or_empty("uploadId", text_of(block, "UploadId"))
        .text("initiated", text_of(block, "Initiated"))
        .field("initiator", owner_of(block, "Initiator"))
        .field("owner", owner_of(block, "Owner"))
        .text("storageClass", text_of(block, "StorageClass"))
        .value("checksumAlgorithms", Value::Array(algorithms))
        .text("checksumType", text_of(block, "ChecksumType"))
        .build()
}

/// `parseListMultipartUploads(xml, headers)`.
pub fn list_multipart_uploads(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .text("bucket", text_of(&xml, "Bucket"))
        .text("keyMarker", text_of(&xml, "KeyMarker"))
        .text("uploadIdMarker", text_of(&xml, "UploadIdMarker"))
        .text("nextKeyMarker", text_of(&xml, "NextKeyMarker"))
        .text("nextUploadIdMarker", text_of(&xml, "NextUploadIdMarker"))
        .text("delimiter", text_of(&xml, "Delimiter"))
        .text("prefix", text_of(&xml, "Prefix"))
        .text("encodingType", text_of(&xml, "EncodingType"))
        .number("maxUploads", number_of(&xml, "MaxUploads"))
        .value(
            "isTruncated",
            Value::Bool(bool_of(&xml, "IsTruncated").unwrap_or(false)),
        )
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("uploads", each_block(&xml, "Upload", listed_upload))
        .value("commonPrefixes", common_prefixes(&xml))
        .value("rawXml", Value::String(xml))
        .build()
}
