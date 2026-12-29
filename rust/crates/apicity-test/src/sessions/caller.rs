//! The caller's side of a scenario: a session or a feed, opened by the
//! transport over a real socket.

use std::time::{Duration, Instant};

use apicity_core::session::feed::{self, feed_of, Feed};
use apicity_core::session::{kind_of, Kind};
use apicity_core::Error;
use apicity_transport::{Closed, Connection, Quiet, Transcription, Transport};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde_json::Value;

/// How long anything may take that TypeScript saw happen.
const PATIENCE: Duration = Duration::from_secs(5);

/// What a scenario opens.
#[derive(Clone, Copy)]
pub enum Line {
    Session(&'static Kind),
    Feed(Feed),
}

impl Line {
    /// The one the spec calls `name`.
    pub fn of(name: &str) -> Option<Self> {
        kind_of(name)
            .map(Self::Session)
            .or_else(|| feed_of(name).map(Self::Feed))
    }

    pub fn provider(self) -> &'static str {
        match self {
            Self::Session(kind) => kind.provider,
            Self::Feed(Feed::FireworksTranscription) => "fireworks",
            Self::Feed(Feed::XaiRealtime) => "xai",
        }
    }

    /// Where its socket is, when the options say so at all.
    pub fn target(self, options: &Value) -> Option<String> {
        match self {
            Self::Session(kind) => kind.target(options).ok(),
            Self::Feed(feed) => feed::open(feed, options).ok().map(|open| open.url),
        }
    }

    /// Whether the caller is told how the socket was closed.
    pub fn tells_close(self) -> bool {
        matches!(self, Self::Session(kind) if kind.tells_close())
    }

    pub fn open(self, options: &Value) -> Result<Open, Error> {
        let transport = Transport::new();
        match self {
            Self::Session(kind) => transport.connect(kind, options).map(Open::Connection),
            Self::Feed(Feed::XaiRealtime) => transport.converse(options).map(Open::Connection),
            Self::Feed(Feed::FireworksTranscription) => {
                transport.transcribe(options).map(Open::Transcription)
            }
        }
    }
}

/// An open socket.
pub enum Open {
    Connection(Connection),
    Transcription(Transcription),
}

/// What the caller heard.
#[derive(Debug)]
pub enum Heard {
    Event(Value),
    Error(Box<Error>),
}

fn bytes_of(step: &Value) -> Vec<u8> {
    BASE64
        .decode(step["base64"].as_str().unwrap_or_default())
        .unwrap_or_default()
}

impl Open {
    /// Take one step of the scenario: `{client: <deed>, …}`.
    pub fn act(&self, step: &Value) -> Result<(), Error> {
        let deed = step["client"].as_str().unwrap_or_default();
        match (self, deed) {
            (_, "close") => {
                self.close();
                Ok(())
            }
            (Self::Connection(connection), "send") => connection.send(&step["event"]),
            (Self::Connection(connection), "audio") => {
                connection.send_audio_with(&bytes_of(step), &step["options"])
            }
            (Self::Connection(connection), "commit") => connection.commit(),
            (Self::Transcription(line), "audio") => line.send_audio(&bytes_of(step)),
            (Self::Transcription(line), "clear") => line.clear_state(step["id"].as_str()),
            (Self::Transcription(line), "trace") => line.trace(step["id"].clone()),
            (Self::Transcription(line), "finish") => line.finish(),
            (_, other) => panic!("this caller cannot {other}"),
        }
    }

    pub fn close(&self) {
        match self {
            Self::Connection(connection) => connection.close(),
            Self::Transcription(line) => line.close(),
        }
    }

    pub fn closed(&self) -> Option<Closed> {
        match self {
            Self::Connection(connection) => connection.closed(),
            Self::Transcription(line) => line.closed(),
        }
    }

    fn receive_within(&self, wait: Duration) -> Result<Option<Result<Value, Error>>, Quiet> {
        match self {
            Self::Connection(connection) => connection.receive_within(wait),
            Self::Transcription(line) => line.receive_within(wait),
        }
    }

    /// Collect what is heard until there are `enough` of it, the connection
    /// is over, or it takes too long.
    pub fn hear(&self, heard: &mut Vec<Heard>, enough: usize) {
        let end = Instant::now() + PATIENCE;
        while heard.len() < enough {
            match self.receive_within(end.saturating_duration_since(Instant::now())) {
                Ok(Some(Ok(event))) => heard.push(Heard::Event(event)),
                Ok(Some(Err(error))) => heard.push(Heard::Error(Box::new(error))),
                Ok(None) | Err(Quiet) => return,
            }
        }
    }
}
