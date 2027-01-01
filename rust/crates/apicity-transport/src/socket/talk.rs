//! What is said over a socket: a session of the core, or a feed, which keeps
//! nothing in mind.

use apicity_core::session::feed::{self, Feed};
use apicity_core::session::{Frame, Heard, Outlet, Session};
use apicity_core::{v8_json, Error, Result};
use serde_json::Value;

pub(super) enum Talk {
    // A session is by far the larger of the two.
    Session(Box<Session>),
    Feed { feed: Feed, is_stopped: bool },
}

/// Something this kind of connection cannot send.
fn lacks(what: &str) -> Error {
    Error::usage(format!("this connection {what}"))
}

fn hear_feed(feed: Feed, frame: &Frame) -> Heard {
    let text = match frame {
        Frame::Text(text) => text,
        // Neither server says anything in bytes.
        Frame::Binary(_) => return Heard::Nothing,
    };
    match (feed::read(text), feed) {
        (Some(event), _) => Heard::Event(event),
        (None, Feed::FireworksTranscription) => Heard::Nothing,
        (None, Feed::XaiRealtime) => {
            let reason = v8_json::parse(text).err().unwrap_or_default();
            Heard::Error(Box::new(Error::js("SyntaxError", reason)))
        }
    }
}

impl Talk {
    pub fn feed(feed: Feed) -> Self {
        Self::Feed {
            feed,
            is_stopped: false,
        }
    }

    /// Whether the socket is to be dropped.
    pub fn is_stopped(&self) -> bool {
        match self {
            Self::Session(session) => session.is_stopped(),
            Self::Feed { is_stopped, .. } => *is_stopped,
        }
    }

    /// The caller has hung up.
    pub fn stop(&mut self) {
        match self {
            Self::Session(session) => session.stop(),
            Self::Feed { is_stopped, .. } => *is_stopped = true,
        }
    }

    /// Whether the server is told when the caller hangs up. The packages drop
    /// a session, and take leave of a feed.
    pub fn takes_leave(&self) -> bool {
        matches!(self, Self::Feed { .. })
    }

    pub fn received(&mut self, frame: &Frame) -> Heard {
        match self {
            Self::Session(session) => session.received(frame),
            Self::Feed { feed, .. } => hear_feed(*feed, frame),
        }
    }

    /// The server broke the rules of the protocol.
    pub fn failed(&mut self) -> Option<Error> {
        match self {
            Self::Session(session) => session.failed(),
            Self::Feed { .. } => Some(Error::js(
                "Error",
                "The server broke the WebSocket protocol",
            )),
        }
    }

    /// The socket is gone. A feed just ends.
    pub fn closed(&mut self, code: u16, reason: &str) -> Option<Error> {
        match self {
            Self::Session(session) => session.closed(code, reason),
            Self::Feed { is_stopped, .. } => {
                *is_stopped = true;
                None
            }
        }
    }

    /// The frame an event goes out as.
    pub fn send(&mut self, event: &Value, outlet: Outlet) -> Result<Frame> {
        match self {
            Self::Session(session) => session.send(event, outlet),
            Self::Feed {
                feed: Feed::XaiRealtime,
                is_stopped,
            } => {
                check(*is_stopped, outlet)?;
                Ok(Frame::Text(apicity_core::json::stringify(event)))
            }
            Self::Feed { .. } => Err(lacks("takes audio, not events")),
        }
    }

    /// The frame a piece of audio goes out as.
    pub fn send_audio(&mut self, audio: &[u8], options: &Value, outlet: Outlet) -> Result<Frame> {
        match self {
            Self::Session(session) => session.send_audio(audio, options, outlet),
            Self::Feed {
                feed: Feed::FireworksTranscription,
                is_stopped,
            } => {
                check(*is_stopped, outlet)?;
                Ok(Frame::Binary(audio.to_vec()))
            }
            Self::Feed { .. } => Err(lacks("takes events, not audio")),
        }
    }

    /// The frame that ends the audio sent so far.
    pub fn commit(&mut self, outlet: Outlet) -> Result<Frame> {
        match self {
            Self::Session(session) => session.commit(outlet),
            Self::Feed { .. } => Err(lacks("has nothing to commit")),
        }
    }

    /// The frame of a text that is ready to go.
    pub fn send_text(&mut self, text: String, outlet: Outlet) -> Result<Frame> {
        check(self.is_stopped(), outlet)?;
        Ok(Frame::Text(text))
    }
}

/// A feed takes everything as long as its socket is open.
fn check(is_stopped: bool, outlet: Outlet) -> Result<()> {
    match is_stopped || !outlet.is_open {
        true => Err(Error::js("Error", "The connection is closed")),
        false => Ok(()),
    }
}
