//! WebSocket sessions, without the socket.
//!
//! A [`Session`] is what one `connect…` function of a package keeps in mind
//! while its socket is open. It says what to open the socket with
//! ([`Handshake`]), makes frames of what the caller sends, reads the server's
//! frames, and has the words for everything that goes wrong. Whoever owns the
//! socket tells it what happened there, and does what it answers: it hands
//! events and errors to the caller, and drops the socket once
//! [`Session::is_stopped`].
//!
//! The order of a session: [`Session::open`]; then [`Session::upgraded`] and
//! [`Session::opened`], or [`Session::refused`] when the server answered the
//! handshake with an HTTP status, or [`Session::failed`] when there was no
//! answer; then frames either way; [`Session::closed`] once the socket is
//! gone, however it went.

pub mod feed;
mod kinds;
pub mod msgpack;
mod read;
mod target;

use base64::Engine;
use serde_json::{json, Map, Value};

use crate::error::{Error, Result};
use crate::json::{js_coerce, js_trim, stringify};
use crate::number::{js_number, number_value};
use crate::response::HttpResponse;
use crate::v8_json;

pub use kinds::{kind_of, kinds_for, Kind};
use kinds::{Audio, Reader, Refusal};
use read::{read, Read};

/// How long a handshake may take when the caller does not say.
const HANDSHAKE_MS: u64 = 15_000;

/// One WebSocket message.
#[derive(Debug, Clone, PartialEq)]
pub enum Frame {
    Text(String),
    Binary(Vec<u8>),
}

/// What to open a socket with.
#[derive(Debug, Clone, PartialEq)]
pub struct Handshake {
    pub url: String,
    /// As the caller and the package gave them; of two that differ only in
    /// case the later one counts.
    pub headers: Vec<(String, String)>,
    /// The subprotocols to offer.
    pub protocols: Vec<String>,
    /// Those to offer in place of the headers where a platform sends none:
    /// a browser does not.
    pub without_headers: Vec<String>,
    /// Milliseconds until the server must have answered.
    pub timeout: Value,
    /// The most bytes one message of the server may have.
    pub max_payload: usize,
    /// False when an HTTP answer to the handshake is a connection that failed,
    /// and its body is of no interest.
    pub reads_refusals: bool,
}

/// What a frame of the server means for the caller.
#[derive(Debug, Clone)]
pub enum Heard {
    Event(Value),
    Error(Box<Error>),
    /// Nothing the caller is told.
    Nothing,
}

/// The state of the socket when the caller wants to send.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Outlet {
    pub is_open: bool,
    /// Bytes given to the socket that have not left yet.
    pub waiting: usize,
}

impl Outlet {
    /// An open socket with nothing on its way.
    pub const CLEAR: Outlet = Outlet {
        is_open: true,
        waiting: 0,
    };
}

#[derive(Debug, Clone)]
pub struct Session {
    kind: &'static Kind,
    /// Samples a second, for the audio messages that say so.
    sample_rate: Value,
    is_open: bool,
    is_stopped: bool,
    /// The caller has been told what ends the session: its close is no news.
    is_explained: bool,
    /// What the server said just before it closes.
    last_words: Option<Map<String, Value>>,
    request_id: Option<String>,
}

fn header<'a>(answer: &'a HttpResponse, name: &str) -> Option<&'a str> {
    let named = |(key, _): &&(String, String)| key.eq_ignore_ascii_case(name);
    answer
        .headers
        .iter()
        .find(named)
        .map(|(_, value)| value.as_str())
}

/// `elevenLabsSpeechToTextRealtimeSampleRate(audioFormat)`: the digits after
/// the last `_` of `pcm_16000`.
pub fn sample_rate(audio_format: Option<&Value>) -> Value {
    let format = audio_format
        .filter(|format| !format.is_null())
        .map(js_coerce);
    let digits = format
        .as_deref()
        .and_then(|format| format.rsplit_once('_'))
        .map(|(_, tail)| tail);
    let digits =
        digits.filter(|tail| !tail.is_empty() && tail.bytes().all(|byte| byte.is_ascii_digit()));
    digits.map_or(json!(16_000), |tail| {
        number_value(js_number(Some(&tail.into())))
    })
}

/// `/unauthori|invalid key|jwt|credential|auth/i`
fn speaks_of_a_key(message: &str) -> bool {
    let message = message.to_ascii_lowercase();
    ["unauthori", "invalid key", "jwt", "credential", "auth"]
        .iter()
        .any(|word| message.contains(word))
}

/// The HTTP status DashScope's error codes stand for.
fn dash_scope_status(code: &str) -> u16 {
    if code.starts_with("InvalidApiKey") {
        401
    } else if code.contains("AccessDenied") {
        403
    } else if code.starts_with("Throttling") {
        429
    } else if code.starts_with("Invalid") {
        400
    } else {
        502
    }
}

/// The body of a refused handshake, as the package keeps it.
fn refusal_body(rule: Refusal, text: &str) -> Value {
    let raw = match rule {
        Refusal::Unread | Refusal::Json => "",
        Refusal::JsonOrTrimmed => js_trim(text),
        Refusal::JsonOrText => text,
    };
    let kept = if raw.is_empty() {
        Value::Null
    } else {
        Value::from(raw)
    };
    v8_json::parse(text).unwrap_or(kept)
}

/// A text at `path` of a body.
fn text_in<'a>(body: &'a Value, path: &[&str]) -> Option<&'a str> {
    let place = path.iter().try_fold(body, |value, key| value.get(key));
    place.and_then(Value::as_str)
}

/// The message of the provider's own that a refusal repeats, and its code.
fn told_of(kind: &Kind, body: &Value) -> (Option<String>, Option<Value>) {
    let holder: &[&str] = match kind.name {
        "openai-live" => &["error"],
        "alibaba-realtime" | "alibaba-live" => &[],
        _ => return (None, None),
    };
    let named = |key| text_in(body, &[holder, &[key]].concat());
    (
        named("message").map(str::to_string),
        named("code").map(Value::from),
    )
}

fn with_code(error: Error, code: Option<Value>) -> Error {
    match code {
        Some(code) => error.with_code(code),
        None => error,
    }
}

impl Session {
    /// A session that is about to open its socket. `options` is the object the
    /// package's `connect…` function takes, its callbacks and its signal left
    /// out.
    pub fn open(kind: &'static Kind, options: &Value) -> Result<(Session, Handshake)> {
        kind.check(options)?;
        let url = kind.target(options)?;
        let params = options.get("params").filter(|params| !params.is_null());
        if kind.reader == Reader::Message && params.is_none() {
            return Err(Error::cannot_read(options.get("params"), "audio_format"));
        }
        let given = options.get("timeout").filter(|timeout| !timeout.is_null());
        let handshake = Handshake {
            url,
            headers: kind.headers(options)?,
            protocols: Vec::new(),
            without_headers: Vec::new(),
            timeout: given.cloned().unwrap_or(json!(HANDSHAKE_MS)),
            max_payload: kind.limit,
            reads_refusals: kind.refusal != Refusal::Unread,
        };
        let session = Session {
            kind,
            sample_rate: sample_rate(params.and_then(|params| params.get("audio_format"))),
            is_open: false,
            is_stopped: false,
            is_explained: false,
            last_words: None,
            request_id: None,
        };
        Ok((session, handshake))
    }

    /// Whether the session is over for the caller: the socket is to be dropped,
    /// and nothing it still brings counts.
    pub fn is_stopped(&self) -> bool {
        self.is_stopped
    }

    /// The caller closed the session.
    pub fn stop(&mut self) {
        self.is_stopped = true;
    }

    /// An error about this session's socket, with fal's number for it.
    fn error(&self, message: impl Into<String>, status: u16) -> Error {
        let error = self.kind.error(message, status);
        match &self.request_id {
            Some(id) => error.with_extra("request_id", id.as_str().into()),
            None => error,
        }
    }

    fn of_connection(&self, what: &str, status: u16) -> Error {
        self.error(format!("{} {what}", self.kind.connection), status)
    }

    /// The caller gave up. The error is for a caller still waiting for the
    /// socket to open.
    pub fn cancelled(&mut self) -> Option<Error> {
        self.is_stopped = true;
        (!self.is_open).then(|| self.kind.cancelled())
    }

    /// fal's number for the request that `answer` answers.
    fn note_request(&mut self, answer: &HttpResponse) {
        if self.kind.reader == Reader::Fal {
            self.request_id = header(answer, "x-fal-request-id").map(str::to_string);
        }
    }

    /// The server took the handshake; `answer` holds its headers.
    pub fn upgraded(&mut self, answer: &HttpResponse) {
        self.note_request(answer);
    }

    /// The socket is open: the caller gets the connection.
    pub fn opened(&mut self) {
        self.is_open = !self.is_stopped;
    }

    /// The server answered the handshake with an HTTP status of its own.
    /// `body` is none when it was cut short, or longer than 32,000 characters.
    pub fn refused(&mut self, answer: &HttpResponse, body: Option<&str>) -> Error {
        self.is_stopped = true;
        self.note_request(answer);
        let status = answer.status;
        let body = body.map_or(Value::Null, |text| refusal_body(self.kind.refusal, text));
        let (detail, code) = told_of(self.kind, &body);
        let detail = detail.map_or(String::new(), |detail| format!(": {detail}"));
        let message = match self.kind.handshake {
            (words, true) => format!("{words} with HTTP {status}{detail}"),
            (words, false) => words.to_string(),
        };
        with_code(self.error(message, status), code).with_body(body)
    }

    /// The connection failed: it could not be made, or it broke off with an
    /// error. None when the caller has no more interest in it.
    pub fn failed(&mut self) -> Option<Error> {
        if self.is_open && self.is_stopped {
            return None;
        }
        self.is_explained = true;
        Some(self.of_connection("failed", 502))
    }

    /// The socket is gone. `code` is 1006 for one that broke off without a
    /// close frame, 1005 for a close frame without a code. The error is for a
    /// caller who did not ask for this and has not been told why.
    pub fn closed(&mut self, code: u16, reason: &str) -> Option<Error> {
        let was_stopped = self.is_stopped;
        self.is_stopped = true;
        let facts = Map::from_iter([
            ("closeCode".to_string(), Value::from(code)),
            ("reason".to_string(), Value::from(reason)),
        ]);
        if !self.is_open {
            let error = self.of_connection("closed before opening", 502);
            let body = self
                .kind
                .session
                .map_or(Value::Null, |_| Value::Object(facts));
            return Some(error.with_body(body));
        }
        let session = self.kind.session?;
        let is_news = code != 1000 || self.last_words.is_some();
        if was_stopped || self.is_explained || !is_news {
            return None;
        }
        Some(self.close_error(session, code, reason, facts))
    }

    fn close_error(
        &self,
        session: &str,
        code: u16,
        reason: &str,
        facts: Map<String, Value>,
    ) -> Error {
        let words = self.last_words.clone().unwrap_or_default();
        let said = words
            .get("error")
            .and_then(Value::as_str)
            .filter(|said| !said.is_empty());
        let message = match said.or(Some(reason).filter(|reason| !reason.is_empty())) {
            Some(message) => message.to_string(),
            None => format!("{session} closed with code {code}"),
        };
        let is_about_a_key = match self.kind.name {
            "elevenlabs-convai" => code == 4001,
            "fal-transcribe" => code == 1008 || speaks_of_a_key(&message),
            _ => false,
        };
        let kind = words.get("message_type").cloned();
        let body: Map<String, Value> = facts.into_iter().chain(words).collect();
        let error = self.error(message, if is_about_a_key { 401 } else { 502 });
        with_code(error, kind).with_body(Value::Object(body))
    }

    /// Read a frame of the server.
    pub fn received(&mut self, frame: &Frame) -> Heard {
        if self.is_stopped {
            return Heard::Nothing;
        }
        let Ok(what) = read(self.kind.reader, frame) else {
            self.is_stopped = true;
            let message = format!("Invalid {}", self.kind.event);
            return Heard::Error(Box::new(self.error(message, 502)));
        };
        match what {
            Read::Event(event) => Heard::Event(event),
            Read::Final(event) => {
                self.is_explained = true;
                Heard::Event(event)
            }
            Read::Warned(event) => {
                self.last_words = Some(words_of(&event, ["message_type", "error"]));
                Heard::Event(event)
            }
            Read::Doomed(map) => {
                self.last_words = Some(words_of(&Value::Object(map), ["status", "error"]));
                Heard::Nothing
            }
            Read::Refused(map) => Heard::Error(Box::new(self.dash_scope_refusal(map))),
            Read::Failed(map) => Heard::Error(Box::new(self.fal_failure(map))),
            Read::Note => Heard::Nothing,
        }
    }

    fn dash_scope_refusal(&mut self, map: Map<String, Value>) -> Error {
        self.is_explained = true;
        let text = |key| map.get(key).and_then(Value::as_str).unwrap_or_default();
        let (code, message) = (text("code"), text("message"));
        let error = self
            .error(message, dash_scope_status(code))
            .with_code(code.into());
        error.with_body(Value::Object(map))
    }

    fn fal_failure(&mut self, map: Map<String, Value>) -> Error {
        self.is_stopped = true;
        let text = |key| {
            map.get(key)
                .and_then(Value::as_str)
                .filter(|text| !text.is_empty())
        };
        let message = text("reason")
            .or(text("error"))
            .unwrap_or("Fal realtime error");
        self.error(message, 502).with_body(Value::Object(map))
    }

    /// Whether a frame may be sent now.
    fn check_outlet(&mut self, outlet: Outlet) -> Result<()> {
        if self.is_stopped || !outlet.is_open {
            return Err(self.kind.lapsed());
        }
        if !self.kind.minds_backlog || outlet.waiting <= self.kind.limit {
            return Ok(());
        }
        self.is_stopped = true;
        Err(self
            .kind
            .error(format!("{} is backlogged", self.kind.connection), 503))
    }

    fn frame_of(&self, event: &Value) -> Result<Frame> {
        if self.kind.reader == Reader::Fal {
            return msgpack::encode(event).map(Frame::Binary);
        }
        Ok(Frame::Text(stringify(event)))
    }

    /// The frame an event of the caller is sent as.
    pub fn send(&mut self, event: &Value, outlet: Outlet) -> Result<Frame> {
        self.check_outlet(outlet)?;
        self.frame_of(event)
    }

    /// What the caller can do with an open session of this kind.
    pub fn kind(&self) -> &'static Kind {
        self.kind
    }

    /// The frame a piece of audio is sent as. `options` is what only the
    /// ElevenLabs transcription takes: `{commit, sample_rate, previous_text}`.
    pub fn send_audio(&mut self, audio: &[u8], options: &Value, outlet: Outlet) -> Result<Frame> {
        let base64 = || base64::engine::general_purpose::STANDARD.encode(audio);
        let event = match self.kind.audio {
            Audio::None => return Err(self.lacks("takes no audio")),
            Audio::Bytes => None,
            Audio::Event(kind) => Some(json!({ "type": kind, "audio": base64() })),
            Audio::Chunk => Some(self.chunk(base64(), options)),
        };
        self.check_outlet(outlet)?;
        event.map_or_else(
            || Ok(Frame::Binary(audio.to_vec())),
            |event| self.frame_of(&event),
        )
    }

    fn chunk(&self, audio: String, options: &Value) -> Value {
        let given = |name| options.get(name).filter(|value| !value.is_null());
        let mut chunk = json!({
            "message_type": "input_audio_chunk",
            "audio_base_64": audio,
            "commit": given("commit").unwrap_or(&Value::Bool(false)),
            "sample_rate": given("sample_rate").unwrap_or(&self.sample_rate),
        });
        if let Some(text) = options.get("previous_text") {
            chunk["previous_text"] = text.clone();
        }
        chunk
    }

    /// The frame that ends the audio sent so far.
    pub fn commit(&mut self, outlet: Outlet) -> Result<Frame> {
        let event = match self.kind.name {
            "elevenlabs-stt" => self.chunk(String::new(), &json!({ "commit": true })),
            "fal-transcribe" => json!({ "type": "input_audio_buffer.commit" }),
            _ => return Err(self.lacks("has nothing to commit")),
        };
        self.check_outlet(outlet)?;
        self.frame_of(&event)
    }

    /// A caller of Rust asks for what this kind of session does not do; in
    /// JavaScript its connection has no such method.
    fn lacks(&self, what: &str) -> Error {
        Error::usage(format!("{} {what}", self.kind.connection))
    }
}

/// The two facts of a server's message that the error for its close repeats.
fn words_of(event: &Value, names: [&str; 2]) -> Map<String, Value> {
    let facts = names
        .into_iter()
        .filter_map(|name| Some((name.to_string(), event.get(name)?.clone())));
    facts.collect()
}
