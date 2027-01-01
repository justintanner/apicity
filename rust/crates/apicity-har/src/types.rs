//! HAR 1.2 plus the optional Apicity call and entry metadata, as typed data.
//!
//! The structs follow `types.ts`. Four fields that file marks required are
//! optional here because committed recordings lack them: `log.version`,
//! `log.pages`, `entry.timings` and `content.size`. Every struct keeps the
//! keys it does not name in `extra`, so reading a file and writing it back
//! loses nothing.
//!
//! Field order is the order the capture writer emits keys in, so a typed
//! value serializes the way `exchangeToEntry` builds an entry. Polly's writer
//! sorts keys, which makes the order irrelevant there.

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Value};

/// Keys a struct does not name.
pub type Extra = Map<String, Value>;

/// Reads a field whose `null` means something, so `null` stays apart from
/// "absent": absent is `None`, `null` is `Some(None)`.
fn nullable<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

/// Reads any JSON value, keeping `null` as a value instead of "absent".
fn present<'de, D>(deserializer: D) -> Result<Option<Value>, D::Error>
where
    D: Deserializer<'de>,
{
    Value::deserialize(deserializer).map(Some)
}

/// A header or a query parameter.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarNameValue {
    pub name: String,
    pub value: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

impl HarNameValue {
    pub fn new(name: impl Into<String>, value: impl Into<String>) -> Self {
        HarNameValue {
            name: name.into(),
            value: value.into(),
            comment: None,
            extra: Extra::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarCookie {
    pub name: String,
    pub value: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires: Option<String>,
    #[serde(rename = "httpOnly", default, skip_serializing_if = "Option::is_none")]
    pub http_only: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub secure: Option<bool>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// One posted form field. HAR lets a file field leave `value` out.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarParam {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    #[serde(rename = "fileName", default, skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
    #[serde(
        rename = "contentType",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub content_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarPostData {
    #[serde(rename = "mimeType")]
    pub mime_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub params: Option<Vec<HarParam>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarContent {
    /// Absent in one committed recording.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub compression: Option<i64>,
    #[serde(rename = "mimeType")]
    pub mime_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    /// `base64` when `text` holds bytes that are not UTF-8.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub encoding: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarRequest {
    pub method: String,
    pub url: String,
    #[serde(rename = "httpVersion")]
    pub http_version: String,
    pub cookies: Vec<HarCookie>,
    pub headers: Vec<HarNameValue>,
    #[serde(rename = "queryString")]
    pub query_string: Vec<HarNameValue>,
    #[serde(rename = "headersSize")]
    pub headers_size: i64,
    #[serde(rename = "bodySize")]
    pub body_size: i64,
    #[serde(rename = "postData", default, skip_serializing_if = "Option::is_none")]
    pub post_data: Option<HarPostData>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarResponse {
    pub status: i64,
    #[serde(rename = "statusText")]
    pub status_text: String,
    #[serde(rename = "httpVersion")]
    pub http_version: String,
    pub cookies: Vec<HarCookie>,
    pub headers: Vec<HarNameValue>,
    pub content: HarContent,
    #[serde(rename = "redirectURL")]
    pub redirect_url: String,
    #[serde(rename = "headersSize")]
    pub headers_size: i64,
    #[serde(rename = "bodySize")]
    pub body_size: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarTimings {
    pub send: f64,
    pub wait: f64,
    pub receive: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blocked: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dns: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connect: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ssl: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// Whether an entry is a real HTTP exchange or stands for a local failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryKind {
    Http,
    Local,
}

/// What part of a call an exchange played.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryRole {
    Create,
    Poll,
    Result,
    Upload,
    Download,
    Other,
}

/// How a captured call ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CallOutcome {
    Ok,
    ProviderError,
    LocalError,
    NetworkError,
}

impl CallOutcome {
    pub fn as_str(self) -> &'static str {
        match self {
            CallOutcome::Ok => "ok",
            CallOutcome::ProviderError => "provider_error",
            CallOutcome::LocalError => "local_error",
            CallOutcome::NetworkError => "network_error",
        }
    }
}

/// An error's `code`, which JavaScript errors carry as a string or a number.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ErrorCode {
    Text(String),
    Number(f64),
}

/// The error a captured call ended with.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ApicityError {
    pub name: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code: Option<ErrorCode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<i64>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ApicityEntryMetadata {
    pub kind: EntryKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<ApicityError>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<EntryRole>,
    #[serde(
        rename = "pollRepeat",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub poll_repeat: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub streamed: Option<bool>,
    #[serde(
        rename = "bodyTruncated",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub body_truncated: Option<bool>,
    /// The response's body failed mid-read, so this holds what arrived.
    #[serde(
        rename = "responseCut",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub response_cut: Option<bool>,
    /// Incomplete stream framing or final usage, or an unparseable JSON
    /// response.
    #[serde(
        rename = "streamIncomplete",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub stream_incomplete: Option<bool>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// What a cost estimator quoted before the call.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HarCallEstimate {
    pub usd: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    #[serde(
        rename = "rateAsOf",
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "nullable"
    )]
    pub rate_as_of: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub warnings: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub breakdown: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// The call an `apicity` capture file records, kept on its `log`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ApicityCallMetadata {
    #[serde(rename = "callId")]
    pub call_id: String,
    pub provider: String,
    pub endpoint: String,
    /// The endpoint's HTTP method, upper-cased, when the caller named it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub input: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub estimate: Option<HarCallEstimate>,
    pub outcome: CallOutcome,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<ApicityError>,
    /// The capture's context with the call's own context merged over it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context: Option<Map<String, Value>>,
    #[serde(rename = "apicityVersion")]
    pub apicity_version: String,
    pub runtime: String,
    #[serde(rename = "startedAt")]
    pub started_at: String,
    #[serde(rename = "durationMs")]
    pub duration_ms: f64,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarCacheEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires: Option<String>,
    #[serde(rename = "lastAccess")]
    pub last_access: String,
    #[serde(rename = "eTag")]
    pub e_tag: String,
    #[serde(rename = "hitCount")]
    pub hit_count: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// An entry's `cache`. HAR writes `null` for "no cache entry", which differs
/// from leaving the key out ("unknown").
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarCache {
    #[serde(
        rename = "beforeRequest",
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "nullable"
    )]
    pub before_request: Option<Option<HarCacheEntry>>,
    #[serde(
        rename = "afterRequest",
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "nullable"
    )]
    pub after_request: Option<Option<HarCacheEntry>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HarEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pageref: Option<String>,
    #[serde(rename = "startedDateTime")]
    pub started_date_time: String,
    pub time: f64,
    pub request: HarRequest,
    pub response: HarResponse,
    pub cache: HarCache,
    /// Absent in two hand-written recordings.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timings: Option<HarTimings>,
    #[serde(
        rename = "serverIPAddress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub server_ip_address: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(rename = "_apicity", default, skip_serializing_if = "Option::is_none")]
    pub apicity: Option<ApicityEntryMetadata>,
    /// Polly's request identity: the MD5 of the request's identifiers.
    #[serde(rename = "_id", default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    /// How many earlier requests of the same test had the same `_id`.
    #[serde(rename = "_order", default, skip_serializing_if = "Option::is_none")]
    pub order: Option<u64>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarPageTimings {
    #[serde(
        rename = "onContentLoad",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub on_content_load: Option<f64>,
    #[serde(rename = "onLoad", default, skip_serializing_if = "Option::is_none")]
    pub on_load: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarPage {
    #[serde(rename = "startedDateTime")]
    pub started_date_time: String,
    pub id: String,
    pub title: String,
    #[serde(rename = "pageTimings")]
    pub page_timings: HarPageTimings,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A `creator` or a `browser`.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarCreator {
    pub name: String,
    pub version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct HarLog {
    /// `"1.2"`. Absent in two hand-written recordings.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    pub creator: HarCreator,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub browser: Option<HarCreator>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pages: Option<Vec<HarPage>>,
    #[serde(rename = "_apicity", default, skip_serializing_if = "Option::is_none")]
    pub apicity: Option<ApicityCallMetadata>,
    pub entries: Vec<HarEntry>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    /// The name a Polly recording was made under, such as `kie/veo-3`.
    #[serde(
        rename = "_recordingName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub recording_name: Option<String>,
    #[serde(flatten)]
    pub extra: Extra,
}

/// A whole HAR document.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Har {
    pub log: HarLog,
    #[serde(flatten)]
    pub extra: Extra,
}
