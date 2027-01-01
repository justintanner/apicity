//! A real HTTP server on localhost for the transport's tests, and the call
//! they make to it.

#![allow(dead_code)] // Each test file uses its own part of this.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use apicity_core::{Context, Input, Output};
use apicity_transport::{Hooks, Transport};
use indexmap::IndexMap;
use serde_json::Value;

/// One request as the server read it off the socket.
#[derive(Debug, Clone, Default)]
pub struct Seen {
    pub method: String,
    pub target: String,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl Seen {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(key, _)| key.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.as_str())
    }
}

/// What a server does after the last bytes it sends of a body.
#[derive(Debug, Clone, Copy)]
pub enum Then {
    HangUp,
    /// Keep the connection open and say nothing for this long.
    Silence(Duration),
}

/// What the server answers with.
#[derive(Debug, Clone)]
pub enum Canned {
    Whole {
        status: u16,
        content_type: &'static str,
        body: Vec<u8>,
    },
    /// Chunked transfer, with a pause before each chunk.
    Chunks {
        content_type: &'static str,
        chunks: Vec<&'static str>,
        pause: Duration,
    },
    /// A head that promises more than `start`, which is all there is.
    Unfinished {
        status: u16,
        content_type: &'static str,
        start: &'static str,
        then: Then,
    },
    /// This chunk again and again, with a pause after each, until the reader
    /// hangs up. Then `left` is told how many it was.
    Endless {
        content_type: &'static str,
        chunk: &'static str,
        pause: Duration,
        left: Sender<usize>,
    },
    /// These header lines, byte for byte, above an empty JSON object.
    Headed(Vec<u8>),
    /// Accept the request and say nothing for this long.
    Stall(Duration),
    /// Send the reader on to another place, after a pause.
    Moved {
        status: u16,
        location: Option<String>,
        pause: Duration,
    },
}

fn read_request(stream: &TcpStream) -> Option<Seen> {
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let mut parts = line.split_whitespace();
    let mut seen = Seen {
        method: parts.next()?.to_string(),
        target: parts.next()?.to_string(),
        ..Seen::default()
    };
    loop {
        let mut header = String::new();
        reader.read_line(&mut header).ok()?;
        let header = header.trim_end();
        if header.is_empty() {
            break;
        }
        let (name, value) = header.split_once(':')?;
        seen.headers
            .push((name.to_string(), value.trim().to_string()));
    }
    let length: usize = seen
        .header("content-length")
        .and_then(|value| value.parse().ok())
        .unwrap_or(0);
    seen.body = vec![0u8; length];
    reader.read_exact(&mut seen.body).ok()?;
    Some(seen)
}

fn write_answer(mut stream: TcpStream, canned: Canned) {
    match canned {
        Canned::Whole {
            status,
            content_type,
            body,
        } => {
            let head = format!(
                "HTTP/1.1 {status} X\r\ncontent-type: {content_type}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                body.len()
            );
            let _ = stream.write_all(head.as_bytes());
            let _ = stream.write_all(&body);
        }
        Canned::Chunks {
            content_type,
            chunks,
            pause,
        } => {
            let head = format!(
                "HTTP/1.1 200 OK\r\ncontent-type: {content_type}\r\ntransfer-encoding: chunked\r\nconnection: close\r\n\r\n"
            );
            let _ = stream.write_all(head.as_bytes());
            for chunk in chunks {
                thread::sleep(pause);
                let _ = stream.write_all(format!("{:x}\r\n{chunk}\r\n", chunk.len()).as_bytes());
                let _ = stream.flush();
            }
            let _ = stream.write_all(b"0\r\n\r\n");
        }
        Canned::Unfinished {
            status,
            content_type,
            start,
            then,
        } => {
            let head = format!(
                "HTTP/1.1 {status} X\r\ncontent-type: {content_type}\r\ncontent-length: 9999\r\n\r\n{start}"
            );
            let _ = stream.write_all(head.as_bytes());
            let _ = stream.flush();
            if let Then::Silence(time) = then {
                thread::sleep(time);
            }
        }
        Canned::Endless {
            content_type,
            chunk,
            pause,
            left,
        } => {
            let head = format!(
                "HTTP/1.1 200 OK\r\ncontent-type: {content_type}\r\ntransfer-encoding: chunked\r\n\r\n"
            );
            let _ = stream.write_all(head.as_bytes());
            let chunk = format!("{:x}\r\n{chunk}\r\n", chunk.len());
            let mut sent = 0;
            while stream.write_all(chunk.as_bytes()).is_ok() {
                sent += 1;
                thread::sleep(pause);
            }
            let _ = left.send(sent);
        }
        Canned::Headed(lines) => {
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\ncontent-length: 2\r\n");
            let _ = stream.write_all(&lines);
            let _ = stream.write_all(b"connection: close\r\n\r\n{}");
        }
        Canned::Stall(time) => thread::sleep(time),
        Canned::Moved {
            status,
            location,
            pause,
        } => {
            thread::sleep(pause);
            let place = location.map(|place| format!("location: {place}\r\n"));
            let head = format!(
                "HTTP/1.1 {status} X\r\n{}content-length: 2\r\nconnection: close\r\n\r\n{{}}",
                place.unwrap_or_default()
            );
            let _ = stream.write_all(head.as_bytes());
        }
    }
}

/// A server that gives every request the answer `answer` finds for it, and
/// remembers what it was sent. Returns its base URL and the log.
pub fn serve_with(
    answer: impl Fn(&Seen) -> Canned + Send + 'static,
) -> (String, Arc<Mutex<Vec<Seen>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
    let base = format!("http://{}", listener.local_addr().expect("address"));
    let log = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&log);
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let Some(seen) = read_request(&stream) else {
                continue;
            };
            let canned = answer(&seen);
            sink.lock().expect("log").push(seen);
            write_answer(stream, canned);
        }
    });
    (base, log)
}

/// A server that answers every request with `canned`.
pub fn serve(canned: Canned) -> (String, Arc<Mutex<Vec<Seen>>>) {
    serve_with(move |_| canned.clone())
}

pub fn json_answer(status: u16, body: Value) -> Canned {
    Canned::Whole {
        status,
        content_type: "application/json",
        body: body.to_string().into_bytes(),
    }
}

pub fn context(base: &str) -> Context {
    Context {
        credential: Some("test-key".to_string()),
        base_url: Some(base.to_string()),
        ..Context::default()
    }
}

pub fn call(
    provider: &str,
    method: &str,
    dot_path: &str,
    positional: &[(&str, &str)],
    body: Option<Value>,
    base: &str,
    hooks: &mut Hooks,
) -> apicity_core::Result<Output> {
    let key = (provider, method, dot_path);
    call_in(context(base), key, positional, body, hooks)
}

/// The call of the endpoint `(provider, method, dot path)` by a client with
/// this context.
pub fn call_in(
    context: Context,
    (provider, method, dot_path): (&str, &str, &str),
    positional: &[(&str, &str)],
    body: Option<Value>,
    hooks: &mut Hooks,
) -> apicity_core::Result<Output> {
    let (spec, endpoint) = apicity_spec::endpoint(provider, method, dot_path).expect("endpoint");
    let positional: IndexMap<String, String> = positional
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect();
    let input = Input::from_cli(endpoint, positional, body);
    Transport::new().run_with(spec, endpoint, input, context, hooks)
}

/// The context of a client whose requests may take this long.
pub fn hurried(base: &str, timeout_ms: u64) -> Context {
    let mut context = context(base);
    context
        .options
        .insert("timeout".to_string(), Value::from(timeout_ms));
    context
}
