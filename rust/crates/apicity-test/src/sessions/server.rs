//! A WebSocket server that does what a scenario says, and notes what it saw:
//! `rust/migrate/lib/scripted-server.mjs` once more.

use std::io::{self, ErrorKind, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde_json::{json, Map, Value};
use sha1::{Digest, Sha1};
use socket2::SockRef;
use tungstenite::protocol::{Role, WebSocket};
use tungstenite::Message;

/// What a server proves with that it speaks the protocol.
const MARK: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/// What every client sends that opens a socket, and says nothing of ours.
const OF_THE_PROTOCOL: [&str; 6] = [
    "host",
    "connection",
    "upgrade",
    "sec-websocket-version",
    "sec-websocket-key",
    "sec-websocket-extensions",
];

/// What the server knows of its client.
#[derive(Debug, Default, Clone)]
pub struct Seen {
    pub path: Option<String>,
    pub headers: Map<String, Value>,
    pub frames: Vec<Value>,
    /// How the client left: `{code, reason}`.
    pub left: Option<Value>,
    /// The socket, once it is open.
    socket: Option<Arc<TcpStream>>,
}

#[derive(Default)]
struct Notes {
    seen: Mutex<Seen>,
    news: Condvar,
    reset: AtomicBool,
}

impl Notes {
    fn lock(&self) -> MutexGuard<'_, Seen> {
        self.seen.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn note(&self, change: impl FnOnce(&mut Seen)) {
        change(&mut self.lock());
        self.news.notify_all();
    }
}

pub struct ScriptedServer {
    pub port: u16,
    notes: Arc<Notes>,
}

/// The path and the headers of a request.
fn head_of(text: &str) -> (String, Vec<(String, String)>) {
    let mut lines = text.split("\r\n");
    let path = lines
        .next()
        .and_then(|line| line.split(' ').nth(1))
        .unwrap_or_default();
    let headers = lines.filter_map(|line| line.split_once(':'));
    let headers =
        headers.map(|(name, value)| (name.to_ascii_lowercase(), value.trim().to_string()));
    (path.to_string(), headers.collect())
}

fn read_head(socket: &mut &TcpStream) -> io::Result<String> {
    let mut head = Vec::new();
    let mut byte = [0];
    while !head.ends_with(b"\r\n\r\n") {
        if socket.read(&mut byte)? == 0 {
            return Err(ErrorKind::UnexpectedEof.into());
        }
        head.push(byte[0]);
    }
    Ok(head.iter().map(|byte| char::from(*byte)).collect())
}

/// The answer that opens the socket for a client with these headers: with
/// the first protocol it offers, unless `answer` is to be mute about that.
fn acceptance(headers: &[(String, String)], answer: &Value) -> String {
    let header = |wanted: &str| {
        headers
            .iter()
            .find(|(name, _)| name == wanted)
            .map(|(_, value)| value)
    };
    let key = header("sec-websocket-key")
        .map(String::as_str)
        .unwrap_or_default();
    let proof = BASE64.encode(Sha1::digest(format!("{key}{MARK}")));
    let offered = header("sec-websocket-protocol").filter(|_| answer["mute"] != true);
    let first = offered.and_then(|offered| offered.split(',').next());
    let protocol = first.map(|name| format!("Sec-WebSocket-Protocol: {}\r\n", name.trim()));
    let text = |pair: &Value, index: usize| pair[index].as_str().unwrap_or_default().to_string();
    let added = answer["accept"].as_array().into_iter().flatten();
    let added = added.map(|pair| format!("{}: {}\r\n", text(pair, 0), text(pair, 1)));
    format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\
         Sec-WebSocket-Accept: {proof}\r\n{}{}\r\n",
        protocol.unwrap_or_default(),
        added.collect::<String>()
    )
}

/// How long the parts of a random id are.
const RANDOM_ID: [usize; 5] = [8, 4, 4, 4, 12];

fn is_random_id(text: &str) -> bool {
    let parts: Vec<&str> = text.split('-').collect();
    let is_hex = |part: &&str| part.bytes().all(|byte| byte.is_ascii_hexdigit());
    parts.iter().map(|part| part.len()).eq(RANDOM_ID)
        && parts.iter().all(is_hex)
        && parts[2].starts_with('4')
}

/// The text with every random id, which is another one every time, masked.
fn masked(text: &str) -> String {
    let parts = text.split('"');
    let parts = parts.map(|part| {
        if is_random_id(part) {
            "<random id>"
        } else {
            part
        }
    });
    parts.collect::<Vec<&str>>().join("\"")
}

/// How long the client gets to read what the server says before it resets the
/// connection. macOS throws away what nobody has read by then.
const TIME_TO_READ: Duration = Duration::from_millis(200);

/// Break the connection off so that the client is told: a reset and no end.
fn reset(socket: &TcpStream) {
    let _ = SockRef::from(socket).set_linger(Some(Duration::ZERO));
    #[cfg(not(windows))]
    let _ = socket.shutdown(Shutdown::Read);
}

/// Note what the client sends until it is gone.
fn listen(socket: Arc<TcpStream>, notes: &Notes) {
    #[cfg(windows)]
    let _ = socket.set_read_timeout(Some(Duration::from_millis(10)));
    let left = {
        let mut frames = WebSocket::from_raw_socket(socket.as_ref(), Role::Server, None);
        loop {
            if notes.reset.load(Ordering::Acquire) {
                break json!({ "code": 1006, "reason": "" });
            }
            match frames.read() {
                Ok(Message::Text(text)) => {
                    notes.note(|seen| seen.frames.push(json!({ "text": masked(text.as_str()) })));
                }
                Ok(Message::Binary(bytes)) => {
                    notes.note(|seen| seen.frames.push(json!({ "base64": BASE64.encode(&bytes) })));
                }
                Ok(Message::Pong(data)) => {
                    let data = String::from_utf8_lossy(&data).into_owned();
                    notes.note(|seen| seen.frames.push(json!({ "pong": data })));
                }
                Ok(Message::Close(goodbye)) => {
                    let _ = frames.flush();
                    break match goodbye {
                        Some(goodbye) => {
                            json!({ "code": u16::from(goodbye.code), "reason": goodbye.reason.as_str() })
                        }
                        None => json!({ "code": 1005, "reason": "" }),
                    };
                }
                Ok(_) => {}
                Err(tungstenite::Error::Io(ref error))
                    if matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
                Err(_) => break json!({ "code": 1006, "reason": "" }),
            }
        }
    };
    if !notes.reset.load(Ordering::Acquire) {
        let _ = socket.shutdown(Shutdown::Both);
    }
    notes.lock().socket = None;
    drop(socket);
    notes.note(|seen| {
        seen.left = Some(left);
    });
}

/// Serve one client as `answer` says.
fn serve(listener: &TcpListener, answer: &Value, notes: &Notes) -> io::Result<()> {
    let (socket, _) = listener.accept()?;
    socket.set_nodelay(true)?;
    let socket = Arc::new(socket);
    let (path, headers) = head_of(&read_head(&mut socket.as_ref())?);
    let acceptance = answer.get("accept").map(|_| acceptance(&headers, answer));
    let own = headers
        .into_iter()
        .filter(|(name, _)| !OF_THE_PROTOCOL.contains(&name.as_str()));
    let own = own
        .map(|(name, value)| (name, Value::from(value)))
        .collect();
    notes.note(|seen| {
        seen.path = Some(path);
        seen.headers = own;
    });
    if let Some(acceptance) = acceptance {
        // Noted first: the client may act as soon as it has the answer.
        notes.note(|seen| seen.socket = Some(Arc::clone(&socket)));
        socket.as_ref().write_all(acceptance.as_bytes())?;
        listen(socket, notes);
        return Ok(());
    }
    let says = answer["says"].as_str().unwrap_or_default();
    socket.as_ref().write_all(says.as_bytes())?;
    match answer["then"].as_str() {
        Some("end") => socket.shutdown(Shutdown::Write)?,
        Some("reset") => {
            if !says.is_empty() {
                thread::sleep(TIME_TO_READ);
            }
            reset(&socket);
            return Ok(());
        }
        _ => {}
    }
    // Until the client has gone.
    let _ = socket.as_ref().read_to_end(&mut Vec::new());
    Ok(())
}

/// A frame as a server sends it.
fn frame(kind: u8, payload: &[u8]) -> Vec<u8> {
    let mut bytes = vec![0x80 | kind];
    match payload.len() {
        length @ 0..=125 => bytes.push(length as u8),
        length @ 126..=0xffff => {
            bytes.push(126);
            bytes.extend((length as u16).to_be_bytes());
        }
        length => {
            bytes.push(127);
            bytes.extend((length as u64).to_be_bytes());
        }
    }
    bytes.extend(payload);
    bytes
}

fn payload_of(step: &Value) -> (u8, Vec<u8>) {
    match step["text"].as_str() {
        Some(text) => (1, text.as_bytes().to_vec()),
        None => (
            2,
            BASE64
                .decode(step["base64"].as_str().unwrap_or_default())
                .unwrap_or_default(),
        ),
    }
}

fn goodbye(step: &Value) -> Vec<u8> {
    let code = step["code"]
        .as_u64()
        .map(|code| (code as u16).to_be_bytes().to_vec());
    let reason = step["reason"].as_str().unwrap_or_default().as_bytes();
    let payload = code
        .map(|code| [code.as_slice(), reason].concat())
        .unwrap_or_default();
    frame(8, &payload)
}

impl ScriptedServer {
    /// A server that says `answer` to the handshake. Without one nobody is
    /// there.
    pub fn start(answer: Option<&Value>) -> io::Result<Self> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        let port = listener.local_addr()?.port();
        let notes = Arc::new(Notes::default());
        if let Some(answer) = answer.cloned() {
            let notes = Arc::clone(&notes);
            thread::spawn(move || serve(&listener, &answer, &notes));
        }
        Ok(Self { port, notes })
    }

    /// Take one step of the scenario: `{server: <deed>, …}`.
    pub fn act(&self, step: &Value) {
        let Some(socket) = self.notes.lock().socket.clone() else {
            return;
        };
        let write = |bytes: Vec<u8>| drop(socket.as_ref().write_all(&bytes));
        match step["server"].as_str().unwrap_or_default() {
            "send" => {
                let (kind, payload) = payload_of(step);
                write(frame(kind, &payload));
            }
            "raw" => write(payload_of(step).1),
            "close" => write(goodbye(step)),
            "drop" => drop(socket.shutdown(Shutdown::Write)),
            "reset" => {
                #[cfg(windows)]
                thread::sleep(Duration::from_millis(20));
                self.notes.reset.store(true, Ordering::Release);
                self.notes.lock().socket = None;
                reset(&socket);
                drop(socket);
                self.wait(|seen| seen.left.is_some());
            }
            other => panic!("a server cannot {other}"),
        }
    }

    pub fn seen(&self) -> Seen {
        self.notes.lock().clone()
    }

    /// Wait until it has seen what `is_enough` asks for, or for long enough.
    pub fn wait(&self, is_enough: impl Fn(&Seen) -> bool) {
        let end = Instant::now() + Duration::from_secs(5);
        let mut seen = self.notes.lock();
        while !is_enough(&seen) && Instant::now() < end {
            let left = end.saturating_duration_since(Instant::now());
            seen = match self.notes.news.wait_timeout(seen, left) {
                Ok((seen, _)) => seen,
                Err(poisoned) => poisoned.into_inner().0,
            };
        }
    }
}
