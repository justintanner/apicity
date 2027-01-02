//! Presigned object URLs: `presign.getObject` and its three siblings.
//!
//! The provider signs these itself and sends nothing. The signature goes
//! into the query of the URL, and the caller gets the URL, the headers that
//! have to be sent with it and the moment it stops working.

use serde_json::{json, Map, Value};

use super::fault::{local_error, Failure};
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::options::{Flavor, Options};
use super::request_parts::{
    add_checksum_request, add_metadata, add_object_content, object_path, request,
};
use super::send::{build_request_url, signer_of};
use super::sign::{amz_date, canonical_headers, canonical_query, iso_date, signature, AmzDate};
use super::uri::{build_query, version_query};
use super::url::Url;
use crate::error::{Error, Result};
use crate::json::f64_to_js_string;
use crate::request::{Context, Input};
use crate::spec::EndpointSpec;

/// How long a URL works when the caller does not say, in seconds.
const USUAL_EXPIRY: f64 = 900.0;
/// How long one may work at most: AWS's seven days.
const LONGEST_EXPIRY: f64 = 604_800.0;

/// What a reader of the object may ask its answer to say, and how the query
/// of the URL names it.
const ANSWER_FIELDS: [(&str, &str); 7] = [
    ("versionId", "versionId"),
    ("responseCacheControl", "response-cache-control"),
    ("responseContentDisposition", "response-content-disposition"),
    ("responseContentEncoding", "response-content-encoding"),
    ("responseContentLanguage", "response-content-language"),
    ("responseContentType", "response-content-type"),
    ("responseExpires", "response-expires"),
];

/// The method a presigning function signs for.
fn method_of(dot_path: &str) -> Option<&'static str> {
    Some(match dot_path {
        "presign.deleteObject" => "DELETE",
        "presign.getObject" => "GET",
        "presign.headObject" => "HEAD",
        "presign.putObject" => "PUT",
        _ => return None,
    })
}

/// Whether a request with this method reads the object.
fn is_read(method: &str) -> bool {
    matches!(method, "GET" | "HEAD")
}

/// `req.expiresIn ?? 900`, in seconds, or the provider's refusal.
fn expiry(req: Js) -> Result<f64> {
    let given = js::get(req, "expiresIn");
    if js::nullish(given) {
        return Ok(USUAL_EXPIRY);
    }
    given
        .and_then(Value::as_f64)
        .filter(|seconds| seconds.fract() == 0.0 && (1.0..=LONGEST_EXPIRY).contains(seconds))
        .ok_or_else(|| {
            let message = "S3 presigned URLs require expiresIn from 1 to 604800 seconds.";
            local_error(message, 400)
        })
}

/// `presignQuery(req, method)`.
fn query_of(req: Js, method: &str) -> String {
    if !is_read(method) {
        return version_query(js::get(req, "versionId"));
    }
    let params = ANSWER_FIELDS.map(|(property, name)| (name, js::get(req, property)));
    build_query(&params, '?')
}

/// `presignHeaders(req, method)`: the headers the URL is signed for.
fn headers_of(req: Js, method: &str) -> HeaderBag {
    let mut headers = HeaderBag::new();
    if is_read(method) {
        headers.set_if_truthy("Range", js::get(req, "range"));
        return headers;
    }
    if method == "PUT" {
        add_object_content(&mut headers, req, js::get(req, "contentType"));
        headers.set_if_truthy("x-amz-storage-class", js::get(req, "storageClass"));
        add_metadata(&mut headers, js::get(req, "metadata"));
        add_checksum_request(&mut headers, req);
    }
    headers
}

/// The headers the signature covers: those, and the host.
fn with_host(headers: &HeaderBag, url: &Url) -> HeaderBag {
    let mut signed = HeaderBag::new();
    signed.set_text("host", url.host());
    signed.extend(headers);
    signed
}

/// Write into the URL who signed it, when, for how long and for what.
fn set_credentials(
    url: &mut Url,
    options: &Options,
    date: &AmzDate,
    expires_in: f64,
    signed_names: &str,
) {
    let scope = signer_of(options).scope(date);
    let credential = format!("{}/{scope}", options.access_key_id);
    url.set_param("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
    url.set_param("X-Amz-Credential", &credential);
    url.set_param("X-Amz-Date", &date.amz_date);
    url.set_param("X-Amz-Expires", &f64_to_js_string(expires_in));
    url.set_param("X-Amz-SignedHeaders", signed_names);
    let token = options.session_token.as_ref();
    if js::truthy(token) {
        url.set_param("X-Amz-Security-Token", &js::text(token));
    }
}

/// `url` with its signature for `method` and `headers`.
fn signed_url(
    mut url: Url,
    options: &Options,
    method: &str,
    headers: &HeaderBag,
    date: &AmzDate,
    expires_in: f64,
) -> std::result::Result<String, Failure> {
    let (canonical, names) = canonical_headers(&with_host(headers, &url))?;
    set_credentials(&mut url, options, date, expires_in, &names);
    let canonical_request = [
        method,
        url.pathname(),
        &canonical_query(&url),
        &canonical,
        &names,
        "UNSIGNED-PAYLOAD",
    ]
    .join("\n");
    let signature = signature(&signer_of(options), date, &canonical_request)?;
    url.set_param("X-Amz-Signature", &signature);
    Ok(url.href())
}

/// The headers as the caller gets them.
fn told(headers: &HeaderBag) -> Value {
    let given = headers.entries().iter();
    let fields = given.filter_map(|(name, value)| Some((name.clone(), value.clone()?)));
    Value::Object(fields.collect::<Map<String, Value>>())
}

/// `presignObjectUrl(method, req)`.
fn presigned(options: &Options, method: &str, req: Js, now_ms: i64) -> Result<Value> {
    let req = request(req, "expiresIn")?;
    let expires_in = expiry(req)?;
    let path = format!("{}{}", object_path(req)?, query_of(req, method));
    let bucket = js::get(req, "bucket");
    let url = build_request_url(&options.endpoint, &path, bucket, options.force_path_style)
        .map_err(|failure| failure.into_bare(&options.endpoint))?;
    let no_date = || Failure::range_error("Invalid time value").into_bare("");
    let date = amz_date(now_ms).ok_or_else(no_date)?;
    let headers = headers_of(req, method);
    let href = signed_url(url, options, method, &headers, &date, expires_in)
        .map_err(|failure| failure.into_bare(""))?;
    let expires_at = iso_date(now_ms + expires_in as i64 * 1000).ok_or_else(no_date)?;
    Ok(json!({ "expiresAt": expires_at, "headers": told(&headers), "url": href }))
}

/// What the presigning function `endpoint` returns for `input`.
pub fn presign(endpoint: &EndpointSpec, input: &Input, context: &Context) -> Result<Value> {
    let method = method_of(&endpoint.dot_path)
        .ok_or_else(|| Error::unsupported(format!("{} signs nothing", endpoint.key())))?;
    let options = Options::read(Flavor::of(&endpoint.provider), context)?;
    let now_ms = context.now_ms.ok_or_else(|| {
        Error::usage("a URL is signed with the time: the call's context needs now_ms")
    })?;
    presigned(&options, method, input.body.as_ref(), now_ms)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The credentials, time and host of the example AWS publishes in
    /// "Authenticating Requests: Using Query Parameters" (Amazon S3 API
    /// Reference).
    fn aws_example() -> Options {
        let options = json!({
            "accessKeyId": "AKIAIOSFODNN7EXAMPLE",
            "secretAccessKey": "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
            "region": "us-east-1",
            "endpoint": "https://s3.amazonaws.com",
        });
        let context = Context {
            options: options.as_object().cloned().unwrap_or_default(),
            ..Context::default()
        };
        Options::read(Flavor::S3, &context).unwrap()
    }

    const AWS_EXAMPLE_NOW_MS: i64 = 1_369_353_600_000;

    fn sign(method: &str, req: Value) -> Result<Value> {
        presigned(&aws_example(), method, Some(&req), AWS_EXAMPLE_NOW_MS)
    }

    #[test]
    fn aws_example_get_object() {
        let request = json!({ "bucket": "examplebucket", "key": "test.txt", "expiresIn": 86400 });
        assert_eq!(
            sign("GET", request).unwrap(),
            json!({
                "expiresAt": "2013-05-25T00:00:00.000Z",
                "headers": {},
                "url": "https://examplebucket.s3.amazonaws.com/test.txt\
                    ?X-Amz-Algorithm=AWS4-HMAC-SHA256\
                    &X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request\
                    &X-Amz-Date=20130524T000000Z\
                    &X-Amz-Expires=86400\
                    &X-Amz-SignedHeaders=host\
                    &X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
            })
        );
    }

    #[test]
    fn a_url_works_from_a_second_to_seven_days() {
        for seconds in [
            json!(0),
            json!(604_801),
            json!(1.5),
            json!("60"),
            json!(true),
        ] {
            let request = json!({ "bucket": "b", "key": "k", "expiresIn": seconds });
            let error = sign("GET", request).unwrap_err();
            assert_eq!(error.name.as_deref(), Some("S3Error"));
            assert_eq!(error.status, Some(400));
        }
        for seconds in [json!(1), json!(604_800), json!(60.0), json!(null)] {
            let request = json!({ "bucket": "b", "key": "k", "expiresIn": seconds });
            assert!(sign("GET", request).is_ok());
        }
    }

    #[test]
    fn only_an_upload_signs_what_describes_the_object() {
        let request = json!({
            "bucket": "b", "key": "k", "contentType": "text/plain", "range": "bytes=0-9",
            "metadata": { "Source": "unit" },
        });
        let headers = |method: &str| sign(method, request.clone()).unwrap()["headers"].clone();
        assert_eq!(headers("GET"), json!({ "Range": "bytes=0-9" }));
        assert_eq!(headers("HEAD"), json!({ "Range": "bytes=0-9" }));
        assert_eq!(headers("DELETE"), json!({}));
        assert_eq!(
            headers("PUT"),
            json!({ "Content-Type": "text/plain", "x-amz-meta-source": "unit" })
        );
    }

    #[test]
    fn a_wrong_request_fails_as_the_javascript_does() {
        let error = |req: Js| {
            let error = presigned(&aws_example(), "GET", req, AWS_EXAMPLE_NOW_MS).unwrap_err();
            (error.name.unwrap_or_default(), error.message)
        };
        let type_error = |message: &str| ("TypeError".to_string(), message.to_string());
        assert_eq!(
            error(None),
            type_error("Cannot read properties of undefined (reading 'expiresIn')")
        );
        assert_eq!(
            error(Some(&json!({ "bucket": "b" }))),
            type_error("Cannot read properties of undefined (reading 'split')")
        );
    }

    #[test]
    fn presign_refuses_a_key_with_only_dots_for_s3_and_b2() {
        let message = "S3 request was not sent: a key with only \".\" parts would reach the \
                       bucket itself";
        for flavor in [Flavor::S3, Flavor::B2] {
            let context = Context {
                options: json!({
                    "accessKeyId": "AK",
                    "secretAccessKey": "SK",
                    "region": "us-west-004",
                })
                .as_object()
                .cloned()
                .unwrap(),
                ..Context::default()
            };
            let options = Options::read(flavor, &context).unwrap();
            for method in ["DELETE", "GET", "HEAD", "PUT"] {
                for key in [".", "./", "./."] {
                    let req = json!({ "bucket": "my-bucket", "key": key });
                    let error =
                        presigned(&options, method, Some(&req), AWS_EXAMPLE_NOW_MS).unwrap_err();
                    assert_eq!(error.name.as_deref(), Some("S3Error"));
                    assert_eq!(error.status, Some(400));
                    assert_eq!(error.message, message);
                }
            }
        }
    }
}
