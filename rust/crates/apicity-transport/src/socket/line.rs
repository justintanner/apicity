//! An open socket whose two directions do not wait for each other.
//!
//! One thread reads the connection and one writes it. Between them, behind a
//! lock, is all that has a state: the encryption, the framing of messages and
//! the session. That works in memory, so nobody holds the lock while the
//! network is slow, and what is sent goes out in the order it was sent in.

use std::io::{self, ErrorKind, Read, Write};
use std::net::{Shutdown, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};
use std::thread;
use std::time::Duration;

use apicity_core::session::{Frame, Heard, Outlet};
use apicity_core::Result;
use serde_json::Value;
use tungstenite::protocol::frame::coding::CloseCode;
use tungstenite::protocol::{CloseFrame, Role, WebSocketConfig, WebSocketContext};
use tungstenite::{Error as Broken, Message};
use ureq::rustls::ClientConnection;

use super::talk::Talk;

/// How a socket was closed: 1006 is one that broke off without a word, or
/// that this side dropped, 1005 a goodbye without a code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Closed {
    pub code: u16,
    pub reason: String,
}

impl Closed {
    fn broken_off() -> Self {
        Self {
            code: 1006,
            reason: String::new(),
        }
    }

    fn with(goodbye: Option<CloseFrame>) -> Self {
        match goodbye {
            Some(goodbye) => Self {
                code: goodbye.code.into(),
                reason: goodbye.reason.to_string(),
            },
            None => Self {
                code: 1005,
                reason: String::new(),
            },
        }
    }
}

/// Nothing arrived in the time given for it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Quiet;

/// The bytes of the messages, before encryption: what came, and what goes.
#[derive(Default)]
struct Pipe {
    came: std::collections::VecDeque<u8>,
    going: Vec<u8>,
}

impl Read for Pipe {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        match self.came.is_empty() {
            true => Err(ErrorKind::WouldBlock.into()),
            false => self.came.read(bytes),
        }
    }
}

impl Write for Pipe {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.going.write(bytes)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// What the writing thread is to do next.
enum Errand {
    Write(Vec<u8>),
    HangUp,
}

struct State {
    talk: Talk,
    framing: WebSocketContext,
    tls: Option<ClientConnection>,
    pipe: Pipe,
    /// Whether the socket still takes messages.
    is_open: bool,
}

struct Shared {
    state: Mutex<State>,
    errands: Sender<Errand>,
    /// Bytes on their way out that have not left yet.
    waiting: AtomicUsize,
    /// The connection is to go: nobody waits for a server that takes nothing.
    is_over: AtomicBool,
    closed: OnceLock<Closed>,
}

/// What a caller is told, in order.
type Arrival = Result<Value>;

/// An open socket.
pub(super) struct Line {
    shared: Arc<Shared>,
    arrivals: Mutex<Receiver<Arrival>>,
}

/// What reading a message came to.
enum Step {
    Told(Box<Arrival>),
    Nothing,
    /// More has to come first.
    Wait,
    Over(Closed),
}

/// The code to leave a server with that broke the rules.
fn complaint(broken: &Broken) -> CloseCode {
    match broken {
        Broken::Capacity(_) => CloseCode::Size,
        Broken::Utf8(_) => CloseCode::Invalid,
        _ => CloseCode::Protocol,
    }
}

impl State {
    /// Move what the encryption has understood to where messages are read.
    fn take_plain(&mut self) -> io::Result<()> {
        let Some(tls) = &mut self.tls else {
            return Ok(());
        };
        let mut plain = Vec::new();
        let read = tls.reader().read_to_end(&mut plain);
        self.pipe.came.extend(plain);
        match read {
            Err(error) if error.kind() != ErrorKind::WouldBlock => Err(error),
            _ => Ok(()),
        }
    }

    fn take_bytes(&mut self, mut bytes: &[u8]) -> io::Result<()> {
        self.take_plain()?;
        while !bytes.is_empty() {
            match &mut self.tls {
                None => {
                    self.pipe.came.extend(std::mem::take(&mut bytes));
                }
                Some(tls) => {
                    tls.read_tls(&mut bytes)?;
                    tls.process_new_packets().map_err(io::Error::other)?;
                    self.take_plain()?;
                }
            }
        }
        Ok(())
    }

    fn hear(&mut self, frame: &Frame) -> Step {
        match self.talk.received(frame) {
            Heard::Event(event) => Step::Told(Box::new(Ok(event))),
            Heard::Error(error) => Step::Told(Box::new(Err(*error))),
            Heard::Nothing => Step::Nothing,
        }
    }

    fn say_goodbye(&mut self, goodbye: Option<CloseFrame>) {
        // It is written to memory; whether the server takes it is all the same.
        let _ = self.framing.close(&mut self.pipe, goodbye);
    }

    /// Leave a server that broke the rules.
    fn complain(&mut self, broken: &Broken) -> Step {
        self.is_open = false;
        self.say_goodbye(Some(CloseFrame {
            code: complaint(broken),
            reason: "".into(),
        }));
        match self.talk.failed() {
            Some(error) => Step::Told(Box::new(Err(error))),
            None => Step::Nothing,
        }
    }

    /// Read the next message.
    fn step(&mut self) -> Step {
        if self.talk.is_stopped() || !self.is_open {
            return Step::Over(Closed::broken_off());
        }
        match self.framing.read(&mut self.pipe) {
            Ok(Message::Text(text)) => self.hear(&Frame::Text(text.to_string())),
            Ok(Message::Binary(bytes)) => self.hear(&Frame::Binary(bytes.to_vec())),
            Ok(Message::Close(goodbye)) => {
                let _ = self.framing.flush(&mut self.pipe);
                Step::Over(Closed::with(goodbye))
            }
            Ok(_) => Step::Nothing,
            Err(Broken::Io(error)) if error.kind() == ErrorKind::WouldBlock => Step::Wait,
            Err(Broken::Io(_) | Broken::ConnectionClosed | Broken::AlreadyClosed) => {
                Step::Over(Closed::broken_off())
            }
            Err(broken) => self.complain(&broken),
        }
    }

    /// Put a message where it goes out from.
    fn write(&mut self, frame: Frame) {
        let message = match frame {
            Frame::Text(text) => Message::Text(text.into()),
            Frame::Binary(bytes) => Message::Binary(bytes.into()),
        };
        // It is written to memory, which takes everything.
        let _ = self.framing.write(&mut self.pipe, message);
        let _ = self.framing.flush(&mut self.pipe);
    }

    /// The bytes that are to leave now.
    fn outgoing(&mut self) -> Vec<u8> {
        let plain = std::mem::take(&mut self.pipe.going);
        let Some(tls) = &mut self.tls else {
            return plain;
        };
        let mut bytes = Vec::new();
        // The same: `Line::over` takes the limit off this buffer.
        let _ = tls.writer().write_all(&plain);
        while tls.wants_write() {
            let _ = tls.write_tls(&mut bytes);
        }
        bytes
    }
}

impl Shared {
    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn outlet(&self, state: &State) -> Outlet {
        Outlet {
            is_open: state.is_open,
            waiting: self.waiting.load(Ordering::Relaxed),
        }
    }

    /// Hand what is to leave to the writing thread, while the lock still
    /// keeps others from getting in between.
    fn dispatch(&self, state: &mut State) {
        let bytes = state.outgoing();
        if !bytes.is_empty() {
            self.waiting.fetch_add(bytes.len(), Ordering::Relaxed);
            // Without a writing thread there is no connection either.
            let _ = self.errands.send(Errand::Write(bytes));
        }
    }

    /// Drop the connection once what was sent has left.
    fn hang_up(&self) {
        self.is_over.store(true, Ordering::Relaxed);
        let _ = self.errands.send(Errand::HangUp);
    }

    /// Take in bytes of the server and hand on what they say. The answer is
    /// how the connection ended, if it did.
    fn take_in(&self, bytes: &[u8], arrivals: &Sender<Arrival>) -> Option<Closed> {
        let mut state = self.state();
        let is_readable = state.take_bytes(bytes).is_ok();
        let end = loop {
            match state.step() {
                // Nobody listens once the caller has dropped the connection.
                Step::Told(arrival) => drop(arrivals.send(*arrival)),
                Step::Nothing => {}
                Step::Wait => break (!is_readable).then(Closed::broken_off),
                Step::Over(closed) => break Some(closed),
            }
        };
        self.dispatch(&mut state);
        end
    }

    /// On Windows, shutdown can leave a pending read waiting for the peer's
    /// FIN. Wait for readability in short intervals so local close can end
    /// the reader without imposing an idle timeout on an open connection.
    #[cfg(windows)]
    fn wait_for_bytes(&self, tcp: &TcpStream) -> bool {
        use std::os::windows::io::AsRawSocket;
        use windows_sys::Win32::Networking::WinSock::{WSAPoll, POLLRDNORM, WSAPOLLFD};

        let mut socket = WSAPOLLFD {
            fd: tcp.as_raw_socket() as usize,
            events: POLLRDNORM,
            revents: 0,
        };
        while !self.is_over.load(Ordering::Relaxed) {
            // SAFETY: one writable descriptor for a socket borrowed throughout the call.
            let ready = unsafe { WSAPoll(&mut socket, 1, PATIENCE.as_millis() as i32) };
            if ready != 0 {
                return ready > 0 && socket.revents & POLLRDNORM != 0;
            }
        }
        false
    }

    /// The reading thread.
    fn listen(&self, mut tcp: TcpStream, arrivals: Sender<Arrival>) {
        let mut bytes = vec![0; 64 * 1024];
        // The first round reads what came with the handshake.
        let mut length = 0;
        let closed = loop {
            if let Some(closed) = self.take_in(&bytes[..length], &arrivals) {
                break closed;
            }
            #[cfg(windows)]
            if !self.wait_for_bytes(&tcp) {
                break Closed::broken_off();
            }
            length = match read_some(&mut tcp, &mut bytes) {
                0 => break Closed::broken_off(),
                length => length,
            };
        };
        let mut state = self.state();
        state.is_open = false;
        let error = state.talk.closed(closed.code, &closed.reason);
        drop(state);
        if let Some(error) = error {
            let _ = arrivals.send(Err(error));
        }
        let _ = self.closed.set(closed);
        self.hang_up();
    }

    /// Write until it is done, the connection breaks, or it is to go while
    /// the server takes nothing.
    fn write_all(&self, tcp: &mut TcpStream, mut bytes: &[u8]) -> io::Result<()> {
        while !bytes.is_empty() {
            match tcp.write(bytes) {
                Ok(0) => return Err(ErrorKind::WriteZero.into()),
                Ok(length) => {
                    self.waiting.fetch_sub(length, Ordering::Relaxed);
                    bytes = &bytes[length..];
                }
                Err(error) if error.kind() == ErrorKind::Interrupted => {}
                Err(error) if is_timeout(&error) && !self.is_over.load(Ordering::Relaxed) => {}
                Err(error) => return Err(error),
            }
        }
        Ok(())
    }

    /// The writing thread.
    fn write_on(&self, mut tcp: TcpStream, errands: &Receiver<Errand>) {
        let _ = tcp.set_write_timeout(Some(PATIENCE));
        while let Ok(Errand::Write(bytes)) = errands.recv() {
            if self.write_all(&mut tcp, &bytes).is_err() && !self.is_over.load(Ordering::Relaxed) {
                // What the server said before it went is still to be read.
                let _ = tcp.shutdown(Shutdown::Write);
                while let Ok(Errand::Write(_)) = errands.recv() {}
                break;
            }
        }
        let _ = tcp.shutdown(Shutdown::Both);
    }
}

/// How long to wait on the network before checking for a local close.
const PATIENCE: Duration = Duration::from_millis(250);

fn is_timeout(error: &io::Error) -> bool {
    matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut)
}

/// The next bytes of the server; none is the end, however it came.
fn read_some(tcp: &mut TcpStream, bytes: &mut [u8]) -> usize {
    loop {
        match tcp.read(bytes) {
            Err(error) if error.kind() == ErrorKind::Interrupted => {}
            read => return read.unwrap_or_default(),
        }
    }
}

impl Line {
    /// A line over a socket that has just opened. `rest` came with the
    /// answer to the handshake, and `limit` is the most bytes a message may
    /// have.
    pub fn over(
        (tcp, mut tls): (TcpStream, Option<ClientConnection>),
        rest: Vec<u8>,
        limit: usize,
        talk: Talk,
    ) -> io::Result<Self> {
        if let Some(tls) = &mut tls {
            tls.set_buffer_limit(None);
        }
        let limits = WebSocketConfig::default()
            .max_message_size(Some(limit))
            .max_frame_size(Some(limit))
            .write_buffer_size(0)
            .max_write_buffer_size(usize::MAX);
        let (errands, to_do) = channel();
        let shared = Arc::new(Shared {
            state: Mutex::new(State {
                talk,
                framing: WebSocketContext::from_partially_read(rest, Role::Client, Some(limits)),
                tls,
                pipe: Pipe::default(),
                is_open: true,
            }),
            errands,
            waiting: AtomicUsize::new(0),
            is_over: AtomicBool::new(false),
            closed: OnceLock::new(),
        });
        let (tell, arrivals) = channel();
        let (writer, writing) = (Arc::clone(&shared), tcp.try_clone()?);
        thread::spawn(move || writer.write_on(writing, &to_do));
        let reader = Arc::clone(&shared);
        thread::spawn(move || reader.listen(tcp, tell));
        Ok(Self {
            shared,
            arrivals: Mutex::new(arrivals),
        })
    }

    /// Send the frame that `make` makes of the state of the talk.
    pub fn send(&self, make: impl FnOnce(&mut Talk, Outlet) -> Result<Frame>) -> Result<()> {
        let mut state = self.shared.state();
        let outlet = self.shared.outlet(&state);
        let made = make(&mut state.talk, outlet);
        if state.talk.is_stopped() {
            self.shared.hang_up();
        }
        state.write(made?);
        self.shared.dispatch(&mut state);
        Ok(())
    }

    /// What the server says next; none once the connection is over.
    pub fn receive(&self) -> Option<Arrival> {
        self.arrivals().recv().ok()
    }

    /// The same, for no longer than `wait`.
    pub fn receive_within(&self, wait: Duration) -> std::result::Result<Option<Arrival>, Quiet> {
        match self.arrivals().recv_timeout(wait) {
            Ok(arrival) => Ok(Some(arrival)),
            Err(RecvTimeoutError::Disconnected) => Ok(None),
            Err(RecvTimeoutError::Timeout) => Err(Quiet),
        }
    }

    fn arrivals(&self) -> MutexGuard<'_, Receiver<Arrival>> {
        self.arrivals.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Drop the connection. What was sent before still leaves.
    pub fn close(&self) {
        let mut state = self.shared.state();
        state.talk.stop();
        if state.is_open && state.talk.takes_leave() {
            state.is_open = false;
            state.say_goodbye(None);
            self.shared.dispatch(&mut state);
        }
        self.shared.hang_up();
    }

    /// How the socket was closed, once it is.
    pub fn closed(&self) -> Option<Closed> {
        self.shared.closed.get().cloned()
    }
}

impl Drop for Line {
    fn drop(&mut self) {
        self.close();
    }
}
