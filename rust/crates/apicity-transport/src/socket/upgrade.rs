//! The handshake: an HTTP request, and an answer that is a socket or is not.

use std::io::{self, BufRead, BufReader, ErrorKind, Read, Write};

use apicity_core::session::Handshake;
use apicity_core::HttpResponse;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use sha1::{Digest, Sha1};

use super::dial::Dialed;

/// The longest head of an answer, and the most headers in it.
const HEAD: usize = 16 * 1024;
const HEADERS: usize = 256;

/// Of the body of a refusal no more is read: characters.
const MOST_OF_BODY: usize = 32_000;

/// What a server proves with that it speaks the protocol.
const MARK: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/// What a server made of the handshake.
pub(super) enum Answered {
    /// The socket is open; `rest` came right behind the answer.
    Opened { answer: HttpResponse, rest: Vec<u8> },
    /// The answer says so, but is not one to this request.
    Garbled { answer: HttpResponse },
    /// An HTTP answer. Its body is none when it was cut short or is too long.
    Refused {
        answer: HttpResponse,
        body: Option<String>,
    },
}

/// The text of a header, a letter for each byte.
fn letters(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| char::from(*byte)).collect()
}

/// The head at the start of `came` and its length, when all of it is there.
fn head_in(came: &[u8]) -> io::Result<Option<(HttpResponse, usize)>> {
    let mut headers = [httparse::EMPTY_HEADER; HEADERS];
    let mut parsed = httparse::Response::new(&mut headers);
    let httparse::Status::Complete(length) = parsed.parse(came).map_err(io::Error::other)? else {
        return Ok(None);
    };
    let headers = parsed.headers.iter();
    let headers = headers.map(|header| (header.name.to_ascii_lowercase(), letters(header.value)));
    let answer = HttpResponse::new(
        parsed.code.unwrap_or_default(),
        headers.collect(),
        Vec::new(),
    );
    Ok(Some((
        answer.with_status_text(parsed.reason.unwrap_or_default()),
        length,
    )))
}

/// Whether the headers contradict each other on how long the body is, or say
/// it in no number. Nobody can tell then where it ends.
fn is_ambiguous(answer: &HttpResponse) -> bool {
    let count = |wanted: &str| {
        let named = answer.headers.iter().filter(|(name, _)| name == wanted);
        named.count()
    };
    let is_number = |length: &str| length.trim().bytes().all(|byte| byte.is_ascii_digit());
    match count("content-length") {
        0 => false,
        1 => {
            let is_told = answer.header("content-length").is_some_and(is_number);
            count("transfer-encoding") > 0 || !is_told
        }
        _ => true,
    }
}

/// The head of the answer, and what came behind it. An interim answer, such
/// as 103, only announces the real one.
fn read_head(dialed: &mut Dialed) -> io::Result<(HttpResponse, Vec<u8>)> {
    let mut came = Vec::new();
    let mut bytes = [0; 4096];
    loop {
        if let Some((answer, length)) = head_in(&came)? {
            if is_ambiguous(&answer) {
                return Err(garbled());
            }
            came.drain(..length);
            if answer.status >= 200 || answer.status == 101 {
                return Ok((answer, came));
            }
            continue;
        }
        if came.len() > HEAD {
            return Err(garbled());
        }
        match dialed.read(&mut bytes)? {
            0 => return Err(ErrorKind::UnexpectedEof.into()),
            length => came.extend_from_slice(&bytes[..length]),
        }
    }
}

/// All that the headers of one name say, as one.
fn joined(answer: &HttpResponse, name: &str) -> Option<String> {
    let named = answer.headers.iter().filter(|(own, _)| own == name);
    let values: Vec<&str> = named.map(|(_, value)| value.as_str()).collect();
    (!values.is_empty()).then(|| values.join(", "))
}

/// Whether a 101 answers this handshake.
fn is_sound(answer: &HttpResponse, handshake: &Handshake, key: &str) -> bool {
    let proof = BASE64.encode(Sha1::digest(format!("{key}{MARK}")));
    let speaks = match joined(answer, "sec-websocket-protocol") {
        Some(protocol) => handshake.protocols.contains(&protocol),
        None => handshake.protocols.is_empty(),
    };
    let upgrades = joined(answer, "upgrade").is_some_and(|to| to.eq_ignore_ascii_case("websocket"));
    let is_proven = joined(answer, "sec-websocket-accept") == Some(proof);
    // No extension was offered, so none can be in use.
    upgrades && is_proven && speaks && joined(answer, "sec-websocket-extensions").is_none()
}

/// Whether the answer hands the connection over. A 101 that does not name
/// what comes next is an ordinary answer.
fn hands_over(answer: &HttpResponse) -> bool {
    let connection = answer.header("connection").unwrap_or_default();
    let mut tokens = connection.split(',').map(str::trim);
    let upgrades = tokens.any(|token| token.eq_ignore_ascii_case("upgrade"));
    answer.status == 101 && upgrades && answer.header("upgrade").is_some()
}

/// The bytes of a body that reads as more characters than anybody wants.
const TOO_MUCH: u64 = 4 * MOST_OF_BODY as u64 + 1;

fn garbled() -> io::Error {
    ErrorKind::InvalidData.into()
}

/// `length` bytes. The error is an end before that, or none at all.
fn read_exactly(source: &mut impl BufRead, length: u64) -> io::Result<Vec<u8>> {
    let mut bytes = Vec::new();
    let wanted = length.min(TOO_MUCH);
    source.take(wanted).read_to_end(&mut bytes)?;
    match bytes.len() as u64 == wanted {
        true => Ok(bytes),
        false => Err(ErrorKind::UnexpectedEof.into()),
    }
}

fn read_line(source: &mut impl BufRead) -> io::Result<String> {
    let mut line = Vec::new();
    source.take(HEAD as u64).read_until(b'\n', &mut line)?;
    match line.ends_with(b"\n") {
        true => Ok(letters(&line).trim_end().to_string()),
        false => Err(ErrorKind::UnexpectedEof.into()),
    }
}

/// A body in chunks, each behind a line with its length.
fn read_chunks(source: &mut impl BufRead) -> io::Result<Vec<u8>> {
    let mut body = Vec::new();
    loop {
        let line = read_line(source)?;
        let length = line.split(';').next().unwrap_or_default().trim();
        let length = u64::from_str_radix(length, 16).map_err(|_| garbled())?;
        if length == 0 || body.len() as u64 >= TOO_MUCH {
            return Ok(body);
        }
        body.extend(read_exactly(source, length)?);
        if !read_line(source)?.is_empty() {
            return Err(garbled());
        }
    }
}

fn read_body(answer: &HttpResponse, source: &mut impl BufRead) -> io::Result<Vec<u8>> {
    if matches!(answer.status, 101 | 204 | 304) {
        return Ok(Vec::new());
    }
    let coding = answer
        .header("transfer-encoding")
        .unwrap_or_default()
        .to_ascii_lowercase();
    if coding.trim_end().ends_with("chunked") {
        return read_chunks(source);
    }
    if let Some(length) = answer.header("content-length") {
        let length = length.trim().parse().map_err(|_| garbled())?;
        return read_exactly(source, length);
    }
    let mut bytes = Vec::new();
    source.take(TOO_MUCH).read_to_end(&mut bytes)?;
    Ok(bytes)
}

/// The body of a refusal as text; none when the server ended too soon or
/// says too much. The error is an answer that is no HTTP, or a connection
/// that broke or fell silent.
fn refusal(answer: &HttpResponse, rest: &[u8], dialed: &mut Dialed) -> io::Result<Option<String>> {
    let mut behind = rest;
    let mut source = BufReader::new((&mut behind).chain(dialed));
    let bytes = match read_body(answer, &mut source) {
        Ok(bytes) => bytes,
        Err(error)
            if matches!(
                error.kind(),
                ErrorKind::UnexpectedEof | ErrorKind::ConnectionReset
            ) =>
        {
            return Ok(None);
        }
        Err(error) => return Err(error),
    };
    let unread = [source.buffer().to_vec(), behind.to_vec()].concat();
    let has_more = unread.iter().any(|byte| !matches!(byte, b'\r' | b'\n'));
    if has_more && (bytes.len() as u64) < TOO_MUCH {
        // Another answer, which nobody asked for.
        return Err(garbled());
    }
    let text = String::from_utf8_lossy(&bytes).into_owned();
    Ok((text.encode_utf16().count() <= MOST_OF_BODY).then_some(text))
}

/// Send the request and read the answer. An error is a connection that broke
/// off or was too slow.
pub(super) fn upgrade(
    dialed: &mut Dialed,
    request: &[u8],
    handshake: &Handshake,
    key: &str,
) -> io::Result<Answered> {
    dialed.write_all(request)?;
    dialed.flush()?;
    let (answer, rest) = read_head(dialed)?;
    if hands_over(&answer) {
        return Ok(match is_sound(&answer, handshake, key) {
            true => Answered::Opened { answer, rest },
            false => Answered::Garbled { answer },
        });
    }
    let body = match handshake.reads_refusals {
        true => refusal(&answer, &rest, dialed)?,
        false => None,
    };
    Ok(Answered::Refused { answer, body })
}
