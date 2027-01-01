//! Running another program: bounded, with nothing on its stdin.
//!
//! `setup` and `doctor` run inside agent sessions whose own stdin is the
//! transport. A child that inherits it can eat the host's bytes, so every
//! child here gets no stdin at all and pipes for its two output streams.

use std::io::Read;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use apicity_node::fs as node_fs;

/// What a finished (or failed, or killed) child left behind.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct SubprocessResult {
    /// The exit status, or 1 for a failure that produced none.
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
    /// True when the child was ended by a signal: the deadline is the only
    /// signal this CLI sends.
    pub timed_out: bool,
    /// The signal that ended the child when the deadline did not: someone
    /// else's, or its own crash.
    pub foreign_signal: Option<i32>,
    /// True when no child was started at all, whatever the reason.
    pub never_started: bool,
    /// True when the binary itself was not found.
    pub not_found: bool,
}

#[cfg(unix)]
fn terminate(child: &mut Child) -> bool {
    extern "C" {
        fn kill(pid: i32, signal: i32) -> i32;
    }
    const SIGTERM: i32 = 15;
    // SAFETY: `kill` takes two integers and touches no memory; the pid is a
    // child this process started and has not reaped yet.
    unsafe {
        kill(child.id() as i32, SIGTERM);
    }
    true
}

#[cfg(not(unix))]
fn terminate(child: &mut Child) -> bool {
    child.kill().is_ok()
}

fn read_all(stream: Option<impl Read + Send + 'static>) -> thread::JoinHandle<String> {
    thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(mut stream) = stream {
            let _ = stream.read_to_end(&mut bytes);
        }
        String::from_utf8_lossy(&bytes).into_owned()
    })
}

/// Wait for `child`, sending it SIGTERM once `timeout` has passed. Answers
/// its status and whether the deadline came first.
fn wait_bounded(child: &mut Child, timeout: Duration) -> Option<(ExitStatus, bool)> {
    let deadline = Instant::now() + timeout;
    let mut signalled = false;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return Some((status, signalled)),
            Ok(None) => {}
            Err(_) => return None,
        }
        if !signalled && Instant::now() >= deadline {
            signalled = terminate(child);
        }
        thread::sleep(Duration::from_millis(2));
    }
}

#[cfg(unix)]
fn ending_signal(status: &ExitStatus) -> Option<i32> {
    use std::os::unix::process::ExitStatusExt;
    status.signal()
}

#[cfg(not(unix))]
fn ending_signal(_status: &ExitStatus) -> Option<i32> {
    None
}

/// Run one binary with the process environment plus `extra_env`.
///
/// It never fails: a missing binary, a non-zero status and a timeout are all
/// results, because every caller reports them as a row or a hint.
pub fn run_subprocess(
    command: &str,
    args: &[&str],
    timeout: Duration,
    extra_env: &[(&str, &str)],
) -> SubprocessResult {
    let mut builder = Command::new(command);
    builder
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    for (name, value) in extra_env {
        builder.env(name, value);
    }
    let mut child = match builder.spawn() {
        Ok(child) => child,
        Err(error) => {
            let code = node_fs::error_code(&error);
            return SubprocessResult {
                code: 1,
                stderr: format!("spawn {command} {code}"),
                never_started: true,
                not_found: code == "ENOENT",
                ..SubprocessResult::default()
            };
        }
    };
    let stdout = read_all(child.stdout.take());
    let stderr = read_all(child.stderr.take());
    let status = wait_bounded(&mut child, timeout);
    let stdout = stdout.join().unwrap_or_default();
    let stderr = stderr.join().unwrap_or_default();
    let Some((status, overstayed)) = status else {
        return SubprocessResult {
            code: 1,
            stdout,
            stderr,
            ..SubprocessResult::default()
        };
    };
    #[cfg(unix)]
    let (code, timed_out, foreign_signal) = {
        let signal = ending_signal(&status);
        (
            status.code().unwrap_or(1),
            signal.is_some(),
            signal.filter(|_| !overstayed),
        )
    };
    #[cfg(not(unix))]
    let (code, timed_out, foreign_signal) = (
        if overstayed {
            1
        } else {
            status.code().unwrap_or(1)
        },
        overstayed,
        None,
    );
    SubprocessResult {
        code,
        stdout,
        stderr,
        timed_out,
        foreign_signal,
        ..SubprocessResult::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_binary_is_a_result_not_an_error() {
        let result = run_subprocess("apicity-no-such-binary", &[], Duration::from_secs(1), &[]);
        assert!(result.not_found);
        assert_eq!(result.code, 1);
        assert_eq!(result.stderr, "spawn apicity-no-such-binary ENOENT");
    }

    #[cfg(unix)]
    #[test]
    fn output_and_status_come_back() {
        let result = run_subprocess(
            "/bin/sh",
            &["-c", "echo out; echo err >&2; exit 3"],
            Duration::from_secs(5),
            &[],
        );
        assert_eq!(result.code, 3);
        assert_eq!(result.stdout, "out\n");
        assert_eq!(result.stderr, "err\n");
        assert!(!result.timed_out);
    }

    #[cfg(windows)]
    #[test]
    fn output_and_status_come_back() {
        let result = run_subprocess(
            "cmd.exe",
            &["/C", "echo out& echo err 1>&2& exit /b 3"],
            Duration::from_secs(5),
            &[],
        );
        assert_eq!(result.code, 3);
        assert_eq!(result.stdout.trim(), "out");
        assert_eq!(result.stderr.trim(), "err");
        assert!(!result.timed_out);
    }

    #[cfg(unix)]
    #[test]
    fn the_deadline_ends_a_child_that_overstays() {
        let result = run_subprocess(
            "/bin/sh",
            &["-c", "sleep 5"],
            Duration::from_millis(50),
            &[],
        );
        assert!(result.timed_out);
        assert_eq!(result.foreign_signal, None);
        assert_eq!(result.code, 1);
    }

    #[cfg(windows)]
    #[test]
    fn the_deadline_ends_a_child_that_overstays() {
        let result = run_subprocess(
            "ping.exe",
            &["-n", "6", "127.0.0.1"],
            Duration::from_millis(150),
            &[],
        );
        assert!(result.timed_out);
        assert_eq!(result.foreign_signal, None);
        assert_eq!(result.code, 1);
    }

    #[cfg(unix)]
    #[test]
    fn a_signal_from_elsewhere_is_told_apart_from_the_deadline() {
        let result = run_subprocess(
            "/bin/sh",
            &["-c", "kill -9 $$"],
            Duration::from_secs(5),
            &[],
        );
        assert!(result.timed_out);
        assert_eq!(result.foreign_signal, Some(9));
    }
}
