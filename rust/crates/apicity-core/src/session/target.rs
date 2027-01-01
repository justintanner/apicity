//! Where each session's socket is: the packages' URL functions.
//!
//! A base URL is `https:` or `http:` when it is the one the HTTP endpoints
//! use, and stands for that host's socket; a `wss:` or `ws:` one with a path is
//! the socket itself. An option that is not there is `undefined`; `null` is
//! the text `null`, which is no URL.

use serde_json::Value;

use crate::error::{Error, Result};
use crate::json::js_coerce;
use crate::request::is_truthy;
use crate::web::url::{self, Parsed, Url};
use crate::web::SearchParams;

/// A base URL by what it stands for.
enum Base {
    /// The HTTP API's: the scheme its sockets have, and the URL.
    Api(&'static str, Url),
    Socket(Url),
}

fn text_at(options: &Value, name: &str) -> Option<String> {
    options.get(name).map(js_coerce)
}

/// What `given` stands for; `invalid` is raised for a text that is no URL, or
/// one with another scheme.
fn base_of(given: &str, invalid: &dyn Fn() -> Error) -> Result<Base> {
    let Ok(Parsed::Special(url)) = url::parse(given) else {
        return Err(invalid());
    };
    match url.protocol().as_str() {
        "https:" => Ok(Base::Api("wss:", url)),
        "http:" => Ok(Base::Api("ws:", url)),
        "wss:" | "ws:" => Ok(Base::Socket(url)),
        _ => Err(invalid()),
    }
}

fn without_trailing_slashes(path: &str) -> &str {
    path.trim_end_matches('/')
}

/// `new URL(text)` for a text put together from a URL's own parts.
fn joined(text: String) -> Result<Url> {
    url::special(&text)
}

/// The socket a `ws:` URL names: itself, or `path` on its host when it has
/// none of its own.
fn own_or(url: &Url, path: &str) -> Result<Url> {
    let own = url.pathname();
    let path = if own.is_empty() || own == "/" {
        path
    } else {
        &own
    };
    joined(format!(
        "{}//{}{path}{}",
        url.protocol(),
        url.host(),
        url.search()
    ))
}

/// `connectOpenAiRealtime` and `connectXaiRealtime`: the base URL is the
/// socket, and the query names the call to join or the model to talk to.
pub fn call_or_model(
    options: &Value,
    default: &str,
    missing: &dyn Fn() -> Error,
) -> Result<String> {
    let given = options
        .get("baseURL")
        .filter(|value| !value.is_null())
        .map(js_coerce);
    let mut url = url::special(given.as_deref().unwrap_or(default))?;
    let names = [("callId", "call_id"), ("model", "model")];
    let named = names
        .iter()
        .find(|(option, _)| is_truthy(options.get(option)));
    let (option, name) = named.ok_or_else(missing)?;
    url.set_search_param(name, text_at(options, option).unwrap_or_default());
    Ok(url.href())
}

/// `openAiLiveSessionsURL(baseURL)`.
pub fn openai_live(options: &Value, invalid: &dyn Fn() -> Error) -> Result<String> {
    const PATH: &str = "/live/sessions";
    let Some(given) = text_at(options, "baseURL") else {
        return Ok(format!("wss://api.openai.com/v1{PATH}"));
    };
    Ok(match base_of(&given, invalid)? {
        Base::Api(scheme, url) => {
            let path = url.pathname();
            format!(
                "{scheme}//{}{}{PATH}",
                url.host(),
                without_trailing_slashes(&path)
            )
        }
        Base::Socket(url) if without_trailing_slashes(&url.pathname()).is_empty() => {
            format!("{}//{}/v1{PATH}", url.protocol(), url.host())
        }
        Base::Socket(url) => url.href(),
    })
}

/// The options `xaiSttURL` writes into the query, in its order.
const XAI_STT_QUERY: [&str; 16] = [
    "model",
    "encoding",
    "sample_rate",
    "interim_results",
    "endpointing",
    "language",
    "format",
    "multichannel",
    "channels",
    "diarize",
    "keyterm",
    "filler_words",
    "smart_turn",
    "smart_turn_timeout",
    "vad_threshold",
    "redact",
];

/// The items `for (const item of value)` visits.
fn iterated(value: &Value, name: &str) -> Result<Vec<String>> {
    match value {
        Value::Array(items) => Ok(items.iter().map(js_coerce).collect()),
        Value::String(text) => Ok(text.chars().map(String::from).collect()),
        _ => Err(Error::type_error(format!("{name} is not iterable"))),
    }
}

/// Every pair of `name` anew, one for each of `values`.
fn replace_all(search: &mut SearchParams, name: &str, values: Vec<String>) {
    search.delete(name);
    values
        .into_iter()
        .for_each(|value| search.append(name, value));
}

/// Whether `language.length > 0`.
fn has_length(value: &Value) -> Result<bool> {
    match value {
        Value::Null => Err(Error::cannot_read(Some(value), "length")),
        Value::String(text) => Ok(!text.is_empty()),
        Value::Array(items) => Ok(!items.is_empty()),
        _ => Ok(false),
    }
}

fn xai_stt_param(url: &mut Url, name: &str, value: &Value) -> Result<()> {
    if name == "keyterm" {
        let terms = iterated(value, "params.keyterm")?;
        url.edit_search(|search| replace_all(search, name, terms));
    } else if name == "redact" {
        let values = match value {
            Value::Array(items) => items.iter().map(js_coerce).collect(),
            single => vec![js_coerce(single)],
        };
        url.edit_search(|search| replace_all(search, name, values));
    } else if name != "language" || has_length(value)? {
        url.set_search_param(name, js_coerce(value));
    }
    Ok(())
}

/// `xaiSttURL(params, baseURL)`.
pub fn xai_stt(options: &Value, invalid: &dyn Fn() -> Error) -> Result<String> {
    const PATH: &str = "/v1/stt";
    let mut url = match text_at(options, "baseURL") {
        None => joined(format!("wss://api.x.ai{PATH}"))?,
        Some(given) => match base_of(&given, invalid)? {
            Base::Api(scheme, base) => {
                let own = base.pathname();
                let own = without_trailing_slashes(&own);
                let path = match own {
                    "" => PATH.to_string(),
                    own if own.ends_with("/stt") => own.to_string(),
                    own => format!("{own}/stt"),
                };
                joined(format!("{scheme}//{}{path}{}", base.host(), base.search()))?
            }
            Base::Socket(base) => own_or(&base, PATH)?,
        },
    };
    if let Some(params) = options.get("params") {
        for name in XAI_STT_QUERY {
            if let Some(value) = params.get(name) {
                xai_stt_param(&mut url, name, value)?;
            }
        }
    }
    Ok(url.href())
}

/// `dashscopeSocketURL(path, baseURL, label)` for a caller-supplied `baseURL`.
fn dashscope_given(given: &str, path: &str, invalid: &dyn Fn() -> Error) -> Result<String> {
    Ok(match base_of(given, invalid)? {
        Base::Api(scheme, url) => format!("{scheme}//{}{path}", url.host()),
        Base::Socket(url) if matches!(url.pathname().as_str(), "" | "/") => {
            own_or(&url, path)?.href()
        }
        Base::Socket(url) => url.href(),
    })
}

/// `dashscopeSocketURL(path, baseURL, label)`.
pub fn dashscope(options: &Value, path: &str, invalid: &dyn Fn() -> Error) -> Result<String> {
    let Some(given) = text_at(options, "baseURL") else {
        return Ok(format!("wss://dashscope.aliyuncs.com{path}"));
    };
    dashscope_given(&given, path, invalid)
}

/// `alibabaRealtimeURL(params, baseURL)`.
pub fn alibaba_realtime(
    options: &Value,
    missing: &dyn Fn() -> Error,
    invalid: &dyn Fn() -> Error,
) -> Result<String> {
    let model = options.get("params").and_then(|params| params.get("model"));
    let model = model
        .and_then(Value::as_str)
        .filter(|model| !model.is_empty());
    let model = model.ok_or_else(missing)?;
    let mut url = joined(dashscope(options, "/api-ws/v1/realtime", invalid)?)?;
    url.set_search_param("model", model.to_string());
    Ok(url.href())
}

/// `/^dashscope(?:-[a-z0-9]+)*\.aliyuncs\.com\.?$/`: hosts every account
/// shares, which do not serve Qwen-Audio-Live.
fn is_shared_dashscope_host(host: &str) -> bool {
    let host = host.strip_suffix('.').unwrap_or(host);
    let Some(prefix) = host.strip_suffix(".aliyuncs.com") else {
        return false;
    };
    let Some(rest) = prefix.strip_prefix("dashscope") else {
        return false;
    };
    rest.is_empty()
        || rest.strip_prefix('-').is_some_and(|tail| {
            tail.split('-').all(|part| {
                !part.is_empty()
                    && part
                        .bytes()
                        .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
            })
        })
}

/// `alibabaLiveURL(params, baseURL)`.
pub fn alibaba_live(
    options: &Value,
    missing: &dyn Fn() -> Error,
    invalid: &dyn Fn() -> Error,
    no_workspace: &dyn Fn() -> Error,
) -> Result<String> {
    let model = options.get("params").and_then(|params| params.get("model"));
    let model = model
        .and_then(Value::as_str)
        .filter(|model| !model.is_empty());
    let model = model.ok_or_else(missing)?;
    let Some(given) = text_at(options, "baseURL") else {
        return Err(no_workspace());
    };
    let mut url = joined(dashscope_given(&given, "/api-ws/v1/live", invalid)?)?;
    if is_shared_dashscope_host(url.hostname()) {
        return Err(no_workspace());
    }
    url.set_search_param("model", model.to_string());
    Ok(url.href())
}

/// `VERTEX_LOCATION_RE`.
fn is_location(text: &str) -> bool {
    let allowed = |byte: u8| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-';
    !text.is_empty() && text.bytes().all(allowed)
}

/// `vertexLocationHost(location)`.
fn vertex_host(location: &str) -> String {
    match location {
        "global" => "aiplatform.googleapis.com".to_string(),
        "us" | "eu" => format!("aiplatform.{location}.rep.googleapis.com"),
        _ => format!("{location}-aiplatform.googleapis.com"),
    }
}

/// `googleBidiGenerateContentURL(location, baseURL)`.
pub fn google_bidi(
    options: &Value,
    misplaced: &dyn Fn() -> Error,
    invalid: &dyn Fn() -> Error,
) -> Result<String> {
    const PATH: &str = "/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent";
    let location = options.get("location").and_then(Value::as_str);
    let location = location
        .filter(|text| is_location(text))
        .ok_or_else(misplaced)?;
    let Some(given) = text_at(options, "baseURL") else {
        return Ok(format!("wss://{}{PATH}", vertex_host(location)));
    };
    Ok(match base_of(&given, invalid)? {
        Base::Api(scheme, url) => format!("{scheme}//{}{PATH}", url.host()),
        Base::Socket(url) if matches!(url.pathname().as_str(), "" | "/") => {
            own_or(&url, PATH)?.href()
        }
        Base::Socket(url) => url.href(),
    })
}

/// The API base an ElevenLabs client has, as the socket at `path`: a `/v1` at
/// its end is part of that path already.
fn elevenlabs(given: Option<String>, path: &str, invalid: &dyn Fn() -> Error) -> Result<Url> {
    let Some(given) = given else {
        return joined(format!("wss://api.elevenlabs.io{path}"));
    };
    match base_of(&given, invalid)? {
        Base::Api(scheme, url) => {
            let own = url.pathname();
            let own = without_trailing_slashes(&own);
            let whole = if own.ends_with(path) {
                own.to_string()
            } else {
                format!("{}{path}", own.strip_suffix("/v1").unwrap_or(own))
            };
            joined(format!("{scheme}//{}{whole}", url.host()))
        }
        Base::Socket(url) => own_or(&url, path),
    }
}

/// The query of the speech-to-text socket, in the order its document lists it.
const ELEVENLABS_STT_QUERY: [&str; 25] = [
    "model_id",
    "audio_format",
    "num_channels",
    "use_multi_channel",
    "language_code",
    "secondary_languages",
    "commit_strategy",
    "vad_threshold",
    "vad_silence_threshold_secs",
    "min_speech_duration_ms",
    "min_silence_duration_ms",
    "include_timestamps",
    "include_language_detection",
    "keyterms",
    "no_verbatim",
    "multilang_mode",
    "diarize",
    "infer_speaker_names",
    "entity_detection",
    "entity_redaction",
    "entity_redaction_mode",
    "transcript_edit",
    "filter_background_audio",
    "keepalive_interval_ms",
    "enable_logging",
];

/// `elevenLabsSpeechToTextRealtimeURL(params, baseURL)`.
pub fn elevenlabs_stt(options: &Value, invalid: &dyn Fn() -> Error) -> Result<String> {
    let mut url = elevenlabs(
        text_at(options, "baseURL"),
        "/v1/speech-to-text/realtime",
        invalid,
    )?;
    let params = options.get("params");
    let given = |name| {
        params
            .and_then(|params| params.get(name))
            .filter(|value| !value.is_null())
    };
    for name in ELEVENLABS_STT_QUERY {
        let values = match given(name) {
            None => continue,
            Some(Value::Array(items)) => items.iter().map(js_coerce).collect(),
            Some(single) => vec![js_coerce(single)],
        };
        url.edit_search(|search| replace_all(search, name, values));
    }
    Ok(url.href())
}

/// `elevenLabsRealtimeURL(baseURL)`.
pub fn elevenlabs_convai(options: &Value, invalid: &dyn Fn() -> Error) -> Result<String> {
    Ok(elevenlabs(text_at(options, "baseURL"), "/v1/convai/realtime", invalid)?.href())
}

/// `falMaiTranscribe2StreamingRealtimeURL(baseURL)`.
pub fn fal_transcribe(options: &Value, invalid: &dyn Fn() -> Error) -> Result<String> {
    const PATH: &str = "/microsoft/mai-transcribe-2-streaming/realtime";
    let Some(given) = text_at(options, "baseURL") else {
        return Ok(format!("wss://fal.run{PATH}"));
    };
    let url = match base_of(&given, invalid)? {
        Base::Api(scheme, url) => {
            let own = url.pathname();
            let own = without_trailing_slashes(&own);
            let whole = if own.ends_with(PATH) {
                own.to_string()
            } else {
                format!("{own}{PATH}")
            };
            joined(format!("{scheme}//{}{whole}{}", url.host(), url.search()))?
        }
        Base::Socket(url) => own_or(&url, PATH)?,
    };
    Ok(url.href())
}
