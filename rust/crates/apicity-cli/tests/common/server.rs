//! A real HTTP/1.1 server on a loopback port, for the tests that make both
//! CLIs send requests.
//!
//! It records every request exactly as it arrived and answers with what the
//! test decided: a status, headers and a body, or one of the ways a server
//! fails (no answer, a dropped connection, a body that breaks off). One
//! server serves one case, so what it recorded belongs to that case alone.

use std::io::{BufRead, BufReader, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use flate2::write::GzEncoder;
use flate2::Compression;
use sha2::{Digest, Sha256};

/// One request, as the server received it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Seen {
    pub method: String,
    /// The request target: path and query.
    pub target: String,
    /// Lower-case names, in the order they arrived.
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl Seen {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(known, _)| known == name)
            .map(|(_, value)| value.as_str())
    }

    /// The path without its query.
    pub fn path(&self) -> &str {
        self.target.split('?').next().unwrap_or("")
    }
}

/// How an answer reaches the client.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pace {
    /// Status, headers and body at once.
    Whole,
    /// Nothing at all: the connection stays open and silent.
    Silent,
    /// The connection is closed without an answer.
    Dropped,
    /// Status and headers, then silence.
    HeadOnly,
    /// Status, headers and half the body, then the connection closes.
    BrokenOff,
    /// All there is, but more is announced: the client waits for it until the
    /// connection closes after [`LINGER`].
    Open,
}

/// How long a server with nothing more to say keeps the connection open.
pub const LINGER: Duration = Duration::from_secs(6);

/// What the server answers to one request.
#[derive(Debug, Clone)]
pub struct Answer {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
    pub pace: Pace,
}

impl Answer {
    pub fn new(status: u16, content_type: &str, body: &[u8]) -> Self {
        let headers = if content_type.is_empty() {
            Vec::new()
        } else {
            vec![("content-type".to_string(), content_type.to_string())]
        };
        Self {
            status,
            headers,
            body: body.to_vec(),
            pace: Pace::Whole,
        }
    }

    pub fn json(body: &str) -> Self {
        Self::new(200, "application/json", body.as_bytes())
    }

    pub fn status_json(status: u16, body: &str) -> Self {
        Self::new(status, "application/json", body.as_bytes())
    }

    pub fn header(mut self, name: &str, value: &str) -> Self {
        self.headers.push((name.to_string(), value.to_string()));
        self
    }

    /// The same answer with its body compressed, as a server sends it to a
    /// client that said it reads gzip.
    pub fn gzipped(mut self) -> Self {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder
            .write_all(&self.body)
            .expect("memory takes every byte");
        self.body = encoder.finish().expect("memory takes every byte");
        self.header("content-encoding", "gzip")
    }

    pub fn pace(mut self, pace: Pace) -> Self {
        self.pace = pace;
        self
    }

    /// Deterministic identifier of this server answer, for oracle keys.
    pub fn fingerprint(&self) -> String {
        let mut hasher = Sha256::new();
        hasher.update(self.status.to_le_bytes());
        hasher.update([self.pace as u8]);
        hasher.update((self.headers.len() as u64).to_le_bytes());
        for (name, value) in &self.headers {
            hasher.update((name.len() as u64).to_le_bytes());
            hasher.update(name.as_bytes());
            hasher.update((value.len() as u64).to_le_bytes());
            hasher.update(value.as_bytes());
        }
        hasher.update((self.body.len() as u64).to_le_bytes());
        hasher.update(&self.body);
        format!("answer:{}", hex::encode(hasher.finalize()))
    }
}

/// What decides the answer to each request.
pub type Responder = Arc<dyn Fn(&Seen) -> Answer + Send + Sync>;

/// The same answer to everything.
pub fn always(answer: Answer) -> Responder {
    Arc::new(move |_| answer.clone())
}

/// How long a silent server keeps the connection open: longer than any
/// timer a test sets, short enough that a client that never gives up is
/// noticed.
pub const SILENCE: Duration = Duration::from_secs(20);

pub struct Server {
    port: u16,
    seen: Arc<Mutex<Vec<Seen>>>,
    stopped: Arc<AtomicBool>,
}

impl Server {
    pub fn start(respond: Responder) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a loopback port must be free");
        let port = listener.local_addr().expect("a bound address").port();
        let seen = Arc::new(Mutex::new(Vec::new()));
        let stopped = Arc::new(AtomicBool::new(false));
        let (log, stop) = (seen.clone(), stopped.clone());
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                if stop.load(Ordering::SeqCst) {
                    return;
                }
                let (log, respond) = (log.clone(), respond.clone());
                thread::spawn(move || serve(stream, port, &log, &respond));
            }
        });
        Self {
            port,
            seen,
            stopped,
        }
    }

    pub fn port(&self) -> u16 {
        self.port
    }

    pub fn origin(&self) -> String {
        format!("http://127.0.0.1:{}", self.port)
    }

    /// Everything received since the last call.
    pub fn take_seen(&self) -> Vec<Seen> {
        std::mem::take(&mut *self.seen.lock().unwrap())
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::SeqCst);
        // Wake the accept loop so its thread and port go away.
        let _ = TcpStream::connect(("127.0.0.1", self.port));
    }
}

fn serve(stream: TcpStream, port: u16, log: &Mutex<Vec<Seen>>, respond: &Responder) {
    let Ok(reading) = stream.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(reading);
    let mut writer = stream;
    while let Some(request) = read_request(&mut reader, &mut writer) {
        log.lock().unwrap().push(request.clone());
        let answer = expand(respond(&request), port);
        if !write_answer(&mut writer, &request, &answer) {
            let _ = writer.shutdown(Shutdown::Both);
            return;
        }
    }
}

/// `{server}` in an answer's body or headers is this server's own origin, so
/// a result can link to media the same server holds.
fn expand(mut answer: Answer, port: u16) -> Answer {
    let origin = format!("http://127.0.0.1:{port}");
    if let Ok(text) = std::str::from_utf8(&answer.body) {
        if text.contains("{server}") {
            answer.body = text.replace("{server}", &origin).into_bytes();
        }
    }
    for (_, value) in &mut answer.headers {
        *value = value.replace("{server}", &origin);
    }
    answer
}

fn read_line(reader: &mut impl BufRead) -> Option<String> {
    let mut line = Vec::new();
    let count = reader.read_until(b'\n', &mut line).ok()?;
    if count == 0 {
        return None;
    }
    let text = String::from_utf8_lossy(&line).into_owned();
    Some(text.trim_end_matches(['\r', '\n']).to_string())
}

fn read_headers(reader: &mut impl BufRead) -> Option<Vec<(String, String)>> {
    let mut headers = Vec::new();
    loop {
        let line = read_line(reader)?;
        if line.is_empty() {
            return Some(headers);
        }
        let (name, value) = line.split_once(':')?;
        headers.push((name.trim().to_lowercase(), value.trim().to_string()));
    }
}

fn read_chunked(reader: &mut impl BufRead) -> Option<Vec<u8>> {
    let mut body = Vec::new();
    loop {
        let line = read_line(reader)?;
        let size = usize::from_str_radix(line.split(';').next()?.trim(), 16).ok()?;
        let mut chunk = vec![0u8; size];
        reader.read_exact(&mut chunk).ok()?;
        read_line(reader)?;
        if size == 0 {
            return Some(body);
        }
        body.extend(chunk);
    }
}

fn read_request(reader: &mut impl BufRead, writer: &mut impl Write) -> Option<Seen> {
    let first = read_line(reader)?;
    let mut words = first.split(' ');
    let method = words.next()?.to_string();
    let target = words.next()?.to_string();
    let headers = read_headers(reader)?;
    let value_of = |wanted: &str| {
        headers
            .iter()
            .find(|(name, _)| name == wanted)
            .map(|(_, value)| value.clone())
    };
    if value_of("expect").is_some_and(|value| value.eq_ignore_ascii_case("100-continue")) {
        writer.write_all(b"HTTP/1.1 100 Continue\r\n\r\n").ok()?;
    }
    let chunked = value_of("transfer-encoding").is_some_and(|value| value.contains("chunked"));
    let body = if chunked {
        read_chunked(reader)?
    } else {
        let length: usize = value_of("content-length")
            .and_then(|value| value.parse().ok())
            .unwrap_or(0);
        let mut body = vec![0u8; length];
        reader.read_exact(&mut body).ok()?;
        body
    };
    Some(Seen {
        method,
        target,
        headers,
        body,
    })
}

/// Write one answer; `false` closes the connection.
fn write_answer(writer: &mut impl Write, request: &Seen, answer: &Answer) -> bool {
    match answer.pace {
        Pace::Silent => {
            thread::sleep(SILENCE);
            return false;
        }
        Pace::Dropped => return false,
        Pace::Whole | Pace::HeadOnly | Pace::BrokenOff | Pace::Open => {}
    }
    let mut head = format!("HTTP/1.1 {} {}\r\n", answer.status, reason(answer.status));
    for (name, value) in &answer.headers {
        head.push_str(&format!("{name}: {value}\r\n"));
    }
    let bodiless = answer.status == 204 || answer.status == 304;
    if !bodiless {
        let missing = usize::from(answer.pace == Pace::Open);
        head.push_str(&format!(
            "content-length: {}\r\n",
            answer.body.len() + missing
        ));
    }
    head.push_str("\r\n");
    let has_body = !bodiless && request.method != "HEAD";
    let body: &[u8] = match answer.pace {
        Pace::HeadOnly => &[],
        _ if !has_body => &[],
        Pace::BrokenOff => &answer.body[..answer.body.len() / 2],
        _ => &answer.body,
    };
    // One write, so that a client reads the head and a short body together.
    // How they arrive decides what `fetch` of Node 22.17.1 does with a body
    // that is no gzip but says so: read apart, the body never ends, and the
    // process exits 0 without a word.
    let mut message = head.into_bytes();
    message.extend_from_slice(body);
    if writer.write_all(&message).is_err() || writer.flush().is_err() {
        return false;
    }
    match answer.pace {
        Pace::HeadOnly => thread::sleep(SILENCE),
        Pace::Open if has_body => thread::sleep(LINGER),
        Pace::BrokenOff if has_body => {}
        _ => return true,
    }
    false
}

/// A connection that keeps every write apart.
struct Writes(Vec<Vec<u8>>);

impl Write for Writes {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.push(bytes.to_vec());
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

#[test]
fn a_head_and_its_body_leave_in_one_write() {
    let request = Seen {
        method: "GET".to_string(),
        target: "/".to_string(),
        headers: Vec::new(),
        body: Vec::new(),
    };
    for (pace, stays_open, body) in [(Pace::Whole, true, "body"), (Pace::BrokenOff, false, "bo")] {
        let mut writes = Writes(Vec::new());
        let answer = Answer::new(200, "", b"body").pace(pace);
        assert_eq!(write_answer(&mut writes, &request, &answer), stays_open);
        let sent = format!("HTTP/1.1 200 OK\r\ncontent-length: 4\r\n\r\n{body}");
        assert_eq!(writes.0, [sent.into_bytes()], "{pace:?}");
    }
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        201 => "Created",
        202 => "Accepted",
        204 => "No Content",
        301 => "Moved Permanently",
        302 => "Found",
        303 => "See Other",
        307 => "Temporary Redirect",
        308 => "Permanent Redirect",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        429 => "Too Many Requests",
        500 => "Internal Server Error",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "Status",
    }
}
