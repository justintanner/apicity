//! Tier 3, differential: calls over HTTPS. The server's certificate is signed
//! by an authority nobody knows, which is what a company that inspects its
//! traffic does. Both CLIs trust it when `NODE_EXTRA_CA_CERTS` says so, and
//! must refuse it when not.

#![cfg(unix)]

use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;

use crate::common;
use common::oracle::Oracle;
use common::shapes::stable;
use common::{line, require_network_jail, run, run_in, Case, Cli, Outcome, Sandbox};
use ureq::rustls::crypto::ring;
use ureq::rustls::pki_types::pem::PemObject;
use ureq::rustls::pki_types::{CertificateDer, PrivateKeyDer};
use ureq::rustls::{ServerConfig, ServerConnection, StreamOwned};

static ORACLE: Oracle = Oracle::new(module_path!());

#[test]
fn the_jail_checks_every_interface_in_its_own_namespace() {
    let sandbox = Sandbox::new();
    let net = sandbox.work();
    let flags = net.join("eth0/flags");
    let loopback = "Inter-| Receive | Transmit\n face |bytes\n    lo: 0\n";
    let both = format!("{loopback}  eth0: 0\n");
    let allowed = |devices| common::only_loopback_in(devices, &net);

    fs::create_dir(net.join("eth0")).unwrap();
    assert!(!allowed(""));
    assert!(!allowed(&both)); // no flags
    fs::write(&flags, "unknown").unwrap();
    assert!(!allowed(&both));
    fs::write(&flags, "0x1003\n").unwrap();
    assert!(!allowed(&both));
    assert!(allowed(loopback)); // the outer namespace still has eth0
    fs::write(&flags, "0x1002\n").unwrap();
    assert!(allowed(&both));
}

/// An authority, and a certificate for this machine that it signed.
const MAKE_CERTIFICATES: &str = r#"
set -e
cat > openssl.cnf <<END
[req]
distinguished_name = name
[name]
[authority]
basicConstraints = critical, CA:TRUE
[server]
basicConstraints = CA:FALSE
subjectAltName = DNS:localhost, IP:127.0.0.1
END
new() { openssl req -config openssl.cnf -newkey rsa:2048 -nodes "$@"; }
new -x509 -extensions authority -days 2 -subj /CN=Company -keyout authority.key -out authority.pem
new -subj /CN=localhost -keyout server.key -out server.csr
openssl x509 -req -in server.csr -CA authority.pem -CAkey authority.key -CAcreateserial \
  -days 2 -extfile openssl.cnf -extensions server -out server.pem
"#;

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";

struct HttpsServer {
    port: u16,
    stopped: Arc<AtomicBool>,
    /// The certificate of the authority, as a file holds it.
    authority: String,
    _folder: Sandbox,
}

fn make_certificates(folder: &Sandbox) {
    folder.link_tools(&["/bin/cat", "/usr/bin/openssl"]);
    let output = common::output(
        Command::new("/bin/sh")
            .args(["-c", MAKE_CERTIFICATES])
            .env_clear()
            .env("PATH", folder.search_path())
            .current_dir(folder.work()),
    )
    .expect("sh must start");
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

fn serve_https_connection(socket: TcpStream, config: Arc<ServerConfig>) {
    let Ok(tls) = ServerConnection::new(config) else {
        return;
    };
    let mut stream = StreamOwned::new(tls, socket);
    let mut buf = Vec::new();
    let mut chunk = [0u8; 4096];
    let header_end = loop {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => return,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                    break pos;
                }
            }
        }
    };
    let head = String::from_utf8_lossy(&buf[..header_end]);
    let mut lines = head.lines();
    let Some(first) = lines.next() else {
        return;
    };
    let url = first.split(' ').nth(1).unwrap_or("/");
    let host = lines
        .find_map(|line| {
            let (name, value) = line.split_once(':')?;
            name.eq_ignore_ascii_case("host").then(|| value.trim())
        })
        .unwrap_or("localhost");
    let is_image = url.starts_with("/media/");
    let (content_type, body): (&str, Vec<u8>) = if is_image {
        ("image/png", PNG.to_vec())
    } else {
        let link = format!("https://{host}/media/a.png");
        let payload = serde_json::json!({ "path": url, "url": link }).to_string();
        ("application/json", payload.into_bytes())
    };
    let response = format!(
        "HTTP/1.1 200 OK\r\ncontent-type: {content_type}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.write_all(&body);
    let _ = stream.flush();
}

impl HttpsServer {
    fn start() -> Self {
        let folder = Sandbox::new();
        make_certificates(&folder);
        let certs: Vec<CertificateDer<'static>> =
            CertificateDer::pem_file_iter(folder.work().join("server.pem"))
                .expect("openssl wrote server.pem")
                .map(|cert| cert.expect("valid PEM certificate"))
                .collect();
        let key = PrivateKeyDer::from_pem_file(folder.work().join("server.key"))
            .expect("openssl wrote server.key");
        #[allow(deprecated)] // As in `apicity-cli/src/trust.rs`.
        let provider = ring::default_provider();
        let config = Arc::new(
            ServerConfig::builder_with_provider(provider.into())
                .with_safe_default_protocol_versions()
                .expect("versions ring speaks")
                .with_no_client_auth()
                .with_single_cert(certs, key)
                .expect("valid certificate and key"),
        );
        let listener = TcpListener::bind("127.0.0.1:0").expect("a loopback port must be free");
        let port = listener.local_addr().expect("a bound address").port();
        let stopped = Arc::new(AtomicBool::new(false));
        let stop = stopped.clone();
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                if stop.load(Ordering::SeqCst) {
                    return;
                }
                let config = config.clone();
                thread::spawn(move || serve_https_connection(stream, config));
            }
        });
        let authority =
            fs::read_to_string(folder.work().join("authority.pem")).expect("openssl wrote it");
        Self {
            port,
            stopped,
            authority,
            _folder: folder,
        }
    }

    fn origin(&self) -> String {
        format!("https://localhost:{}", self.port)
    }

    fn call(&self) -> Case {
        // `--verbose` shows the address of a request that no one answers.
        line("openai v1.models --method GET --verbose --base-url {server}")
            .env("OPENAI_API_KEY", "sk-test")
            .bind("{authority}", self.authority.clone())
    }
}

impl Drop for HttpsServer {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::SeqCst);
        let _ = TcpStream::connect(("127.0.0.1", self.port));
    }
}

fn is_answered(outcome: &Outcome) -> bool {
    outcome.code == 0 && outcome.stdout.contains("\"path\": \"/models\"")
}

/// OpenSSL has many words for a broken certificate, and `rustls` has others.
fn without_reason(stderr: &str) -> String {
    let shorten = |line: &str| match line.split_once("load failed: ") {
        Some((start, reason)) if !reason.contains("system library") => {
            format!("{start}load failed")
        }
        _ => line.to_string(),
    };
    stderr.lines().map(shorten).collect::<Vec<_>>().join("\n")
}

fn assert_both(server: &HttpsServer, case: &Case, is_trusted: bool, what: &str) {
    let origin = server.origin();
    let typescript =
        ORACLE.typescript_outcome_transformed("https", case, Some(&origin), |mut outcome| {
            outcome.stdout = stable(&outcome.stdout);
            outcome.stderr = stable(&outcome.stderr);
            outcome
        });
    let sandbox = Sandbox::with_server(&origin);
    let rust = run_in(Cli::Rust, case, &sandbox);
    assert_eq!(
        is_answered(&typescript),
        is_trusted,
        "{what}: {}",
        typescript.stderr
    );
    assert_eq!(stable(&rust.stdout), stable(&typescript.stdout), "{what}");
    assert_eq!(
        without_reason(&stable(&rust.stderr)),
        without_reason(&typescript.stderr),
        "{what}"
    );
    assert_eq!(rust.code, typescript.code, "{what}");
}

#[test]
fn an_extra_certificate_authority_is_trusted_the_same() {
    require_network_jail();
    let server = HttpsServer::start();
    let good = server.authority.as_str();
    let broken = "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n";
    let files = [
        ("the authority", good.to_string(), true),
        (
            "words around it",
            format!("Company\n\n{good}\nthe end"),
            true,
        ),
        ("no certificate", "nothing here\n".to_string(), false),
        ("an empty file", String::new(), false),
        ("a broken one first", format!("{broken}{good}"), false),
        ("a broken one last", format!("{good}{broken}"), true),
    ];
    for (what, content, is_trusted) in files {
        let case = server.call().env("NODE_EXTRA_CA_CERTS", "extra.pem");
        assert_both(
            &server,
            &case.file("work/extra.pem", &content),
            is_trusted,
            what,
        );
    }
    assert_both(&server, &server.call(), false, "no variable");
    assert_both(
        &server,
        &server.call().env("NODE_EXTRA_CA_CERTS", ""),
        false,
        "an empty variable",
    );
    assert_both(
        &server,
        &server.call().env("NODE_EXTRA_CA_CERTS", "none.pem"),
        false,
        "no such file",
    );
    assert_both(
        &server,
        &server.call().env("NODE_EXTRA_CA_CERTS", "."),
        false,
        "a folder",
    );
}

/// A command that opens no HTTPS connection never looks at the file.
#[test]
fn the_file_is_left_alone_until_it_is_needed() {
    for args in [
        "--version",
        "openai v1.models --method GET --verbose --base-url http://127.0.0.1:9",
    ] {
        let case = line(args)
            .env("OPENAI_API_KEY", "x")
            .env("NODE_EXTRA_CA_CERTS", "none.pem");
        let rust = run(Cli::Rust, &case);
        assert!(!rust.stderr.contains("extra certs"), "{}", rust.stderr);
        let typescript =
            ORACLE.typescript_outcome_transformed("outcome", &case, None, |mut outcome| {
                outcome.stderr = stable(&outcome.stderr);
                outcome
            });
        assert_eq!(stable(&rust.stderr), typescript.stderr);
    }
}
