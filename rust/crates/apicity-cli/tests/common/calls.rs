//! Make both CLIs call the same local server, and compare what each printed,
//! what it wrote to disk and what the server received.
//!
//! Every case has a server of its own; the TypeScript CLI calls it first and
//! the Rust CLI second. The normalisations, all of them:
//!
//! - times, random ids and measured durations, by exact shape ([`shapes`]);
//! - the headers each HTTP client adds by itself, dropped only while they
//!   hold that client's own default ([`CLIENT_HEADERS`]);
//! - the order of request headers, which carries no meaning;
//! - a multipart boundary, replaced by `BOUNDARY`, and with it the
//!   `content-length` it changes; and the line break after the closing
//!   boundary, which is optional: Node 22 leaves it out, this CLI writes it;
//! - the arrival order of media downloads (`/media/…`), which both CLIs
//!   start at the same time;
//! - what a saved recording says about the run that made it
//!   ([`stable_recording`]).
//!
//! [`shapes`]: super::shapes

use std::sync::Arc;

use apicity_core::EndpointSpec;
use sha2::{Digest, Sha256};

use super::recordings::stable_recording;
use super::server::{always, Answer, Responder, Seen, Server};
use super::shapes::stable;
use super::{
    assert_no_reports, check_all, describe_difference, first_difference, require_network_jail,
    run_in, Case, Cli, Outcome, Sandbox,
};

/// Headers an HTTP client adds on its own, with the values it gives them:
/// Node's `fetch` on one side, this CLI's client on the other. The same
/// header with any other value was set by the endpoint and is compared.
const CLIENT_HEADERS: &[(&str, &[&str])] = &[
    ("accept", &["*/*"]),
    ("accept-language", &["*"]),
    ("sec-fetch-mode", &["cors"]),
    ("user-agent", &["node", "ureq/2.12.1"]),
    (
        "accept-encoding",
        &["gzip, deflate", "br, gzip, deflate", "gzip"],
    ),
    // Node closes the connection after a HEAD request.
    ("connection", &["keep-alive", "close"]),
];

/// A responder paired with a deterministic key describing its behaviour, so
/// committed oracle entries distinguish calls with identical inputs and
/// different server responses.
#[derive(Clone)]
pub struct NamedResponder {
    pub key: String,
    pub respond: Responder,
}

impl NamedResponder {
    pub fn new(key: impl Into<String>, respond: Responder) -> Self {
        Self {
            key: key.into(),
            respond,
        }
    }
}

/// One case and the server it talks to.
#[derive(Clone)]
pub struct Call {
    pub case: Case,
    pub respond: Responder,
    pub respond_key: String,
    /// Request headers whose values are not compared, only their presence:
    /// a signature over the current time, for example.
    pub loose_headers: &'static [&'static str],
}

impl Call {
    pub fn new(case: Case, answer: Answer) -> Self {
        let respond_key = answer.fingerprint();
        Self {
            case,
            respond: always(answer),
            respond_key,
            loose_headers: &[],
        }
    }

    pub fn with(case: Case, named: NamedResponder) -> Self {
        Self {
            case,
            respond: named.respond,
            respond_key: named.key,
            loose_headers: &[],
        }
    }

    pub fn server_key(&self) -> String {
        if self.loose_headers.is_empty() {
            self.respond_key.clone()
        } else {
            format!(
                "{}|loose={}",
                self.respond_key,
                self.loose_headers.join(",")
            )
        }
    }

    pub fn loose(mut self, headers: &'static [&'static str]) -> Self {
        self.loose_headers = headers;
        self
    }

    pub fn tty(mut self) -> Self {
        self.case.tty = true;
        self
    }
}

/// An endpoint call pointed at the case's server.
pub fn to_server(case: Case) -> Case {
    case.arg("--base-url").arg("{server}")
}

/// `place` as a `Location` of the server that was asked: `{here}` is its own
/// address and `{elsewhere}` the same under another name, so another origin.
pub fn location(place: &str, asked: &Seen) -> String {
    let port = asked
        .header("host")
        .and_then(|host| host.rsplit(':').next())
        .unwrap_or("");
    place
        .replace("{here}", &format!("127.0.0.1:{port}"))
        .replace("{elsewhere}", &format!("localhost:{port}"))
}

/// A responder that serves media below `/media/` and `answer` elsewhere.
pub fn with_media(answer: Answer, media: fn(&str) -> Answer) -> NamedResponder {
    let key = format!("media:{}", answer.fingerprint());
    let respond: Responder =
        Arc::new(
            move |seen: &Seen| match seen.path().strip_prefix("/media/") {
                Some(name) => media(name),
                None => answer.clone(),
            },
        );
    NamedResponder::new(key, respond)
}

/// Everything one CLI did with one call.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CallOutcome {
    pub outcome: Outcome,
    /// The requests received, as text.
    pub requests: String,
    /// The files below the sandbox afterwards, as text.
    pub files: String,
}

fn boundary_of(seen: &Seen) -> Option<String> {
    let content_type = seen.header("content-type")?;
    let (_, boundary) = content_type.split_once("boundary=")?;
    Some(boundary.trim_matches('"').to_string())
}

fn is_client_default(name: &str, value: &str) -> bool {
    CLIENT_HEADERS
        .iter()
        .any(|(known, defaults)| *known == name && defaults.contains(&value))
}

fn body_text(body: &[u8]) -> String {
    match std::str::from_utf8(body) {
        Ok(text) => text.to_string(),
        Err(_) => format!(
            "<{} bytes, sha256 {}>",
            body.len(),
            hex::encode(Sha256::digest(body))
        ),
    }
}

/// Replace a byte string in a body that need not be text.
fn replace_bytes(body: &[u8], from: &[u8], to: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(body.len());
    let mut index = 0;
    while index < body.len() {
        if body[index..].starts_with(from) {
            out.extend_from_slice(to);
            index += from.len();
        } else {
            out.push(body[index]);
            index += 1;
        }
    }
    out
}

/// A multipart body with its boundary named and nothing after its close.
fn multipart_body(body: &[u8], boundary: &str) -> Vec<u8> {
    let mut named = replace_bytes(body, boundary.as_bytes(), b"BOUNDARY");
    if named.ends_with(b"--BOUNDARY--\r\n") {
        named.truncate(named.len() - 2);
    }
    named
}

/// One request as text, with what the module comment lists normalised.
fn request_text(seen: &Seen, loose: &[&str]) -> String {
    let boundary = boundary_of(seen);
    let mut headers: Vec<String> = seen
        .headers
        .iter()
        .filter(|(name, value)| !is_client_default(name, value))
        .filter(|(name, _)| !(boundary.is_some() && name == "content-length"))
        .map(|(name, value)| {
            let shown = match &boundary {
                Some(boundary) => value.replace(boundary, "BOUNDARY"),
                None => value.clone(),
            };
            if loose.contains(&name.as_str()) {
                format!("{name}: <present>")
            } else {
                format!("{name}: {shown}")
            }
        })
        .collect();
    headers.sort();
    let body = match &boundary {
        Some(boundary) => multipart_body(&seen.body, boundary),
        None => seen.body.clone(),
    };
    format!(
        "{} {}\n{}\n\n{}\n",
        seen.method,
        seen.target,
        headers.join("\n"),
        body_text(&body)
    )
}

pub fn requests_text(seen: &[Seen], loose: &[&str]) -> String {
    let is_media = |item: &&Seen| item.path().starts_with("/media/");
    let mut calls: Vec<String> = seen
        .iter()
        .filter(|item| !is_media(item))
        .map(|item| request_text(item, loose))
        .collect();
    let mut media: Vec<String> = seen
        .iter()
        .filter(is_media)
        .map(|item| request_text(item, loose))
        .collect();
    media.sort();
    calls.extend(media);
    calls.join("\n")
}

/// Every file a run left, by name. The names are put in order once their
/// time stamps are gone: two files saved at once are numbered, and which of
/// them got the earlier millisecond differs between any two runs.
pub fn files_text(sandbox: &Sandbox) -> String {
    let mut files: Vec<String> = sandbox
        .files()
        .into_iter()
        .map(|(path, content)| match path.contains(".har (") {
            true => format!("{}\n{}\n", stable(&path), stable_recording(&content)),
            false => format!("{}\n{content}\n", stable(&path)),
        })
        .collect();
    files.sort();
    files.join("\n")
}

/// Run one CLI on one call.
pub fn run_call(cli: Cli, call: &Call, server: &Server) -> CallOutcome {
    let sandbox = Sandbox::with_server(&server.origin());
    let outcome = run_in(cli, &call.case, &sandbox);
    let requests = requests_text(&server.take_seen(), call.loose_headers);
    settled(outcome, &requests, &sandbox)
}

/// One CLI's whole outcome with times, ids and durations replaced.
pub fn settled(outcome: Outcome, requests: &str, sandbox: &Sandbox) -> CallOutcome {
    CallOutcome {
        outcome: Outcome {
            stdout: stable(&outcome.stdout),
            stderr: stable(&outcome.stderr),
            code: outcome.code,
        },
        requests: stable(&sandbox.normalise(requests)),
        files: stable(&files_text(sandbox)),
    }
}

/// The endpoint a case calls, when the embedded spec knows it.
pub fn endpoint_of(case: &Case) -> Option<EndpointSpec> {
    let provider = apicity_spec::provider(case.args.first()?)?;
    let dot_path = case.args.get(1)?;
    let named = case.args.iter().position(|arg| arg == "--method");
    let method = named.and_then(|index| case.args.get(index + 1));
    let found = provider
        .endpoints
        .iter()
        .find(|entry| entry.dot_path == *dot_path && method.is_none_or(|m| entry.method == *m));
    found.cloned()
}

/// What differs between the two outcomes of one call, or nothing.
pub fn judge(case: &Case, typescript: &CallOutcome, rust: &CallOutcome) -> Option<String> {
    if typescript == rust {
        return None;
    }
    let mut report = describe_difference(case, &typescript.outcome, &rust.outcome)
        .unwrap_or_else(|| format!("  {}\n", case.label()));
    if typescript.requests != rust.requests {
        report.push_str(&format!(
            "    requests differ at {}\n",
            first_difference(&typescript.requests, &rust.requests)
        ));
    }
    if typescript.files != rust.files {
        report.push_str(&format!(
            "    files differ at {}\n",
            first_difference(&typescript.files, &rust.files)
        ));
    }
    Some(report)
}

impl super::oracle::Oracle {
    /// What differs between the two CLIs on one call, or nothing.
    pub fn call_difference(&self, call: &Call) -> Option<String> {
        let server = Server::start(call.respond.clone());
        let typescript = self.typescript_call(call, &server);
        let rust = run_call(Cli::Rust, call, &server);
        judge(&call.case, &typescript, &rust)
    }

    /// Both CLIs must do the same with every call.
    pub fn assert_same_calls(&self, what: &str, calls: Vec<Call>) {
        assert!(!calls.is_empty(), "{what}: no calls");
        require_network_jail();
        let reports = check_all(&calls, |call| self.call_difference(call));
        assert_no_reports(what, calls.len(), reports);
    }
}
