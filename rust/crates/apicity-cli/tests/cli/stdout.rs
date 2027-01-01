//! What becomes of the output when stdout is no ordinary pipe: a full disk, a
//! pipe that refuses to wait, a reader that has left. The answer of a paid
//! call must never get lost in silence.

#![cfg(unix)]

use std::fs;
use std::io::Read;
use std::os::fd::OwnedFd;
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::process::{Command, Output, Stdio};
use std::thread;
use std::time::Duration;

use crate::common;
use common::oracle::Oracle;
use common::{command_for, line, run, take_turn, Cli, Outcome, Sandbox};

static ORACLE: Oracle = Oracle::new(module_path!());

/// Some hundred kilobytes: more than any pipe holds.
const LONG: &str = "commands --json";

/// `command` with a stdout that stops growing after so many blocks of 512
/// bytes, which is what a full disk looks like from inside.
fn with_limited_stdout(command: &Command, blocks: u32, file: &Path) -> Command {
    const SCRIPT: &str = r#"trap "" XFSZ; ulimit -f "$1"; file=$2; shift 2; exec "$@" > "$file""#;
    let mut limited = Command::new("/bin/sh");
    limited.args(["-c", SCRIPT, "sh", &blocks.to_string()]);
    limited
        .arg(file)
        .arg(command.get_program())
        .args(command.get_args());
    limited.env_clear();
    limited.envs(
        command
            .get_envs()
            .filter_map(|(name, value)| Some((name, value?))),
    );
    limited.current_dir(
        command
            .get_current_dir()
            .expect("a case runs in its sandbox"),
    );
    limited.stdin(Stdio::null());
    limited
}

/// Run a command on a disk with so much room, and answer what got written.
fn on_a_full_disk(cli: Cli, args: &str, blocks: u32) -> (Output, usize) {
    let sandbox = Sandbox::new();
    let file = sandbox.root.join("out");
    let _turn = take_turn();
    let command = command_for(cli, &line(args), &sandbox);
    let output = with_limited_stdout(&command, blocks, &file)
        .output()
        .expect("sh must start");
    (output, fs::read(&file).expect("sh created it").len())
}

/// Ask the TypeScript CLI for its exit status on a disk with `blocks` of room,
/// going through the committed oracle by default.
fn typescript_on_full_disk_code(args: &str, blocks: u32) -> Option<i32> {
    let case = line(args);
    let outcome = ORACLE.typescript_full_disk(&case, blocks, || {
        let (output, _) = on_a_full_disk(Cli::TypeScript, args, blocks);
        Outcome {
            stdout: String::new(),
            stderr: String::new(),
            code: output.status.code().unwrap_or(-1),
        }
    });
    Some(outcome.code)
}

#[test]
fn a_disk_without_room_fails_the_command_in_both() {
    for args in ["--version", LONG] {
        let typescript_code = typescript_on_full_disk_code(args, 0);
        let (rust, written) = on_a_full_disk(Cli::Rust, args, 0);
        assert_eq!(
            (typescript_code, rust.status.code()),
            (Some(1), Some(1)),
            "{args}"
        );
        assert_eq!(written, 0);
        let said = String::from_utf8_lossy(&rust.stderr);
        assert!(
            said.starts_with("[apicity] fatal: the output could not be written: "),
            "{said}"
        );
        assert_eq!(said.lines().count(), 1, "{said}");
    }
}

/// The TypeScript CLI notices only when nothing at all fits, because Node
/// makes one attempt per write. The Rust CLI does not call half an answer a
/// success.
#[test]
fn a_disk_that_fills_up_fails_the_command() {
    let typescript_code = typescript_on_full_disk_code(LONG, 16);
    let (rust, written) = on_a_full_disk(Cli::Rust, LONG, 16);
    assert_eq!((typescript_code, rust.status.code()), (Some(0), Some(1)));
    assert!(written > 0);
}

#[test]
fn a_failed_command_keeps_its_own_status_on_a_full_disk() {
    let (output, _) = on_a_full_disk(Cli::Rust, "describe openai nothing", 0);
    assert_eq!(output.status.code(), Some(2));
}

/// The two ends of a pipe that refuses a write while it is full. A program
/// that shares its terminal or pipe with others can leave it like that.
fn impatient_pipe() -> (UnixStream, Stdio) {
    let (reader, writer) = UnixStream::pair().expect("a pair of sockets");
    writer
        .set_nonblocking(true)
        .expect("a mode every socket has");
    (reader, Stdio::from(OwnedFd::from(writer)))
}

#[test]
fn a_slow_reader_gets_everything_from_a_pipe_that_does_not_wait() {
    let expected = run(Cli::Rust, &line(LONG)).stdout;
    let sandbox = Sandbox::new();
    let (mut reader, stdout) = impatient_pipe();
    // The command goes away here, and its copy of the writing end with it.
    let mut child = {
        let mut command = command_for(Cli::Rust, &line(LONG), &sandbox);
        command
            .stdin(Stdio::null())
            .stdout(stdout)
            .spawn()
            .expect("the CLI must start")
    };
    thread::sleep(Duration::from_millis(300));
    let mut text = String::new();
    reader
        .read_to_string(&mut text)
        .expect("the CLI prints UTF-8");
    assert_eq!(child.wait().expect("a child to wait for").code(), Some(0));
    assert_eq!(text.len(), expected.len());
    assert!(text == expected);
}

/// The TypeScript CLI dies of an unhandled `EPIPE` here, with a stack trace
/// and status 1. A reader that has seen enough is no failure.
#[test]
fn a_reader_that_leaves_early_is_no_failure() {
    let sandbox = Sandbox::new();
    let mut command = command_for(Cli::Rust, &line(LONG), &sandbox);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = command.spawn().expect("the CLI must start");
    let mut first = [0; 10];
    child
        .stdout
        .take()
        .expect("piped")
        .read_exact(&mut first)
        .expect("some output");
    let output = child.wait_with_output().expect("a child to wait for");
    assert_eq!(
        (output.status.code(), output.stderr.as_slice()),
        (Some(0), b"".as_slice())
    );
}
