//! AWS Signature Version 4 for one request, as the provider's `signHeaders`
//! computes it.
//!
//! The steps are AWS's (canonical request, string to sign, derived key), but
//! what goes into them follows the TypeScript line by line: the headers that
//! are signed are every header of the request plus `host` and the two
//! `x-amz-*` ones, the canonical query is rebuilt from the URL's decoded
//! pairs, and values of the wrong type fail where the JavaScript would throw.

use apicity_script::date::{civil_from_days, iso_string};
use hmac::{Hmac, Mac};
use serde_json::Value;
use sha2::Sha256;

use super::fault::Failure;
use super::headers::HeaderBag;
use super::js::{self, Js};
use super::uri::aws_encode;
use super::url::Url;
pub use crate::encode::sha256_hex;
use crate::json::js_received;

/// The SHA-256 of no bytes: the payload hash of a request without a body.
pub const EMPTY_HASH: &str = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

const MS_PER_DAY: i64 = 86_400_000;

/// The largest time a JavaScript `Date` holds, either side of the epoch.
const MAX_TIME_MS: i64 = 8_640_000_000_000_000;

fn hmac_sha256(key: &[u8], data: &str) -> Vec<u8> {
    // HMAC takes a key of any length, so this cannot fail.
    let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(key).expect("HMAC accepts any key length");
    mac.update(data.as_bytes());
    mac.finalize().into_bytes().to_vec()
}

/// The two forms of the signing time: `20260102T030405Z` and `20260102`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AmzDate {
    pub amz_date: String,
    pub date_stamp: String,
}

/// The year of an ISO string once `formatAmzDate` has removed its hyphens:
/// four digits, or six behind a `+` for a year past 9999. A year before 0
/// loses its sign to the same replacement.
fn year_text(year: i64) -> String {
    if (0..=9999).contains(&year) {
        return format!("{year:04}");
    }
    if year < 0 {
        return format!("{:06}", -year);
    }
    format!("+{year:06}")
}

/// `formatAmzDate(new Date(now_ms))`; `None` when the `Date` is invalid and
/// `toISOString()` would throw.
pub fn amz_date(now_ms: i64) -> Option<AmzDate> {
    if now_ms.abs() > MAX_TIME_MS {
        return None;
    }
    let (year, month, day) = civil_from_days(now_ms.div_euclid(MS_PER_DAY));
    let seconds = now_ms.rem_euclid(MS_PER_DAY) / 1000;
    let amz_date = format!(
        "{}{month:02}{day:02}T{:02}{:02}{:02}Z",
        year_text(year),
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60
    );
    let date_stamp = amz_date.chars().take(8).collect();
    Some(AmzDate {
        amz_date,
        date_stamp,
    })
}

/// `new Date(now_ms).toISOString()`; `None` where that throws.
pub fn iso_date(now_ms: i64) -> Option<String> {
    (now_ms.abs() <= MAX_TIME_MS).then(|| iso_string(now_ms))
}

/// `canonicalQuery(url)`: the decoded pairs sorted by name then value, each
/// side encoded again the AWS way.
pub fn canonical_query(url: &Url) -> String {
    let mut pairs = url.query_pairs();
    pairs.sort_by(|a, b| js::compare(&a.0, &b.0).then_with(|| js::compare(&a.1, &b.1)));
    pairs
        .iter()
        .map(|(key, value)| format!("{}={}", aws_encode(key), aws_encode(value)))
        .collect::<Vec<_>>()
        .join("&")
}

/// `normalizeHeaderValue(value)`. The JavaScript calls `value.trim()`, so a
/// value that is not a string is the `TypeError` that call raises.
fn normalized_value(value: Js) -> Result<String, Failure> {
    match value {
        Some(Value::String(text)) => Ok(js::collapse_spaces(text)),
        other => Err(Failure::type_error(js::not_callable_message(
            other, "value", "trim",
        ))),
    }
}

/// The headers by lower-cased name, a later one replacing an earlier one of
/// the same name, sorted as `Object.keys(…).sort()` sorts them.
fn canonical_entries(headers: &HeaderBag) -> Vec<(String, Option<Value>)> {
    let mut entries: Vec<(String, Option<Value>)> = Vec::new();
    for (name, value) in headers.entries() {
        let lower = name.to_lowercase();
        match entries.iter_mut().find(|(key, _)| *key == lower) {
            Some(entry) => entry.1 = value.clone(),
            None => entries.push((lower, value.clone())),
        }
    }
    entries.sort_by(|a, b| js::compare(&a.0, &b.0));
    entries
}

/// The text `createHmac(…).update(data, "utf8")` is given: Node refuses
/// anything but a string.
fn hmac_data<'a>(value: Js<'a>) -> Result<&'a str, Failure> {
    match value {
        Some(Value::String(text)) => Ok(text),
        other => Err(Failure::Thrown(format!(
            "TypeError [ERR_INVALID_ARG_TYPE]: The \"data\" argument must be of type string or \
             an instance of Buffer, TypedArray, or DataView. Received {}",
            js_received(other)
        ))),
    }
}

/// Who signs: the options of the provider factory, as JavaScript holds them.
#[derive(Debug, Clone, Copy)]
pub struct Signer<'a> {
    /// `opts.accessKeyId`, as a template string prints it.
    pub access_key_id: &'a str,
    /// `opts.secretAccessKey`, as a template string prints it.
    pub secret_access_key: &'a str,
    /// `opts.sessionToken`: sent and signed when it is truthy.
    pub session_token: Js<'a>,
    /// The region of the credential scope.
    pub region: Js<'a>,
    /// The service of the credential scope.
    pub service: Js<'a>,
}

impl Signer<'_> {
    /// The credential scope of a signature made on `date`.
    pub fn scope(&self, date: &AmzDate) -> String {
        format!(
            "{}/{}/{}/aws4_request",
            date.date_stamp,
            js::text(self.region),
            js::text(self.service)
        )
    }
}

/// What is signed.
#[derive(Debug, Clone, Copy)]
pub struct Signable<'a> {
    pub method: &'a str,
    pub url: &'a Url,
    pub headers: &'a HeaderBag,
    pub payload_hash: &'a str,
    pub now_ms: i64,
}

/// `signingKey(secret, date, region, service)`.
fn signing_key(signer: &Signer, date_stamp: &str) -> Result<Vec<u8>, Failure> {
    let secret = format!("AWS4{}", signer.secret_access_key);
    let date_key = hmac_sha256(secret.as_bytes(), date_stamp);
    let region_key = hmac_sha256(&date_key, hmac_data(signer.region)?);
    let service_key = hmac_sha256(&region_key, hmac_data(signer.service)?);
    Ok(hmac_sha256(&service_key, "aws4_request"))
}

/// The signature of a canonical request.
pub fn signature(
    signer: &Signer,
    date: &AmzDate,
    canonical_request: &str,
) -> Result<String, Failure> {
    let string_to_sign = [
        "AWS4-HMAC-SHA256",
        &date.amz_date,
        &signer.scope(date),
        &sha256_hex(canonical_request.as_bytes()),
    ]
    .join("\n");
    let key = signing_key(signer, &date.date_stamp)?;
    Ok(hex::encode(hmac_sha256(&key, &string_to_sign)))
}

/// The headers as a canonical request writes them, and the list of their
/// names.
pub fn canonical_headers(headers: &HeaderBag) -> Result<(String, String), Failure> {
    let entries = canonical_entries(headers);
    let mut lines = String::new();
    for (name, value) in &entries {
        let value = normalized_value(value.as_ref())?;
        lines.push_str(&format!("{name}:{value}\n"));
    }
    let names: Vec<&str> = entries.iter().map(|(name, _)| name.as_str()).collect();
    Ok((lines, names.join(";")))
}

/// Set the headers every signed request carries: the payload hash, the
/// signing time and, when there is one, the session token.
fn set_amz_headers(headers: &mut HeaderBag, signer: &Signer, payload_hash: &str, amz_date: &str) {
    headers.set_text("x-amz-content-sha256", payload_hash);
    headers.set_text("x-amz-date", amz_date);
    if js::truthy(signer.session_token) {
        headers.set("x-amz-security-token", signer.session_token);
    }
}

/// `signHeaders(…)`: the headers to send, `Authorization` among them.
pub fn sign_headers(request: &Signable, signer: &Signer) -> Result<HeaderBag, Failure> {
    let date =
        amz_date(request.now_ms).ok_or_else(|| Failure::range_error("Invalid time value"))?;
    let mut for_signing = request.headers.clone();
    for_signing.set_text("host", request.url.host());
    set_amz_headers(
        &mut for_signing,
        signer,
        request.payload_hash,
        &date.amz_date,
    );

    let (canonical, names) = canonical_headers(&for_signing)?;
    let canonical_request = [
        request.method,
        request.url.pathname(),
        &canonical_query(request.url),
        &canonical,
        &names,
        request.payload_hash,
    ]
    .join("\n");
    let signature = signature(signer, &date, &canonical_request)?;
    let authorization = format!(
        "AWS4-HMAC-SHA256 Credential={}/{}, SignedHeaders={names}, Signature={signature}",
        signer.access_key_id,
        signer.scope(&date)
    );

    let mut out = request.headers.clone();
    out.set_text("Authorization", authorization);
    set_amz_headers(&mut out, signer, request.payload_hash, &date.amz_date);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// The credentials, time and host of the examples AWS publishes in
    /// "Signature Calculations for the Authorization Header" (Amazon S3 API
    /// Reference): 2013-05-24T00:00:00Z, `examplebucket`, us-east-1.
    const AWS_EXAMPLE_KEY_ID: &str = "AKIAIOSFODNN7EXAMPLE";
    const AWS_EXAMPLE_SECRET: &str = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
    const AWS_EXAMPLE_NOW_MS: i64 = 1_369_353_600_000;

    fn aws_example_authorization(
        method: &str,
        url: &str,
        headers: &[(&str, &str)],
        payload_hash: &str,
    ) -> String {
        let region = json!("us-east-1");
        let service = json!("s3");
        let url = Url::parse(url).unwrap();
        let mut bag = HeaderBag::new();
        for (name, value) in headers {
            bag.set_text(name, *value);
        }
        let signed = sign_headers(
            &Signable {
                method,
                url: &url,
                headers: &bag,
                payload_hash,
                now_ms: AWS_EXAMPLE_NOW_MS,
            },
            &Signer {
                access_key_id: AWS_EXAMPLE_KEY_ID,
                secret_access_key: AWS_EXAMPLE_SECRET,
                session_token: None,
                region: Some(&region),
                service: Some(&service),
            },
        )
        .unwrap();
        let authorization = signed
            .entries()
            .iter()
            .find(|(name, _)| name == "Authorization")
            .and_then(|(_, value)| value.clone())
            .unwrap();
        authorization.as_str().unwrap().to_string()
    }

    #[test]
    fn aws_example_get_object() {
        assert_eq!(
            aws_example_authorization(
                "GET",
                "https://examplebucket.s3.amazonaws.com/test.txt",
                &[("Range", "bytes=0-9")],
                EMPTY_HASH,
            ),
            "AWS4-HMAC-SHA256 \
             Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, \
             SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, \
             Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"
        );
    }

    #[test]
    fn aws_example_put_object() {
        let payload_hash = sha256_hex(b"Welcome to Amazon S3.");
        assert_eq!(
            payload_hash,
            "44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072"
        );
        assert_eq!(
            aws_example_authorization(
                "PUT",
                "https://examplebucket.s3.amazonaws.com/test%24file.text",
                &[
                    ("Date", "Fri, 24 May 2013 00:00:00 GMT"),
                    ("x-amz-storage-class", "REDUCED_REDUNDANCY"),
                ],
                &payload_hash,
            ),
            "AWS4-HMAC-SHA256 \
             Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, \
             SignedHeaders=date;host;x-amz-content-sha256;x-amz-date;x-amz-storage-class, \
             Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd"
        );
    }

    #[test]
    fn aws_example_get_bucket_lifecycle() {
        assert_eq!(
            aws_example_authorization(
                "GET",
                "https://examplebucket.s3.amazonaws.com/?lifecycle",
                &[],
                EMPTY_HASH,
            ),
            "AWS4-HMAC-SHA256 \
             Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, \
             SignedHeaders=host;x-amz-content-sha256;x-amz-date, \
             Signature=fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543"
        );
    }

    #[test]
    fn aws_example_list_objects() {
        assert_eq!(
            aws_example_authorization(
                "GET",
                "https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J",
                &[],
                EMPTY_HASH,
            ),
            "AWS4-HMAC-SHA256 \
             Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, \
             SignedHeaders=host;x-amz-content-sha256;x-amz-date, \
             Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7"
        );
    }

    /// Expectations are `formatAmzDate(new Date(ms))` in Node 22.
    #[test]
    fn dates_format_like_to_iso_string() {
        let cases: [(i64, &str, &str); 9] = [
            (1_767_323_045_678, "20260102T030405Z", "20260102"),
            (1_369_353_600_000, "20130524T000000Z", "20130524"),
            (0, "19700101T000000Z", "19700101"),
            (-1, "19691231T235959Z", "19691231"),
            (951_782_400_000, "20000229T000000Z", "20000229"),
            (4_107_542_399_999, "21000228T235959Z", "21000228"),
            (253_402_300_800_000, "+0100000101T000000Z", "+0100000"),
            (-62_167_219_200_001, "0000011231T235959Z", "00000112"),
            (8_640_000_000_000_000, "+2757600913T000000Z", "+2757600"),
        ];
        for (now_ms, amz, stamp) in cases {
            let date = amz_date(now_ms).unwrap();
            assert_eq!(date.amz_date, amz, "new Date({now_ms})");
            assert_eq!(date.date_stamp, stamp, "new Date({now_ms})");
        }
        assert_eq!(amz_date(8_640_000_000_000_001), None);
        assert_eq!(amz_date(-8_640_000_000_000_001), None);
    }

    #[test]
    fn the_canonical_query_sorts_decoded_pairs() {
        let url = Url::parse("https://h/?b=2&a=%7E&a=1&select&x=a+b&%E2%82%AC=%2F").unwrap();
        assert_eq!(
            canonical_query(&url),
            "a=1&a=~&b=2&select=&x=a%20b&%E2%82%AC=%2F"
        );
        assert_eq!(canonical_query(&Url::parse("https://h/").unwrap()), "");
    }

    #[test]
    fn header_values_are_trimmed_and_collapsed() {
        assert_eq!(
            normalized_value(Some(&json!("  a   b\t\nc "))).unwrap(),
            "a b c"
        );
    }

    fn thrown(failure: Failure) -> String {
        match failure {
            Failure::Thrown(text) => text,
            Failure::Local(error) => panic!("expected a thrown error, got {error}"),
        }
    }

    #[test]
    fn a_header_value_that_is_not_a_string_fails_like_trim() {
        assert_eq!(
            thrown(normalized_value(Some(&json!(5))).unwrap_err()),
            "TypeError: value.trim is not a function"
        );
        assert_eq!(
            thrown(normalized_value(None).unwrap_err()),
            "TypeError: Cannot read properties of undefined (reading 'trim')"
        );
        assert_eq!(
            thrown(normalized_value(Some(&json!(null))).unwrap_err()),
            "TypeError: Cannot read properties of null (reading 'trim')"
        );
    }

    #[test]
    fn a_region_that_is_not_a_string_fails_like_node_hmac() {
        let wrong = "TypeError [ERR_INVALID_ARG_TYPE]: The \"data\" argument must be of type \
                     string or an instance of Buffer, TypedArray, or DataView. Received ";
        let cases: [(Option<Value>, &str); 6] = [
            (None, "undefined"),
            (Some(json!(null)), "null"),
            (Some(json!(5)), "type number (5)"),
            (Some(json!(true)), "type boolean (true)"),
            (Some(json!(["a"])), "an instance of Array"),
            (Some(json!({})), "an instance of Object"),
        ];
        for (value, tail) in cases {
            assert_eq!(
                thrown(hmac_data(value.as_ref()).unwrap_err()),
                format!("{wrong}{tail}")
            );
        }
    }
}
