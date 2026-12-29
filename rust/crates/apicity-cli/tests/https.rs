//! Tier 3, differential: calls over HTTPS. The server's certificate is signed
//! by an authority nobody knows, which is what a company that inspects its
//! traffic does. Both CLIs trust it when `NODE_EXTRA_CA_CERTS` says so, and
//! must refuse it when not.

#![cfg(unix)]

mod common;

use std::fs;
use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};

use common::shapes::stable;
use common::{line, node, repo_root, require_network_jail, run, Case, Cli, Outcome, Sandbox};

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

struct HttpsServer {
    child: Child,
    port: String,
    /// The certificate of the authority, as a file holds it.
    authority: String,
    _folder: Sandbox,
}

fn make_certificates(folder: &Sandbox) {
    folder.link_tools(&["/bin/cat", "/usr/bin/openssl"]);
    let output = Command::new("/bin/sh")
        .args(["-c", MAKE_CERTIFICATES])
        .env_clear()
        .env("PATH", folder.search_path())
        .current_dir(folder.work())
        .output()
        .expect("sh must start");
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

impl HttpsServer {
    fn start() -> Self {
        let folder = Sandbox::new();
        make_certificates(&folder);
        let script = repo_root().join("rust/crates/apicity-cli/tests/common/https_server.mjs");
        let mut child = Command::new(node())
            .arg(script)
            .env_clear()
            .current_dir(folder.work())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .expect("node must start");
        let mut port = String::new();
        let stdout = child.stdout.take().expect("stdout is piped");
        BufReader::new(stdout)
            .read_line(&mut port)
            .expect("the server prints its port");
        let authority = fs::read_to_string(folder.work().join("authority.pem"));
        Self {
            child,
            port: port.trim().to_string(),
            authority: authority.expect("openssl wrote it"),
            _folder: folder,
        }
    }

    fn call(&self) -> Case {
        let base = format!("https://localhost:{}", self.port);
        line("openai v1.models --method GET --base-url")
            .arg(&base)
            .env("OPENAI_API_KEY", "sk-test")
    }
}

impl Drop for HttpsServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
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

fn assert_both(case: &Case, is_trusted: bool, what: &str) {
    let (typescript, rust) = (run(Cli::TypeScript, case), run(Cli::Rust, case));
    assert_eq!(
        is_answered(&typescript),
        is_trusted,
        "{what}: {}",
        typescript.stderr
    );
    assert_eq!(stable(&rust.stdout), stable(&typescript.stdout), "{what}");
    assert_eq!(
        without_reason(&rust.stderr),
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
        assert_both(&case.file("work/extra.pem", &content), is_trusted, what);
    }
    assert_both(&server.call(), false, "no variable");
    assert_both(
        &server.call().env("NODE_EXTRA_CA_CERTS", ""),
        false,
        "an empty variable",
    );
    assert_both(
        &server.call().env("NODE_EXTRA_CA_CERTS", "none.pem"),
        false,
        "no such file",
    );
    assert_both(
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
        "openai v1.models --method GET --base-url http://127.0.0.1:9",
    ] {
        let case = line(args)
            .env("OPENAI_API_KEY", "x")
            .env("NODE_EXTRA_CA_CERTS", "none.pem");
        let rust = run(Cli::Rust, &case);
        assert!(!rust.stderr.contains("extra certs"), "{}", rust.stderr);
        assert_eq!(rust.stderr, run(Cli::TypeScript, &case).stderr);
    }
}
