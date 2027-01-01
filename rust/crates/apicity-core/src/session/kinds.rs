//! What sets one session apart from another: its words, its limits, and how
//! its frames are read.

use serde_json::{Map, Value};

use crate::error::{Error, Result};
use crate::json::js_coerce;
use crate::request::{Context, Input};

use super::target;

const KIB: usize = 1024;
const MIB: usize = 1024 * KIB;

/// What one frame of the server must be, and what else the session reads out
/// of it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum Reader {
    /// An object whose `type` is a text, in a text frame.
    Typed,
    /// The same in either kind of frame, where `session.closed` is the last
    /// word.
    Live,
    /// The same in either kind of frame, or DashScope's `{code, message}`,
    /// which refuses the session.
    DashScope,
    /// DashScope's JSON event frames and `{code, message}` refusals, where
    /// `session.closed` is the last word.
    DashScopeLive,
    /// An object whose `header.event` is a text, in a text frame.
    Headed,
    /// Any object, in either kind of frame.
    Object,
    /// An object whose `message_type` is a text, in either kind of frame; an
    /// `error` in it says why the server is about to close.
    Message,
    /// MessagePack in binary frames, JSON in text frames, and fal's own notes
    /// among the events.
    Fal,
}

/// How the body of a refused handshake is kept.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum Refusal {
    /// It is not read: a refusal is a connection that failed.
    Unread,
    /// JSON, or nothing.
    Json,
    /// JSON, or its text without the space around it.
    JsonOrTrimmed,
    /// JSON, or its text.
    JsonOrText,
}

/// How audio is sent.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum Audio {
    None,
    /// As the bytes of a binary frame.
    Bytes,
    /// In a JSON event of this `type`, carrying base64 `audio`.
    Event(&'static str),
    /// In an `input_audio_chunk` message, with its sample rate.
    Chunk,
}

/// One `connect…` function of a package.
#[derive(Debug)]
pub struct Kind {
    /// Its name in the spec.
    pub name: &'static str,
    /// The provider whose package exports it.
    pub provider: &'static str,
    /// The package's function, and the one that answers where its socket is,
    /// with the options that one takes in turn.
    pub connect: &'static str,
    pub locate: Option<(&'static str, &'static [&'static str])>,
    /// The class of the errors it raises.
    pub(super) error: &'static str,
    /// What its errors call the connection: `Live connection`.
    pub(super) connection: &'static str,
    /// What its errors call one event of the server: `Live event`.
    pub(super) event: &'static str,
    /// What its errors call the handshake, and whether they name the status.
    pub(super) handshake: (&'static str, bool),
    /// What its errors call the session, for one that reports a close nobody
    /// asked for.
    pub(super) session: Option<&'static str>,
    /// The most bytes a frame of the server may have, and that may wait to be
    /// sent.
    pub(super) limit: usize,
    /// Whether a send is refused while more than `limit` bytes wait.
    pub(super) minds_backlog: bool,
    pub(super) reader: Reader,
    pub(super) refusal: Refusal,
    pub(super) audio: Audio,
    /// Whether `onClose` is told the code and the reason.
    pub(super) tells_close: bool,
}

const TYPICAL: Kind = Kind {
    name: "",
    provider: "",
    connect: "",
    locate: None,
    error: "",
    connection: "Realtime connection",
    event: "realtime event",
    handshake: ("Realtime handshake failed", true),
    session: None,
    limit: MIB,
    minds_backlog: true,
    reader: Reader::Typed,
    refusal: Refusal::Json,
    audio: Audio::None,
    tells_close: false,
};

pub(super) static KINDS: [Kind; 11] = [
    Kind {
        name: "openai-realtime",
        provider: "openai",
        connect: "connectOpenAiRealtime",
        error: "OpenAiError",
        event: "Realtime event",
        limit: 8 * MIB,
        minds_backlog: false,
        refusal: Refusal::Unread,
        ..TYPICAL
    },
    Kind {
        name: "openai-live",
        provider: "openai",
        connect: "connectOpenAiLive",
        locate: Some(("openAiLiveSessionsURL", &["baseURL"])),
        error: "OpenAiError",
        connection: "Live connection",
        event: "Live event",
        handshake: ("Live handshake failed", true),
        session: Some("Live session"),
        limit: 8 * MIB,
        reader: Reader::Live,
        tells_close: true,
        ..TYPICAL
    },
    Kind {
        name: "xai-realtime",
        provider: "xai",
        connect: "connectXaiRealtime",
        error: "XaiError",
        event: "Realtime event",
        handshake: ("Realtime handshake failed", false),
        ..TYPICAL
    },
    Kind {
        name: "xai-stt",
        provider: "xai",
        connect: "connectXaiStt",
        locate: Some(("xaiSttURL", &["params", "baseURL"])),
        error: "XaiError",
        connection: "STT connection",
        event: "STT event",
        handshake: ("STT handshake failed", true),
        refusal: Refusal::JsonOrTrimmed,
        audio: Audio::Bytes,
        ..TYPICAL
    },
    Kind {
        name: "alibaba-inference",
        provider: "alibaba",
        connect: "connectAlibabaInference",
        locate: Some(("alibabaInferenceURL", &["baseURL"])),
        error: "AlibabaError",
        connection: "Inference connection",
        event: "inference event",
        handshake: ("Inference handshake failed", true),
        reader: Reader::Headed,
        audio: Audio::Bytes,
        ..TYPICAL
    },
    Kind {
        name: "alibaba-realtime",
        provider: "alibaba",
        connect: "connectAlibabaRealtime",
        locate: Some(("alibabaRealtimeURL", &["params", "baseURL"])),
        error: "AlibabaError",
        session: Some("Realtime session"),
        limit: 8 * MIB,
        reader: Reader::DashScope,
        refusal: Refusal::JsonOrText,
        audio: Audio::Event("input_audio_buffer.append"),
        tells_close: true,
        ..TYPICAL
    },
    Kind {
        name: "alibaba-live",
        provider: "alibaba",
        connect: "connectAlibabaLive",
        locate: Some(("alibabaLiveURL", &["params", "baseURL"])),
        error: "AlibabaError",
        connection: "Live connection",
        event: "live event",
        handshake: ("Live handshake failed", true),
        session: Some("Live session"),
        limit: 8 * MIB,
        reader: Reader::DashScopeLive,
        refusal: Refusal::JsonOrText,
        audio: Audio::Event("session.input_audio.append"),
        tells_close: true,
        ..TYPICAL
    },
    Kind {
        name: "google-bidi",
        provider: "google",
        connect: "connectGoogleBidiGenerateContent",
        locate: Some(("googleBidiGenerateContentURL", &["location", "baseURL"])),
        error: "GoogleError",
        connection: "Live API connection",
        event: "Live API message",
        handshake: ("Live API handshake failed", true),
        session: Some("Live API session"),
        reader: Reader::Object,
        ..TYPICAL
    },
    Kind {
        name: "elevenlabs-stt",
        provider: "elevenlabs",
        connect: "connectElevenLabsSpeechToTextRealtime",
        locate: Some(("elevenLabsSpeechToTextRealtimeURL", &["params", "baseURL"])),
        error: "ElevenLabsError",
        connection: "Realtime speech-to-text connection",
        event: "realtime speech-to-text message",
        handshake: ("Realtime speech-to-text handshake failed", true),
        session: Some("Realtime speech-to-text session"),
        reader: Reader::Message,
        refusal: Refusal::JsonOrTrimmed,
        audio: Audio::Chunk,
        ..TYPICAL
    },
    Kind {
        name: "elevenlabs-convai",
        provider: "elevenlabs",
        connect: "connectElevenLabsRealtime",
        locate: Some(("elevenLabsRealtimeURL", &["baseURL"])),
        error: "ElevenLabsError",
        session: Some("Realtime session"),
        limit: 8 * MIB,
        refusal: Refusal::JsonOrTrimmed,
        audio: Audio::Event("input_audio_buffer.append"),
        ..TYPICAL
    },
    Kind {
        name: "fal-transcribe",
        provider: "fal",
        connect: "connectFalMaiTranscribe2StreamingRealtime",
        locate: Some(("falMaiTranscribe2StreamingRealtimeURL", &["baseURL"])),
        error: "FalError",
        session: Some("Realtime session"),
        reader: Reader::Fal,
        refusal: Refusal::JsonOrTrimmed,
        audio: Audio::Event("input_audio_buffer.append"),
        ..TYPICAL
    },
];

/// The kind of session the spec calls `name`.
pub fn kind_of(name: &str) -> Option<&'static Kind> {
    KINDS.iter().find(|kind| kind.name == name)
}

/// The sessions one provider's package can open.
pub fn kinds_for(provider: &str) -> impl Iterator<Item = &'static Kind> + '_ {
    KINDS.iter().filter(move |kind| kind.provider == provider)
}

/// fal files every error under a type, by its status.
fn fal_type(status: u16) -> &'static str {
    match status {
        401 | 403 => "authorization_error",
        404 => "not_found",
        429 => "rate_limited",
        400 | 422 => "validation_error",
        _ => "server_error",
    }
}

fn option_text(options: &Value, name: &str) -> String {
    options.get(name).map_or("undefined".to_string(), js_coerce)
}

/// The header a package sets to the caller's key as it is: `undefined` is no
/// value for one.
fn plain_key(header: &str, key: Option<&Value>) -> Result<(String, String)> {
    let Some(key) = key else {
        let message = format!("Invalid value \"undefined\" for header \"{header}\"");
        return Err(Error::type_error(message).with_code("ERR_HTTP_INVALID_HEADER_VALUE".into()));
    };
    Ok((header.to_string(), js_coerce(key)))
}

impl Kind {
    /// The options a client's own function hands to its `connect…`: the
    /// caller's, with what the client was made with.
    pub fn client_options(&self, options: &Value, input: &Input, context: &Context) -> Value {
        let mut out = crate::json::js_spread(options);
        let mut put = |name: &str, value: Option<Value>| {
            out.shift_remove(name);
            out.extend(value.map(|value| (name.to_string(), value)));
        };
        let of_client = |name: &str| {
            context
                .options
                .get(name)
                .filter(|value| !value.is_null())
                .cloned()
        };
        let key = context.options.get("apiKey").cloned();
        put(
            "apiKey",
            key.or_else(|| context.credential.clone().map(Value::from)),
        );
        let base = of_client("baseURL").or_else(|| context.base_url.clone().map(Value::from));
        match self.name {
            "google-bidi" => {
                put(
                    "location",
                    input.positional.get("location").cloned().map(Value::from),
                );
                put(
                    "oauthToken",
                    of_client("oauthToken").filter(Value::is_string),
                );
                put("baseURL", base);
            }
            "fal-transcribe" => {
                let own = options
                    .get("baseURL")
                    .filter(|value| !value.is_null())
                    .cloned();
                put("baseURL", own.or_else(|| of_client("runBaseURL")));
            }
            _ => put("baseURL", base),
        }
        Value::Object(out)
    }

    /// An error of the package's own class.
    pub(super) fn error(&self, message: impl Into<String>, status: u16) -> Error {
        let error = Error::api(self.error, message, status).with_body(Value::Null);
        if self.reader != Reader::Fal {
            return error;
        }
        error.with_extra("type", fal_type(status).into())
    }

    /// The caller gave up before the socket was open.
    pub fn cancelled(&self) -> Error {
        self.error(format!("{} cancelled", self.connection), 499)
    }

    /// The caller wants to send, and the socket is gone.
    pub fn lapsed(&self) -> Error {
        self.error(format!("{} is closed", self.connection), 499)
    }

    /// The class of the errors its package raises.
    pub fn error_class(&self) -> &'static str {
        self.error
    }

    /// Whether an event goes out as MessagePack, where it can hold bytes, and
    /// not as JSON text.
    pub fn packs(&self) -> bool {
        self.reader == Reader::Fal
    }

    /// Whether audio goes out as the bytes themselves.
    pub fn sends_audio_as_bytes(&self) -> bool {
        self.audio == Audio::Bytes
    }

    /// Whether an open session takes audio, however that goes out.
    pub fn takes_audio(&self) -> bool {
        self.audio != Audio::None
    }

    /// Whether an open session can end the audio sent so far.
    pub fn commits(&self) -> bool {
        matches!(self.audio, Audio::Chunk) || self.reader == Reader::Fal
    }

    /// The callback a package hands the server's events to.
    pub fn listener(&self) -> &'static str {
        if self.reader == Reader::Message {
            "onMessage"
        } else {
            "onEvent"
        }
    }

    /// Whether the package tells its `onClose` the code and the reason.
    pub fn tells_close(&self) -> bool {
        self.tells_close
    }

    fn misplaced(&self, what: &str) -> Error {
        self.error(format!("Invalid {what} baseURL"), 400)
    }

    /// Where the socket is: what the package's own URL function answers.
    pub fn target(&self, options: &Value) -> Result<String> {
        let nameless = || self.error("Realtime requires a call ID or model", 400);
        match self.name {
            "openai-realtime" => {
                target::call_or_model(options, "wss://api.openai.com/v1/realtime", &nameless)
            }
            "xai-realtime" => {
                target::call_or_model(options, "wss://api.x.ai/v1/realtime", &nameless)
            }
            "openai-live" => target::openai_live(options, &|| self.misplaced("Live")),
            "xai-stt" => target::xai_stt(options, &|| self.misplaced("STT")),
            "alibaba-inference" => target::dashscope(options, "/api-ws/v1/inference", &|| {
                self.misplaced("inference")
            }),
            "alibaba-realtime" => target::alibaba_realtime(
                options,
                &|| self.error("Realtime requires a model", 400),
                &|| self.misplaced("realtime"),
            ),
            "alibaba-live" => target::alibaba_live(
                options,
                &|| self.error("Live requires a model", 400),
                &|| self.misplaced("live"),
                &|| {
                    self.error(
                        "Live requires the baseURL of a Model Studio workspace, such as \
                         https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com or \
                         https://{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com; the shared \
                         dashscope hosts do not serve it",
                        400,
                    )
                },
            ),
            "google-bidi" => target::google_bidi(
                options,
                &|| {
                    let message = "Google Vertex location must be a non-empty region, \
                                   multi-region or 'global' (e.g. 'us', 'us-central1')";
                    self.error(message, 400)
                },
                &|| self.misplaced("Live API"),
            ),
            "elevenlabs-stt" => {
                target::elevenlabs_stt(options, &|| self.misplaced("realtime speech-to-text"))
            }
            "elevenlabs-convai" => {
                target::elevenlabs_convai(options, &|| self.misplaced("realtime"))
            }
            _ => target::fal_transcribe(options, &|| self.misplaced("realtime")),
        }
    }

    /// The headers that say who is calling.
    fn credentials(&self, options: &Value) -> Result<(String, String)> {
        let bearer = |name| {
            (
                "Authorization".to_string(),
                format!("Bearer {}", option_text(options, name)),
            )
        };
        Ok(match self.name {
            "elevenlabs-stt" => plain_key("xi-api-key", options.get("apiKey"))?,
            "elevenlabs-convai" => bearer("clientSecret"),
            "fal-transcribe" => (
                "Authorization".to_string(),
                format!("Key {}", option_text(options, "apiKey")),
            ),
            "google-bidi" => {
                let token = options.get("oauthToken").and_then(Value::as_str);
                match token.filter(|token| !token.is_empty()) {
                    Some(_) => bearer("oauthToken"),
                    None => {
                        let key = options.get("apiKey").filter(|key| !key.is_null());
                        (
                            "x-goog-api-key".to_string(),
                            key.map(js_coerce).unwrap_or_default(),
                        )
                    }
                }
            }
            _ => bearer("apiKey"),
        })
    }

    /// The headers to open the socket with: the caller's, then who is calling.
    pub(super) fn headers(&self, options: &Value) -> Result<Vec<(String, String)>> {
        let mut headers = Map::new();
        let takes_headers = !matches!(self.name, "openai-realtime" | "xai-realtime");
        if let Some(own) = options.get("headers").filter(|_| takes_headers) {
            headers.extend(crate::json::js_spread(own));
        }
        let (name, value) = self.credentials(options)?;
        headers.insert(name, value.into());
        Ok(headers
            .iter()
            .map(|(name, value)| (name.clone(), js_coerce(value)))
            .collect())
    }

    /// What a package holds against the options before it looks at the rest.
    pub(super) fn check(&self, options: &Value) -> Result<()> {
        let secret = options.get("clientSecret");
        if self.name == "elevenlabs-convai" && !crate::request::is_truthy(secret) {
            return Err(self.error("Realtime requires a clientSecret", 400));
        }
        Ok(())
    }
}
