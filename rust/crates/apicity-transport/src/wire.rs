//! Turn a prepared request into what goes on the wire.

use std::fs;

use apicity_core::{Blob, Body, Error, ErrorKind, Part, Piece, PreparedRequest, Result};
use base64::Engine;

/// A body ready to send, and the headers that describe it.
#[derive(Debug, Clone, Default)]
pub struct EncodedBody {
    pub bytes: Option<Vec<u8>>,
    /// Headers `fetch` would add for this body, unless the request names them.
    pub headers: Vec<(String, String)>,
}

/// The bytes a file value stands for: inline base64 or a local path.
pub fn blob_bytes(blob: &Blob) -> Result<Vec<u8>> {
    if let Some(encoded) = &blob.base64 {
        return base64::engine::general_purpose::STANDARD
            .decode(encoded)
            .map_err(|error| Error::usage(format!("file value is not base64: {error}")));
    }
    if let Some(path) = &blob.path {
        return fs::read(path).map_err(|error| Error::usage(format!("{path}: {error}")));
    }
    Err(Error::new(
        ErrorKind::Usage,
        "file value has neither bytes nor a path",
    ))
}

fn has_header(request: &PreparedRequest, name: &str) -> bool {
    request.headers.iter().any(|(key, _)| key == name)
}

fn boundary() -> String {
    let mut bytes = [0u8; 16];
    let _ = getrandom::getrandom(&mut bytes);
    format!("----apicity{}", hex::encode(bytes))
}

/// Quote a form-data name or filename the way browsers and undici do.
fn escape_quoted(text: &str) -> String {
    text.replace('\n', "%0A")
        .replace('\r', "%0D")
        .replace('"', "%22")
}

/// `text` with every line break of a form's name or value written as CRLF.
fn with_form_breaks(text: &str) -> String {
    text.replace("\r\n", "\n")
        .replace('\r', "\n")
        .replace('\n', "\r\n")
}

/// The name attribute of a part.
fn part_name(name: &str) -> String {
    format!("; name=\"{}\"", escape_quoted(&with_form_breaks(name)))
}

/// What describes a file part. An empty file name goes unsaid.
fn file_head(name: &str, blob: &Blob) -> String {
    let filename = match blob.filename.as_deref().unwrap_or("blob") {
        "" => String::new(),
        filename => format!("; filename=\"{}\"", escape_quoted(filename)),
    };
    let kind = blob.content_type.as_deref().filter(|kind| !kind.is_empty());
    let kind = kind.unwrap_or("application/octet-stream");
    format!(
        "{}{filename}\r\nContent-Type: {kind}\r\n\r\n",
        part_name(name)
    )
}

fn encode_multipart(parts: &[Part], boundary: &str) -> Result<Vec<u8>> {
    let opening = format!("--{boundary}\r\nContent-Disposition: form-data");
    let mut out = Vec::new();
    for part in parts {
        out.extend_from_slice(opening.as_bytes());
        match part {
            Part::Text { name, value } => {
                let text = format!("{}\r\n\r\n{}", part_name(name), with_form_breaks(value));
                out.extend_from_slice(text.as_bytes());
            }
            Part::File { name, blob } => {
                out.extend_from_slice(file_head(name, blob).as_bytes());
                out.extend_from_slice(&blob_bytes(blob)?);
            }
        }
        out.extend_from_slice(b"\r\n");
    }
    out.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
    Ok(out)
}

/// The stretches of a joined body, one after the other.
fn join_pieces(pieces: &[Piece]) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    for piece in pieces {
        match piece {
            Piece::Text(text) => out.extend_from_slice(text.as_bytes()),
            Piece::File(blob) => out.extend_from_slice(&blob_bytes(blob)?),
        }
    }
    Ok(out)
}

/// Serialize the body of `request`, adding the headers `fetch` would.
pub fn encode_body(request: &PreparedRequest) -> Result<EncodedBody> {
    let typed = has_header(request, "content-type");
    match &request.body {
        Body::None => Ok(EncodedBody::default()),
        Body::Text(text) => {
            let headers = if typed {
                Vec::new()
            } else {
                vec![(
                    "content-type".to_string(),
                    "text/plain;charset=UTF-8".to_string(),
                )]
            };
            Ok(EncodedBody {
                bytes: Some(text.as_bytes().to_vec()),
                headers,
            })
        }
        Body::Bytes(blob) => {
            let kind = blob.content_type.as_deref().filter(|kind| !kind.is_empty());
            let headers = match (typed, kind) {
                (false, Some(kind)) => vec![("content-type".to_string(), kind.to_string())],
                _ => Vec::new(),
            };
            Ok(EncodedBody {
                bytes: Some(blob_bytes(blob)?),
                headers,
            })
        }
        Body::Joined(pieces) => Ok(EncodedBody {
            bytes: Some(join_pieces(pieces)?),
            headers: Vec::new(),
        }),
        Body::Multipart(parts) => {
            let boundary = boundary();
            Ok(EncodedBody {
                bytes: Some(encode_multipart(parts, &boundary)?),
                headers: vec![(
                    "content-type".to_string(),
                    format!("multipart/form-data; boundary={boundary}"),
                )],
            })
        }
    }
}

/// A request as it is handed to the network: the provider's headers, then the
/// ones its body implies.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outgoing {
    pub method: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Option<Vec<u8>>,
    /// True when a redirect is itself the answer.
    pub stops_at_redirect: bool,
}

impl Outgoing {
    /// The first request a prepared one becomes.
    pub fn new(request: &PreparedRequest) -> Result<Self> {
        let encoded = encode_body(request)?;
        Ok(Self {
            method: request.method.clone(),
            url: request.url.clone(),
            headers: request
                .headers
                .iter()
                .cloned()
                .chain(encoded.headers)
                .collect(),
            body: encoded.bytes,
            stops_at_redirect: request.stops_at_redirect,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn multipart(parts: &[Part]) -> String {
        String::from_utf8(encode_multipart(parts, "X").unwrap()).unwrap()
    }

    /// What `new Response(form).text()` gives in Node for the same form.
    #[test]
    fn line_breaks_and_empty_file_names_are_written_as_fetch_does() {
        let text = |name: &str, value: &str| Part::Text {
            name: name.to_string(),
            value: value.to_string(),
        };
        let file = |filename: &str| Part::File {
            name: "f".to_string(),
            blob: Blob {
                filename: Some(filename.to_string()),
                base64: Some("eno=".to_string()),
                ..Blob::default()
            },
        };
        let parts = [text("a\nb", "x\ny\r\nz\rw\n"), file(""), file("n\nm")];
        let disposition = "--X\r\nContent-Disposition: form-data";
        let kind = "\r\nContent-Type: application/octet-stream\r\n\r\nzz\r\n";
        let expected = [
            format!("{disposition}; name=\"a%0D%0Ab\"\r\n\r\nx\r\ny\r\nz\r\nw\r\n\r\n"),
            format!("{disposition}; name=\"f\"{kind}"),
            format!("{disposition}; name=\"f\"; filename=\"n%0Am\"{kind}"),
            "--X--\r\n".to_string(),
        ];
        assert_eq!(multipart(&parts), expected.concat());
    }

    #[test]
    fn multipart_parts_are_framed() {
        let parts = vec![
            Part::Text {
                name: "purpose".to_string(),
                value: "batch".to_string(),
            },
            Part::File {
                name: "file".to_string(),
                blob: Blob {
                    filename: Some("a \"b\".txt".to_string()),
                    content_type: Some("text/plain".to_string()),
                    base64: Some("aGk=".to_string()),
                    ..Blob::default()
                },
            },
        ];
        assert_eq!(
            multipart(&parts),
            "--X\r\nContent-Disposition: form-data; name=\"purpose\"\r\n\r\nbatch\r\n--X\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a %22b%22.txt\"\r\nContent-Type: text/plain\r\n\r\nhi\r\n--X--\r\n"
        );
    }
}
