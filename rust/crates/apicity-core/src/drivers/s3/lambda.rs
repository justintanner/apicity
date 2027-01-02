//! S3 Object Lambda: the one endpoint a Lambda function calls to hand back
//! the object it transformed.
//!
//! `WriteGetObjectResponse` goes to `<requestRoute>.s3-object-lambda.<region>
//! .amazonaws.com`, signed for the `s3-object-lambda` service, and describes
//! the original response in `x-amz-fwd-*` headers.

use serde_json::Value;

use super::fault::local_error;
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::options::Options;
use super::request_parts::{request, set_truthy};
use super::send::{PlanBody, RequestPlan};
use super::url::fits_in_host;
use crate::error::Result;

/// The service these requests are signed for.
const SERVICE: &str = "s3-object-lambda";

/// The prefix of a header that is forwarded under its own name.
const FORWARD_PREFIX: &str = "x-amz-fwd-";

/// The name a forwarded response header is sent under: its own when it is
/// already an `x-amz-fwd-*` header, else behind `x-amz-fwd-header-`.
fn forwarded_name(name: &str) -> String {
    if name.to_lowercase().starts_with(FORWARD_PREFIX) {
        return name.to_string();
    }
    format!("x-amz-fwd-header-{name}")
}

/// Refuse a route that is no part of a host, unless an endpoint of the
/// caller's takes the place of its host.
fn check_route(options: &Options, route: Js) -> Result<()> {
    let Some(Value::String(name)) = route else {
        let message = js::not_callable_message(route, "req.requestRoute", "toLowerCase");
        return Err(js::type_error(message));
    };
    if options.has_endpoint() || fits_in_host(&name.to_lowercase(), "amazonaws.com") {
        return Ok(());
    }
    let message = "S3 requestRoute cannot be part of a host name";
    Err(local_error(message, 400))
}

/// `addForwardedResponseHeaders(headers, req)`. The token is set whether or
/// not the caller gave it: a missing one is the `undefined` the signer then
/// fails on.
fn forwarded_headers(req: Js) -> HeaderBag {
    let mut headers = HeaderBag::new();
    headers.set("x-amz-request-route", js::get(req, "requestRoute"));
    headers.set("x-amz-request-token", js::get(req, "requestToken"));
    headers.set_text_if_defined("x-amz-fwd-status", js::get(req, "statusCode"));
    set_truthy(
        &mut headers,
        req,
        &[
            ("errorCode", "x-amz-fwd-error-code"),
            ("errorMessage", "x-amz-fwd-error-message"),
        ],
    );
    for (name, value) in js::entries(js::get(req, "headers")) {
        headers.set(&forwarded_name(&name), Some(&value));
    }
    for (name, value) in js::entries(js::get(req, "metadata")) {
        let header = format!("x-amz-fwd-header-x-amz-meta-{}", name.to_lowercase());
        headers.set(&header, Some(&value));
    }
    headers
}

/// `objectLambda.writeGetObjectResponse`: POST `/WriteGetObjectResponse`.
pub fn write_get_object_response<'a>(options: &Options, req: Js<'a>) -> Result<RequestPlan<'a>> {
    let req = request(req, "requestRoute")?;
    check_route(options, js::get(req, "requestRoute"))?;
    let headers = forwarded_headers(req);
    let base = match &options.endpoint_option {
        Some(endpoint) => endpoint.clone(),
        None => format!(
            "https://{}.s3-object-lambda.{}.amazonaws.com",
            js::text(js::get(req, "requestRoute")),
            options.region_text()
        ),
    };
    Ok(
        RequestPlan::new("POST", "/WriteGetObjectResponse".to_string())
            .base(base, SERVICE)
            .headers(headers)
            .body(PlanBody::given(js::get(req, "body"))),
    )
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

    #[test]
    fn the_route_names_the_host_and_the_headers_are_forwarded() {
        let east = options(json!({"region": "us-east-1"}));
        let req = json!({
            "requestRoute": "io-use1-001", "requestToken": "tok", "statusCode": 200,
            "body": "hello",
            "headers": {"Content-Type": "text/plain", "X-Amz-Fwd-Header-ETag": "\"e\""},
            "metadata": {"Owner": "me"},
        });
        let plan = write_get_object_response(&east, Some(&req)).unwrap();
        assert_eq!(plan.method, "POST");
        assert_eq!(plan.path, "/WriteGetObjectResponse");
        assert_eq!(
            plan.base_override.as_deref(),
            Some("https://io-use1-001.s3-object-lambda.us-east-1.amazonaws.com")
        );
        assert_eq!(plan.signing_service, Some("s3-object-lambda"));
        assert_eq!(plan.bucket, None);
        assert_eq!(plan.body, PlanBody::Given(&json!("hello")));
        assert_eq!(
            plan.headers.entries(),
            [
                (
                    "x-amz-request-route".to_string(),
                    Some(json!("io-use1-001"))
                ),
                ("x-amz-request-token".to_string(), Some(json!("tok"))),
                ("x-amz-fwd-status".to_string(), Some(json!("200"))),
                (
                    "x-amz-fwd-header-Content-Type".to_string(),
                    Some(json!("text/plain"))
                ),
                ("X-Amz-Fwd-Header-ETag".to_string(), Some(json!("\"e\""))),
                (
                    "x-amz-fwd-header-x-amz-meta-owner".to_string(),
                    Some(json!("me"))
                ),
            ]
        );
    }

    #[test]
    fn a_route_that_is_no_part_of_a_host_is_refused() {
        let east = options(json!({"region": "us-east-1"}));
        let custom = options(json!({"region": "us-east-1", "endpoint": "https://lambda.example"}));
        for route in [
            "evil.example/",
            "evil.example#",
            "a b",
            "a:1",
            "a@b",
            "a%2eb",
            "a/b?c#d",
        ] {
            let req = json!({"requestRoute": route, "requestToken": "t"});
            let error = write_get_object_response(&east, Some(&req)).unwrap_err();
            assert_eq!(
                error.message, "S3 requestRoute cannot be part of a host name",
                "{route}"
            );
            assert_eq!(error.status, Some(400));
            assert!(write_get_object_response(&custom, Some(&req)).is_ok());
        }
        // A host is the same in capitals.
        let req = json!({"requestRoute": "IO-Use1-001", "requestToken": "t"});
        assert!(write_get_object_response(&east, Some(&req)).is_ok());
    }

    #[test]
    fn a_missing_token_is_an_undefined_header_and_a_missing_route_an_error() {
        let east = options(json!({"region": "us-east-1"}));
        let message = |req: Js| write_get_object_response(&east, req).unwrap_err().message;
        assert_eq!(
            message(Some(&json!({"errorCode": "NoSuchKey"}))),
            "Cannot read properties of undefined (reading 'toLowerCase')"
        );
        assert_eq!(
            message(Some(&json!({"requestRoute": 5}))),
            "req.requestRoute.toLowerCase is not a function"
        );
        let req = json!({"requestRoute": "r", "errorCode": "NoSuchKey"});
        let plan = write_get_object_response(&east, Some(&req)).unwrap();
        assert_eq!(
            plan.headers.entries(),
            [
                ("x-amz-request-route".to_string(), Some(json!("r"))),
                ("x-amz-request-token".to_string(), None),
                ("x-amz-fwd-error-code".to_string(), Some(json!("NoSuchKey"))),
            ]
        );
        assert_eq!(plan.body, PlanBody::None);
        assert_eq!(
            write_get_object_response(&east, None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'requestRoute')"
        );
    }

    #[test]
    fn an_endpoint_option_replaces_the_route_host() {
        let custom = options(json!({"region": "us-east-1", "endpoint": "https://lambda.example"}));
        let req = json!({"requestRoute": "r", "requestToken": "t"});
        let plan = write_get_object_response(&custom, Some(&req)).unwrap();
        assert_eq!(
            plan.base_override.as_deref(),
            Some("https://lambda.example")
        );
    }
}
