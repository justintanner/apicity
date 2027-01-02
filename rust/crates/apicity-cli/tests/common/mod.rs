//! Compare each real Rust CLI process with the TypeScript CLI's answer for
//! the same arguments, environment and stdin. By default the answers come
//! from the committed files. See [`oracle`] for the live Node modes.
//!
//! Nothing is mocked. The TypeScript CLI is the built
//! `packages/cli/dist/src/bin.js` under Node; the Rust CLI is the binary
//! cargo built for this test run. A missing Node or a missing build in a
//! live mode is a loud failure, never a skip.
//!
//! Every run gets a sandbox of its own: an empty `HOME`, an empty working
//! directory and an empty `TMPDIR`. The environment is cleared. Only the
//! sandbox's `bin/` is on `PATH`, even when a fixture is missing or cannot
//! be executed. Scripts bring their own links to the utilities they need.
//! Node is started by its absolute path.
//!
//! Every run is also inside a network jail (see [`jail`]): only this
//! machine's own addresses can be reached, so a CLI can talk to the test's
//! local server and to nothing else. This matters because `--base-url` does
//! not redirect every endpoint: some call a fixed host whatever it says. The
//! tests that send requests refuse to run where no jail is available.
//!
//! The one normalisation applied to every comparison: the sandbox's own path
//! is replaced by `<SANDBOX>`, and its local server's origin by `{server}`,
//! because the two runs get different ones. Anything else a test normalises,
//! it says so where it does it.

#![allow(dead_code)]

pub mod blank;
pub mod calls;
pub mod corpora;
pub mod crash;
pub mod dice;
pub mod fake_op;
pub mod mutations;
pub mod oracle;
pub mod recordings;
pub mod server;
pub mod shapes;
pub mod sweep;
pub mod tokens;
pub mod vectors;

use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::num::NonZeroUsize;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd};
use std::os::unix::fs::{symlink, FileTypeExt, MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Output, Stdio};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Condvar, LazyLock, Mutex, OnceLock, RwLock};
use std::thread;

use sha2::{Digest, Sha256};

/// Pin the process umask to `0o022` and, on Linux, drop `CAP_DAC_OVERRIDE` and
/// `CAP_DAC_READ_SEARCH` when present (for example inside `unshare -rn` where
/// UID 0 holds full capabilities), so `chmod 0o000` / `chmod 0o500` permission
/// tests and created file modes behave the same as on a non-root host and match
/// the committed oracle.
pub fn drop_dac_override() {
    static UMASK_SET: std::sync::Once = std::sync::Once::new();
    UMASK_SET.call_once(|| {
        // SAFETY: `umask` is process-wide; setting it once before tests create
        // sandboxes keeps recorded file modes independent of host umask.
        unsafe {
            libc::umask(0o022);
        }
    });
    #[cfg(target_os = "linux")]
    drop_linux_dac_capabilities();
}

#[cfg(target_os = "linux")]
fn drop_linux_dac_capabilities() {
    #[repr(C)]
    struct CapHeader {
        version: u32,
        pid: i32,
    }
    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct CapData {
        effective: u32,
        permitted: u32,
        inheritable: u32,
    }
    const VERSION_3: u32 = 0x2008_0522;
    const CAP_DAC_OVERRIDE: u32 = 1;
    const CAP_DAC_READ_SEARCH: u32 = 2;
    const MASK: u32 = (1 << CAP_DAC_OVERRIDE) | (1 << CAP_DAC_READ_SEARCH);

    let mut header = CapHeader {
        version: VERSION_3,
        pid: 0,
    };
    let mut data = [CapData::default(); 2];
    // SAFETY: `capget` fills `data` for the calling thread (`pid == 0`).
    if unsafe { libc::syscall(libc::SYS_capget, &mut header, data.as_mut_ptr()) } != 0 {
        return;
    }
    if data[0].effective & MASK == 0 && data[0].permitted & MASK == 0 {
        return;
    }
    // SAFETY: dropping these two capabilities from the calling thread's
    // bounding and active sets affects only this thread and children it spawns.
    unsafe {
        let _ = libc::prctl(
            libc::PR_CAPBSET_DROP,
            CAP_DAC_OVERRIDE as libc::c_ulong,
            0,
            0,
            0,
        );
        let _ = libc::prctl(
            libc::PR_CAPBSET_DROP,
            CAP_DAC_READ_SEARCH as libc::c_ulong,
            0,
            0,
            0,
        );
        data[0].effective &= !MASK;
        data[0].permitted &= !MASK;
        data[0].inheritable &= !MASK;
        let _ = libc::syscall(libc::SYS_capset, &mut header, data.as_ptr());
    }
}

/// The macOS sandbox profile both CLIs run under: every outbound connection
/// is refused except to this machine itself. Name lookups go through a local
/// socket that is refused too, so not even a DNS query leaves.
const JAIL_PROFILE: &str = "(version 1)\n(allow default)\n(deny network-outbound)\n(allow network-outbound (remote ip \"localhost:*\"))\n";

const SANDBOX_EXEC: &str = "/usr/bin/sandbox-exec";

/// The bit of `/sys/class/net/<name>/flags` that says an interface is up.
const INTERFACE_IS_UP: u32 = 1;

fn is_up(interface: &Path) -> bool {
    let flags = fs::read_to_string(interface.join("flags")).unwrap_or_default();
    let flags = u32::from_str_radix(flags.trim().trim_start_matches("0x"), 16);
    // Unknown state must never count as a disconnected interface.
    flags.map_or(true, |flags| flags & INTERFACE_IS_UP != 0)
}

/// Read names from the process's own network namespace. With `unshare -rn`
/// the sysfs mount can still list interfaces from the outer namespace.
fn has_only_loopback() -> bool {
    let Ok(devices) = fs::read_to_string("/proc/self/net/dev") else {
        return false;
    };
    only_loopback_in(&devices, Path::new("/sys/class/net"))
}

pub fn only_loopback_in(devices: &str, interfaces: &Path) -> bool {
    let mut found_loopback = false;
    for line in devices.lines().skip(2) {
        let Some((name, _)) = line.split_once(':') else {
            return false;
        };
        let name = name.trim();
        if name == "lo" {
            found_loopback = true;
        } else if is_up(&interfaces.join(name)) {
            return false;
        }
    }
    found_loopback
}

/// The command prefix that puts a child in the network jail, when there is
/// one: none at all where the tests themselves are in it.
pub fn jail() -> Option<&'static [&'static str]> {
    if cfg!(target_os = "macos") && Path::new(SANDBOX_EXEC).is_file() {
        return Some(&[SANDBOX_EXEC, "-p", JAIL_PROFILE]);
    }
    has_only_loopback().then_some(&[])
}

/// Prove the jail refuses a connection that would leave this machine, once
/// per test binary. The address is in a range reserved for documentation, so
/// even a jail that failed to apply would reach nothing.
fn jail_refuses_outside_connections() -> bool {
    static CHECKED: OnceLock<bool> = OnceLock::new();
    *CHECKED.get_or_init(|| {
        let Some(prefix) = jail() else {
            return false;
        };
        let status = spawn(
            Command::new("/usr/bin/env")
                .args(prefix)
                .args([
                    "/usr/bin/curl",
                    "-s",
                    "-m",
                    "5",
                    "-o",
                    "/dev/null",
                    "http://192.0.2.1/",
                ])
                .env_clear()
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null()),
        )
        .and_then(|mut child| child.wait());
        // curl exits 7 when the connection is refused at once, which is what
        // the jail does; 28 would be a timeout, meaning it was let through.
        matches!(status.map(|status| status.code()), Ok(Some(7)))
    })
}

/// Fail loudly unless every CLI this test starts is confined to this
/// machine. A test that makes a CLI send a request calls this first.
pub fn require_network_jail() {
    assert!(
        jail().is_some(),
        "this test makes both CLIs send HTTP requests, and there is no network jail: macOS \
         has sandbox-exec, and elsewhere the tests have to run without a network \
         (`docker run --network none`). Refusing to run, because an endpoint that ignores \
         --base-url would call a real provider"
    );
    assert!(
        jail_refuses_outside_connections(),
        "the network jail did not refuse a connection to an outside address: refusing to \
         start a CLI that could call a real provider"
    );
}

/// Which of the two CLIs a run uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Cli {
    TypeScript,
    Rust,
}

/// The repository root, three levels above this crate.
pub fn repo_root() -> PathBuf {
    static ROOT: LazyLock<PathBuf> = LazyLock::new(|| {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../..")
            .canonicalize()
            .expect("the repository root must exist")
    });
    ROOT.clone()
}

/// The built TypeScript CLI. Its absence fails the test that asked.
pub fn oracle_script() -> &'static Path {
    static SCRIPT: OnceLock<PathBuf> = OnceLock::new();
    SCRIPT.get_or_init(|| {
        let script = repo_root().join("packages/cli/dist/src/bin.js");
        assert!(
            script.is_file(),
            "the differential tests need the built TypeScript CLI, and {} is missing: \
             build it with `pnpm run build:cli`",
            script.display()
        );
        script
    })
}

/// Node, by absolute path, found on the `PATH` of the test run itself.
pub fn node() -> &'static Path {
    static NODE: OnceLock<PathBuf> = OnceLock::new();
    NODE.get_or_init(|| {
        let path = std::env::var_os("PATH").unwrap_or_default();
        std::env::split_paths(&path)
            .map(|dir| dir.join("node"))
            .find(|candidate| candidate.is_file())
            .expect("the differential tests need Node on PATH to run the TypeScript CLI")
    })
}

/// The Rust CLI cargo built for this test run.
pub fn rust_bin() -> &'static Path {
    Path::new(env!("CARGO_BIN_EXE_apicity"))
}

/// One run's private directories: `bin`, `home`, `work` (the working directory)
/// and `tmp`, removed when the sandbox is dropped.
pub struct Sandbox {
    pub root: PathBuf,
    /// The origin of the case's local server, when it has one.
    server: Option<String>,
}

static SANDBOX_COUNTER: AtomicUsize = AtomicUsize::new(0);

impl Sandbox {
    pub fn new() -> Self {
        static BASE: LazyLock<PathBuf> = LazyLock::new(|| {
            std::env::temp_dir()
                .canonicalize()
                .expect("the temporary directory must exist")
        });
        let root = loop {
            let path = BASE.join(format!(
                "apicity-cli-test-{}-{}",
                std::process::id(),
                SANDBOX_COUNTER.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&path) {
                Ok(()) => break path,
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(error) => panic!("cannot create {}: {error}", path.display()),
            }
        };
        for name in ["bin", "home", "work", "tmp"] {
            fs::create_dir(root.join(name)).expect("a sandbox directory must be creatable");
        }
        Self { root, server: None }
    }

    /// A sandbox whose case talks to the server at `origin`.
    pub fn with_server(origin: &str) -> Self {
        let mut sandbox = Self::new();
        sandbox.server = Some(origin.to_string());
        sandbox
    }

    pub fn home(&self) -> PathBuf {
        self.root.join("home")
    }

    pub fn work(&self) -> PathBuf {
        self.root.join("work")
    }

    pub fn tmp(&self) -> PathBuf {
        self.root.join("tmp")
    }

    /// Reject a ':' in the temporary directory that would add a PATH entry.
    pub fn search_path(&self) -> String {
        std::env::join_paths([self.root.join("bin")])
            .expect("the sandbox must be a single PATH entry")
            .into_string()
            .expect("the sandbox path must be UTF-8")
    }

    /// Put individual utilities on PATH without exposing their neighbours.
    pub fn link_tools(&self, tools: &[&str]) {
        for tool in tools {
            let source = Path::new(tool);
            assert!(source.is_absolute() && source.is_file(), "missing {tool}");
            let name = source.file_name().expect("a utility has a name");
            symlink(source, self.root.join("bin").join(name)).expect("a fixture tool must link");
        }
    }

    /// `{sandbox}` in an argument, a variable or a file's content stands for
    /// this sandbox's path, and `{server}` for the local server's origin.
    pub fn expand(&self, text: &str) -> String {
        let text = text.replace("{sandbox}", &self.root.to_string_lossy());
        match &self.server {
            Some(origin) => text.replace("{server}", origin),
            None => text,
        }
    }

    /// The reverse, for what a CLI printed.
    pub fn normalise(&self, text: &str) -> String {
        let text = text.replace(&*self.root.to_string_lossy(), "<SANDBOX>");
        match &self.server {
            Some(origin) => text
                .replace(origin, "{server}")
                .replace(origin.trim_start_matches("http://"), "{server-host}"),
            None => text,
        }
    }

    /// Everything below the sandbox, sorted by path: `relative/path (mode)`
    /// and normalised content, a directory's path ending in `/`. Used to
    /// compare what a command wrote.
    pub fn files(&self) -> Vec<(String, String)> {
        drop_dac_override();
        let mut out = Vec::new();
        collect_files(&self.root, &self.root, &mut out);
        out.sort();
        out.into_iter()
            .map(|(path, bytes)| (path, self.normalise(&String::from_utf8_lossy(&bytes))))
            .collect()
    }
}

fn make_removable(dir: &Path) {
    let Ok(meta) = fs::symlink_metadata(dir) else {
        return;
    };
    if !meta.file_type().is_dir() {
        return;
    }
    let mode = meta.permissions().mode() & 0o7777;
    if mode & 0o700 != 0o700 {
        let _ = fs::set_permissions(dir, fs::Permissions::from_mode(mode | 0o700));
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            make_removable(&entry.path());
        }
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        // Only permission fixtures need a second walk to repair directory modes.
        if fs::remove_dir_all(&self.root).is_err() {
            make_removable(&self.root);
            let _ = fs::remove_dir_all(&self.root);
        }
    }
}

fn collect_files(root: &Path, dir: &Path, out: &mut Vec<(String, Vec<u8>)>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(stat) = fs::symlink_metadata(&path) else {
            continue;
        };
        let relative = path
            .strip_prefix(root)
            .unwrap_or(&path)
            .to_string_lossy()
            .into_owned();
        let kind = stat.file_type();
        if kind.is_symlink() {
            let target = fs::read_link(&path).unwrap_or_default();
            out.push((relative, format!("-> {}", target.display()).into_bytes()));
            continue;
        }
        let mode = stat.permissions().mode() & 0o7777;
        if kind.is_dir() {
            out.push((format!("{relative}/ ({mode:o})"), Vec::new()));
            collect_files(root, &path, out);
            continue;
        }
        out.push((format!("{relative} ({mode:o})"), content_of(&path, &stat)));
    }
}

/// A file larger than this is compared by its length alone.
const COMPARED_BYTES: u64 = 64 * 1024 * 1024;

fn content_of(path: &Path, stat: &fs::Metadata) -> Vec<u8> {
    // Reading a pipe would wait for a writer that never comes.
    if !stat.is_file() {
        return Vec::new();
    }
    if stat.len() > COMPARED_BYTES {
        return format!("<{} bytes>", stat.len()).into_bytes();
    }
    fs::read(path).unwrap_or_default()
}

/// One invocation to give to both CLIs.
#[derive(Debug, Clone, Default)]
pub struct Case {
    pub args: Vec<String>,
    pub env: Vec<(String, String)>,
    pub stdin: Option<Vec<u8>>,
    /// Give stdout a pseudo-terminal, as a person at a terminal has.
    pub tty: bool,
    /// Files to write into the sandbox before the run: path below the
    /// sandbox root, content.
    pub files: Vec<(String, Vec<u8>)>,
    /// Absolute paths to utilities used by the case's scripts.
    pub tools: Vec<&'static str>,
    /// What plain files cannot express (links, modes, pipes), done after
    /// they are written. It is given the sandbox root.
    pub arrange: Option<fn(&Path)>,
    /// Per-run `(placeholder, runtime_value)` pairs for inputs that vary
    /// between runs (a fresh TLS authority PEM or a wall-clock-signed grant
    /// token). Used only by the committed oracle to key and store answers
    /// deterministically, and expanded back to `runtime_value` on read so
    /// comparisons stay exact.
    pub bindings: Vec<(String, String)>,
}

/// A case from its arguments.
pub fn case(args: &[&str]) -> Case {
    Case {
        args: args.iter().map(|arg| arg.to_string()).collect(),
        ..Case::default()
    }
}

/// A case from one line, split at spaces. For arguments without spaces.
pub fn line(text: &str) -> Case {
    Case {
        args: text.split_whitespace().map(str::to_string).collect(),
        ..Case::default()
    }
}

impl Case {
    pub fn tools(mut self, paths: &[&'static str]) -> Self {
        self.tools.extend_from_slice(paths);
        self
    }

    pub fn env(mut self, name: &str, value: &str) -> Self {
        self.env.push((name.to_string(), value.to_string()));
        self
    }

    pub fn tty(mut self) -> Self {
        self.tty = true;
        self
    }

    pub fn stdin(mut self, text: &str) -> Self {
        self.stdin = Some(text.as_bytes().to_vec());
        self
    }

    pub fn file(mut self, path: &str, content: &str) -> Self {
        self.files
            .push((path.to_string(), content.as_bytes().to_vec()));
        self
    }

    pub fn bytes_file(mut self, path: &str, content: &[u8]) -> Self {
        self.files.push((path.to_string(), content.to_vec()));
        self
    }

    pub fn arrange(mut self, arrange: fn(&Path)) -> Self {
        self.arrange = Some(arrange);
        self
    }

    pub fn arg(mut self, arg: &str) -> Self {
        self.args.push(arg.to_string());
        self
    }

    pub fn bind(mut self, placeholder: &str, value: impl Into<String>) -> Self {
        self.bindings.push((placeholder.to_string(), value.into()));
        self
    }

    /// Replace the checkout's path and any per-run runtime bindings with their
    /// symbolic placeholders, for oracle keys and stored answers.
    pub fn normalise_case_text(&self, text: &str) -> String {
        let repo = repo_root().to_string_lossy().into_owned();
        let mut out = text.replace(&repo, "<REPO>");
        let mut bindings: Vec<&(String, String)> = self.bindings.iter().collect();
        bindings.sort_by(|a, b| b.1.len().cmp(&a.1.len()));
        for (placeholder, value) in bindings {
            if !value.is_empty() {
                out = out.replace(value, placeholder);
            }
        }
        out
    }

    /// The reverse of [`Self::normalise_case_text`]: expand committed oracle
    /// placeholders back to this run's checkout path and runtime values.
    pub fn expand_oracle_text(&self, text: &str) -> String {
        let repo = repo_root().to_string_lossy().into_owned();
        let mut out = text.replace("<REPO>", &repo);
        let mut bindings: Vec<&(String, String)> = self.bindings.iter().collect();
        bindings.sort_by(|a, b| b.0.len().cmp(&a.0.len()));
        for (placeholder, value) in bindings {
            if !placeholder.is_empty() {
                out = out.replace(placeholder, value);
            }
        }
        out
    }

    /// The case as one line, for a failure report.
    pub fn label(&self) -> String {
        let env: Vec<String> = self
            .env
            .iter()
            .map(|(name, value)| format!("{name}={value}"))
            .collect();
        format!(
            "{}apicity {}{}{}",
            if env.is_empty() {
                String::new()
            } else {
                format!("{} ", env.join(" "))
            },
            self.args.join(" "),
            if self.tty {
                "   [stdout is a terminal]"
            } else {
                ""
            },
            if self.stdin.is_some() {
                "   [with stdin]"
            } else {
                ""
            },
        )
    }
}

/// What one CLI did with one case.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outcome {
    pub stdout: String,
    pub stderr: String,
    pub code: i32,
}

// Even a close-on-exec descriptor is inherited between fork and exec. If a
// sibling forks while we write bin/op or bin/claude, Linux can still see a
// writer when the CLI executes the script and return ETXTBSY. Exclude only
// the write from process creation. Starts can overlap and no child waits
// under this lock.
static EXECUTABLES: RwLock<()> = RwLock::new(());

pub fn spawn(command: &mut Command) -> std::io::Result<Child> {
    let _starting = EXECUTABLES.read().unwrap();
    command.spawn()
}

pub fn output(command: &mut Command) -> std::io::Result<Output> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    spawn(command)?.wait_with_output()
}

fn write_case_files(case: &Case, sandbox: &Sandbox) {
    for (path, content) in &case.files {
        let target = sandbox.root.join(path);
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).expect("a case file's directory must be creatable");
        }
        let expanded = match std::str::from_utf8(content) {
            Ok(text) => sandbox.expand(text).into_bytes(),
            Err(_) => content.clone(),
        };
        let _writing = path
            .split('/')
            .any(|part| part == "bin")
            .then(|| EXECUTABLES.write().unwrap());
        fs::write(&target, expanded).expect("a case file must be writable");
        if path.starts_with("bin/") {
            make_executable(&target);
        }
    }
    sandbox.link_tools(&case.tools);
    if let Some(arrange) = case.arrange {
        arrange(&sandbox.root);
    }
}

/// Deterministic description of the pre-run sandbox tree after `arrange` runs,
/// used to key cases whose `arrange` callback creates symlinks, hard links,
/// FIFOs, sparse files, or non-default modes.
pub fn pre_run_snapshot(case: &Case) -> String {
    drop_dac_override();
    let sandbox = Sandbox::new();
    write_case_files(case, &sandbox);
    let mut entries: Vec<(String, String)> = Vec::new();
    let mut inodes: HashMap<(u64, u64), String> = HashMap::new();
    collect_pre_run(&sandbox, &sandbox.root, case, &mut inodes, &mut entries);
    entries.sort();
    entries
        .into_iter()
        .map(|(path, desc)| format!("{path}\t{desc}"))
        .collect::<Vec<_>>()
        .join("\n")
}

fn collect_pre_run(
    sandbox: &Sandbox,
    dir: &Path,
    case: &Case,
    inodes: &mut HashMap<(u64, u64), String>,
    out: &mut Vec<(String, String)>,
) {
    let Ok(read) = fs::read_dir(dir) else {
        return;
    };
    let mut paths: Vec<PathBuf> = read.flatten().map(|entry| entry.path()).collect();
    paths.sort();
    for path in paths {
        let Ok(stat) = fs::symlink_metadata(&path) else {
            continue;
        };
        let relative = path
            .strip_prefix(&sandbox.root)
            .unwrap_or(&path)
            .to_string_lossy()
            .into_owned();
        let kind = stat.file_type();
        if kind.is_symlink() {
            let target = fs::read_link(&path)
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            let norm = case.normalise_case_text(&sandbox.normalise(&target));
            out.push((relative, format!("symlink->{norm}")));
            continue;
        }
        let mode = stat.permissions().mode() & 0o7777;
        if kind.is_dir() {
            out.push((format!("{relative}/"), format!("dir:{mode:o}")));
            collect_pre_run(sandbox, &path, case, inodes, out);
            continue;
        }
        if kind.is_fifo() {
            out.push((relative, format!("fifo:{mode:o}")));
            continue;
        }
        if !kind.is_file() {
            out.push((relative, format!("other:{mode:o}")));
            continue;
        }
        let dev_ino = (stat.dev(), stat.ino());
        let link_tag = match inodes.get(&dev_ino) {
            Some(first) => format!(":hardlink={first}"),
            None => {
                inodes.insert(dev_ino, relative.clone());
                String::new()
            }
        };
        let body_desc = if stat.len() > COMPARED_BYTES {
            format!("len={}", stat.len())
        } else if mode & 0o400 == 0 {
            format!("unreadable:len={}", stat.len())
        } else {
            let bytes = fs::read(&path).unwrap_or_default();
            let norm = match std::str::from_utf8(&bytes) {
                Ok(text) => case
                    .normalise_case_text(&sandbox.normalise(text))
                    .into_bytes(),
                Err(_) => bytes,
            };
            format!("sha256={}", hex::encode(Sha256::digest(&norm)))
        };
        out.push((relative, format!("file:{mode:o}:{body_desc}{link_tag}")));
    }
}

/// Files a case puts under `bin/` are programs for its `PATH`.
fn make_executable(path: &Path) {
    fs::set_permissions(path, fs::Permissions::from_mode(0o755))
        .expect("a case program must be made executable");
}

/// The program and leading arguments of one CLI, inside the jail when there
/// is one.
fn program_for(cli: Cli) -> Command {
    let mut words: Vec<std::ffi::OsString> = Vec::new();
    words.extend(jail().unwrap_or_default().iter().map(|word| word.into()));
    match cli {
        Cli::TypeScript => {
            words.push(node().into());
            // Node 22 looks for its own `--env-file` option on the whole
            // command line, the script's arguments included: it would load
            // the file itself, or exit 9 when it is missing, before the CLI
            // starts. `--` ends that search, so the CLI reads its own flag.
            words.push("--".into());
            words.push(oracle_script().into());
        }
        Cli::Rust => words.push(rust_bin().into()),
    }
    let mut command = Command::new(&words[0]);
    command.args(&words[1..]);
    command
}

pub fn command_for(cli: Cli, case: &Case, sandbox: &Sandbox) -> Command {
    let mut command = program_for(cli);
    command.args(case.args.iter().map(|arg| sandbox.expand(arg)));
    command.env_clear();
    command.envs(environment(case, sandbox));
    command.current_dir(sandbox.work());
    command
}

/// The whole environment one case runs in: nothing of this process's own.
fn environment(case: &Case, sandbox: &Sandbox) -> Vec<(String, String)> {
    let path_of = |path: PathBuf| path.to_string_lossy().into_owned();
    let mut env = vec![
        ("HOME".to_string(), path_of(sandbox.home())),
        ("TMPDIR".to_string(), path_of(sandbox.tmp())),
        ("PATH".to_string(), sandbox.search_path()),
    ];
    for (name, value) in &case.env {
        assert_ne!(name, "PATH", "put fixture programs in the sandbox's bin/");
        env.retain(|(known, _)| known != name);
        env.push((name.clone(), sandbox.expand(value)));
    }
    env
}

fn feed_stdin(child: &mut std::process::Child, input: Option<Vec<u8>>) {
    use std::io::Write;
    let Some(mut stdin) = child.stdin.take() else {
        return;
    };
    if let Some(bytes) = input {
        thread::spawn(move || {
            let _ = stdin.write_all(&bytes);
        });
    }
}

fn read_all(mut source: impl Read + Send + 'static) -> thread::JoinHandle<Vec<u8>> {
    thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = source.read_to_end(&mut bytes);
        bytes
    })
}

/// Open a pseudo-terminal and answer its two ends.
fn open_pty() -> (OwnedFd, OwnedFd) {
    let mut master: libc::c_int = -1;
    let mut slave: libc::c_int = -1;
    // SAFETY: openpty writes the two descriptors and nothing else; the name,
    // the terminal settings and the window size are not asked for.
    let status = unsafe {
        libc::openpty(
            &mut master,
            &mut slave,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    assert_eq!(
        status, 0,
        "a pseudo-terminal must be available for the terminal-form tests"
    );
    pass_output_through(slave);
    // SAFETY: both descriptors were just opened and are owned by no one else.
    unsafe { (OwnedFd::from_raw_fd(master), OwnedFd::from_raw_fd(slave)) }
}

/// Turn off the terminal's own editing of output, which writes `\r\n` for
/// each `\n`: what the other end reads is then what the program wrote.
fn pass_output_through(terminal: libc::c_int) {
    // SAFETY: `termios` is a plain C struct that tcgetattr fills in, and the
    // descriptor is an open terminal.
    unsafe {
        let mut settings: libc::termios = std::mem::zeroed();
        assert_eq!(
            libc::tcgetattr(terminal, &mut settings),
            0,
            "terminal settings are readable"
        );
        settings.c_oflag &= !libc::OPOST;
        assert_eq!(
            libc::tcsetattr(terminal, libc::TCSANOW, &settings),
            0,
            "terminal settings are writable"
        );
    }
}

fn wait_readable(fd: &OwnedFd, timeout_ms: i32) -> bool {
    let mut poll = libc::pollfd {
        fd: fd.as_raw_fd(),
        events: libc::POLLIN,
        revents: 0,
    };
    // SAFETY: one valid pollfd is passed with its count.
    let ready = unsafe { libc::poll(&mut poll, 1, timeout_ms) };
    ready > 0
}

fn read_some(fd: &OwnedFd, out: &mut Vec<u8>) -> bool {
    let mut buffer = [0u8; 65536];
    // SAFETY: the buffer is valid for its whole length.
    let count = unsafe { libc::read(fd.as_raw_fd(), buffer.as_mut_ptr().cast(), buffer.len()) };
    if count <= 0 {
        return false;
    }
    out.extend_from_slice(&buffer[..count as usize]);
    true
}

/// Read a terminal's output until the child has exited and nothing is left.
///
/// This side keeps the terminal's other end open the whole time, so nothing
/// the child wrote just before exiting is discarded with its last close.
fn drain_pty(master: &OwnedFd, child: &mut std::process::Child) -> Vec<u8> {
    let mut out = Vec::new();
    loop {
        if wait_readable(master, 1) {
            if !read_some(master, &mut out) {
                break;
            }
            continue;
        }
        let exited = matches!(child.try_wait(), Ok(Some(_)));
        // A final nonblocking poll covers a write between the first poll
        // and try_wait. The slave is still open, so the bytes cannot be
        // discarded and after exit the CLI cannot write any more.
        if exited && !wait_readable(master, 0) {
            break;
        }
    }
    out
}

/// How many CLI processes may run at once: enough to keep every core busy
/// without so many that a case with a timer runs out of it waiting.
static RUNNING: (Mutex<usize>, Condvar) = (Mutex::new(0), Condvar::new());

/// The right to run one CLI process, given back when it is dropped.
pub struct Turn;

pub fn take_turn() -> Turn {
    let (count, freed) = &RUNNING;
    let mut running = count.lock().unwrap();
    while *running >= workers() {
        running = freed.wait(running).unwrap();
    }
    *running += 1;
    Turn
}

impl Drop for Turn {
    fn drop(&mut self) {
        let (count, freed) = &RUNNING;
        *count.lock().unwrap() -= 1;
        freed.notify_one();
    }
}

/// Run one CLI on one case in the given sandbox.
pub fn run_in(cli: Cli, case: &Case, sandbox: &Sandbox) -> Outcome {
    drop_dac_override();
    let _turn = take_turn();
    write_case_files(case, sandbox);
    let mut command = command_for(cli, case, sandbox);
    command.stdin(if case.stdin.is_some() {
        Stdio::piped()
    } else {
        Stdio::null()
    });
    command.stderr(Stdio::piped());
    let (stdout, stderr, status) = if case.tty {
        let (master, slave) = open_pty();
        // Command holds the slave until after the final drain.
        command.stdout(Stdio::from(slave));
        let mut child = spawn(&mut command).expect("the CLI must start");
        feed_stdin(&mut child, case.stdin.clone());
        let stderr = read_all(child.stderr.take().expect("stderr is piped"));
        let stdout = drain_pty(&master, &mut child);
        let status = child.wait().expect("the CLI must be waitable");
        (
            stdout,
            stderr.join().expect("stderr reader must finish"),
            status,
        )
    } else {
        command.stdout(Stdio::piped());
        let mut child = spawn(&mut command).expect("the CLI must start");
        feed_stdin(&mut child, case.stdin.clone());
        // The standard library drains both pipes concurrently without
        // starting a pair of reader threads per case on Unix.
        let output = child.wait_with_output().expect("the CLI must be waitable");
        (output.stdout, output.stderr, output.status)
    };
    Outcome {
        stdout: sandbox.normalise(&String::from_utf8_lossy(&stdout)),
        stderr: sandbox.normalise(&shapes::without_node_notes(&String::from_utf8_lossy(
            &stderr,
        ))),
        code: status.code().unwrap_or(-1),
    }
}

/// Run one CLI on one case in a sandbox of its own.
pub fn run(cli: Cli, case: &Case) -> Outcome {
    let sandbox = Sandbox::new();
    run_in(cli, case, &sandbox)
}

fn first_difference(left: &str, right: &str) -> String {
    let mut left_lines = left.lines();
    let mut right_lines = right.lines();
    let mut number = 1;
    loop {
        match (left_lines.next(), right_lines.next()) {
            (None, None) => return "the texts differ only in their line endings".to_string(),
            (a, b) if a == b => number += 1,
            (a, b) => {
                return format!(
                    "line {number}:\n      typescript: {}\n      rust:       {}",
                    a.map(|text| format!("{text:?}"))
                        .unwrap_or("(no such line)".to_string()),
                    b.map(|text| format!("{text:?}"))
                        .unwrap_or("(no such line)".to_string()),
                )
            }
        }
    }
}

/// What differs between the two outcomes, or nothing.
pub fn describe_difference(case: &Case, typescript: &Outcome, rust: &Outcome) -> Option<String> {
    if typescript == rust {
        return None;
    }
    let mut report = format!("  {}\n", case.label());
    if typescript.code != rust.code {
        report.push_str(&format!(
            "    exit status: typescript {}, rust {}\n",
            typescript.code, rust.code
        ));
    }
    if typescript.stdout != rust.stdout {
        report.push_str(&format!(
            "    stdout differs at {}\n",
            first_difference(&typescript.stdout, &rust.stdout)
        ));
    }
    if typescript.stderr != rust.stderr {
        report.push_str(&format!(
            "    stderr differs at {}\n",
            first_difference(&typescript.stderr, &rust.stderr)
        ));
    }
    Some(report)
}

/// How many processes of the two CLIs run at once when this variable holds a
/// number. Without it: one for each processor.
const WORKERS_VARIABLE: &str = "APICITY_TEST_WORKERS";

/// How many cases run at once.
pub fn workers() -> usize {
    static WORKERS: LazyLock<usize> = LazyLock::new(|| match std::env::var(WORKERS_VARIABLE) {
        Ok(text) => text
            .parse::<NonZeroUsize>()
            .expect("a number of test workers")
            .get(),
        Err(_) => thread::available_parallelism().map_or(4, NonZeroUsize::get),
    });
    *WORKERS
}

/// Apply `check` to every item on a pool of threads and collect what it
/// reports, in item order.
pub fn check_all<T: Sync>(items: &[T], check: impl Fn(&T) -> Option<String> + Sync) -> Vec<String> {
    let next = AtomicUsize::new(0);
    let reports: Mutex<Vec<(usize, String)>> = Mutex::new(Vec::new());
    thread::scope(|scope| {
        for _ in 0..workers().min(items.len().max(1)) {
            scope.spawn(|| loop {
                let index = next.fetch_add(1, Ordering::SeqCst);
                let Some(item) = items.get(index) else {
                    return;
                };
                if let Some(report) = check(item) {
                    reports.lock().unwrap().push((index, report));
                }
            });
        }
    });
    let mut reports = reports.into_inner().unwrap();
    reports.sort_by_key(|(index, _)| *index);
    reports.into_iter().map(|(_, report)| report).collect()
}

/// Where every difference is written when this variable names a file: a
/// failed test prints only the first few.
const REPORT_VARIABLE: &str = "APICITY_DIFFERENCES";

fn append_to_report(what: &str, reports: &[String]) {
    use std::io::Write;
    let Some(path) = std::env::var_os(REPORT_VARIABLE) else {
        return;
    };
    let mut file = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .expect("the difference report must be writable");
    writeln!(file, "== {what}\n{}", reports.join("\n")).expect("the report is writable");
}

/// Fail with every report, or pass with none. `count` is how many cases ran.
pub fn assert_no_reports(what: &str, count: usize, reports: Vec<String>) {
    append_to_report(what, &reports);
    println!("{what}: {} of {count} cases differ", reports.len());
    assert!(
        reports.is_empty(),
        "{what}: {} of {count} cases differ between the TypeScript CLI and the Rust CLI\n{}",
        reports.len(),
        reports
            .iter()
            .take(25)
            .cloned()
            .collect::<Vec<_>>()
            .join("\n")
    );
}

impl oracle::Oracle {
    /// Run both CLIs on one case and answer what differs, or nothing.
    pub fn difference(&self, case: &Case) -> Option<String> {
        let typescript = self.typescript_outcome(case);
        let rust = run(Cli::Rust, case);
        describe_difference(case, &typescript, &rust)
    }

    /// Both CLIs must print the same and exit the same for every case.
    pub fn assert_same(&self, what: &str, cases: Vec<Case>) {
        assert!(!cases.is_empty(), "{what}: no cases");
        let reports = check_all(&cases, |case| self.difference(case));
        assert_no_reports(what, cases.len(), reports);
    }
}

/// Every case twice: with stdout a pipe and with stdout a terminal.
pub fn both_forms(cases: Vec<Case>) -> Vec<Case> {
    cases
        .into_iter()
        .flat_map(|case| [case.clone(), case.tty()])
        .collect()
}
