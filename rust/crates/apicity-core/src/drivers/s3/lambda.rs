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
use super::send::{fits_in_host, PlanBody, RequestPlan};
use crate::error::{Error, Result};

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

/// `addForwardedResponseHeaders(headers, req)`. The route and the token are
/// set whether or not the caller gave them: a missing one is the `undefined`
/// the signer then fails on.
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
    let route = match js::get(req, "requestRoute") {
        Some(Value::String(text)) => text.to_lowercase(),
        None => return Err(Error::cannot_read(None, "toLowerCase")),
        Some(Value::Null) => return Err(Error::cannot_read(Some(&Value::Null), "toLowerCase")),
        Some(_) => {
            return Err(Error::type_error(
                "req.requestRoute.toLowerCase is not a function",
            ))
        }
    };
    if options.endpoint_option.is_none() && !fits_in_host(&route, "amazonaws.com") {
        return Err(local_error(
            "S3 requestRoute cannot be part of a host name",
            400,
        ));
    }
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
    use serde_json::{json, Value};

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
    fn a_missing_or_invalid_route_is_refused_before_sending() {
        let east = options(json!({"region": "us-east-1"}));
        let req = json!({"errorCode": "NoSuchKey"});
        assert_eq!(
            write_get_object_response(&east, Some(&req))
                .unwrap_err()
                .message,
            "Cannot read properties of undefined (reading 'toLowerCase')"
        );
        let bad_route = json!({"requestRoute": "2130706433/x", "requestToken": "t"});
        let error = write_get_object_response(&east, Some(&bad_route)).unwrap_err();
        assert_eq!(error.name.as_deref(), Some("S3Error"));
        assert_eq!(error.status, Some(400));
        assert_eq!(error.message, "S3 requestRoute cannot be part of a host name");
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
