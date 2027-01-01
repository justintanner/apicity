//! The XML bodies the provider writes itself.
//!
//! Each is a handful of concatenated strings in the TypeScript, with no
//! validation: a field of the wrong type fails wherever the JavaScript calls
//! a string method on it. Those failures are `TypeError`s thrown before the
//! request is signed, and they keep V8's wording here.

use serde_json::Value;

use super::js::{self, Js};
use crate::error::Result;

/// The namespace of every S3 request document.
const XMLNS: &str = "http://s3.amazonaws.com/doc/2006-03-01/";

/// `xmlEscape(value)`: the five characters XML reserves. The JavaScript
/// calls `value.replace`, so only a string has it.
pub fn escape(value: Js) -> Result<String> {
    let Some(Value::String(text)) = value else {
        return Err(js::type_error(js::not_callable_message(
            value, "value", "replace",
        )));
    };
    Ok(text
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;"))
}

/// `<tag>` + `xmlEscape(value)` + `</tag>`.
fn element(tag: &str, value: Js) -> Result<String> {
    Ok(format!("<{tag}>{}</{tag}>", escape(value)?))
}

/// `<tag>${xmlEscape(value ?? "")}</tag>`, or nothing when the value is
/// `undefined`: how the list bodies write an optional field.
fn optional_element(tag: &str, value: Js) -> Result<String> {
    match value {
        None => Ok(String::new()),
        Some(Value::Null) => Ok(format!("<{tag}></{tag}>")),
        Some(_) => element(tag, value),
    }
}

/// The document `<root xmlns="…">` + `content` + `</root>`.
fn document(root: &str, content: &str) -> String {
    format!("<{root} xmlns=\"{XMLNS}\">{content}</{root}>")
}

/// `holder.map(…)`: the items of an array. On anything else `map` is not a
/// function; `expression` is how the source spells the holder.
fn items<'a>(holder: Js<'a>, expression: &str) -> Result<&'a [Value]> {
    match holder {
        Some(Value::Array(items)) => Ok(items),
        other => Err(js::type_error(js::not_callable_message(
            other, expression, "map",
        ))),
    }
}

/// An array item as the holder of properties: reading `first`, the first
/// property the source reads, off `null` throws.
fn holder<'a>(item: &'a Value, first: &str) -> Result<Js<'a>> {
    if item.is_null() {
        return Err(js::cannot_read(Some(item), first));
    }
    Ok(Some(item))
}

/// `createBucketBody(locationConstraint)`: empty without a constraint.
pub fn create_bucket(location_constraint: Js) -> Result<String> {
    if !js::truthy(location_constraint) {
        return Ok(String::new());
    }
    Ok(document(
        "CreateBucketConfiguration",
        &element("LocationConstraint", location_constraint)?,
    ))
}

/// One `<Part>` of a `CompleteMultipartUpload` document.
fn completed_part(part: &Value) -> Result<String> {
    let part = holder(part, "checksumCRC32")?;
    let part_number = Value::String(js::text(js::get(part, "partNumber")));
    let fields: [(&str, Js); 8] = [
        ("ChecksumCRC32", js::get(part, "checksumCRC32")),
        ("ChecksumCRC32C", js::get(part, "checksumCRC32C")),
        ("ChecksumCRC64NVME", js::get(part, "checksumCRC64NVME")),
        ("ChecksumSHA1", js::get(part, "checksumSHA1")),
        ("ChecksumSHA256", js::get(part, "checksumSHA256")),
        ("ChecksumSHA512", js::get(part, "checksumSHA512")),
        ("ETag", js::get(part, "eTag")),
        ("PartNumber", Some(&part_number)),
    ];
    let mut out = String::from("<Part>");
    for (tag, value) in fields {
        out.push_str(&optional_element(tag, value)?);
    }
    out.push_str("</Part>");
    Ok(out)
}

/// `createCompleteMultipartUploadBody(parts)`.
pub fn complete_multipart_upload(parts: Js) -> Result<String> {
    let mut content = String::new();
    for part in items(parts, "parts")? {
        content.push_str(&completed_part(part)?);
    }
    Ok(document("CompleteMultipartUpload", &content))
}

/// One `<Object>` of a `Delete` document.
fn deleted_object(object: &Value) -> Result<String> {
    let object = holder(object, "eTag")?;
    let size = js::get(object, "size").map(|size| Value::String(js::text(Some(size))));
    let fields: [(&str, Js); 5] = [
        ("ETag", js::get(object, "eTag")),
        ("Key", js::get(object, "key")),
        ("LastModifiedTime", js::get(object, "lastModifiedTime")),
        ("Size", size.as_ref()),
        ("VersionId", js::get(object, "versionId")),
    ];
    let mut out = String::from("<Object>");
    for (tag, value) in fields {
        out.push_str(&optional_element(tag, value)?);
    }
    out.push_str("</Object>");
    Ok(out)
}

/// `createDeleteObjectsBody(req)`.
pub fn delete_objects(req: Js) -> Result<String> {
    let mut content = String::new();
    for object in items(js::get(req, "objects"), "req.objects")? {
        content.push_str(&deleted_object(object)?);
    }
    if let Some(quiet) = js::get(req, "quiet") {
        content.push_str(&format!("<Quiet>{}</Quiet>", js::text(Some(quiet))));
    }
    Ok(document("Delete", &content))
}

/// `<tag>…</tag>` when the value is truthy, else nothing.
fn truthy_element(tag: &str, value: Js) -> Result<String> {
    if !js::truthy(value) {
        return Ok(String::new());
    }
    element(tag, value)
}

/// `createBucketVersioningBody(req)`.
pub fn bucket_versioning(req: Js) -> Result<String> {
    let status = truthy_element("Status", js::get(req, "status"))?;
    let mfa_delete = truthy_element("MfaDelete", js::get(req, "mfaDelete"))?;
    Ok(document(
        "VersioningConfiguration",
        &format!("{status}{mfa_delete}"),
    ))
}

/// One `<Tag>` of a `Tagging` document.
fn tag(tag: &Value) -> Result<String> {
    let tag = holder(tag, "key")?;
    Ok(format!(
        "<Tag>{}{}</Tag>",
        element("Key", js::get(tag, "key"))?,
        element("Value", js::get(tag, "value"))?
    ))
}

/// `createTaggingBody(tagSet)`.
pub fn tagging(tag_set: Js) -> Result<String> {
    let mut tags = String::new();
    for item in items(tag_set, "tagSet")? {
        tags.push_str(&tag(item)?);
    }
    Ok(document("Tagging", &format!("<TagSet>{tags}</TagSet>")))
}

/// `createRequestPaymentBody(req)`.
pub fn request_payment(req: Js) -> Result<String> {
    Ok(document(
        "RequestPaymentConfiguration",
        &element("Payer", js::get(req, "payer"))?,
    ))
}

/// `createLegalHoldBody(req)`.
pub fn legal_hold(req: Js) -> Result<String> {
    Ok(document(
        "LegalHold",
        &element("Status", js::get(req, "status"))?,
    ))
}

/// `createRetentionBody(req)`.
pub fn retention(req: Js) -> Result<String> {
    let mode = element("Mode", js::get(req, "mode"))?;
    let retain_until = element("RetainUntilDate", js::get(req, "retainUntilDate"))?;
    Ok(document("Retention", &format!("{mode}{retain_until}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn message(result: Result<String>) -> String {
        let error = result.unwrap_err();
        assert_eq!(error.name.as_deref(), Some("TypeError"));
        error.message
    }

    #[test]
    fn escaping_covers_the_five_reserved_characters() {
        assert_eq!(
            escape(Some(&json!("a&b<c>d\"e'f &amp;"))).unwrap(),
            "a&amp;b&lt;c&gt;d&quot;e&apos;f &amp;amp;"
        );
        assert_eq!(
            message(escape(Some(&json!(5)))),
            "value.replace is not a function"
        );
        assert_eq!(
            message(escape(None)),
            "Cannot read properties of undefined (reading 'replace')"
        );
        assert_eq!(
            message(escape(Some(&json!(null)))),
            "Cannot read properties of null (reading 'replace')"
        );
    }

    #[test]
    fn a_bucket_body_exists_only_with_a_constraint() {
        assert_eq!(create_bucket(None).unwrap(), "");
        assert_eq!(create_bucket(Some(&json!(""))).unwrap(), "");
        assert_eq!(
            create_bucket(Some(&json!("eu-west-1"))).unwrap(),
            "<CreateBucketConfiguration xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             <LocationConstraint>eu-west-1</LocationConstraint></CreateBucketConfiguration>"
        );
        assert_eq!(
            message(create_bucket(Some(&json!(5)))),
            "value.replace is not a function"
        );
    }

    #[test]
    fn completed_parts_list_their_defined_fields_in_order() {
        let parts = json!([
            {"partNumber": 1, "eTag": "\"a&b\"", "checksumSHA256": "sha"},
            {"partNumber": 2, "eTag": null, "checksumCRC32": "crc"},
            {},
        ]);
        assert_eq!(
            complete_multipart_upload(Some(&parts)).unwrap(),
            "<CompleteMultipartUpload xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             <Part><ChecksumSHA256>sha</ChecksumSHA256><ETag>&quot;a&amp;b&quot;</ETag>\
             <PartNumber>1</PartNumber></Part>\
             <Part><ChecksumCRC32>crc</ChecksumCRC32><ETag></ETag><PartNumber>2</PartNumber></Part>\
             <Part><PartNumber>undefined</PartNumber></Part>\
             </CompleteMultipartUpload>"
        );
        assert_eq!(
            complete_multipart_upload(Some(&json!([]))).unwrap(),
            "<CompleteMultipartUpload xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             </CompleteMultipartUpload>"
        );
    }

    #[test]
    fn parts_of_the_wrong_shape_fail_like_javascript() {
        assert_eq!(
            message(complete_multipart_upload(None)),
            "Cannot read properties of undefined (reading 'map')"
        );
        assert_eq!(
            message(complete_multipart_upload(Some(&json!("x")))),
            "parts.map is not a function"
        );
        assert_eq!(
            message(complete_multipart_upload(Some(&json!([null])))),
            "Cannot read properties of null (reading 'checksumCRC32')"
        );
        assert_eq!(
            message(complete_multipart_upload(Some(&json!([{"eTag": 5}])))),
            "value.replace is not a function"
        );
    }

    #[test]
    fn delete_bodies_list_objects_then_quiet() {
        let req = json!({
            "objects": [
                {"key": "a<b", "versionId": "v1", "size": 12, "eTag": "e", "lastModifiedTime": "t"},
                {"key": "c"},
            ],
            "quiet": false,
        });
        assert_eq!(
            delete_objects(Some(&req)).unwrap(),
            "<Delete xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             <Object><ETag>e</ETag><Key>a&lt;b</Key><LastModifiedTime>t</LastModifiedTime>\
             <Size>12</Size><VersionId>v1</VersionId></Object>\
             <Object><Key>c</Key></Object><Quiet>false</Quiet></Delete>"
        );
        assert_eq!(
            delete_objects(Some(&json!({"objects": []}))).unwrap(),
            "<Delete xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\"></Delete>"
        );
        assert_eq!(
            message(delete_objects(Some(&json!({})))),
            "Cannot read properties of undefined (reading 'map')"
        );
        assert_eq!(
            message(delete_objects(Some(&json!({"objects": 5})))),
            "req.objects.map is not a function"
        );
        assert_eq!(
            message(delete_objects(Some(&json!({"objects": [null]})))),
            "Cannot read properties of null (reading 'eTag')"
        );
    }

    #[test]
    fn versioning_bodies_write_only_truthy_fields() {
        assert_eq!(
            bucket_versioning(Some(&json!({"status": "Enabled", "mfaDelete": "Disabled"})))
                .unwrap(),
            "<VersioningConfiguration xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             <Status>Enabled</Status><MfaDelete>Disabled</MfaDelete></VersioningConfiguration>"
        );
        assert_eq!(
            bucket_versioning(Some(&json!({"status": ""}))).unwrap(),
            "<VersioningConfiguration xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             </VersioningConfiguration>"
        );
    }

    #[test]
    fn tagging_bodies_escape_keys_and_values() {
        let tags = json!([{"key": "env", "value": "a&b"}, {"key": "k'", "value": ""}]);
        assert_eq!(
            tagging(Some(&tags)).unwrap(),
            "<Tagging xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\"><TagSet>\
             <Tag><Key>env</Key><Value>a&amp;b</Value></Tag>\
             <Tag><Key>k&apos;</Key><Value></Value></Tag></TagSet></Tagging>"
        );
        assert_eq!(
            message(tagging(Some(&json!({})))),
            "tagSet.map is not a function"
        );
        assert_eq!(
            message(tagging(Some(&json!([null])))),
            "Cannot read properties of null (reading 'key')"
        );
        assert_eq!(
            message(tagging(Some(&json!([{"key": "k"}])))),
            "Cannot read properties of undefined (reading 'replace')"
        );
    }

    #[test]
    fn single_field_documents() {
        assert_eq!(
            request_payment(Some(&json!({"payer": "Requester"}))).unwrap(),
            "<RequestPaymentConfiguration xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             <Payer>Requester</Payer></RequestPaymentConfiguration>"
        );
        assert_eq!(
            legal_hold(Some(&json!({"status": "ON"}))).unwrap(),
            "<LegalHold xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">\
             <Status>ON</Status></LegalHold>"
        );
        assert_eq!(
            retention(Some(
                &json!({"mode": "GOVERNANCE", "retainUntilDate": "2030-01-01T00:00:00Z"})
            ))
            .unwrap(),
            "<Retention xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\"><Mode>GOVERNANCE</Mode>\
             <RetainUntilDate>2030-01-01T00:00:00Z</RetainUntilDate></Retention>"
        );
        assert_eq!(
            message(retention(Some(&json!({"mode": "GOVERNANCE"})))),
            "Cannot read properties of undefined (reading 'replace')"
        );
    }
}
