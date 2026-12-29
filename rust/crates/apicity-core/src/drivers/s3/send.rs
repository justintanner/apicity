//! `makeSignedRequest`: a planned call becomes the request `fetch` is handed.
//!
//! An endpoint function plans a call (method, path-style path, headers,
//! body); this module does what the provider's one sending function does with
//! it: turns the body into bytes, places the bucket in the host or the path,
//! signs, and runs the checks `fetch` runs before anything leaves. It also
//! holds the one rule that sends a second request: a bucket that lives in
//! another region.

use serde_json::Value;

use super::answer::Answer;
use super::body::{self, Payload};
use super::fault::{local_error, Failure};
use super::headers::{fetch_headers, guard_headers, HeaderBag};
use super::js::{self, Js};
use super::options::{endpoint_for_region, Options};
use super::sign::{sign_headers, Signable, Signer};
use super::uri::aws_encode_value;
use super::url::{Url, UrlError};
use crate::error::Error;
use crate::request::{Body, PreparedRequest};

/// `config.body`: what a request carries.
#[derive(Debug, Clone, PartialEq)]
pub enum PlanBody<'a> {
    /// `undefined`: the request has no body.
    None,
    /// A value the caller passed, sent as it is.
    Given(&'a Value),
    /// XML this driver wrote.
    Text(String),
}

impl<'a> PlanBody<'a> {
    /// A property of the request as the body: absent when it is `undefined`.
    pub fn given(value: Js<'a>) -> PlanBody<'a> {
        match value {
            Some(value) => PlanBody::Given(value),
            None => PlanBody::None,
        }
    }

    /// `bodyToBytes(config.body)` and the hash the signature covers.
    fn payload(&self) -> Result<Payload, Failure> {
        match self {
            PlanBody::None => body::payload(None),
            PlanBody::Given(value) => body::payload(Some(value)),
            PlanBody::Text(text) => Ok(body::text_payload(text)),
        }
    }
}

/// The arguments of one `makeSignedRequest(method, path, config)` call.
#[derive(Debug, Clone, PartialEq)]
pub struct RequestPlan<'a> {
    pub method: &'static str,
    /// The path-style path and query, as the endpoint function writes them.
    pub path: String,
    /// `config.bucket`: the bucket as the caller gave it.
    pub bucket: Js<'a>,
    /// `config.baseOverride`: where to send instead of the factory endpoint.
    pub base_override: Option<String>,
    /// `config.headers`.
    pub headers: HeaderBag,
    /// `config.body`.
    pub body: PlanBody<'a>,
    /// `config.signingService`: the service to sign for when it is not the
    /// factory's.
    pub signing_service: Option<&'static str>,
}

impl<'a> RequestPlan<'a> {
    /// A call with no bucket, headers or body.
    pub fn new(method: &'static str, path: String) -> Self {
        RequestPlan {
            method,
            path,
            bucket: None,
            base_override: None,
            headers: HeaderBag::new(),
            body: PlanBody::None,
            signing_service: None,
        }
    }

    pub fn bucket(mut self, bucket: Js<'a>) -> Self {
        self.bucket = bucket;
        self
    }

    pub fn headers(mut self, headers: HeaderBag) -> Self {
        self.headers = headers;
        self
    }

    pub fn body(mut self, body: PlanBody<'a>) -> Self {
        self.body = body;
        self
    }

    pub fn base(mut self, base_override: String, signing_service: &'static str) -> Self {
        self.base_override = Some(base_override);
        self.signing_service = Some(signing_service);
        self
    }
}

/// One `send(requestEndpoint, signingRegion)`.
#[derive(Debug, Clone, Copy)]
struct Target<'a> {
    endpoint: &'a str,
    /// The region to sign for, when it is not the factory's.
    signing_region: Option<&'a str>,
}

/// What a URL the provider could not use means to the caller.
fn url_failure(error: UrlError) -> Failure {
    match error {
        UrlError::Invalid => Failure::type_error("Invalid URL"),
        // `new URL` accepts any scheme; `fetch` is what refuses this one.
        UrlError::NotHttp => Failure::type_error("fetch failed"),
    }
}

/// `/^\d{1,3}(?:\.\d{1,3}){3}$/`: four groups of one to three digits.
fn is_dotted_quad(hostname: &str) -> bool {
    let groups: Vec<&str> = hostname.split('.').collect();
    groups.len() == 4
        && groups.iter().all(|group| {
            (1..=3).contains(&group.len()) && group.bytes().all(|byte| byte.is_ascii_digit())
        })
}

/// `isLocalOrIpHost(hostname)`.
fn is_local_or_ip_host(hostname: &str) -> bool {
    hostname == "localhost" || is_dotted_quad(hostname) || hostname.contains(':')
}

/// `bucket.includes(".")` for a truthy bucket: a string is searched, an
/// array is asked for the item `"."`, and nothing else has the method.
fn bucket_has_dot(bucket: Js) -> Result<bool, Failure> {
    match bucket {
        Some(Value::String(name)) => Ok(name.contains('.')),
        Some(Value::Array(items)) => Ok(items.iter().any(|item| item.as_str() == Some("."))),
        _ => Err(Failure::type_error("bucket.includes is not a function")),
    }
}

/// `fitsInHost(name, hostname)`: `URL` ignores, cuts or changes a host name
/// that it cannot hold, such as one with a space, a slash or a capital letter
/// in it. The request would then go to another bucket or another host.
pub(super) fn fits_in_host(name: &str, hostname: &str) -> bool {
    let host = format!("{name}.{hostname}");
    let Ok(mut url) = Url::parse("https://amazonaws.com") else {
        return false;
    };
    url.set_hostname(&host);
    url.hostname() == host
}

/// `checkPath(path)`: `URL` resolves a `..` part, but to S3 it is a part of
/// the key like any other. The request would then reach another object, or
/// another bucket. A `.` part in the key is only dropped, as it always has.
fn check_path(path: &str) -> Result<(), Failure> {
    let mut parts = path.split('/');
    let _leading = parts.next();
    let bucket = parts.next();
    if bucket != Some(".") && bucket != Some("..") && !parts.any(|part| part == "..") {
        return Ok(());
    }
    Err(Failure::local(local_error(
        "S3 request was not sent: \".\" or \"..\" as the bucket, or \"..\" as a part of \
         the key, would reach another object",
        400,
    )))
}

/// `shouldUsePathStyle(url, bucket, forcePathStyle)`.
fn should_use_path_style(
    url: &Url,
    bucket: Js,
    force_path_style: Option<bool>,
) -> Result<bool, Failure> {
    if !js::truthy(bucket) || !fits_in_host(&js::text(bucket), url.hostname()) {
        return Ok(true);
    }
    if let Some(forced) = force_path_style {
        return Ok(forced);
    }
    if bucket_has_dot(bucket)? {
        return Ok(true);
    }
    if is_local_or_ip_host(url.hostname()) {
        return Ok(true);
    }
    Ok(!url.hostname().ends_with("amazonaws.com"))
}

/// Move the bucket into the host name, and return the path without it.
fn virtual_hosted_path(url: &mut Url, path: &str, bucket: Js) -> Result<String, Failure> {
    let prefix = format!("/{}", aws_encode_value(bucket));
    let hostname = format!("{}.{}", js::text(bucket), url.hostname());
    url.set_hostname(&hostname);
    if path == prefix {
        return Ok("/".to_string());
    }
    if path.starts_with(&format!("{prefix}/")) {
        return Ok(path[prefix.len()..].to_string());
    }
    Ok(path.to_string())
}

/// `buildRequestUrl(endpoint, pathStylePath, bucket, forcePathStyle)`.
///
/// The path is split at `?` the way the JavaScript splits it: what follows a
/// second `?` is dropped.
pub fn build_request_url(
    endpoint: &str,
    path_style_path: &str,
    bucket: Js,
    force_path_style: Option<bool>,
) -> Result<Url, Failure> {
    let mut url = Url::parse(endpoint).map_err(url_failure)?;
    let mut pieces = path_style_path.split('?');
    let raw_path = pieces.next().unwrap_or("/");
    let raw_query = pieces.next().unwrap_or("");
    let path = match raw_path.starts_with('/') {
        true => raw_path.to_string(),
        false => format!("/{raw_path}"),
    };
    check_path(&path)?;
    let pathname = match should_use_path_style(&url, bucket, force_path_style)? {
        true => path,
        false => virtual_hosted_path(&mut url, &path, bucket)?,
    };
    url.set_pathname(&pathname);
    match raw_query.is_empty() {
        true => url.set_search(""),
        false => url.set_search(&format!("?{raw_query}")),
    }
    Ok(url)
}

/// Who signs with the options of the client.
pub fn signer_of(options: &Options) -> Signer<'_> {
    Signer {
        access_key_id: &options.access_key_id,
        secret_access_key: &options.secret_access_key,
        session_token: options.session_token.as_ref(),
        region: options.region.as_ref(),
        service: Some(&options.signing_service),
    }
}

/// The headers of one send, signed.
fn signed_headers(
    options: &Options,
    plan: &RequestPlan,
    target: &Target,
    url: &Url,
    payload_hash: &str,
    now_ms: i64,
) -> Result<HeaderBag, Failure> {
    let target_region = target
        .signing_region
        .map(|region| Value::String(region.to_string()));
    let plan_service = plan
        .signing_service
        .map(|service| Value::String(service.to_string()));
    let usual = signer_of(options);
    let signer = Signer {
        region: target_region.as_ref().or(usual.region),
        service: plan_service.as_ref().or(usual.service),
        ..usual
    };
    let signable = Signable {
        method: plan.method,
        url,
        headers: &plan.headers,
        payload_hash,
        now_ms,
    };
    sign_headers(&signable, &signer)
}

/// What `guardHeaders` and `fetch(url, init)` check before sending, and the
/// request sent.
fn fetch_request(
    method: &str,
    url: &Url,
    headers: &HeaderBag,
    payload: Payload,
) -> Result<PreparedRequest, Failure> {
    let pairs: Vec<(String, String)> = headers
        .entries()
        .iter()
        .map(|(name, value)| (name.clone(), js::text(value.as_ref())))
        .collect();
    guard_headers(&pairs).map_err(|error| Failure::type_error(error.0))?;
    if url.has_credentials() {
        return Err(Failure::type_error(format!(
            "Request cannot be constructed from a URL that includes credentials: {}",
            url.href()
        )));
    }
    let headers = fetch_headers(&pairs).map_err(|error| Failure::type_error(error.0))?;
    let body = match payload.blob {
        Some(blob) => Body::Bytes(blob),
        None => Body::None,
    };
    Ok(PreparedRequest {
        method: method.to_string(),
        url: url.href(),
        headers,
        body,
        ..PreparedRequest::default()
    })
}

/// The body of `makeSignedRequest`'s `try`, up to the `fetch` call.
fn prepare(
    options: &Options,
    plan: &RequestPlan,
    target: &Target,
    now_ms: Option<i64>,
) -> Result<PreparedRequest, Failure> {
    let payload = plan.body.payload()?;
    let url = build_request_url(
        target.endpoint,
        &plan.path,
        plan.bucket,
        options.force_path_style,
    )?;
    let now_ms = now_ms.ok_or_else(|| {
        Failure::local(Error::usage(
            "an S3 request is signed with the time: the call's context needs now_ms",
        ))
    })?;
    let headers = signed_headers(options, plan, target, &url, &payload.hash, now_ms)?;
    fetch_request(plan.method, &url, &headers, payload)
}

/// The first request of a call: to the plan's own base when it has one,
/// else to the factory's endpoint.
pub fn first_request(
    options: &Options,
    plan: &RequestPlan,
    now_ms: Option<i64>,
) -> Result<PreparedRequest, Failure> {
    let target = Target {
        endpoint: plan.base_override.as_deref().unwrap_or(&options.endpoint),
        signing_region: None,
    };
    prepare(options, plan, &target, now_ms)
}

/// The same request again, sent to and signed for the bucket's own region.
pub fn region_request(
    options: &Options,
    plan: &RequestPlan,
    region: &str,
    now_ms: Option<i64>,
) -> Result<PreparedRequest, Failure> {
    let endpoint = endpoint_for_region(Some(&Value::String(region.to_string())));
    let target = Target {
        endpoint: &endpoint,
        signing_region: Some(region),
    };
    prepare(options, plan, &target, now_ms)
}

/// `shouldRetryWithBucketRegion(res, config)`: only a bucket call to AWS's
/// own endpoints is sent again, and only for the statuses a wrong region
/// answers with.
fn may_retry(options: &Options, plan: &RequestPlan, status: u16) -> bool {
    let has_base = plan
        .base_override
        .as_deref()
        .is_some_and(|base| !base.is_empty());
    if !js::truthy(plan.bucket) || has_base || options.has_endpoint() {
        return false;
    }
    matches!(status, 301 | 307 | 400)
}

/// The region to send the request to again, when the first answer says the
/// bucket lives in a region other than the factory's.
pub fn retry_region(options: &Options, plan: &RequestPlan, answer: &Answer) -> Option<String> {
    if answer.is_ok() || !may_retry(options, plan, answer.status()) {
        return None;
    }
    let region = answer
        .headers
        .get("x-amz-bucket-region")
        .filter(|region| !region.is_empty())?;
    let same = js::as_str(options.region.as_ref()) == Some(region.as_str());
    (!same).then_some(region)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::request::Context;
    use crate::response::HttpResponse;
    use serde_json::json;

    use super::super::options::Flavor;

    fn href(endpoint: &str, path: &str, bucket: Js, force: Option<bool>) -> String {
        build_request_url(endpoint, path, bucket, force)
            .map(|url| url.href())
            .unwrap_or_else(|failure| match failure {
                Failure::Thrown(text) => format!("thrown: {text}"),
                Failure::Local(error) => format!("local: {error}"),
            })
    }

    const AWS: &str = "https://s3.us-east-1.amazonaws.com";

    /// Each expectation is `String(buildRequestUrl(…))` in Node 22.
    #[test]
    fn a_plain_bucket_moves_into_the_host_on_aws() {
        let bucket = json!("my-bucket");
        assert_eq!(
            href(
                AWS,
                "/my-bucket/dir/a%20b.txt?versionId=v1",
                Some(&bucket),
                None
            ),
            "https://my-bucket.s3.us-east-1.amazonaws.com/dir/a%20b.txt?versionId=v1"
        );
        assert_eq!(
            href(AWS, "/my-bucket?cors", Some(&bucket), None),
            "https://my-bucket.s3.us-east-1.amazonaws.com/?cors"
        );
        assert_eq!(
            href(AWS, "/my-bucket", Some(&bucket), None),
            "https://my-bucket.s3.us-east-1.amazonaws.com/"
        );
    }

    #[test]
    fn path_style_is_kept_where_the_host_cannot_take_a_bucket() {
        let dotted = json!("my.bucket");
        assert_eq!(
            href(AWS, "/my.bucket/k", Some(&dotted), None),
            "https://s3.us-east-1.amazonaws.com/my.bucket/k"
        );
        let plain = json!("b");
        assert_eq!(
            href("http://localhost:9000", "/b/k", Some(&plain), None),
            "http://localhost:9000/b/k"
        );
        assert_eq!(
            href("http://127.0.0.1:9000", "/b/k", Some(&plain), None),
            "http://127.0.0.1:9000/b/k"
        );
        assert_eq!(
            href("http://[::1]:9000", "/b/k", Some(&plain), None),
            "http://[::1]:9000/b/k"
        );
        assert_eq!(
            href("https://minio.example", "/b/k", Some(&plain), None),
            "https://minio.example/b/k"
        );
        assert_eq!(
            href(AWS, "/", None, None),
            "https://s3.us-east-1.amazonaws.com/"
        );
        assert_eq!(
            href(AWS, "//k", Some(&json!("")), None),
            "https://s3.us-east-1.amazonaws.com//k"
        );
    }

    #[test]
    fn force_path_style_decides_when_it_is_set() {
        let plain = json!("b");
        assert_eq!(
            href(AWS, "/b/k", Some(&plain), Some(true)),
            "https://s3.us-east-1.amazonaws.com/b/k"
        );
        assert_eq!(
            href("https://minio.example", "/b/k", Some(&plain), Some(false)),
            "https://b.minio.example/k"
        );
        let dotted = json!("a.b");
        assert_eq!(
            href(AWS, "/a.b/k", Some(&dotted), Some(false)),
            "https://a.b.s3.us-east-1.amazonaws.com/k"
        );
    }

    #[test]
    fn a_bucket_a_host_cannot_hold_stays_in_the_path() {
        let spaced = json!("zz bucket");
        assert_eq!(
            href(AWS, "/zz%20bucket/k", Some(&spaced), None),
            "https://s3.us-east-1.amazonaws.com/zz%20bucket/k"
        );
        let upper = json!("MyBucket");
        assert_eq!(
            href(AWS, "/MyBucket/k", Some(&upper), None),
            "https://s3.us-east-1.amazonaws.com/MyBucket/k"
        );
        let slash = json!("a/b");
        assert_eq!(
            href(AWS, "/a%2Fb/k", Some(&slash), Some(false)),
            "https://s3.us-east-1.amazonaws.com/a%2Fb/k"
        );
        let bad_puny = json!("xn--a");
        assert_eq!(
            href(AWS, "/xn--a/k", Some(&bad_puny), None),
            "https://s3.us-east-1.amazonaws.com/xn--a/k"
        );
        let non_ascii = json!("bücket");
        assert_eq!(
            href(AWS, "/b%C3%BCcket/k", Some(&non_ascii), None),
            "https://s3.us-east-1.amazonaws.com/b%C3%BCcket/k"
        );
        let plain = json!("my-bucket");
        assert_eq!(
            href("http://127.0.0.1:9000", "/my-bucket/k", Some(&plain), Some(false)),
            "http://127.0.0.1:9000/my-bucket/k"
        );
        assert_eq!(
            href("http://[::1]:9000", "/my-bucket/k", Some(&plain), Some(false)),
            "http://[::1]:9000/my-bucket/k"
        );
        assert_eq!(
            href("http://localhost:9000", "/my-bucket/k", Some(&plain), Some(false)),
            "http://my-bucket.localhost:9000/k"
        );
    }

    #[test]
    fn a_bucket_that_is_not_a_string_follows_javascript() {
        let list = json!(["ab"]);
        assert_eq!(
            href(AWS, "/ab/k", Some(&list), None),
            "https://ab.s3.us-east-1.amazonaws.com/k"
        );
        for bucket in [json!(5), json!(true)] {
            assert_eq!(
                href(AWS, "/x/k", Some(&bucket), None),
                "thrown: TypeError: bucket.includes is not a function"
            );
        }
        assert_eq!(
            href(AWS, "/x/k", Some(&json!({"a": 1})), None),
            "https://s3.us-east-1.amazonaws.com/x/k"
        );
        assert_eq!(
            href(AWS, "/5/k", Some(&json!(5)), Some(true)),
            "https://s3.us-east-1.amazonaws.com/5/k"
        );
        assert_eq!(
            href(AWS, "/null/k", Some(&json!(null)), None),
            "https://s3.us-east-1.amazonaws.com/null/k"
        );
    }

    #[test]
    fn dot_segments_and_second_question_marks_follow_the_url_class() {
        let bucket = json!("b");
        assert_eq!(
            href(AWS, "/b/a/../c/./d", Some(&bucket), None),
            "local: S3 request was not sent: \".\" or \"..\" as the bucket, or \"..\" as a part of the key, would reach another object"
        );
        assert_eq!(
            href(AWS, "/../other/k", Some(&json!("..")), None),
            "local: S3 request was not sent: \".\" or \"..\" as the bucket, or \"..\" as a part of the key, would reach another object"
        );
        assert_eq!(
            href(AWS, "/./other/k", Some(&json!(".")), None),
            "local: S3 request was not sent: \".\" or \"..\" as the bucket, or \"..\" as a part of the key, would reach another object"
        );
        assert_eq!(
            href(AWS, "/b/./a/./c", Some(&bucket), None),
            "https://b.s3.us-east-1.amazonaws.com/a/c"
        );
        assert_eq!(
            href(AWS, "/b/a..b/..c/d..", Some(&bucket), None),
            "https://b.s3.us-east-1.amazonaws.com/a..b/..c/d.."
        );
        assert_eq!(
            href(AWS, "/b/k?one=1?two=2", Some(&bucket), None),
            "https://b.s3.us-east-1.amazonaws.com/k?one=1"
        );
        assert_eq!(
            href("https://minio.example/prefix/", "/b/k", Some(&bucket), None),
            "https://minio.example/b/k"
        );
    }

    #[test]
    fn an_endpoint_that_is_not_a_usable_url_fails_like_the_provider() {
        assert_eq!(href("", "/b", None, None), "thrown: TypeError: Invalid URL");
        assert_eq!(
            href("s3.example.com", "/b", None, None),
            "thrown: TypeError: Invalid URL"
        );
        assert_eq!(
            href("localhost:9000", "/b", None, None),
            "thrown: TypeError: fetch failed"
        );
    }

    #[test]
    fn an_endpoint_beyond_ascii_is_called_by_its_ascii_name() {
        assert_eq!(
            href("https://b\u{fc}cher.example", "/b", None, None),
            "https://xn--bcher-kva.example/b"
        );
    }

    fn options(value: Value) -> Options {
        let context = Context {
            options: value.as_object().cloned().unwrap_or_default(),
            ..Context::default()
        };
        Options::read(Flavor::S3, &context).unwrap()
    }

    fn answer_region(
        options: &Options,
        plan: &RequestPlan,
        status: u16,
        region: &str,
    ) -> Option<String> {
        let response = HttpResponse::new(
            status,
            vec![("x-amz-bucket-region".to_string(), region.to_string())],
            Vec::new(),
        );
        retry_region(options, plan, &Answer::new(&response))
    }

    #[test]
    fn a_bucket_in_another_region_is_asked_for_again() {
        let east = options(json!({"region": "us-east-1"}));
        let bucket = json!("b");
        let plan = RequestPlan::new("GET", "/b".to_string()).bucket(Some(&bucket));
        for status in [301, 307, 400] {
            assert_eq!(
                answer_region(&east, &plan, status, "eu-west-1").as_deref(),
                Some("eu-west-1")
            );
        }
        assert_eq!(answer_region(&east, &plan, 403, "eu-west-1"), None);
        assert_eq!(answer_region(&east, &plan, 200, "eu-west-1"), None);
        assert_eq!(answer_region(&east, &plan, 301, "us-east-1"), None);
        assert_eq!(answer_region(&east, &plan, 301, ""), None);
    }

    #[test]
    fn only_bucket_calls_to_the_default_endpoint_are_retried() {
        let bucket = json!("b");
        let east = options(json!({"region": "us-east-1"}));
        let no_bucket = RequestPlan::new("GET", "/".to_string());
        assert_eq!(answer_region(&east, &no_bucket, 301, "eu-west-1"), None);

        let based = RequestPlan::new("GET", "/b".to_string())
            .bucket(Some(&bucket))
            .base(
                "https://s3express-usw2-az1.us-west-2.amazonaws.com".to_string(),
                "s3express",
            );
        assert_eq!(answer_region(&east, &based, 301, "eu-west-1"), None);

        let custom = options(json!({"region": "us-east-1", "endpoint": "https://minio.example"}));
        let plan = RequestPlan::new("GET", "/b".to_string()).bucket(Some(&bucket));
        assert_eq!(answer_region(&custom, &plan, 301, "eu-west-1"), None);

        let unset = options(json!({}));
        assert_eq!(
            answer_region(&unset, &plan, 400, "us-east-1").as_deref(),
            Some("us-east-1")
        );
    }

    fn header<'a>(request: &'a PreparedRequest, name: &str) -> Option<&'a str> {
        request
            .headers
            .iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.as_str())
    }

    #[test]
    fn a_retry_is_signed_for_the_region_it_goes_to() {
        let east =
            options(json!({"accessKeyId": "AK", "secretAccessKey": "SK", "region": "us-east-1"}));
        let bucket = json!("b");
        let plan = RequestPlan::new("GET", "/b/k".to_string()).bucket(Some(&bucket));
        let first = first_request(&east, &plan, Some(1_767_323_045_678)).unwrap();
        assert_eq!(first.url, "https://b.s3.us-east-1.amazonaws.com/k");
        assert!(header(&first, "authorization")
            .unwrap()
            .contains("Credential=AK/20260102/us-east-1/s3/aws4_request"));
        let again = region_request(&east, &plan, "eu-west-1", Some(1_767_323_045_678)).unwrap();
        assert_eq!(again.url, "https://b.s3.eu-west-1.amazonaws.com/k");
        assert!(header(&again, "authorization")
            .unwrap()
            .contains("Credential=AK/20260102/eu-west-1/s3/aws4_request"));
        assert_eq!(again.body, Body::None);
    }

    fn failure_text(result: Result<PreparedRequest, Failure>) -> String {
        match result.unwrap_err() {
            Failure::Thrown(text) => text,
            Failure::Local(error) => format!("local: {error}"),
        }
    }

    #[test]
    fn fetch_refuses_credentials_in_the_url_and_bad_headers() {
        let with_user =
            options(json!({"region": "us-east-1", "endpoint": "https://user:pw@minio.example"}));
        let plan = RequestPlan::new("GET", "/".to_string());
        assert_eq!(
            failure_text(first_request(&with_user, &plan, Some(0))),
            "TypeError: Request cannot be constructed from a URL that includes credentials: \
             https://user:pw@minio.example/"
        );

        let east = options(json!({"region": "us-east-1"}));
        let mut headers = HeaderBag::new();
        headers.set_text("x-amz-meta-a b", "v");
        let bad_name = RequestPlan::new("GET", "/".to_string()).headers(headers);
        assert_eq!(
            failure_text(first_request(&east, &bad_name, Some(0))),
            "TypeError: Headers.append: \"x-amz-meta-a b\" is an invalid header name."
        );
    }

    #[test]
    fn a_call_without_a_clock_cannot_be_signed() {
        let east = options(json!({"region": "us-east-1"}));
        let plan = RequestPlan::new("GET", "/".to_string());
        assert!(failure_text(first_request(&east, &plan, None))
            .starts_with("local: an S3 request is signed"));
    }
}
