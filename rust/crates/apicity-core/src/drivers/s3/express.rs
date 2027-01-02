//! S3 Express One Zone: the two endpoints that talk to a directory bucket's
//! own zonal host, and the control-plane listing of such buckets.
//!
//! A directory bucket is named `…--<zone-id>--x-s3`, and its endpoint is
//! `s3express-<zone-id>.<region>.amazonaws.com`. Requests to it are signed
//! for the `s3express` service.

use serde_json::Value;

use super::fault::local_error;
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::options::Options;
use super::request_parts::{request, set_truthy};
use super::send::RequestPlan;
use super::uri::{aws_encode_value, build_query, encode_key};
use crate::error::Result;

/// The service directory-bucket requests are signed for.
const SERVICE: &str = "s3express";

/// What ends the name of every directory bucket, after its zone id.
const NAME_SUFFIX: &str = "--x-s3";

const NO_ZONE_MESSAGE: &str = "S3 Express directory bucket names must end with --zone-id--x-s3 \
                               when no endpoint override is configured.";

fn is_zone_char(ch: char) -> bool {
    ch.is_ascii_alphanumeric() || ch == '-'
}

/// What `/--([a-z0-9-]+)--x-s3$/i` captures in `name`: the text between the
/// leftmost `--` that only zone characters follow and the closing suffix.
fn zone_of(name: &str) -> Option<&str> {
    let split = name.len().checked_sub(NAME_SUFFIX.len())?;
    let (head, suffix) = name.split_at_checked(split)?;
    if !suffix.eq_ignore_ascii_case(NAME_SUFFIX) {
        return None;
    }
    let tail_start = head
        .char_indices()
        .rev()
        .find(|(_, ch)| !is_zone_char(*ch))
        .map_or(0, |(index, ch)| index + ch.len_utf8());
    let dashes = head[tail_start..].find("--")?;
    let zone = &head[tail_start + dashes + 2..];
    (!zone.is_empty()).then_some(zone)
}

/// `directoryBucketZoneId(bucket)`. The JavaScript calls `bucket.match`, so
/// anything but a string is the `TypeError` that call raises.
pub fn zone_id<'a>(bucket: Js<'a>) -> Result<Option<&'a str>> {
    let Some(Value::String(name)) = bucket else {
        return Err(js::type_error(js::not_callable_message(
            bucket, "bucket", "match",
        )));
    };
    Ok(zone_of(name))
}

/// Where a directory-bucket request goes: the endpoint option when one is
/// set, else the bucket's zonal host.
///
/// The TypeScript validates the bucket name only when the endpoint option
/// is falsy, and then still prefers an endpoint that is merely empty; both
/// steps are kept, so an empty endpoint fails later as an invalid URL.
fn zonal_base(options: &Options, bucket: Js) -> Result<String> {
    if options.has_endpoint() {
        return Ok(options.endpoint_option.clone().unwrap_or_default());
    }
    let zone = zone_id(bucket)?.ok_or_else(|| local_error(NO_ZONE_MESSAGE, 400))?;
    match &options.endpoint_option {
        Some(endpoint) => Ok(endpoint.clone()),
        None => Ok(format!(
            "https://s3express-{zone}.{}.amazonaws.com",
            options.region_text()
        )),
    }
}

/// `createSessionHeaders(req)`.
fn session_headers(req: Js) -> HeaderBag {
    let mut headers = HeaderBag::new();
    set_truthy(
        &mut headers,
        req,
        &[
            ("sessionMode", "x-amz-create-session-mode"),
            ("serverSideEncryption", "x-amz-server-side-encryption"),
            ("sseKmsKeyId", "x-amz-server-side-encryption-aws-kms-key-id"),
            (
                "sseKmsEncryptionContext",
                "x-amz-server-side-encryption-context",
            ),
        ],
    );
    headers.set_text_if_defined(
        "x-amz-server-side-encryption-bucket-key-enabled",
        js::get(req, "bucketKeyEnabled"),
    );
    headers
}

/// `renameObjectHeaders(req)`.
fn rename_headers(req: Js) -> Result<HeaderBag> {
    let mut headers = HeaderBag::new();
    let source = encode_key(js::get(req, "sourceKey"))?;
    headers.set_text("x-amz-rename-source", format!("/{source}"));
    set_truthy(
        &mut headers,
        req,
        &[
            ("clientToken", "x-amz-client-token"),
            ("s3SessionToken", "x-amz-s3session-token"),
            ("destinationIfMatch", "If-Match"),
            ("destinationIfModifiedSince", "If-Modified-Since"),
            ("destinationIfNoneMatch", "If-None-Match"),
            ("destinationIfUnmodifiedSince", "If-Unmodified-Since"),
            ("sourceIfMatch", "x-amz-rename-source-if-match"),
            (
                "sourceIfModifiedSince",
                "x-amz-rename-source-if-modified-since",
            ),
            ("sourceIfNoneMatch", "x-amz-rename-source-if-none-match"),
            (
                "sourceIfUnmodifiedSince",
                "x-amz-rename-source-if-unmodified-since",
            ),
        ],
    );
    Ok(headers)
}

/// `buckets.listDirectory`: GET `/` on the region's control endpoint.
pub fn list_directory<'a>(options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let query = build_query(
        &[
            ("continuation-token", js::get(req, "continuationToken")),
            ("max-directory-buckets", js::get(req, "maxDirectoryBuckets")),
        ],
        '?',
    );
    let base = format!(
        "https://s3express-control.{}.amazonaws.com",
        options.region_text()
    );
    Ok(RequestPlan::new("GET", format!("/{query}")).base(base, SERVICE))
}

/// `buckets.createSession`: GET `/{bucket}?session` on the zonal host.
pub fn create_session<'a>(options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let req = request(req, "bucket")?;
    let bucket = js::get(req, "bucket");
    let base = zonal_base(options, bucket)?;
    let path = format!("/{}?session", aws_encode_value(bucket));
    Ok(RequestPlan::new("GET", path)
        .bucket(bucket)
        .base(base, SERVICE)
        .headers(session_headers(req)))
}

/// `objects.rename`: PUT `/{bucket}/{key}?renameObject` on the zonal host.
pub fn rename<'a>(options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let req = request(req, "bucket")?;
    let bucket = js::get(req, "bucket");
    let base = zonal_base(options, bucket)?;
    let key = encode_key(js::get(req, "key"))?;
    let path = format!("/{}/{key}?renameObject", aws_encode_value(bucket));
    Ok(RequestPlan::new("PUT", path)
        .bucket(bucket)
        .base(base, SERVICE)
        .headers(rename_headers(req)?))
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

    /// Each expectation is `name.match(/--([a-z0-9-]+)--x-s3$/i)?.[1]` in
    /// Node 22.
    #[test]
    fn the_zone_id_is_what_the_pattern_captures() {
        let cases: [(&str, Option<&str>); 14] = [
            ("my-bucket--usw2-az1--x-s3", Some("usw2-az1")),
            ("my_bucket--usw2-az1--x-s3", Some("usw2-az1")),
            ("a--b--c--x-s3", Some("b--c")),
            ("a---b--x-s3", Some("-b")),
            ("--a--x-s3", Some("a")),
            ("A--USE1-AZ4--X-S3", Some("USE1-AZ4")),
            ("a--b_c--x-s3", None),
            ("a----x-s3", None),
            ("--x-s3", None),
            ("zz_bucket", None),
            ("a--b--x-s3 ", None),
            ("a--b--x-s3\n", None),
            ("\u{e9}--z1--x-s3", Some("z1")),
            ("a--z\u{e9}--x-s3", None),
        ];
        for (name, want) in cases {
            assert_eq!(zone_of(name), want, "{name:?}");
        }
    }

    #[test]
    fn a_bucket_that_is_not_a_string_fails_like_match() {
        assert_eq!(
            zone_id(None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'match')"
        );
        assert_eq!(
            zone_id(Some(&json!(5))).unwrap_err().message,
            "bucket.match is not a function"
        );
    }

    #[test]
    fn the_zonal_host_comes_from_the_bucket_name() {
        let west = options(json!({"region": "us-west-2"}));
        let req = json!({"bucket": "data--usw2-az1--x-s3", "sessionMode": "ReadOnly", "bucketKeyEnabled": false});
        let plan = create_session(&west, Some(&req)).unwrap();
        assert_eq!(plan.method, "GET");
        assert_eq!(plan.path, "/data--usw2-az1--x-s3?session");
        assert_eq!(
            plan.base_override.as_deref(),
            Some("https://s3express-usw2-az1.us-west-2.amazonaws.com")
        );
        assert_eq!(plan.signing_service, Some("s3express"));
        assert_eq!(plan.bucket, Some(&json!("data--usw2-az1--x-s3")));
        assert_eq!(
            plan.headers.entries(),
            [
                (
                    "x-amz-create-session-mode".to_string(),
                    Some(json!("ReadOnly"))
                ),
                (
                    "x-amz-server-side-encryption-bucket-key-enabled".to_string(),
                    Some(json!("false"))
                ),
            ]
        );
    }

    #[test]
    fn a_name_without_a_zone_is_refused_before_any_request() {
        let west = options(json!({"region": "us-west-2"}));
        for bucket in ["zz_bucket", "a/b?c#d"] {
            let error = create_session(&west, Some(&json!({"bucket": bucket}))).unwrap_err();
            assert_eq!(error.name.as_deref(), Some("S3Error"), "{bucket}");
            assert_eq!(error.status, Some(400), "{bucket}");
            assert_eq!(error.body, Some(Value::Null), "{bucket}");
            assert_eq!(error.message, NO_ZONE_MESSAGE, "{bucket}");
            assert_eq!(
                rename(
                    &west,
                    Some(&json!({"bucket": bucket, "key": bucket, "sourceKey": "key"}))
                )
                .unwrap_err()
                .message,
                NO_ZONE_MESSAGE,
                "{bucket}"
            );
        }
        assert_eq!(
            rename(&west, Some(&json!({"bucket": "zz_bucket", "key": 5})))
                .unwrap_err()
                .message,
            NO_ZONE_MESSAGE
        );
        assert_eq!(
            create_session(&west, None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'bucket')"
        );
    }

    #[test]
    fn an_endpoint_option_replaces_the_zonal_host() {
        let custom =
            options(json!({"region": "us-west-2", "endpoint": "https://express.example/"}));
        let unzoned = json!({"bucket": "zz_bucket"});
        let plan = create_session(&custom, Some(&unzoned)).unwrap();
        assert_eq!(
            plan.base_override.as_deref(),
            Some("https://express.example/")
        );

        let empty = options(json!({"region": "us-west-2", "endpoint": ""}));
        let named = json!({"bucket": "data--usw2-az1--x-s3"});
        let plan = create_session(&empty, Some(&named)).unwrap();
        assert_eq!(plan.base_override.as_deref(), Some(""));
        assert_eq!(
            create_session(&empty, Some(&json!({"bucket": "zz_bucket"})))
                .unwrap_err()
                .message,
            NO_ZONE_MESSAGE
        );
    }

    #[test]
    fn a_rename_names_its_source_in_a_header() {
        let west = options(json!({"region": "us-west-2"}));
        let req = json!({
            "bucket": "data--usw2-az1--x-s3", "key": "new name.txt", "sourceKey": "old/na me.txt",
            "destinationIfNoneMatch": "*", "sourceIfMatch": "\"etag\"",
        });
        let plan = rename(&west, Some(&req)).unwrap();
        assert_eq!(plan.method, "PUT");
        assert_eq!(
            plan.path,
            "/data--usw2-az1--x-s3/new%20name.txt?renameObject"
        );
        assert_eq!(
            plan.headers.entries(),
            [
                (
                    "x-amz-rename-source".to_string(),
                    Some(json!("/old/na%20me.txt"))
                ),
                ("If-None-Match".to_string(), Some(json!("*"))),
                (
                    "x-amz-rename-source-if-match".to_string(),
                    Some(json!("\"etag\""))
                ),
            ]
        );
        let no_source = json!({"bucket": "data--usw2-az1--x-s3", "key": "k"});
        assert_eq!(
            rename(&west, Some(&no_source)).unwrap_err().message,
            "Cannot read properties of undefined (reading 'split')"
        );
    }

    #[test]
    fn the_directory_listing_goes_to_the_control_endpoint() {
        let west = options(json!({"region": "us-west-2"}));
        let plan = list_directory(&west, None).unwrap();
        assert_eq!(plan.path, "/");
        assert_eq!(
            plan.base_override.as_deref(),
            Some("https://s3express-control.us-west-2.amazonaws.com")
        );
        assert_eq!(plan.bucket, None);
        let paged = json!({"continuationToken": "a b", "maxDirectoryBuckets": 5});
        assert_eq!(
            list_directory(&west, Some(&paged)).unwrap().path,
            "/?continuation-token=a%20b&max-directory-buckets=5"
        );
    }
}
