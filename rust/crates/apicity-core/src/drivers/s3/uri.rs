//! How the provider writes bucket names, keys and query strings into a path.
//!
//! One rule everywhere: `awsEncode`, which is `encodeURIComponent` with
//! `!'()*` escaped too, so only the SigV4 unreserved characters survive.

use serde_json::Value;

use super::js::{self, Js};
use crate::error::Result;

const HEX: &[u8; 16] = b"0123456789ABCDEF";

/// True for the characters SigV4 leaves alone: `A-Z a-z 0-9 - _ . ~`.
fn is_unreserved(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~')
}

/// `awsEncode(text)`: every byte but the unreserved ones as `%XX`.
pub fn aws_encode(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for &byte in text.as_bytes() {
        if is_unreserved(byte) {
            out.push(byte as char);
            continue;
        }
        out.push('%');
        out.push(HEX[(byte >> 4) as usize] as char);
        out.push(HEX[(byte & 0x0f) as usize] as char);
    }
    out
}

/// `awsEncode(value)` for whatever the caller passed: JavaScript coerces it
/// to a string first, so a missing bucket is the text `undefined`.
pub fn aws_encode_value(value: Js) -> String {
    aws_encode(&js::text(value))
}

/// `encodeS3Key(key)`: each `/`-separated segment encoded, the slashes kept.
///
/// The JavaScript calls `key.split("/")`, so anything but a string is the
/// `TypeError` that call raises.
pub fn encode_key(key: Js) -> Result<String> {
    let Some(Value::String(text)) = key else {
        return Err(js::type_error(js::not_callable_message(
            key, "key", "split",
        )));
    };
    Ok(text
        .split('/')
        .map(aws_encode)
        .collect::<Vec<_>>()
        .join("/"))
}

/// `buildQuery(params, joiner)`: the defined parameters as `key=value` pairs
/// behind `joiner`, or nothing when none is defined.
pub fn build_query(params: &[(&str, Js)], joiner: char) -> String {
    let pairs: Vec<String> = params
        .iter()
        .filter(|(_, value)| value.is_some())
        .map(|(key, value)| format!("{}={}", aws_encode(key), aws_encode_value(*value)))
        .collect();
    if pairs.is_empty() {
        return String::new();
    }
    format!("{joiner}{}", pairs.join("&"))
}

/// `queryForVersion(versionId)`.
pub fn version_query(version_id: Js) -> String {
    build_query(&[("versionId", version_id)], '?')
}

/// `encodeCopySource(bucket, key, versionId)`: the `x-amz-copy-source` value.
pub fn encode_copy_source(bucket: Js, key: Js, version_id: Js) -> Result<String> {
    Ok(format!(
        "/{}/{}{}",
        aws_encode_value(bucket),
        encode_key(key)?,
        version_query(version_id)
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn aws_encoding_keeps_only_unreserved_characters() {
        assert_eq!(aws_encode("AZaz09-_.~"), "AZaz09-_.~");
        assert_eq!(aws_encode("!'()*"), "%21%27%28%29%2A");
        assert_eq!(aws_encode("a b&c=d/e+f"), "a%20b%26c%3Dd%2Fe%2Bf");
        assert_eq!(aws_encode("é/日本"), "%C3%A9%2F%E6%97%A5%E6%9C%AC");
        assert_eq!(aws_encode("100%"), "100%25");
    }

    #[test]
    fn a_missing_value_is_the_text_javascript_writes() {
        assert_eq!(aws_encode_value(None), "undefined");
        assert_eq!(aws_encode_value(Some(&json!(null))), "null");
        assert_eq!(aws_encode_value(Some(&json!(7))), "7");
        assert_eq!(aws_encode_value(Some(&json!({}))), "%5Bobject%20Object%5D");
    }

    #[test]
    fn keys_keep_their_slashes() {
        assert_eq!(
            encode_key(Some(&json!("zz_key q&r=s/t"))).unwrap(),
            "zz_key%20q%26r%3Ds/t"
        );
        assert_eq!(encode_key(Some(&json!("a//b/"))).unwrap(), "a//b/");
        assert_eq!(encode_key(Some(&json!(""))).unwrap(), "");
    }

    #[test]
    fn a_key_that_is_not_a_string_is_the_type_error_split_raises() {
        let missing = encode_key(None).unwrap_err();
        assert_eq!(missing.name.as_deref(), Some("TypeError"));
        assert_eq!(
            missing.message,
            "Cannot read properties of undefined (reading 'split')"
        );
        assert_eq!(
            encode_key(Some(&json!(null))).unwrap_err().message,
            "Cannot read properties of null (reading 'split')"
        );
        assert_eq!(
            encode_key(Some(&json!(5))).unwrap_err().message,
            "key.split is not a function"
        );
    }

    #[test]
    fn queries_skip_undefined_and_keep_null() {
        let token = json!("a b");
        let count = json!(5);
        let null = json!(null);
        assert_eq!(
            build_query(
                &[
                    ("continuation-token", Some(&token)),
                    ("skipped", None),
                    ("max-keys", Some(&count)),
                    ("odd", Some(&null)),
                ],
                '&'
            ),
            "&continuation-token=a%20b&max-keys=5&odd=null"
        );
        assert_eq!(build_query(&[("a", None)], '?'), "");
        assert_eq!(version_query(Some(&json!("v/1"))), "?versionId=v%2F1");
    }

    #[test]
    fn copy_sources_name_bucket_key_and_version() {
        assert_eq!(
            encode_copy_source(
                Some(&json!("src bucket")),
                Some(&json!("dir/a b.txt")),
                Some(&json!("v1"))
            )
            .unwrap(),
            "/src%20bucket/dir/a%20b.txt?versionId=v1"
        );
        assert_eq!(
            encode_copy_source(None, Some(&json!("k")), None).unwrap(),
            "/undefined/k"
        );
    }
}
