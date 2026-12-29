//! The three ways the provider sends a request.
//!
//! Every endpoint function ends in one of its helpers: a plain GET, a
//! request with the caller's wallet (L1) headers, or one signed with the
//! API key (L2). The URL goes out as the function wrote it, because only the
//! signer parses it.

use crate::error::Result;
use crate::json::stringify;
use crate::request::{Body, Context, PreparedRequest};

use super::headers::finish;
use super::js::Js;
use super::l1;
use super::l2::{self, Headers, Signed};

/// `makeGetRequest(url)`: no headers and no body.
pub fn plain_get(url: String) -> PreparedRequest {
    PreparedRequest {
        method: "GET".to_string(),
        url,
        headers: Vec::new(),
        body: Body::None,
        ..PreparedRequest::default()
    }
}

/// `makeL1Request(method, url, headers)`: the wallet headers `argument`
/// holds, or the ones the `clobL1Headers` option does.
pub fn with_wallet_headers(
    context: &Context,
    method: &str,
    url: String,
    argument: Js,
) -> Result<PreparedRequest> {
    let entries = l1::headers(argument, &context.options)?;
    Ok(PreparedRequest {
        method: method.to_string(),
        url,
        headers: finish(&entries)?,
        body: Body::None,
        ..PreparedRequest::default()
    })
}

/// `makeAuthenticatedRequest(method, url, body)`: signed with the API key.
///
/// Anything but `undefined` is a body, `null` and `false` included, and only
/// a request with a body names a content type.
pub fn signed(context: &Context, method: &str, url: String, body: Js) -> Result<PreparedRequest> {
    let text: Option<String> = body.map(stringify);
    let request = Signed {
        method,
        url: &url,
        body: text.as_deref(),
    };
    let (mut entries, unsigned) = match l2::headers(&context.options, context.now_ms, &request)? {
        Headers::Signed(entries) => (entries, None),
        Headers::Unsigned(unsigned) => (Vec::new(), Some(unsigned)),
    };
    if text.is_some() {
        entries.push(("Content-Type", "application/json".to_string()));
    }
    let headers = finish(&entries)?;
    Ok(PreparedRequest {
        method: method.to_string(),
        url,
        headers,
        body: text.map_or(Body::None, Body::Text),
        unsigned,
        ..PreparedRequest::default()
    })
}

#[cfg(test)]
mod tests {
    use super::super::testing::{context, header, probe_options, probe_options_with};
    use super::*;
    use serde_json::{json, Value};

    const ORDER_URL: &str = "https://clob.polymarket.com/order";

    fn cancel(body: Js) -> PreparedRequest {
        signed(
            &context(probe_options()),
            "DELETE",
            ORDER_URL.to_string(),
            body,
        )
        .unwrap()
    }

    /// The oracle's body and signature for `DELETE /order` with each value.
    #[test]
    fn anything_but_undefined_is_a_body() {
        let rows: [(Value, &str, &str); 4] = [
            (
                json!(null),
                "null",
                "cjH5nqIqB9Bk3VAACqBVNrr7m1zbeo-FhVMW_xXkHgE=",
            ),
            (
                json!(""),
                "\"\"",
                "mxh4z8A5oNJML1zvdPHIy8-4Rr_z39AIKb6kZwfa4kQ=",
            ),
            (
                json!("abc"),
                "\"abc\"",
                "ZfuQb6-R88TGeqy-JUyNo-jcvV54GdlQMT1Q1vE5Gek=",
            ),
            (
                json!({}),
                "{}",
                "Snyc8w25u00tP_-QtKSSYX_2KgbtbG5R3-Ne2muFJPM=",
            ),
        ];
        for (value, text, signature) in rows {
            let request = cancel(Some(&value));
            assert_eq!(request.body, Body::Text(text.to_string()));
            assert_eq!(header(&request, "content-type"), Some("application/json"));
            assert_eq!(header(&request, "poly_signature"), Some(signature));
        }
        let bare = cancel(None);
        assert_eq!(bare.body, Body::None);
        assert_eq!(header(&bare, "content-type"), None);
        assert_eq!(
            header(&bare, "poly_signature"),
            Some("8oTBAenS5ipT05QqjTb3ewRw_mXBd6N1mHOfs-Aqg90=")
        );
    }

    #[test]
    fn a_signed_request_carries_the_five_headers_sorted() {
        let names: Vec<String> = cancel(None)
            .headers
            .into_iter()
            .map(|(name, _)| name)
            .collect();
        assert_eq!(
            names,
            [
                "poly_address",
                "poly_api_key",
                "poly_passphrase",
                "poly_signature",
                "poly_timestamp"
            ]
        );
    }

    /// The headers are made before the request, so one that cannot be sent
    /// fails the request, while a missing secret fails before it.
    #[test]
    fn a_header_that_cannot_be_sent_is_a_failed_request() {
        let options = probe_options_with(json!({"clobApiPassphrase": "p\nq"}));
        let error = signed(&context(options), "GET", ORDER_URL.to_string(), None).unwrap_err();
        assert_eq!(
            error.message,
            "Polymarket request failed: TypeError: The POLY_PASSPHRASE header was not sent: its \
             value has a line break or NUL character inside, which HTTP does not allow"
        );
        assert_eq!(error.status, Some(500));
    }
}
