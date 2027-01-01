//! WebSocket sessions: a connection that is opened, talked over and closed.

mod dial;
mod line;
mod place;
mod talk;
mod upgrade;

use std::io;
use std::sync::Arc;
use std::time::Duration;

use apicity_core::json::{js_coerce, js_received};
use apicity_core::session::feed::{self, Control, Feed};
use apicity_core::session::{Handshake, Kind, Session};
use apicity_core::{Error, ErrorKind, HttpResponse, Result};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde_json::Value;
use ureq::rustls::ClientConfig;

use crate::agent::default_trust;
use crate::Transport;

use dial::Dialed;
use line::Line;
pub use line::{Closed, Quiet};
use place::Place;
use talk::Talk;
use upgrade::{upgrade, Answered};

/// An open session with a provider.
///
/// Every method takes `&self`: one thread can send while another waits for
/// what the server says. The connection ends when the server closes it, when
/// [`Connection::close`] is called, or when it is dropped.
///
/// ```no_run
/// # fn talk(connection: apicity_transport::Connection) -> apicity_core::Result<()> {
/// use serde_json::json;
///
/// connection.send(&json!({"type": "response.create"}))?;
/// for event in &connection {
///     let event = event?;
///     println!("{event}");
///     if event["type"] == "response.done" {
///         connection.close();
///     }
/// }
/// # Ok(())
/// # }
/// ```
pub struct Connection {
    line: Line,
}

impl Connection {
    /// Send an event. In a session that packs its events (fal's), an object
    /// `{"$bytes": {"base64": "…"}}` stands for bytes.
    pub fn send(&self, event: &Value) -> Result<()> {
        self.line.send(|talk, outlet| talk.send(event, outlet))
    }

    /// Send a piece of audio, for a session that takes audio.
    pub fn send_audio(&self, audio: &[u8]) -> Result<()> {
        self.send_audio_with(audio, &Value::Null)
    }

    /// The same with the options that ElevenLabs' transcription takes:
    /// `commit`, `sample_rate` and `previous_text`.
    pub fn send_audio_with(&self, audio: &[u8], options: &Value) -> Result<()> {
        self.line
            .send(|talk, outlet| talk.send_audio(audio, options, outlet))
    }

    /// End the audio sent so far, for a session that waits for that.
    pub fn commit(&self) -> Result<()> {
        self.line.send(|talk, outlet| talk.commit(outlet))
    }

    /// Wait for the next event. An error need not be the end: `None` is,
    /// and [`Connection::closed`] then says how it came.
    pub fn receive(&self) -> Option<Result<Value>> {
        self.line.receive()
    }

    /// The same, for no longer than `wait`.
    pub fn receive_within(
        &self,
        wait: Duration,
    ) -> std::result::Result<Option<Result<Value>>, Quiet> {
        self.line.receive_within(wait)
    }

    /// Drop the connection. What was sent before still leaves; what the
    /// server says from now on does not count.
    pub fn close(&self) {
        self.line.close();
    }

    /// How the socket was closed, once it is and [`Connection::receive`] has
    /// said so.
    pub fn closed(&self) -> Option<Closed> {
        self.line.closed()
    }
}

/// The events of a connection, until its end.
pub struct Events<'a>(&'a Line);

impl Iterator for Events<'_> {
    type Item = Result<Value>;

    fn next(&mut self) -> Option<Self::Item> {
        self.0.receive()
    }
}

impl<'a> IntoIterator for &'a Connection {
    type Item = Result<Value>;
    type IntoIter = Events<'a>;

    fn into_iter(self) -> Events<'a> {
        Events(&self.line)
    }
}

/// An open transcription of Fireworks: audio goes in, texts come out.
pub struct Transcription {
    line: Line,
}

fn random_bytes() -> Result<[u8; 16]> {
    let mut random = [0; 16];
    getrandom::getrandom(&mut random)
        .map_err(|error| Error::new(ErrorKind::Network, error.to_string()))?;
    Ok(random)
}

/// Sixteen random bytes as a UUID of version four.
fn random_uuid() -> Result<String> {
    let mut random = random_bytes()?;
    random[6] = random[6] & 0x0f | 0x40;
    random[8] = random[8] & 0x3f | 0x80;
    let digits = hex::encode(random);
    let parts = [
        &digits[..8],
        &digits[8..12],
        &digits[12..16],
        &digits[16..20],
        &digits[20..],
    ];
    Ok(parts.join("-"))
}

impl Transcription {
    fn tell(&self, control: &Control) -> Result<()> {
        let text = feed::control(control)?;
        self.line.send(|talk, outlet| talk.send_text(text, outlet))
    }

    /// Send a piece of audio.
    pub fn send_audio(&self, audio: &[u8]) -> Result<()> {
        self.line
            .send(|talk, outlet| talk.send_audio(audio, &Value::Null, outlet))
    }

    /// Have the server forget what was said. It repeats `reset_id`, or an id
    /// of this connection's making.
    pub fn clear_state(&self, reset_id: Option<&str>) -> Result<()> {
        let reset_id = reset_id.map_or_else(random_uuid, |id| Ok(id.to_string()))?;
        self.tell(&Control::Clear {
            event_id: random_uuid()?,
            reset_id,
        })
    }

    /// Have the server send `trace_id` back with its next result.
    pub fn trace(&self, trace_id: impl Into<Value>) -> Result<()> {
        self.tell(&Control::Trace {
            event_id: random_uuid()?,
            trace_id: trace_id.into(),
        })
    }

    /// Say that no more audio comes. The rest of the text still arrives.
    pub fn finish(&self) -> Result<()> {
        self.tell(&Control::Finish)
    }

    /// Wait for the next result; none once the connection is over.
    pub fn receive(&self) -> Option<Result<Value>> {
        self.line.receive()
    }

    /// The same, for no longer than `wait`.
    pub fn receive_within(
        &self,
        wait: Duration,
    ) -> std::result::Result<Option<Result<Value>>, Quiet> {
        self.line.receive_within(wait)
    }

    /// Drop the connection.
    pub fn close(&self) {
        self.line.close();
    }

    /// How the socket was closed, once it is.
    pub fn closed(&self) -> Option<Closed> {
        self.line.closed()
    }
}

impl<'a> IntoIterator for &'a Transcription {
    type Item = Result<Value>;
    type IntoIter = Events<'a>;

    fn into_iter(self) -> Events<'a> {
        Events(&self.line)
    }
}

/// The longest timer of Node, in milliseconds.
const LONGEST_TIMER: f64 = 2_147_483_647.0;

/// A timer in milliseconds. Zero is none, as in Node, whose words these are
/// for what is no timer.
fn patience_of(timeout: &Value) -> Result<Option<Duration>> {
    let length = match timeout {
        Value::Null => return Ok(None),
        Value::Number(length) => length.as_f64().unwrap_or_default(),
        other => {
            let message = format!(
                "The \"timeout\" argument must be of type number. Received {}",
                js_received(Some(other))
            );
            return Err(Error::type_error(message).with_code("ERR_INVALID_ARG_TYPE".into()));
        }
    };
    if length < 0.0 {
        let message = format!(
            "The value of \"timeout\" is out of range. \
             It must be a non-negative finite number. Received {}",
            js_coerce(timeout)
        );
        return Err(Error::js("RangeError", message).with_code("ERR_OUT_OF_RANGE".into()));
    }
    let length = Duration::from_secs_f64(length.min(LONGEST_TIMER) / 1000.0);
    Ok((!length.is_zero()).then_some(length))
}

/// Open a socket. The outer error is a request that nobody can send, the
/// inner one a connection that failed.
fn dial(
    handshake: &Handshake,
    trust: impl FnOnce() -> Arc<ClientConfig>,
) -> Result<io::Result<(Dialed, Answered)>> {
    let place = Place::of(&handshake.url)?;
    // To know the answer by.
    let key = BASE64.encode(random_bytes()?);
    let request = place.request(handshake, &key)?;
    let patience = patience_of(&handshake.timeout)?;
    let connect = || {
        let mut dialed = Dialed::to(&place, trust, patience)?;
        let answered = upgrade(&mut dialed, &request, handshake, &key)?;
        Ok((dialed, answered))
    };
    Ok(connect())
}

/// The error of a feed whose socket did not open. The address stays out of
/// it: it can hold the key.
fn feed_failure(answer: Option<&HttpResponse>) -> Error {
    let Some(answer) = answer else {
        return Error::new(ErrorKind::Network, "The WebSocket connection failed");
    };
    let message = format!("The WebSocket handshake failed with HTTP {}", answer.status);
    Error::new(ErrorKind::Network, message).with_status(answer.status)
}

impl Transport {
    fn trust(&self) -> Arc<ClientConfig> {
        self.tls.clone().unwrap_or_else(default_trust)
    }

    /// Open a session. `options` is what the package's `connect…` function
    /// takes, without its callbacks and its signal.
    pub fn connect(&self, kind: &'static Kind, options: &Value) -> Result<Connection> {
        let (mut session, handshake) = Session::open(kind, options)?;
        let failure = |mut session: Session| session.failed().unwrap_or_else(|| kind.cancelled());
        let (dialed, answered) = match dial(&handshake, || self.trust())? {
            Ok(opened) => opened,
            Err(_) => return Err(failure(session)),
        };
        let rest = match answered {
            Answered::Refused { answer, body } if handshake.reads_refusals => {
                return Err(session.refused(&answer, body.as_deref()));
            }
            Answered::Refused { .. } => return Err(failure(session)),
            Answered::Garbled { answer } => {
                session.upgraded(&answer);
                return Err(failure(session));
            }
            Answered::Opened { answer, rest } => {
                session.upgraded(&answer);
                rest
            }
        };
        session.opened();
        let talk = Talk::Session(Box::new(session));
        let line = dialed
            .into_parts()
            .and_then(|parts| Line::over(parts, rest, handshake.max_payload, talk));
        line.map(|line| Connection { line })
            .map_err(|_| kind.lapsed())
    }

    fn open_feed(&self, feed: Feed, options: &Value) -> Result<Line> {
        let handshake = feed::open(feed, options)?;
        let (dialed, answered) =
            dial(&handshake, || self.trust())?.map_err(|_| feed_failure(None))?;
        let rest = match answered {
            Answered::Opened { rest, .. } => rest,
            Answered::Garbled { .. } => return Err(feed_failure(None)),
            Answered::Refused { answer, .. } => return Err(feed_failure(Some(&answer))),
        };
        let line = dialed
            .into_parts()
            .and_then(|parts| Line::over(parts, rest, handshake.max_payload, Talk::feed(feed)));
        line.map_err(|_| feed_failure(None))
    }

    /// Open a streaming transcription of Fireworks.
    pub fn transcribe(&self, options: &Value) -> Result<Transcription> {
        let line = self.open_feed(Feed::FireworksTranscription, options)?;
        Ok(Transcription { line })
    }

    /// Open xAI's voice agent the way its client's `ws.v1.realtime` does.
    pub fn converse(&self, options: &Value) -> Result<Connection> {
        let line = self.open_feed(Feed::XaiRealtime, options)?;
        Ok(Connection { line })
    }
}
