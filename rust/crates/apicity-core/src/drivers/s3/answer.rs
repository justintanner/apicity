//! What a reader is handed, and the pieces every reader shares.
//!
//! The TypeScript builds each result as an object literal whose properties
//! may hold `undefined`. JSON has no such value, so [`Record`] leaves those
//! properties out and keeps the rest in the order the literal names them.

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{Map, Value};

use super::headers::ResponseHeaders;
use super::js;
use super::sign::sha256_hex;
use super::xml_read::{blocks_of, first_block, text_of};
use crate::response::HttpResponse;

/// One HTTP answer, as the provider's readers see a `Response`.
#[derive(Debug)]
pub struct Answer<'a> {
    response: &'a HttpResponse,
    /// `res.headers`.
    pub headers: ResponseHeaders,
}

impl<'a> Answer<'a> {
    pub fn new(response: &'a HttpResponse) -> Self {
        Answer {
            response,
            headers: ResponseHeaders::new(&response.headers),
        }
    }

    /// `res.status`.
    pub fn status(&self) -> u16 {
        self.response.status
    }

    /// `res.ok`.
    pub fn is_ok(&self) -> bool {
        self.response.is_success()
    }

    /// `await res.text()`.
    pub fn text(&self) -> String {
        self.response.text()
    }

    /// `await res.arrayBuffer()`.
    pub fn bytes(&self) -> &'a [u8] {
        &self.response.body
    }
}

/// A function that turns an answer into what the endpoint returns.
pub type Reader = fn(&Answer) -> Value;

/// An object literal in the making: properties in the order they are set,
/// those that would hold `undefined` left out.
#[derive(Debug, Default)]
pub struct Record {
    fields: Map<String, Value>,
}

impl Record {
    pub fn new() -> Self {
        Self::default()
    }

    /// `key: value`, for a value that is always there.
    pub fn value(mut self, key: &str, value: Value) -> Self {
        self.fields.insert(key.to_string(), value);
        self
    }

    /// `key: value`, left out when the value is `undefined`.
    pub fn field(self, key: &str, value: Option<Value>) -> Self {
        match value {
            Some(value) => self.value(key, value),
            None => self,
        }
    }

    /// `key: textOf(…)`.
    pub fn text(self, key: &str, text: Option<String>) -> Self {
        self.field(key, text.map(Value::String))
    }

    /// `key: textOf(…) ?? ""`.
    pub fn text_or_empty(self, key: &str, text: Option<String>) -> Self {
        self.value(key, Value::String(text.unwrap_or_default()))
    }

    /// `key: numberOf(…)`.
    pub fn number(self, key: &str, number: Option<f64>) -> Self {
        self.field(key, number.map(js::number_value))
    }

    /// `key: boolOf(…)`.
    pub fn flag(self, key: &str, flag: Option<bool>) -> Self {
        self.field(key, flag.map(Value::Bool))
    }

    /// `...other`: its properties, a name already here keeping its place.
    pub fn spread(mut self, other: Record) -> Self {
        for (key, value) in other.fields {
            self.fields.insert(key, value);
        }
        self
    }

    pub fn build(self) -> Value {
        Value::Object(self.fields)
    }
}

/// `blocksOf(xml, tag).map(item)`.
pub fn each_block(xml: &str, tag: &str, item: fn(&str) -> Value) -> Value {
    Value::Array(blocks_of(xml, tag).into_iter().map(item).collect())
}

/// `parseOwner(block)`.
fn owner(block: &str) -> Value {
    Record::new()
        .text("id", text_of(block, "ID"))
        .text("displayName", text_of(block, "DisplayName"))
        .build()
}

/// The first `tag` element read as an owner. An empty element counts as
/// missing: the JavaScript tests the block for truthiness.
pub fn owner_of(xml: &str, tag: &str) -> Option<Value> {
    first_block(xml, tag)
        .filter(|block| !block.is_empty())
        .map(owner)
}

/// One `{ prefix }` of a listing's `CommonPrefixes`.
fn common_prefix(block: &str) -> Value {
    Record::new()
        .text_or_empty("prefix", text_of(block, "Prefix"))
        .build()
}

/// `blocksOf(xml, "CommonPrefixes").map(…)`.
pub fn common_prefixes(xml: &str) -> Value {
    each_block(xml, "CommonPrefixes", common_prefix)
}

/// One `{ key, value }` of a tag set.
fn tag(block: &str) -> Value {
    Record::new()
        .text_or_empty("key", text_of(block, "Key"))
        .text_or_empty("value", text_of(block, "Value"))
        .build()
}

/// `blocksOf(xml, "Tag").map(…)`.
pub fn tag_set(xml: &str) -> Value {
    each_block(xml, "Tag", tag)
}

/// The names of the checksum fields, as properties, XML elements and
/// response headers, in the order the provider lists them.
const CHECKSUMS: [(&str, &str, &str); 8] = [
    ("checksumCRC32", "ChecksumCRC32", "x-amz-checksum-crc32"),
    ("checksumCRC32C", "ChecksumCRC32C", "x-amz-checksum-crc32c"),
    (
        "checksumCRC64NVME",
        "ChecksumCRC64NVME",
        "x-amz-checksum-crc64nvme",
    ),
    ("checksumMD5", "ChecksumMD5", "x-amz-checksum-md5"),
    ("checksumSHA1", "ChecksumSHA1", "x-amz-checksum-sha1"),
    ("checksumSHA256", "ChecksumSHA256", "x-amz-checksum-sha256"),
    ("checksumSHA512", "ChecksumSHA512", "x-amz-checksum-sha512"),
    ("checksumType", "ChecksumType", "x-amz-checksum-type"),
];

/// `checksumFieldsFromXml(xml)`.
pub fn checksums_from_xml(xml: &str) -> Record {
    CHECKSUMS
        .iter()
        .fold(Record::new(), |record, (property, element, _)| {
            record.text(property, text_of(xml, element))
        })
}

/// `checksumFieldsFromHeaders(headers)`.
pub fn checksums_from_headers(headers: &ResponseHeaders) -> Record {
    CHECKSUMS
        .iter()
        .fold(Record::new(), |record, (property, _, header)| {
            record.field(property, headers.text(header))
        })
}

/// `{ requestCharged, headers }`: `objectConfigResponse(res)`.
pub fn object_config(answer: &Answer) -> Record {
    Record::new()
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("headers", answer.headers.collect())
}

/// `{ requestCharged, rawXml, versionId, headers }`:
/// `objectXmlConfigResponse(xml, headers)`.
pub fn object_xml_config(answer: &Answer, xml: &str) -> Record {
    Record::new()
        .field(
            "requestCharged",
            answer.headers.text("x-amz-request-charged"),
        )
        .value("rawXml", Value::String(xml.to_string()))
        .field("versionId", answer.headers.text("x-amz-version-id"))
        .value("headers", answer.headers.collect())
}

/// `{ rawXml, headers }`: `bucketXmlConfigResponse(xml, headers)`.
pub fn bucket_xml_config(answer: &Answer, xml: &str) -> Record {
    Record::new()
        .value("rawXml", Value::String(xml.to_string()))
        .value("headers", answer.headers.collect())
}

/// The size, hash and content of some bytes, as the vectors describe them.
fn bytes_facts(bytes: &[u8]) -> Record {
    Record::new()
        .value("size", Value::from(bytes.len()))
        .value("sha256", Value::String(sha256_hex(bytes)))
        .value("base64", Value::String(STANDARD.encode(bytes)))
}

/// An `ArrayBuffer` inside a result. JSON cannot hold bytes, so they travel
/// as this marker: base64 with their size and hash, and the JavaScript type
/// a binding should hand back.
pub fn array_buffer(bytes: &[u8]) -> Value {
    let facts = Record::new()
        .value("as", Value::String("ArrayBuffer".to_string()))
        .spread(bytes_facts(bytes));
    Record::new().value("$bytes", facts.build()).build()
}

/// `res.body` inside a result: a stream of the answer's bytes, or `null`
/// for a status that carries no body.
pub fn body_stream(answer: &Answer) -> Value {
    if matches!(answer.status(), 204 | 205) {
        return Value::Null;
    }
    Record::new()
        .value("$stream", bytes_facts(answer.bytes()).build())
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn response(status: u16, headers: &[(&str, &str)], body: &[u8]) -> HttpResponse {
        let headers = headers
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect();
        HttpResponse::new(status, headers, body.to_vec())
    }

    #[test]
    fn a_record_leaves_undefined_properties_out() {
        let record = Record::new()
            .text("a", Some("x".to_string()))
            .text("gone", None)
            .text_or_empty("b", None)
            .number("n", Some(5.0))
            .number("no", None)
            .flag("f", Some(false))
            .field("h", None)
            .value("z", json!([]));
        let built = record.build();
        assert_eq!(
            built,
            json!({"a": "x", "b": "", "n": 5, "f": false, "z": []})
        );
        let keys: Vec<&String> = built.as_object().unwrap().keys().collect();
        assert_eq!(keys, ["a", "b", "n", "f", "z"]);
    }

    #[test]
    fn a_spread_keeps_the_place_of_a_name_already_set() {
        let first = Record::new().value("a", json!(1)).value("b", json!(2));
        let second = Record::new().value("b", json!(3)).value("c", json!(4));
        let built = first.spread(second).build();
        assert_eq!(built.to_string(), "{\"a\":1,\"b\":3,\"c\":4}");
    }

    #[test]
    fn an_owner_needs_a_block_with_content() {
        assert_eq!(
            owner_of(
                "<Owner><ID>1</ID><DisplayName>me</DisplayName></Owner>",
                "Owner"
            ),
            Some(json!({"id": "1", "displayName": "me"}))
        );
        assert_eq!(
            owner_of("<Owner><ID>1</ID></Owner>", "Owner"),
            Some(json!({"id": "1"}))
        );
        assert_eq!(owner_of("<Owner> </Owner>", "Owner"), Some(json!({})));
        assert_eq!(owner_of("<Owner></Owner>", "Owner"), None);
        assert_eq!(owner_of("<Other/>", "Owner"), None);
    }

    #[test]
    fn checksums_come_from_elements_or_headers() {
        let xml = "<Part><ChecksumCRC32>a</ChecksumCRC32><ChecksumSHA256>b</ChecksumSHA256>\
                   <ChecksumType>FULL_OBJECT</ChecksumType></Part>";
        assert_eq!(
            checksums_from_xml(xml).build().to_string(),
            "{\"checksumCRC32\":\"a\",\"checksumSHA256\":\"b\",\"checksumType\":\"FULL_OBJECT\"}"
        );
        let answer_response = response(
            200,
            &[("x-amz-checksum-crc32c", "c"), ("x-amz-checksum-md5", "m")],
            b"",
        );
        let answer = Answer::new(&answer_response);
        assert_eq!(
            checksums_from_headers(&answer.headers).build(),
            json!({"checksumCRC32C": "c", "checksumMD5": "m"})
        );
    }

    #[test]
    fn bytes_travel_as_markers() {
        assert_eq!(
            array_buffer(b"hi"),
            json!({"$bytes": {
                "as": "ArrayBuffer", "size": 2,
                "sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
                "base64": "aGk=",
            }})
        );
        let full = response(200, &[], b"hi");
        assert_eq!(
            body_stream(&Answer::new(&full)),
            json!({"$stream": {
                "size": 2,
                "sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
                "base64": "aGk=",
            }})
        );
        let empty = response(204, &[], b"");
        assert_eq!(body_stream(&Answer::new(&empty)), Value::Null);
    }

    #[test]
    fn tag_sets_and_prefixes_default_to_empty_text() {
        assert_eq!(
            tag_set("<Tag><Key>a</Key><Value>1</Value></Tag><Tag><Key>b</Key></Tag><Tag> </Tag>"),
            json!([{"key": "a", "value": "1"}, {"key": "b", "value": ""}, {"key": "", "value": ""}])
        );
        assert_eq!(
            common_prefixes("<CommonPrefixes><Prefix>a/</Prefix></CommonPrefixes><CommonPrefixes></CommonPrefixes>"),
            json!([{"prefix": "a/"}, {"prefix": ""}])
        );
    }
}
