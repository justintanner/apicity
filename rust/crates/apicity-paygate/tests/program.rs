//! The program against the TypeScript one: the same command lines, each in a
//! home of its own, say the same and leave the same files.
//!
//! Every secret here is made up, and no file outside a temporary directory
//! is read or written.
//!
//! On Unix, every TypeScript query goes through [`ask_typescript`]:
//! - Default (`APICITY_ORACLE` unset or empty): reads the committed answers
//!   from `rust/spec/oracle/program.jsonl.gz` and never starts Node.
//! - `APICITY_ORACLE=node`: starts Node and compares its answers against the
//!   committed file.
//! - `APICITY_ORACLE=write`: starts Node and rewrites
//!   `rust/spec/oracle/program.jsonl.gz` deterministically at process exit.
//!
//! On Windows, this suite stays on live Node because Windows Node emits `\`
//! path separators in `grant mint`/`list`/`revoke`, Windows `EPERM`/`ENOENT`
//! syscall messages, and `mode = 0`, which Linux-based `APICITY_ORACLE=write`
//! cannot produce.

use std::collections::BTreeMap;
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use apicity_core::paygate::{canonical_hash, split_otp, verify_grant, verify_otp, GateKey};
use serde_json::{Map, Value};

const SECRET: &str = "a-made-up-secret";
const PASSWORD_CALL: [&str; 6] = [
    "otp",
    "mint",
    "--secret-file",
    "secret",
    "--dot-path",
    "api.v1.jobs.createTask",
];
const HASH: &str = "sha256:00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

/// The words of a command line.
type Line = Vec<&'static str>;

/// Variables a command line is run with, by name.
type Variables = &'static [(&'static str, &'static str)];

/// Which program is run.
#[derive(Clone, Copy, PartialEq)]
enum Program {
    Rust,
    TypeScript,
}

/// A directory of one program: its home, and where it is started.
struct Home {
    program: Program,
    path: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(unix, derive(serde::Serialize, serde::Deserialize))]
struct Said {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(unix, derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(unix, serde(tag = "kind", rename_all = "snake_case"))]
#[cfg_attr(not(unix), allow(dead_code))]
enum PaygateKey {
    Session {
        name: String,
        steps: Vec<(Vec<String>, Vec<(String, String)>)>,
    },
    OtpClaims {
        name: String,
        request: String,
        args: Vec<String>,
    },
    DraftFailure {
        args: Vec<String>,
    },
    ListedFiles,
    CrossedGrants,
}

#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(unix, derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(unix, serde(tag = "kind", rename_all = "snake_case"))]
enum PaygateAnswer {
    Session {
        outputs: Vec<Said>,
        files: BTreeMap<String, u32>,
    },
    OtpClaims {
        claims: Map<String, Value>,
        ttl: f64,
        gate_accepted: bool,
    },
    DraftFailure {
        output: Said,
        files: BTreeMap<String, u32>,
    },
    ListedFiles {
        list: Said,
        revoke: Said,
    },
    CrossedGrants {
        node_mint: Said,
        node_list_of_rust_grant: Said,
        grant_v: i64,
        grant_provider: String,
        grant_ttl: f64,
        rust_accepted_node_grant: bool,
    },
}

#[cfg(unix)]
mod oracle {
    use std::collections::{BTreeMap, HashMap};
    use std::fs;
    use std::io::{Read, Write};
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Mutex, Once, OnceLock};

    use flate2::read::GzDecoder;
    use flate2::{Compression, GzBuilder};
    use serde::{Deserialize, Serialize};

    use super::{PaygateAnswer, PaygateKey};

    const ORACLE_VARIABLE: &str = "APICITY_ORACLE";

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum OracleMode {
        Committed,
        Node,
        Write,
    }

    pub fn mode() -> OracleMode {
        match std::env::var(ORACLE_VARIABLE) {
            Err(_) => OracleMode::Committed,
            Ok(value) if value.is_empty() => OracleMode::Committed,
            Ok(value) if value == "node" => OracleMode::Node,
            Ok(value) if value == "write" => OracleMode::Write,
            Ok(other) => {
                panic!("{ORACLE_VARIABLE} must be unset/empty, 'node', or 'write', got {other:?}")
            }
        }
    }

    fn repo_root() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../..")
            .canonicalize()
            .expect("the repository root must exist")
    }

    fn binary_name() -> String {
        let exe = std::env::current_exe().expect("test executable path");
        let stem = exe
            .file_name()
            .expect("executable has a filename")
            .to_string_lossy();
        let stem = stem.strip_suffix(".exe").unwrap_or(&stem);
        if let Some((base, hash)) = stem.rsplit_once('-') {
            if hash.len() == 16 && hash.bytes().all(|b| b.is_ascii_hexdigit()) {
                return base.to_string();
            }
        }
        stem.to_string()
    }

    fn oracle_path() -> PathBuf {
        repo_root()
            .join("rust/spec/oracle")
            .join(format!("{}.jsonl.gz", binary_name()))
    }

    #[derive(Debug, Clone, Serialize, Deserialize)]
    struct OracleRecord {
        key: PaygateKey,
        answer: PaygateAnswer,
    }

    fn load_committed() -> &'static HashMap<String, PaygateAnswer> {
        static COMMITTED: OnceLock<HashMap<String, PaygateAnswer>> = OnceLock::new();
        COMMITTED.get_or_init(|| {
            let path = oracle_path();
            let file = fs::File::open(&path).unwrap_or_else(|error| {
                panic!(
                    "committed oracle file {} could not be read ({error}): run with \
                     APICITY_ORACLE=write to generate it",
                    path.display()
                )
            });
            let mut text = String::new();
            GzDecoder::new(file)
                .read_to_string(&mut text)
                .unwrap_or_else(|error| {
                    panic!("{} is not valid gzipped UTF-8: {error}", path.display())
                });
            let mut map = HashMap::new();
            for (line_no, line) in text.lines().enumerate() {
                if line.is_empty() {
                    continue;
                }
                let record: OracleRecord = serde_json::from_str(line).unwrap_or_else(|error| {
                    panic!(
                        "{}:{} is not valid oracle JSON: {error}",
                        path.display(),
                        line_no + 1
                    )
                });
                let key_id = serde_json::to_string(&record.key).expect("oracle key serializes");
                if map.insert(key_id.clone(), record.answer).is_some() {
                    panic!(
                        "{}:{} contains duplicate oracle key {key_id}",
                        path.display(),
                        line_no + 1
                    );
                }
            }
            map
        })
    }

    struct StoredEntry {
        key: PaygateKey,
        answer: PaygateAnswer,
        label: String,
    }

    static WRITTEN: OnceLock<Mutex<BTreeMap<String, StoredEntry>>> = OnceLock::new();
    static ANY_PANIC: AtomicBool = AtomicBool::new(false);

    fn written_store() -> &'static Mutex<BTreeMap<String, StoredEntry>> {
        WRITTEN.get_or_init(|| Mutex::new(BTreeMap::new()))
    }

    fn has_test_filter() -> bool {
        let mut args = std::env::args().skip(1);
        while let Some(arg) = args.next() {
            if arg == "--" {
                continue;
            }
            if matches!(arg.as_str(), "--exact" | "--ignored" | "--skip")
                || arg.starts_with("--skip=")
            {
                return true;
            }
            if matches!(
                arg.as_str(),
                "--test-threads" | "--format" | "--color" | "--logfile" | "--shuffle-seed"
            ) {
                let _ = args.next();
                continue;
            }
            if !arg.starts_with('-') {
                return true;
            }
        }
        false
    }

    extern "C" fn flush_written_at_exit() {
        if ANY_PANIC.load(Ordering::SeqCst) {
            eprintln!(
                "APICITY_ORACLE=write: skipping write of {} because a test panicked",
                oracle_path().display()
            );
            return;
        }
        let Some(mutex) = WRITTEN.get() else {
            return;
        };
        let guard = match mutex.lock() {
            Ok(guard) => guard,
            Err(_) => return,
        };
        if guard.is_empty() {
            return;
        }
        let path = oracle_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("rust/spec/oracle directory must be creatable");
        }
        let mut encoder = GzBuilder::new()
            .mtime(0)
            .operating_system(3)
            .write(Vec::new(), Compression::default());
        for entry in guard.values() {
            let record = OracleRecord {
                key: entry.key.clone(),
                answer: entry.answer.clone(),
            };
            let line = serde_json::to_string(&record).expect("oracle record serializes");
            encoder
                .write_all(line.as_bytes())
                .expect("memory takes every byte");
            encoder.write_all(b"\n").expect("memory takes every byte");
        }
        let gz = encoder.finish().expect("gzip stream finishes");
        let temp = path.with_file_name(format!(
            ".{}.{}.tmp",
            path.file_name().unwrap().to_string_lossy(),
            std::process::id()
        ));
        fs::write(&temp, gz).expect("temp oracle file must be writable");
        fs::rename(&temp, &path).expect("oracle file must rename atomically");
    }

    fn ensure_write_hook() {
        static REGISTERED: Once = Once::new();
        REGISTERED.call_once(|| {
            assert!(
                !has_test_filter(),
                "APICITY_ORACLE=write must run the entire test binary without a test filter so no \
                 committed cases are dropped."
            );
            let previous = std::panic::take_hook();
            std::panic::set_hook(Box::new(move |info| {
                ANY_PANIC.store(true, Ordering::SeqCst);
                previous(info);
            }));
            // SAFETY: `flush_written_at_exit` touches only static memory and filesystem I/O.
            let rc = unsafe { libc::atexit(flush_written_at_exit) };
            assert_eq!(rc, 0, "atexit registration must succeed");
        });
    }

    pub fn ask_typescript(
        key: PaygateKey,
        label: &str,
        run_live: impl FnOnce() -> PaygateAnswer,
    ) -> PaygateAnswer {
        let key_id = serde_json::to_string(&key).expect("oracle key serializes");
        match mode() {
            OracleMode::Committed => {
                let committed = load_committed();
                let path = oracle_path();
                committed
                    .get(&key_id)
                    .unwrap_or_else(|| {
                        panic!(
                            "missing committed oracle answer in {} for case: {label}\nkey: \
                             {key_id}\nRun with APICITY_ORACLE=write to regenerate.",
                            path.display()
                        )
                    })
                    .clone()
            }
            OracleMode::Node => {
                let live = run_live();
                let committed = load_committed();
                let path = oracle_path();
                let stored = committed.get(&key_id).unwrap_or_else(|| {
                    panic!(
                        "APICITY_ORACLE=node: case {label} is missing from committed oracle {}\n\
                         key: {key_id}",
                        path.display()
                    )
                });
                assert_eq!(
                    *stored,
                    live,
                    "APICITY_ORACLE=node: live Node disagrees with committed oracle {} for case: \
                     {label}",
                    path.display()
                );
                live
            }
            OracleMode::Write => {
                ensure_write_hook();
                let live = run_live();
                let mut store = written_store().lock().unwrap();
                if let Some(existing) = store.get(&key_id) {
                    assert_eq!(
                        existing.answer,
                        live,
                        "oracle key collision in {}: case {label} disagrees with previous case {}",
                        binary_name(),
                        existing.label
                    );
                } else {
                    store.insert(
                        key_id,
                        StoredEntry {
                            key,
                            answer: live.clone(),
                            label: label.to_string(),
                        },
                    );
                }
                live
            }
        }
    }
}

#[cfg(not(unix))]
mod oracle {
    use super::{PaygateAnswer, PaygateKey};

    pub fn ask_typescript(
        _key: PaygateKey,
        _label: &str,
        run_live: impl FnOnce() -> PaygateAnswer,
    ) -> PaygateAnswer {
        run_live()
    }
}

use oracle::ask_typescript;

fn typescript() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../packages/provider/cost/dist/src/paygate-cli.js")
}

/// Whether a word is `count` lowercase hexadecimal digits.
fn is_hex(word: &str, count: usize) -> bool {
    word.len() == count
        && word
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn masked_word(word: &str) -> &str {
    let bare = word.trim_matches(['(', ')']);
    match () {
        () if is_hex(bare, 32) => "<id>",
        () if bare.len() == 24 && bare.ends_with('Z') && bare.contains('T') => "<date>",
        () if bare.matches('.').count() == 1 && bare.len() > 150 => "<password>",
        () if word.ends_with(".tmp'") => "<draft>",
        () => word,
    }
}

impl Home {
    fn new(program: Program, name: &str) -> Self {
        #[cfg(unix)]
        {
            static UMASK_SET: std::sync::Once = std::sync::Once::new();
            UMASK_SET.call_once(|| unsafe {
                libc::umask(0o022);
            });
        }
        let which = if program == Program::Rust {
            "rust"
        } else {
            "node"
        };
        let unique = format!("apicity-paygate-{}-{name}-{which}", std::process::id());
        let path = std::env::temp_dir().join(unique);
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).expect("a home");
        let path = strip_verbatim(path.canonicalize().expect("a home"));
        let home = Self { program, path };
        home.write("secret", &format!("  {SECRET}\n"));
        home.write("empty", " \n");
        home.write(
            "request.json",
            r#"{"model":"m","input":{"b":1.0,"a":[1e21,"ü"]}}"#,
        );
        home.write("broken.json", r#"{"model":"#);
        home
    }

    fn write(&self, name: &str, text: &str) {
        fs::write(self.path.join(name), text).expect("a file");
    }

    fn command(&self) -> Command {
        match self.program {
            Program::Rust => Command::new(env!("CARGO_BIN_EXE_apicity-paygate")),
            Program::TypeScript => {
                let mut command = Command::new("node");
                command.arg(typescript());
                command
            }
        }
    }

    fn run_with(&self, arguments: &[&str], variables: &[(&str, &str)]) -> Said {
        let mut command = self.command();
        command
            .args(arguments)
            .current_dir(&self.path)
            .env_clear()
            .env("PATH", std::env::var_os("PATH").unwrap_or_default())
            .env("HOME", &self.path);
        #[cfg(windows)]
        if let Some(root) = std::env::var_os("SYSTEMROOT") {
            command.env("SYSTEMROOT", root);
        }
        let output = command
            .envs(variables.iter().copied())
            .output()
            .expect("the program runs");
        let text = |bytes: Vec<u8>| String::from_utf8(bytes).expect("UTF-8");
        Said {
            code: output.status.code(),
            stdout: text(output.stdout),
            stderr: text(output.stderr),
        }
    }

    /// What it said, without what no two runs share.
    fn masked(&self, said: Said) -> Said {
        let home = self.path.to_string_lossy().into_owned();
        let mask = |text: String| {
            let lines = text.lines().map(|line| {
                let words: Vec<&str> = line.split(' ').map(masked_word).collect();
                words.join(" ").replace(&home, "<home>")
            });
            lines.collect::<Vec<String>>().join("\n")
        };
        Said {
            code: said.code,
            stdout: mask(said.stdout),
            stderr: mask(said.stderr),
        }
    }

    /// Every file and directory below the home, with its mode.
    fn files(&self) -> BTreeMap<String, u32> {
        let mut found = BTreeMap::new();
        let mut left = vec![self.path.clone()];
        while let Some(directory) = left.pop() {
            for entry in fs::read_dir(&directory).expect("a directory") {
                let path = entry.expect("an entry").path();
                #[cfg(unix)]
                let mode = path.metadata().expect("its mode").permissions().mode() & 0o777;
                #[cfg(not(unix))]
                let mode = 0;
                let name = path.strip_prefix(&self.path).expect("below the home");
                found.insert(name.to_string_lossy().replace('\\', "/"), mode);
                if path.is_dir() {
                    left.push(path);
                }
            }
        }
        found
    }
}

/// Remove the `\\?\` prefix `canonicalize` adds to Windows drive paths so
/// both programs see the same form in `HOME` and `cwd`.
fn strip_verbatim(path: PathBuf) -> PathBuf {
    #[cfg(windows)]
    if let Some(text) = path.to_str() {
        if let Some(stripped) = text.strip_prefix("\\\\?\\") {
            if stripped.as_bytes().get(1) == Some(&b':') {
                return PathBuf::from(stripped);
            }
        }
    }
    path
}

impl Drop for Home {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

/// Run the same command lines in both homes, one after another, and see that
/// each says the same and that the same files are left.
fn agree(name: &str, steps: &[(Line, Variables)]) {
    let key = PaygateKey::Session {
        name: name.to_string(),
        steps: steps
            .iter()
            .map(|(args, vars)| {
                (
                    args.iter().map(|a| (*a).to_string()).collect(),
                    vars.iter()
                        .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
                        .collect(),
                )
            })
            .collect(),
    };
    let PaygateAnswer::Session {
        outputs: node_outputs,
        files: node_files,
    } = ask_typescript(key, &format!("session:{name}"), || {
        let home = Home::new(Program::TypeScript, name);
        let outputs = steps
            .iter()
            .map(|(arguments, variables)| home.masked(home.run_with(arguments, variables)))
            .collect();
        PaygateAnswer::Session {
            outputs,
            files: home.files(),
        }
    })
    else {
        unreachable!("session oracle returned wrong variant");
    };

    let rust_home = Home::new(Program::Rust, name);
    for ((arguments, variables), node) in steps.iter().zip(node_outputs) {
        let rust = rust_home.masked(rust_home.run_with(arguments, variables));
        assert_eq!(rust, node, "{name}: {arguments:?}");
    }
    assert_eq!(rust_home.files(), node_files, "{name}: the files");
}

/// The same for command lines that need no variables.
fn agree_on(name: &str, lines: Vec<Line>) {
    let steps: Vec<(Line, Variables)> = lines.into_iter().map(|line| (line, &[][..])).collect();
    agree(name, &steps);
}

#[test]
fn help_and_unknown_commands_read_the_same() {
    let lines = vec![
        vec![],
        vec!["--help"],
        vec!["-h"],
        vec!["otp"],
        vec!["otp", "make"],
        vec!["grant"],
        vec!["grant", "--help"],
        vec!["nothing", "at", "all"],
    ];
    agree_on("help", lines);
}

#[test]
fn a_password_is_refused_in_the_same_words() {
    let with = |more: &[&'static str]| [&PASSWORD_CALL[..], more].concat();
    let lines = vec![
        vec!["otp", "mint"],
        vec!["otp", "mint", "--dot-path", "a"],
        vec!["otp", "mint", "--dot-path"],
        vec!["otp", "mint", "--secret-file=secret", "extra", "--what"],
        with(&[]),
        with(&["--payload-file", "request.json", "--request-hash", HASH]),
        with(&["--payload-file", "missing.json"]),
        with(&["--payload-file", "broken.json"]),
        with(&["--payload-file", "."]),
        with(&["--payload-file"]),
        with(&["--request-hash", "sha256:00"]),
        with(&["--request-hash="]),
        with(&["--request-hash", HASH, "--ttl", "soon"]),
        with(&["--request-hash", HASH, "--ttl="]),
        with(&["--request-hash", HASH, "--secret-file", "empty"]),
        with(&["--request-hash", HASH, "--secret-file", "nowhere"]),
        with(&["--request-hash", HASH, "--secret-file="]),
        with(&["--request-hash", HASH, "--provider", "xai"]),
        with(&["--request-hash", HASH, "--dot-path", "v1.nothing"]),
        with(&["--request-hash", HASH, "--method="]),
    ];
    agree_on("refused", lines);
}

#[test]
fn a_password_is_minted_in_the_same_form() {
    let with = |more: &[&'static str]| [&PASSWORD_CALL[..], more].concat();
    let lines = vec![
        with(&["--payload-file", "request.json"]),
        with(&["--payload-file=request.json", "--ttl=30s", "--unknown"]),
        with(&[
            "--request-hash",
            HASH,
            "--provider",
            "kie",
            "--method",
            "POST",
        ]),
        with(&["--request-hash", HASH, "--provider=any", "--method=PATCH"]),
    ];
    agree_on("minted", lines);
}

fn password(home: &Home, more: &[&str]) -> String {
    let said = home.run_with(&[&PASSWORD_CALL[..], more].concat(), &[]);
    assert_eq!(said.code, Some(0), "{}", said.stderr);
    said.stdout.trim().to_string()
}

/// When a password was minted, in seconds since 1970.
fn minted_at(otp: &str) -> f64 {
    let (payload, _) = split_otp(otp).expect("a password");
    payload["iat"].as_f64().expect("a time")
}

/// What a password says, without its number and its times, and for how many
/// seconds it is good.
fn claims(otp: &str) -> (Map<String, Value>, f64) {
    let (payload, _) = split_otp(otp).expect("a password");
    let mut claims = payload.as_object().expect("an object").clone();
    let mut taken = |name: &str| claims.shift_remove(name).expect("a claim");
    let id = taken("jti");
    assert!(is_hex(id.as_str().expect("text"), 32), "{id}");
    let [begins, ends] = ["iat", "exp"].map(|name| taken(name).as_f64().expect("a time"));
    (claims, ends - begins)
}

#[test]
fn both_programs_mint_a_password_the_gate_accepts() {
    let key = GateKey {
        provider: "kie",
        method: "POST",
        dot_path: "api.v1.jobs.createTask",
    };
    let request: Value =
        serde_json::from_str(r#"{"input":{"a":[1e21,"ü"],"b":1},"model":"m"}"#).expect("JSON");
    let hash = canonical_hash(&request);
    let args = ["--payload-file", "request.json", "--ttl", "90s"];
    let oracle_key = PaygateKey::OtpClaims {
        name: "accepted".to_string(),
        request: "request.json".to_string(),
        args: args.iter().map(|s| (*s).to_string()).collect(),
    };
    let PaygateAnswer::OtpClaims {
        claims: node_claims,
        ttl: node_ttl,
        gate_accepted,
    } = ask_typescript(oracle_key, "otp:accepted", || {
        let home = Home::new(Program::TypeScript, "accepted");
        let otp = password(&home, &args);
        let soon = minted_at(&otp) + 1.0;
        let accepted = verify_otp(&key, &hash, &otp, SECRET, soon).is_ok()
            && verify_otp(&key, &hash, &otp, "another secret", soon).is_err()
            && verify_otp(&key, HASH, &otp, SECRET, soon).is_err()
            && verify_otp(&key, &hash, &otp, SECRET, soon + 90.0).is_err();
        let (claims, ttl) = claims(&otp);
        PaygateAnswer::OtpClaims {
            claims,
            ttl,
            gate_accepted: accepted,
        }
    })
    else {
        unreachable!("otp oracle returned wrong variant");
    };
    assert!(
        gate_accepted,
        "otp:accepted: TypeScript OTP rejected by gate"
    );

    let rust_home = Home::new(Program::Rust, "accepted");
    let rust_otp = password(&rust_home, &args);
    let soon = minted_at(&rust_otp) + 1.0;
    assert!(verify_otp(&key, &hash, &rust_otp, SECRET, soon).is_ok());
    assert!(verify_otp(&key, &hash, &rust_otp, "another secret", soon).is_err());
    assert!(verify_otp(&key, HASH, &rust_otp, SECRET, soon).is_err());
    assert!(verify_otp(&key, &hash, &rust_otp, SECRET, soon + 90.0).is_err());
    let rust_claims = claims(&rust_otp);
    assert_eq!(rust_claims, (node_claims, node_ttl), "otp:accepted");
    assert_eq!(rust_claims.1, 90.0);
}

/// Numbers no double holds, and characters JSON may escape, are hashed as
/// JavaScript reads them.
#[test]
fn both_programs_hash_a_request_alike() {
    let requests = [
        r#"{"n":12345678901234567890,"m":9007199254740993}"#,
        r#"{"b":-0,"a":1.0,"10":1,"9":2}"#,
        r#"{"a":"\u00fc\/\u2028","é":"\ud83d\ude00"}"#,
        r#"[1E3, 1e-7, true, null, {"z":{},"a":[]}]"#,
        r#"{"a":1,"a":2}"#,
        r#"{"a":1,"__proto__":{"__proto__":2,"a":[]}}"#,
    ];
    let rust_home = Home::new(Program::Rust, "hashes");
    for request in requests {
        let oracle_key = PaygateKey::OtpClaims {
            name: "hashes".to_string(),
            request: request.to_string(),
            args: vec!["--payload-file".to_string(), "one.json".to_string()],
        };
        let PaygateAnswer::OtpClaims {
            claims: node_claims,
            ttl: node_ttl,
            ..
        } = ask_typescript(oracle_key, &format!("hashes:{request}"), || {
            let home = Home::new(Program::TypeScript, "hashes");
            home.write("one.json", request);
            let (claims, ttl) = claims(&password(&home, &["--payload-file", "one.json"]));
            PaygateAnswer::OtpClaims {
                claims,
                ttl,
                gate_accepted: true,
            }
        })
        else {
            unreachable!("hash oracle returned wrong variant");
        };
        rust_home.write("one.json", request);
        let rust = claims(&password(&rust_home, &["--payload-file", "one.json"]));
        assert_eq!(rust, (node_claims, node_ttl), "{request}");
    }
}

#[test]
fn grants_are_refused_in_the_same_words() {
    let lines: [&[&'static str]; 19] = [
        &["grant", "mint"],
        &["grant", "mint", "--provider", "kie"],
        &["grant", "mint", "--secret-file", "secret"],
        &["grant", "mint", "--secret-file", "secret", "--provider="],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "nobody",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "../kie",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "empty",
            "--provider",
            "kie",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--ttl",
            "25h",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--ttl",
            "0s",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--ttl",
            "1w",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--grant-dir",
            "secret",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--grant-dir=",
        ],
        &["grant", "mint", "--what"],
        &["grant", "list"],
        &[
            "grant",
            "list",
            "--secret-file",
            "secret",
            "--grant-dir",
            "secret",
        ],
        &["grant", "list", "--provider", "kie"],
        &["grant", "revoke"],
        &["grant", "revoke", "--provider", "nobody"],
        &[
            "grant",
            "revoke",
            "--provider",
            "kie",
            "--secret-file",
            "secret",
        ],
    ];
    agree_on("grant-refused", lines.map(<[&str]>::to_vec).to_vec());
}

#[test]
fn a_grant_is_minted_listed_and_revoked_alike() {
    let secret = ["--secret-file", "secret"];
    let mint = |provider: &'static str, more: &[&'static str]| {
        [
            &["grant", "mint", "--provider", provider][..],
            &secret[..],
            more,
        ]
        .concat()
    };
    let list = |more: &[&'static str]| [&["grant", "list"][..], &secret[..], more].concat();
    let revoke = |more: &[&'static str]| [&["grant", "revoke"][..], more].concat();
    let own: Variables = &[("APICITY_PAYGATE_GRANT_DIR", "own/./grants/")];
    let empty: Variables = &[("APICITY_PAYGATE_GRANT_DIR", "")];
    let profile: Variables = &[("HOME", ""), ("USERPROFILE", "profile")];
    let steps: Vec<(Line, Variables)> = vec![
        (list(&[]), &[]),
        (mint("kie", &[]), &[]),
        (mint("openai", &["--ttl", "24h"]), empty),
        (mint("kie", &["--ttl=10m"]), &[]),
        (list(&[]), &[]),
        (mint("xai", &["--grant-dir", "a/../other"]), &[]),
        (mint("fal", &[]), own),
        (list(&[]), own),
        (mint("fal", &[]), profile),
        (list(&["--grant-dir", "other"]), &[]),
        (
            list(&["--grant-dir=other", "--secret-file", "request.json"]),
            &[],
        ),
        (revoke(&["--provider", "kie"]), &[]),
        (revoke(&["--provider", "kie"]), &[]),
        (revoke(&["--provider=xai", "--grant-dir=other"]), &[]),
        (list(&[]), &[]),
    ];
    agree("grants", &steps);
}

/// A folder is in the way of the grant's file, so its draft cannot take the
/// place. It must not stay behind: it holds a grant that is good.
#[test]
fn a_mint_that_fails_leaves_no_draft() {
    let mint = [
        "grant",
        "mint",
        "--provider",
        "kie",
        "--secret-file",
        "secret",
        "--grant-dir",
        "grants",
    ];
    let oracle_key = PaygateKey::DraftFailure {
        args: mint.iter().map(|s| (*s).to_string()).collect(),
    };
    let PaygateAnswer::DraftFailure {
        output: node,
        files: node_files,
    } = ask_typescript(oracle_key, "draft-failure", || {
        let home = Home::new(Program::TypeScript, "draft");
        fs::create_dir_all(home.path.join("grants/kie.grant/full")).expect("a folder");
        let output = home.masked(home.run_with(&mint, &[]));
        PaygateAnswer::DraftFailure {
            output,
            files: home.files(),
        }
    })
    else {
        unreachable!("draft oracle returned wrong variant");
    };

    let rust_home = Home::new(Program::Rust, "draft");
    fs::create_dir_all(rust_home.path.join("grants/kie.grant/full")).expect("a folder");
    let rust = rust_home.masked(rust_home.run_with(&mint, &[]));
    assert_eq!(rust, node, "draft-failure");
    assert_eq!(rust.code, Some(1));
    for files in [rust_home.files(), node_files] {
        let mut left: Vec<String> = files.into_keys().collect();
        left.retain(|name| name.starts_with("grants/"));
        assert_eq!(left, ["grants/kie.grant", "grants/kie.grant/full"]);
    }
}

/// Another signature than `signature`: the first letter holds six of its bits.
fn damaged(signature: &str) -> String {
    let other = if signature.starts_with('A') { "B" } else { "A" };
    format!("{other}{}", &signature[1..])
}

fn run_listed_scenario(home: &Home) -> (Said, Said) {
    let mint = [
        "grant",
        "mint",
        "--secret-file",
        "secret",
        "--provider",
        "kie",
    ];
    assert_eq!(home.run_with(&mint, &[]).code, Some(0));
    let grants = home.path.join(".config/apicity/paygate-grants");
    let token = fs::read_to_string(grants.join("kie.grant")).expect("the grant");
    let (body, signature) = token.trim().rsplit_once('.').expect("a signature");
    let files = [
        ("openai.grant", token.clone()),
        ("fal.grant", String::new()),
        ("xai.grant", format!("{body}.{}", damaged(signature))),
        ("Odd name.grant", token.clone()),
        ("notes.txt", "no grant".to_string()),
        (".grant", token.clone()),
    ];
    for (name, text) in files {
        fs::write(grants.join(name), text).expect("a file");
    }
    fs::create_dir(grants.join("folder.grant")).expect("a directory");
    let list = home.masked(home.run_with(&["grant", "list", "--secret-file", "secret"], &[]));
    let revoke = ["grant", "revoke", "--provider", "google"];
    fs::create_dir(grants.join("google.grant")).expect("a directory");
    (list, home.masked(home.run_with(&revoke, &[])))
}

/// Files that are no grants, or no longer good, are named the same way.
#[test]
fn a_list_says_the_same_of_every_file() {
    let PaygateAnswer::ListedFiles {
        list: node_list,
        revoke: node_revoke,
    } = ask_typescript(PaygateKey::ListedFiles, "listed-files", || {
        let home = Home::new(Program::TypeScript, "listed");
        let (list, revoke) = run_listed_scenario(&home);
        PaygateAnswer::ListedFiles { list, revoke }
    })
    else {
        unreachable!("listed oracle returned wrong variant");
    };

    let rust_home = Home::new(Program::Rust, "listed");
    let rust = run_listed_scenario(&rust_home);
    assert_eq!(rust, (node_list, node_revoke), "listed-files");
    for word in ["grant-mismatched-provider", "grant-invalid-signature"] {
        assert!(rust.0.stdout.contains(word), "{word}");
    }
}

/// Each program accepts what the other minted.
#[test]
fn a_grant_of_one_program_is_good_for_the_other() {
    let mint = [
        "grant",
        "mint",
        "--secret-file",
        "secret",
        "--provider",
        "kie",
    ];
    let rust_home = Home::new(Program::Rust, "crossed-rust");
    let rust_mint = rust_home.run_with(&mint, &[]);
    assert_eq!(rust_mint.code, Some(0), "{}", rust_mint.stderr);
    let rust_made = rust_home.path.join(".config/apicity/paygate-grants");
    let rust_dir = rust_made.to_string_lossy().into_owned();
    let rust_token = fs::read_to_string(rust_made.join("kie.grant")).expect("the grant");
    assert!(verify_grant(rust_token.trim(), SECRET, "kie", 0.0).is_err());

    let PaygateAnswer::CrossedGrants {
        node_mint,
        node_list_of_rust_grant,
        grant_v,
        grant_provider,
        grant_ttl,
        rust_accepted_node_grant,
    } = ask_typescript(PaygateKey::CrossedGrants, "crossed-grants", || {
        let node_home = Home::new(Program::TypeScript, "crossed-node");
        // Node lists the grant Rust just minted.
        let list_rust = [
            "grant",
            "list",
            "--secret-file",
            "secret",
            "--grant-dir",
            &rust_dir,
        ];
        let node_listed_raw = node_home.run_with(&list_rust, &[]);
        assert!(
            node_listed_raw
                .stdout
                .contains("kie.grant): valid until 20"),
            "{}",
            node_listed_raw.stdout
        );
        let node_list_of_rust_grant = rust_home.masked(node_listed_raw);

        // Node mints a grant; Rust lists it and checks its claims.
        let node_mint_raw = node_home.run_with(&mint, &[]);
        assert_eq!(node_mint_raw.code, Some(0), "{}", node_mint_raw.stderr);
        let node_made = node_home.path.join(".config/apicity/paygate-grants");
        let node_dir = node_made.to_string_lossy().into_owned();
        let node_token = fs::read_to_string(node_made.join("kie.grant")).expect("the grant");
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("clock past 1970")
            .as_secs() as f64;
        let verified =
            verify_grant(node_token.trim(), SECRET, "kie", now).expect("valid node grant");
        assert!(verify_grant(node_token.trim(), SECRET, "kie", 0.0).is_err());

        let list_node = [
            "grant",
            "list",
            "--secret-file",
            "secret",
            "--grant-dir",
            &node_dir,
        ];
        let rust_listed_node = rust_home.run_with(&list_node, &[]);
        let rust_accepted = rust_listed_node
            .stdout
            .contains("kie.grant): valid until 20");
        assert!(rust_accepted, "{}", rust_listed_node.stdout);

        PaygateAnswer::CrossedGrants {
            node_mint: node_home.masked(node_mint_raw),
            node_list_of_rust_grant,
            grant_v: 1,
            grant_provider: "kie".to_string(),
            grant_ttl: verified.exp - verified.iat,
            rust_accepted_node_grant: rust_accepted,
        }
    })
    else {
        unreachable!("crossed grants oracle returned wrong variant");
    };

    assert_eq!(
        rust_home.masked(rust_mint),
        node_mint,
        "crossed-grants: mint output"
    );
    let list_self = [
        "grant",
        "list",
        "--secret-file",
        "secret",
        "--grant-dir",
        &rust_dir,
    ];
    let rust_listed_self = rust_home.run_with(&list_self, &[]);
    assert!(
        rust_listed_self
            .stdout
            .contains("kie.grant): valid until 20"),
        "{}",
        rust_listed_self.stdout
    );
    assert_eq!(
        rust_home.masked(rust_listed_self),
        node_list_of_rust_grant,
        "crossed-grants: list output"
    );
    assert_eq!(grant_v, 1, "crossed-grants: grant version");
    assert_eq!(grant_provider, "kie", "crossed-grants: grant provider");
    assert_eq!(grant_ttl, 3600.0, "crossed-grants: grant ttl");
    assert!(
        rust_accepted_node_grant,
        "crossed-grants: Rust accepted Node grant"
    );
}
