//! What the bucket endpoints return: each function is one `parse…` of the
//! TypeScript, property for property.

use serde_json::Value;

use super::answer::{bucket_xml_config, each_block, owner_of, tag_set, Answer, Record};
use super::xml_read::{blocks_of, bool_of, first_block, grantee_type, text_of};

/// One bucket of `ListBuckets`.
fn bucket_entry(block: &str) -> Value {
    Record::new()
        .text_or_empty("name", text_of(block, "Name"))
        .text("creationDate", text_of(block, "CreationDate"))
        .build()
}

/// `parseListBuckets(xml)`.
pub fn list_buckets(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .value("buckets", each_block(&xml, "Bucket", bucket_entry))
        .field("owner", owner_of(&xml, "Owner"))
        .value("rawXml", Value::String(xml))
        .build()
}

/// One bucket of `ListDirectoryBuckets`.
fn directory_bucket_entry(block: &str) -> Value {
    Record::new()
        .text("bucketArn", text_of(block, "BucketArn"))
        .text("bucketRegion", text_of(block, "BucketRegion"))
        .text("creationDate", text_of(block, "CreationDate"))
        .text_or_empty("name", text_of(block, "Name"))
        .build()
}

/// `parseListDirectoryBuckets(xml)`.
pub fn list_directory_buckets(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .value(
            "buckets",
            each_block(&xml, "Bucket", directory_bucket_entry),
        )
        .text("continuationToken", text_of(&xml, "ContinuationToken"))
        .value("rawXml", Value::String(xml))
        .build()
}

/// The temporary credentials of `CreateSession`.
fn session_credentials(block: &str) -> Value {
    Record::new()
        .text("accessKeyId", text_of(block, "AccessKeyId"))
        .text("secretAccessKey", text_of(block, "SecretAccessKey"))
        .text("sessionToken", text_of(block, "SessionToken"))
        .text("expiration", text_of(block, "Expiration"))
        .build()
}

/// `parseCreateSession(xml, headers)`.
pub fn create_session(answer: &Answer) -> Value {
    let xml = answer.text();
    let credentials = first_block(&xml, "Credentials")
        .filter(|block| !block.is_empty())
        .map(session_credentials);
    Record::new()
        .field("credentials", credentials)
        .value("rawXml", Value::String(xml))
        .value("headers", answer.headers.collect())
        .build()
}

/// `{ location, headers }`: what `buckets.create` returns.
pub fn created(answer: &Answer) -> Value {
    Record::new()
        .field("location", answer.headers.text("location"))
        .value("headers", answer.headers.collect())
        .build()
}

/// What `buckets.head` returns: where the bucket lives, from its headers.
pub fn head(answer: &Answer) -> Value {
    let headers = &answer.headers;
    Record::new()
        .field("bucketArn", headers.text("x-amz-bucket-arn"))
        .field(
            "bucketLocationType",
            headers.text("x-amz-bucket-location-type"),
        )
        .field(
            "bucketLocationName",
            headers.text("x-amz-bucket-location-name"),
        )
        .field("bucketRegion", headers.text("x-amz-bucket-region"))
        .field(
            "accessPointAlias",
            headers.boolean("x-amz-access-point-alias"),
        )
        .value("headers", headers.collect())
        .build()
}

/// `parseBucketLocation(xml)`: an empty constraint is left out.
pub fn location(answer: &Answer) -> Value {
    let xml = answer.text();
    let constraint = text_of(&xml, "LocationConstraint").filter(|text| !text.is_empty());
    Record::new()
        .text("locationConstraint", constraint)
        .value("rawXml", Value::String(xml))
        .build()
}

/// `parseBucketVersioning(xml)`.
pub fn versioning(answer: &Answer) -> Value {
    let xml = answer.text();
    Record::new()
        .text("status", text_of(&xml, "Status"))
        .text("mfaDelete", text_of(&xml, "MfaDelete"))
        .value("rawXml", Value::String(xml))
        .build()
}

/// `bucketConfigResponse(res)`: the answer's headers and nothing else.
pub fn headers_only(answer: &Answer) -> Value {
    Record::new()
        .value("headers", answer.headers.collect())
        .build()
}

/// `bucketXmlConfigResponse(xml, headers)`: the document as it came.
pub fn xml_config(answer: &Answer) -> Value {
    bucket_xml_config(answer, &answer.text()).build()
}

/// `parseBucketTagging(xml, headers)`.
pub fn tagging(answer: &Answer) -> Value {
    let xml = answer.text();
    bucket_xml_config(answer, &xml)
        .value("tagSet", tag_set(&xml))
        .build()
}

/// `parseBucketRequestPayment(xml, headers)`.
pub fn request_payment(answer: &Answer) -> Value {
    let xml = answer.text();
    bucket_xml_config(answer, &xml)
        .text("payer", text_of(&xml, "Payer"))
        .build()
}

/// `parseBucketAbac` and `parseBucketAccelerateConfiguration`: the document
/// and its `Status`.
pub fn status_config(answer: &Answer) -> Value {
    let xml = answer.text();
    bucket_xml_config(answer, &xml)
        .text("status", text_of(&xml, "Status"))
        .build()
}

/// `parseBucketPolicyStatus(xml, headers)`.
pub fn policy_status(answer: &Answer) -> Value {
    let xml = answer.text();
    bucket_xml_config(answer, &xml)
        .flag("isPublic", bool_of(&xml, "IsPublic"))
        .build()
}

/// `parseBucketPolicy(policy, headers)`: the policy document is JSON text.
pub fn policy(answer: &Answer) -> Value {
    Record::new()
        .value("policy", Value::String(answer.text()))
        .value("headers", answer.headers.collect())
        .build()
}

/// `parseObjectLockConfiguration(xml, headers)`.
pub fn object_lock_configuration(answer: &Answer) -> Value {
    let xml = answer.text();
    bucket_xml_config(answer, &xml)
        .text("objectLockEnabled", text_of(&xml, "ObjectLockEnabled"))
        .build()
}

/// One grant of an access control list. The grantee type is read from the
/// whole grant, as the JavaScript reads it.
fn grant(block: &str) -> Value {
    let grantee_block = first_block(block, "Grantee").unwrap_or("");
    let grantee = Record::new()
        .text("type", grantee_type(block).map(str::to_string))
        .text("id", text_of(grantee_block, "ID"))
        .text("displayName", text_of(grantee_block, "DisplayName"))
        .text("uri", text_of(grantee_block, "URI"))
        .text("emailAddress", text_of(grantee_block, "EmailAddress"))
        .build();
    Record::new()
        .value("grantee", grantee)
        .text("permission", text_of(block, "Permission"))
        .build()
}

/// `parseAclGrants(xml)`.
pub fn acl_grants(xml: &str) -> Value {
    Value::Array(blocks_of(xml, "Grant").into_iter().map(grant).collect())
}

/// `parseBucketAcl(xml, headers)`.
pub fn acl(answer: &Answer) -> Value {
    let xml = answer.text();
    bucket_xml_config(answer, &xml)
        .field("owner", owner_of(&xml, "Owner"))
        .value("grants", acl_grants(&xml))
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::response::HttpResponse;
    use serde_json::json;

    fn response(headers: &[(&str, &str)], body: &str) -> HttpResponse {
        let headers = headers
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect();
        HttpResponse::new(200, headers, body.as_bytes().to_vec())
    }

    fn read(reader: fn(&Answer) -> Value, headers: &[(&str, &str)], body: &str) -> Value {
        let response = response(headers, body);
        reader(&Answer::new(&response))
    }

    #[test]
    fn list_buckets_reads_buckets_and_the_owner() {
        let xml = "<ListAllMyBucketsResult><Owner><ID>o1</ID><DisplayName>me</DisplayName></Owner>\
                   <Buckets><Bucket><Name>a</Name><CreationDate>2024-01-01T00:00:00.000Z</CreationDate>\
                   </Bucket><Bucket><CreationDate>x</CreationDate></Bucket></Buckets>\
                   </ListAllMyBucketsResult>";
        assert_eq!(
            read(list_buckets, &[], xml),
            json!({
                "buckets": [
                    {"name": "a", "creationDate": "2024-01-01T00:00:00.000Z"},
                    {"name": "", "creationDate": "x"},
                ],
                "owner": {"id": "o1", "displayName": "me"},
                "rawXml": xml,
            })
        );
        assert_eq!(
            read(list_buckets, &[], ""),
            json!({"buckets": [], "rawXml": ""})
        );
    }

    #[test]
    fn head_reads_where_the_bucket_lives() {
        assert_eq!(
            read(
                head,
                &[
                    ("x-amz-bucket-region", "eu-west-1"),
                    ("x-amz-access-point-alias", "false"),
                    ("x-amz-bucket-arn", "arn:aws:s3:::b"),
                ],
                ""
            ),
            json!({
                "bucketArn": "arn:aws:s3:::b",
                "bucketRegion": "eu-west-1",
                "accessPointAlias": false,
                "headers": {
                    "x-amz-access-point-alias": "false",
                    "x-amz-bucket-arn": "arn:aws:s3:::b",
                    "x-amz-bucket-region": "eu-west-1",
                },
            })
        );
    }

    #[test]
    fn an_empty_location_constraint_is_left_out() {
        assert_eq!(
            read(
                location,
                &[],
                "<LocationConstraint>eu-west-1</LocationConstraint>"
            ),
            json!({
                "locationConstraint": "eu-west-1",
                "rawXml": "<LocationConstraint>eu-west-1</LocationConstraint>",
            })
        );
        assert_eq!(
            read(location, &[], "<LocationConstraint></LocationConstraint>"),
            json!({"rawXml": "<LocationConstraint></LocationConstraint>"})
        );
    }

    #[test]
    fn session_credentials_need_a_block_with_content() {
        let xml = "<CreateSessionResult><Credentials><SessionToken>t</SessionToken>\
                   <SecretAccessKey>s</SecretAccessKey><AccessKeyId>a</AccessKeyId>\
                   <Expiration>2026-01-02T03:04:05Z</Expiration></Credentials></CreateSessionResult>";
        assert_eq!(
            read(create_session, &[("x-amz-request-id", "r")], xml),
            json!({
                "credentials": {
                    "accessKeyId": "a", "secretAccessKey": "s", "sessionToken": "t",
                    "expiration": "2026-01-02T03:04:05Z",
                },
                "rawXml": xml,
                "headers": {"x-amz-request-id": "r"},
            })
        );
        assert_eq!(
            read(create_session, &[], "<Credentials></Credentials>"),
            json!({"rawXml": "<Credentials></Credentials>", "headers": {}})
        );
    }

    #[test]
    fn an_acl_reads_its_owner_and_grants() {
        let xml = "<AccessControlPolicy><Owner><ID>o</ID></Owner><AccessControlList>\
                   <Grant><Grantee xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" \
                   xsi:type=\"CanonicalUser\"><ID>g1</ID><DisplayName>n</DisplayName></Grantee>\
                   <Permission>FULL_CONTROL</Permission></Grant>\
                   <Grant><Grantee xsi:type=\"Group\"><URI>http://acs.amazonaws.com/groups/global/AllUsers</URI>\
                   </Grantee><Permission>READ</Permission></Grant>\
                   <Grant><Permission>WRITE</Permission></Grant>\
                   </AccessControlList></AccessControlPolicy>";
        let got = read(acl, &[], xml);
        assert_eq!(got["owner"], json!({"id": "o"}));
        assert_eq!(
            got["grants"],
            json!([
                {
                    "grantee": {"type": "CanonicalUser", "id": "g1", "displayName": "n"},
                    "permission": "FULL_CONTROL",
                },
                {
                    "grantee": {"type": "Group", "uri": "http://acs.amazonaws.com/groups/global/AllUsers"},
                    "permission": "READ",
                },
                {"grantee": {}, "permission": "WRITE"},
            ])
        );
        assert_eq!(got["rawXml"], json!(xml));
    }

    #[test]
    fn config_documents_keep_their_text_and_headers() {
        assert_eq!(
            read(xml_config, &[("ETag", "\"e\"")], "<CORSConfiguration/>"),
            json!({"rawXml": "<CORSConfiguration/>", "headers": {"etag": "\"e\""}})
        );
        assert_eq!(read(headers_only, &[], "ignored"), json!({"headers": {}}));
        assert_eq!(
            read(policy, &[], "{\"Version\":\"2012-10-17\"}"),
            json!({"policy": "{\"Version\":\"2012-10-17\"}", "headers": {}})
        );
        assert_eq!(
            read(
                policy_status,
                &[],
                "<PolicyStatus><IsPublic>TRUE</IsPublic></PolicyStatus>"
            ),
            json!({
                "rawXml": "<PolicyStatus><IsPublic>TRUE</IsPublic></PolicyStatus>",
                "headers": {},
                "isPublic": true,
            })
        );
        assert_eq!(
            read(
                tagging,
                &[],
                "<Tagging><TagSet><Tag><Key>k</Key><Value>v</Value></Tag></TagSet></Tagging>"
            ),
            json!({
                "rawXml": "<Tagging><TagSet><Tag><Key>k</Key><Value>v</Value></Tag></TagSet></Tagging>",
                "headers": {},
                "tagSet": [{"key": "k", "value": "v"}],
            })
        );
    }
}
