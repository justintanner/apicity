//! Windows integration tests for the `apicity` command line.
//!
//! Runs the built `apicity.exe` binary on Windows against:
//! - the built TypeScript CLI on offline commands (exact stdout/stderr/exit),
//! - Windows `USERPROFILE` / case-insensitive `Env` / `;`-separated `PATH` / `PATHEXT` shims,
//! - `skill install`, `setup`, `doctor`, and `--remove` on Windows paths,
//! - file-upload protection for credentials, NTFS hard links, and `NUL`,
//! - loopback HTTP calls, `--capture-har`, `har` subcommands, binary saves,
//! - paygate OTP exclusive-create races and provider grants,
//! - early-closing stdout pipes (`ERROR_BROKEN_PIPE`).
//!
//! Every HTTP call targets `127.0.0.1` only, with a cleared environment.

#![cfg(windows)]

use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, OnceLock};
use std::thread;
use std::time::Duration;

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use hmac::{Hmac, Mac};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

const SECRET: &str = "a shared secret";
const FAR_FUTURE: i64 = 4_102_444_800;

fn strip_verbatim(path: PathBuf) -> PathBuf {
    if let Some(text) = path.to_str() {
        if let Some(stripped) = text.strip_prefix("\\\\?\\") {
            if stripped.as_bytes().get(1) == Some(&b':') {
                return PathBuf::from(stripped);
            }
        }
    }
    path
}

fn repo_root() -> PathBuf {
    strip_verbatim(
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../..")
            .canonicalize()
            .expect("repository root exists"),
    )
}

fn oracle_script() -> PathBuf {
    let script = repo_root().join("packages\\cli\\dist\\src\\bin.js");
    assert!(
        script.is_file(),
        "built TypeScript CLI missing at {} — run `pnpm run build`",
        script.display()
    );
    script
}

fn node_bin() -> &'static Path {
    static NODE: OnceLock<PathBuf> = OnceLock::new();
    NODE.get_or_init(|| {
        let path = std::env::var_os("PATH").unwrap_or_default();
        std::env::split_paths(&path)
            .flat_map(|dir| [dir.join("node.exe"), dir.join("node")])
            .find(|candidate| candidate.is_file())
            .expect("node.exe must be on PATH")
    })
}

fn rust_bin() -> &'static Path {
    Path::new(env!("CARGO_BIN_EXE_apicity"))
}

static COUNTER: AtomicUsize = AtomicUsize::new(0);

struct Sandbox {
    root: PathBuf,
}

impl Sandbox {
    fn new(name: &str) -> Self {
        let base = strip_verbatim(
            std::env::temp_dir()
                .canonicalize()
                .expect("temp dir exists"),
        );
        let root = base.join(format!(
            "apicity-win-{name}-{}-{}",
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = fs::remove_dir_all(&root);
        for sub in ["bin", "home", "work", "tmp"] {
            fs::create_dir_all(root.join(sub)).expect("sandbox dir creatable");
        }
        Self { root }
    }

    fn home(&self) -> PathBuf {
        self.root.join("home")
    }

    fn work(&self) -> PathBuf {
        self.root.join("work")
    }

    fn tmp(&self) -> PathBuf {
        self.root.join("tmp")
    }

    fn bin(&self) -> PathBuf {
        self.root.join("bin")
    }

    fn write(&self, rel: &str, bytes: &[u8]) {
        let target = self.root.join(rel);
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).expect("parent dir creatable");
        }
        fs::write(&target, bytes).expect("fixture writable");
    }

    fn normalise(&self, text: &str) -> String {
        let root = self.root.to_string_lossy();
        text.replace("\r\n", "\n")
            .replace(root.as_ref(), "<SANDBOX>")
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[derive(Debug, PartialEq, Eq)]
struct Outcome {
    code: i32,
    stdout: String,
    stderr: String,
}

fn run_command(
    mut cmd: Command,
    sandbox: &Sandbox,
    args: &[&str],
    extra_env: &[(&str, &str)],
    set_home: bool,
) -> Outcome {
    cmd.args(args)
        .current_dir(sandbox.work())
        .env_clear()
        .env("USERPROFILE", sandbox.home())
        .env("TEMP", sandbox.tmp())
        .env("TMP", sandbox.tmp())
        .env("PATH", sandbox.bin())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if set_home {
        cmd.env("HOME", sandbox.home());
    }
    if let Some(root) = std::env::var_os("SYSTEMROOT") {
        cmd.env("SYSTEMROOT", root);
    }
    if let Some(comspec) = std::env::var_os("COMSPEC") {
        cmd.env("COMSPEC", comspec);
    }
    if let Some(pathext) = std::env::var_os("PATHEXT") {
        cmd.env("PATHEXT", pathext);
    }
    for (k, v) in extra_env {
        cmd.env(k, v);
    }
    let output = cmd.output().expect("command runs");
    Outcome {
        code: output.status.code().unwrap_or(-1),
        stdout: sandbox.normalise(&String::from_utf8_lossy(&output.stdout)),
        stderr: sandbox.normalise(&String::from_utf8_lossy(&output.stderr)),
    }
}

fn run_rust(sandbox: &Sandbox, args: &[&str], extra_env: &[(&str, &str)]) -> Outcome {
    run_command(Command::new(rust_bin()), sandbox, args, extra_env, false)
}

fn run_rust_with_home(sandbox: &Sandbox, args: &[&str], extra_env: &[(&str, &str)]) -> Outcome {
    run_command(Command::new(rust_bin()), sandbox, args, extra_env, true)
}

fn run_node_with_home(sandbox: &Sandbox, args: &[&str], extra_env: &[(&str, &str)]) -> Outcome {
    let mut cmd = Command::new(node_bin());
    cmd.arg("--").arg(oracle_script());
    run_command(cmd, sandbox, args, extra_env, true)
}

/// Minimal HTTP/1.1 loopback server for local tests.
struct LoopbackServer {
    origin: String,
    stop: Arc<AtomicBool>,
    handle: Option<thread::JoinHandle<()>>,
}

impl LoopbackServer {
    fn start(
        handler: impl Fn(&str) -> (u16, &'static str, Vec<u8>) + Send + Sync + 'static,
    ) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("loopback binds");
        let port = listener.local_addr().expect("local addr").port();
        listener
            .set_nonblocking(true)
            .expect("nonblocking listener");
        let stop = Arc::new(AtomicBool::new(false));
        let stop_flag = Arc::clone(&stop);
        let handler = Arc::new(handler);
        let handle = thread::spawn(move || {
            while !stop_flag.load(Ordering::Relaxed) {
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        let handler = Arc::clone(&handler);
                        thread::spawn(move || {
                            let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                            let mut buf = Vec::new();
                            let mut chunk = [0u8; 4096];
                            let header_end = loop {
                                match stream.read(&mut chunk) {
                                    Ok(0) | Err(_) => return,
                                    Ok(n) => {
                                        buf.extend_from_slice(&chunk[..n]);
                                        if let Some(pos) =
                                            buf.windows(4).position(|w| w == b"\r\n\r\n")
                                        {
                                            break pos;
                                        }
                                    }
                                }
                            };
                            let head = String::from_utf8_lossy(&buf[..header_end]).to_string();
                            let content_len: usize = head
                                .lines()
                                .find_map(|line| {
                                    let (k, v) = line.split_once(':')?;
                                    k.eq_ignore_ascii_case("content-length")
                                        .then(|| v.trim().parse().ok())
                                        .flatten()
                                })
                                .unwrap_or(0);
                            let mut body_read = buf.len().saturating_sub(header_end + 4);
                            while body_read < content_len {
                                match stream.read(&mut chunk) {
                                    Ok(0) | Err(_) => break,
                                    Ok(n) => body_read += n,
                                }
                            }
                            let (status, content_type, body) = handler(&head);
                            let reason = if status == 200 { "OK" } else { "Error" };
                            let response = format!(
                                "HTTP/1.1 {status} {reason}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                                body.len()
                            );
                            let _ = stream.write_all(response.as_bytes());
                            let _ = stream.write_all(&body);
                            let _ = stream.flush();
                        });
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(5));
                    }
                    Err(_) => break,
                }
            }
        });
        Self {
            origin: format!("http://127.0.0.1:{port}"),
            stop,
            handle: Some(handle),
        }
    }
}

impl Drop for LoopbackServer {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

fn sign_hmac(secret: &str, message: &str) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("key fits");
    mac.update(message.as_bytes());
    URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
}

fn mint_otp(provider: &str, method: &str, dot_path: &str, canonical: &str, jti: &str) -> String {
    let hash = format!(
        "sha256:{}",
        hex::encode(Sha256::digest(canonical.as_bytes()))
    );
    let payload = json!({
        "v": 1,
        "jti": jti,
        "provider": provider,
        "method": method,
        "dotPath": dot_path,
        "requestHash": hash,
        "iat": 1_700_000_000,
        "exp": FAR_FUTURE,
    });
    let seg = URL_SAFE_NO_PAD.encode(payload.to_string());
    format!("{seg}.{}", sign_hmac(SECRET, &seg))
}

fn mint_grant(provider: &str) -> String {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64;
    let payload = json!({
        "v": 1,
        "jti": "feedfacefeedfacefeedfacefeedface",
        "provider": provider,
        "iat": now - 10,
        "exp": now + 3600,
    });
    let seg = URL_SAFE_NO_PAD.encode(payload.to_string());
    let signed = format!("apicity-grant-v1.{seg}");
    format!("{signed}.{}", sign_hmac(SECRET, &signed))
}

#[test]
fn offline_commands_match_typescript_cli_on_windows() {
    let cases: &[&[&str]] = &[
        &[],
        &["--help"],
        &["-h"],
        &["help"],
        &["help", "output"],
        &["help", "exit-codes"],
        &["help", "environment"],
        &["help", "agents"],
        &["version"],
        &["--version"],
        &["providers"],
        &["providers", "--json"],
        &["commands", "--provider", "openai"],
        &["commands", "--provider", "openai", "--json", "--quiet"],
        &["describe", "openai", "v1.chat.completions"],
        &[
            "describe",
            "openai",
            "v1.models",
            "--method",
            "GET",
            "--json",
        ],
        &["frontier"],
        &["frontier", "t2i", "--json"],
        &["skill"],
        &["nope"],
        &["help", "nope", "--json"],
        &["commands", "--provider"],
        &["describe", "openai", "nope"],
    ];

    for args in cases {
        let rust_box = Sandbox::new("diff-rust");
        let node_box = Sandbox::new("diff-node");
        let rust = run_rust_with_home(&rust_box, args, &[]);
        let node = run_node_with_home(&node_box, args, &[]);
        assert_eq!(rust, node, "args: {args:?}");
    }

    // Env file with CRLF line endings matches TypeScript CLI.
    let rust_box = Sandbox::new("env-rust");
    let node_box = Sandbox::new("env-node");
    for s in [&rust_box, &node_box] {
        s.write("work\\keys.env", b"OPENAI_API_KEY=test-key\r\n");
    }
    let args = &["providers", "--env-file", "keys.env", "--json"];
    assert_eq!(
        run_rust_with_home(&rust_box, args, &[]),
        run_node_with_home(&node_box, args, &[])
    );

    // Doctor row order and statuses match on a clean Windows home (ignoring
    // the expected "Node Version" message difference: "not used" vs "v22...").
    let rust_box = Sandbox::new("doc-rust");
    let node_box = Sandbox::new("doc-node");
    let rust_doc = run_rust_with_home(&rust_box, &["doctor", "--json"], &[]);
    let node_doc = run_node_with_home(&node_box, &["doctor", "--json"], &[]);
    assert_eq!(rust_doc.code, 0);
    assert_eq!(node_doc.code, 0);
    let mut r_json: Value = serde_json::from_str(&rust_doc.stdout).expect("rust doctor JSON");
    let mut n_json: Value = serde_json::from_str(&node_doc.stdout).expect("node doctor JSON");
    for doc in [&mut r_json, &mut n_json] {
        for row in doc["data"].as_array_mut().unwrap() {
            if row["name"] == "Node Version" {
                row["message"] = json!("<node>");
            }
        }
    }
    assert_eq!(r_json, n_json);
}

#[test]
fn skill_install_and_remove_work_with_windows_userprofile() {
    let sandbox = Sandbox::new("skill");
    // Presence of %USERPROFILE%\.claude triggers Claude skill linking/copying.
    fs::create_dir_all(sandbox.home().join(".claude")).unwrap();

    let first = run_rust(&sandbox, &["skill", "install", "--json"], &[]);
    assert_eq!(first.code, 0, "stderr: {}", first.stderr);
    let parsed: Value = serde_json::from_str(&first.stdout).expect("JSON");
    assert_eq!(parsed["ok"], json!(true));
    let skill_path = parsed["data"]["skill_path"].as_str().unwrap();
    assert!(
        skill_path.ends_with("\\.agents\\skills\\apicity\\SKILL.md"),
        "expected Windows path: {skill_path}"
    );
    let link_path = parsed["data"]["symlink_path"].as_str().unwrap();
    assert!(
        link_path.ends_with("\\.claude\\skills\\apicity"),
        "expected Windows path: {link_path}"
    );
    let claude_skill_md = sandbox.home().join(".claude\\skills\\apicity\\SKILL.md");
    assert!(claude_skill_md.is_file(), "installed skill readable");

    // Re-installing is idempotent whether symlink or copy fallback was used.
    let second = run_rust(&sandbox, &["skill", "install", "--json"], &[]);
    assert_eq!(second.code, 0, "stderr: {}", second.stderr);

    // Doctor sees both skills as ok.
    let doc = run_rust(&sandbox, &["doctor", "--json"], &[]);
    assert_eq!(doc.code, 0);
    let doc_json: Value = serde_json::from_str(&doc.stdout).unwrap();
    let rows = doc_json["data"].as_array().unwrap();
    let find = |name: &str| rows.iter().find(|r| r["name"] == name).unwrap();
    assert_eq!(find("Agent Skill")["status"], json!("ok"));
    assert_eq!(find("Claude Code Skill")["status"], json!("ok"));

    // Removal cleans up both the Claude link/copy and the baseline dir.
    let removed = run_rust(&sandbox, &["setup", "--remove", "--json"], &[]);
    assert_eq!(removed.code, 0, "stderr: {}", removed.stderr);
    let removed_json: Value = serde_json::from_str(&removed.stdout).unwrap();
    assert_eq!(removed_json["data"]["removed"].as_array().unwrap().len(), 2);
    assert!(!sandbox.home().join(".claude\\skills\\apicity").exists());
    assert!(!sandbox.home().join(".agents\\skills\\apicity").exists());
}

#[test]
fn setup_1password_edits_crlf_env_file_and_removes() {
    let sandbox = Sandbox::new("setup-op");
    let env_path = sandbox.home().join(".config\\apicity\\.env");
    fs::create_dir_all(env_path.parent().unwrap()).unwrap();
    fs::write(
        &env_path,
        b"# keep\r\nEXISTING=1\r\nAPICITY_OP_VAULT=Old\r\n",
    )
    .unwrap();

    let set = run_rust(
        &sandbox,
        &[
            "setup",
            "1password",
            "--op-vault",
            "Work",
            "--op-token",
            "env:OP_TOK",
            "--no-verify",
            "--json",
        ],
        &[],
    );
    assert_eq!(set.code, 0, "stderr: {}", set.stderr);
    let after = fs::read_to_string(&env_path).unwrap();
    assert_eq!(
        after,
        "# keep\r\nEXISTING=1\r\nAPICITY_OP_VAULT=Work\r\nAPICITY_OP_SERVICE_TOKEN=env:OP_TOK\n"
    );

    let removed = run_rust(&sandbox, &["setup", "1password", "--remove", "--json"], &[]);
    assert_eq!(removed.code, 0, "stderr: {}", removed.stderr);
    assert_eq!(
        fs::read_to_string(&env_path).unwrap(),
        "# keep\r\nEXISTING=1\r\n"
    );
}

#[test]
fn doctor_and_setup_resolve_pathext_shims_and_case_insensitive_path() {
    let sandbox = Sandbox::new("shims");
    // Put an extensionless Unix script beside claude.cmd, just like npm on Windows.
    sandbox.write("bin\\claude", b"#!/bin/sh\nexit 99\n");
    let plugins_file = sandbox
        .home()
        .join(".claude\\plugins\\installed_plugins.json");
    let version = env!("CARGO_PKG_VERSION");
    let cmd_script = format!(
        "@echo off\r\nif \"%1\"==\"plugin\" if \"%2\"==\"install\" (\r\n  mkdir \"{}\" 2>nul\r\n  echo {{\"apicity@apicity\":\"{version}\"}}>\"{}\"\r\n)\r\nexit /b 0\r\n",
        plugins_file.parent().unwrap().display(),
        plugins_file.display()
    );
    sandbox.write("bin\\claude.cmd", cmd_script.as_bytes());
    sandbox.write("bin\\codex.cmd", b"@echo off\r\nexit /b 0\r\n");

    let mixed_path = format!("C:\\nonexistent-apicity-dir;{}", sandbox.bin().display());
    // Pass mixed-case `Path` (like Windows itself sets) without uppercase `PATH`.
    let run_mixed = |args: &[&str]| {
        let mut cmd = Command::new(rust_bin());
        cmd.args(args)
            .current_dir(sandbox.work())
            .env_clear()
            .env("UserProfile", sandbox.home())
            .env("Path", &mixed_path)
            .env("TEMP", sandbox.tmp())
            .env("TMP", sandbox.tmp())
            .stdin(Stdio::null());
        if let Some(root) = std::env::var_os("SYSTEMROOT") {
            cmd.env("SystemRoot", root);
        }
        if let Some(comspec) = std::env::var_os("COMSPEC") {
            cmd.env("ComSpec", comspec);
        }
        let out = cmd.output().expect("apicity runs");
        Outcome {
            code: out.status.code().unwrap_or(-1),
            stdout: sandbox.normalise(&String::from_utf8_lossy(&out.stdout)),
            stderr: sandbox.normalise(&String::from_utf8_lossy(&out.stderr)),
        }
    };

    let setup = run_mixed(&["setup", "claude", "--json"]);
    assert_eq!(
        setup.code, 0,
        "stdout: {}\nstderr: {}",
        setup.stdout, setup.stderr
    );
    let parsed: Value = serde_json::from_str(&setup.stdout).unwrap();
    assert_eq!(parsed["data"]["plugin_installed"], json!(true));
    assert_eq!(parsed["data"]["agent_detected"], json!(true));

    // Doctor finds both claude.cmd and codex.cmd via PATHEXT on mixed-case Path.
    let doc = run_mixed(&["doctor", "--json"]);
    assert_eq!(doc.code, 0, "stderr: {}", doc.stderr);
    let doc_json: Value = serde_json::from_str(&doc.stdout).unwrap();
    let rows = doc_json["data"].as_array().unwrap();
    let find = |name: &str| rows.iter().find(|r| r["name"] == name).unwrap();
    assert_eq!(
        find("Claude Code Plugin")["message"],
        json!("Installed (apicity@apicity)")
    );
    assert_eq!(
        find("Claude Code Plugin Version")["message"],
        json!(format!("Matched ({version})"))
    );
    assert_eq!(find("Codex Skill")["status"], json!("ok"));
}

#[test]
fn file_input_protects_credentials_hard_links_and_devices_on_windows() {
    let sandbox = Sandbox::new("uploads");
    sandbox.write("home\\.config\\apicity\\.env", b"SECRET=1\n");
    fs::hard_link(
        sandbox.root.join("home\\.config\\apicity\\.env"),
        sandbox.work().join("hard.txt"),
    )
    .expect("NTFS hard link creatable");
    sandbox.write("work\\creds\\secret", b"paygate-secret\n");
    sandbox.write("work\\captures\\x.har", b"{}");
    sandbox.write("work\\captures2\\x.har", b"{}");

    let env_path_json = serde_json::to_string(
        &sandbox
            .root
            .join("home\\.config\\apicity\\.env")
            .to_string_lossy()
            .into_owned(),
    )
    .unwrap();
    let direct = format!(r#"{{"file":{{"$file":{env_path_json}}}}}"#);

    let blocked_cases: &[(&str, &[&str], &[(&str, &str)], &str)] = &[
        (
            &direct,
            &[],
            &[],
            "This is a protected Apicity file or directory",
        ),
        (
            r#"{"file":{"$file":"hard.txt"}}"#,
            &[],
            &[],
            "This is a protected Apicity file or directory",
        ),
        (
            r#"{"file":{"$file":"creds\\secret"}}"#,
            &["--paygate-secret-file", "creds\\secret"],
            &[],
            "This is a protected Apicity file or directory",
        ),
        (
            r#"{"file":{"$file":"captures\\x.har"}}"#,
            &[],
            &[("APICITY_HAR_DIR", "captures")],
            "This is a protected Apicity file or directory",
        ),
        (
            r#"{"file":{"$file":"NUL"}}"#,
            &[],
            &[],
            "cannot upload NUL.",
        ),
    ];

    for (data, extra_args, extra_env, expected) in blocked_cases {
        let mut args = vec![
            "anthropic",
            "v1.files",
            "--method",
            "POST",
            "--base-url",
            "http://127.0.0.1:1",
            "--data",
            data,
        ];
        args.extend_from_slice(extra_args);
        let mut env = vec![("ANTHROPIC_API_KEY", "test-key")];
        env.extend_from_slice(extra_env);
        let outcome = run_rust(&sandbox, &args, &env);
        assert_eq!(outcome.code, 2, "data={data} stderr={}", outcome.stderr);
        assert!(
            outcome.stderr.contains(expected),
            "expected {expected:?} in stderr: {}",
            outcome.stderr
        );
    }

    // Neighbor directory with shared prefix is NOT protected and uploads cleanly.
    let server =
        LoopbackServer::start(|_head| (200, "application/json", br#"{"id":"file_123"}"#.to_vec()));
    let outcome = run_rust(
        &sandbox,
        &[
            "anthropic",
            "v1.files",
            "--method",
            "POST",
            "--base-url",
            &server.origin,
            "--data",
            r#"{"file":{"$file":"captures2\\x.har"}}"#,
            "--json",
        ],
        &[
            ("ANTHROPIC_API_KEY", "test-key"),
            ("APICITY_HAR_DIR", "captures"),
        ],
    );
    assert_eq!(outcome.code, 0, "stderr: {}", outcome.stderr);
    let parsed: Value = serde_json::from_str(&outcome.stdout).unwrap();
    assert_eq!(parsed["data"]["id"], json!("file_123"));
}

#[test]
fn loopback_call_har_capture_binary_save_and_har_commands() {
    let sandbox = Sandbox::new("http-har");
    let server = LoopbackServer::start(|head| {
        if head.starts_with("GET /files/file_1/content")
            || head.starts_with("GET /v1/files/file_1/content")
        {
            (200, "application/octet-stream", b"hello-bytes".to_vec())
        } else {
            (
                200,
                "application/json",
                br#"{"object":"list","data":[{"id":"gpt-5"}]}"#.to_vec(),
            )
        }
    });

    // Mixed-case credential variable + HAR capture on Windows.
    let call = run_rust(
        &sandbox,
        &[
            "openai",
            "v1.models",
            "--method",
            "GET",
            "--base-url",
            &server.origin,
            "--capture-har",
            "all",
            "--json",
        ],
        &[("OpenAi_Api_Key", "sk-test-secret")],
    );
    assert_eq!(call.code, 0, "stderr: {}", call.stderr);
    let call_json: Value = serde_json::from_str(&call.stdout).unwrap();
    assert_eq!(call_json["ok"], json!(true));
    let har_rel = call_json["meta"]["har"].as_str().unwrap();
    assert!(har_rel.contains("\\.config\\apicity\\har\\"), "{har_rel}");

    // `har list` with a local-timezone `--since` exercises Windows `_localtime64_s`.
    let listed = run_rust(
        &sandbox,
        &["har", "list", "--since", "2020-01-01 00:00:00", "--json"],
        &[],
    );
    assert_eq!(listed.code, 0, "stderr: {}", listed.stderr);
    let list_json: Value = serde_json::from_str(&listed.stdout).unwrap();
    let rows = list_json["data"].as_array().unwrap();
    assert_eq!(rows.len(), 1);
    let call_id = rows[0]["callId"].as_str().unwrap();

    let shown = run_rust(&sandbox, &["har", "show", call_id, "--json"], &[]);
    assert_eq!(shown.code, 0, "stderr: {}", shown.stderr);
    let shown_json: Value = serde_json::from_str(&shown.stdout).unwrap();
    assert_eq!(shown_json["data"]["provider"], json!("openai"));

    let har_dir = sandbox.home().join(".config\\apicity\\har");
    let har_dir_str = har_dir.to_string_lossy().into_owned();
    let report = run_rust(&sandbox, &["har", "report", &har_dir_str, "--json"], &[]);
    assert_eq!(report.code, 0, "stderr: {}", report.stderr);

    let cost = run_rust(&sandbox, &["har", "cost", &har_dir_str, "--json"], &[]);
    assert_eq!(cost.code, 0, "stderr: {}", cost.stderr);

    // Binary response persists into nested Windows `--output-dir`.
    let binary = run_rust(
        &sandbox,
        &[
            "openai",
            "v1.files.content",
            "--method",
            "GET",
            "--id",
            "file_1",
            "--base-url",
            &server.origin,
            "--output-dir",
            "out\\sub",
            "--json",
        ],
        &[("OPENAI_API_KEY", "sk-test-secret")],
    );
    assert_eq!(binary.code, 0, "stderr: {}", binary.stderr);
    let bin_json: Value = serde_json::from_str(&binary.stdout).unwrap();
    assert_eq!(bin_json["data"]["bytes"], json!(11));
    let saved_to = bin_json["data"]["savedTo"]
        .as_str()
        .unwrap()
        .replace("<SANDBOX>", &sandbox.root.to_string_lossy());
    assert_eq!(fs::read(&saved_to).unwrap(), b"hello-bytes");
}

#[test]
fn paygate_otp_race_and_provider_grant_work_on_windows() {
    let sandbox = Sandbox::new("paygate");
    sandbox.write("work\\secret.txt", SECRET.as_bytes());
    let server = LoopbackServer::start(|_head| {
        (
            200,
            "application/json",
            br#"{"created":1,"data":[]}"#.to_vec(),
        )
    });

    let data = r#"{"prompt":"a","model":"gpt-image-2","n":1}"#;
    let canonical = r#"{"model":"gpt-image-2","n":1,"prompt":"a"}"#;

    // Without OTP -> exit 4 (paygate).
    let denied = run_rust(
        &sandbox,
        &[
            "openai",
            "v1.images.generations",
            "--base-url",
            &server.origin,
            "--paygate-secret-file",
            "secret.txt",
            "--data",
            data,
        ],
        &[("OPENAI_API_KEY", "sk-test")],
    );
    assert_eq!(denied.code, 4, "stderr: {}", denied.stderr);

    // 8 concurrent processes racing on the same OTP: atomic CREATE_NEW allows
    // exactly one through and refuses the other seven.
    let otp = mint_otp(
        "openai",
        "POST",
        "v1.images.generations",
        canonical,
        "0123456789abcdef0123456789abcdef",
    );
    let codes: Vec<i32> = thread::scope(|scope| {
        let handles: Vec<_> = (0..8)
            .map(|_| {
                let origin = server.origin.clone();
                let otp = otp.clone();
                let sandbox_ref = &sandbox;
                scope.spawn(move || {
                    run_rust(
                        sandbox_ref,
                        &[
                            "openai",
                            "v1.images.generations",
                            "--base-url",
                            &origin,
                            "--paygate-secret-file",
                            "secret.txt",
                            "--otp",
                            &otp,
                            "--data",
                            data,
                        ],
                        &[("OPENAI_API_KEY", "sk-test")],
                    )
                    .code
                })
            })
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });
    assert_eq!(
        codes.iter().filter(|&&c| c == 0).count(),
        1,
        "expected exactly 1 winner, got {codes:?}"
    );
    assert_eq!(
        codes.iter().filter(|&&c| c == 4).count(),
        7,
        "expected 7 replay refusals, got {codes:?}"
    );

    // Provider grant approves the call and appends an audit line to uses.jsonl.
    let grant_dir = sandbox.home().join(".config\\apicity\\paygate-grants");
    fs::create_dir_all(&grant_dir).unwrap();
    fs::write(
        grant_dir.join("openai.grant"),
        format!("{}\n", mint_grant("openai")),
    )
    .unwrap();
    let granted = run_rust(
        &sandbox,
        &[
            "openai",
            "v1.images.generations",
            "--base-url",
            &server.origin,
            "--paygate-secret-file",
            "secret.txt",
            "--data",
            data,
        ],
        &[("OPENAI_API_KEY", "sk-test")],
    );
    assert_eq!(granted.code, 0, "stderr: {}", granted.stderr);
    let uses = fs::read_to_string(grant_dir.join("uses.jsonl")).unwrap();
    assert_eq!(uses.lines().count(), 1);
    assert!(uses.contains("v1.images.generations"), "{uses}");
}

#[test]
fn a_reader_that_leaves_early_is_no_failure_on_windows() {
    let sandbox = Sandbox::new("broken-pipe");
    let mut cmd = Command::new(rust_bin());
    cmd.args(["commands", "--json"])
        .current_dir(sandbox.work())
        .env_clear()
        .env("USERPROFILE", sandbox.home())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(root) = std::env::var_os("SYSTEMROOT") {
        cmd.env("SYSTEMROOT", root);
    }
    let mut child = cmd.spawn().expect("apicity starts");
    let mut first = [0u8; 10];
    child
        .stdout
        .take()
        .expect("piped")
        .read_exact(&mut first)
        .expect("reads leading bytes");
    let output = child.wait_with_output().expect("child exits");
    assert_eq!(
        (output.status.code(), output.stderr.as_slice()),
        (Some(0), b"".as_slice())
    );
}
