//! Both CLIs on thousands of calls.
//!
//! The TypeScript side is a few Node processes that each run a long list of
//! cases (see [`oracle`]); the Rust CLI runs once per case, as a real
//! process. Each Node process and each Rust worker has a server of its own
//! that is told which case is running, so it can give that case's answer and
//! its requests can be told apart.
//!
//! [`oracle`]: super::oracle

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

use super::calls::{judge, requests_text, settled, CallOutcome};
use super::oracle::{run_in_one_process, Oracle};
use super::server::{Answer, Seen, Server};
use super::{assert_no_reports, require_network_jail, run_in, workers, Case, Cli, Sandbox};

/// One call of a sweep.
#[derive(Clone)]
pub struct Swept {
    pub case: Case,
    pub answer: Answer,
    /// Request headers of which only the presence is compared.
    pub loose_headers: &'static [&'static str],
}

impl Swept {
    pub fn server_key(&self) -> String {
        let base = self.answer.fingerprint();
        if self.loose_headers.is_empty() {
            base
        } else {
            format!("{base}|loose={}", self.loose_headers.join(","))
        }
    }
}

/// The path that tells a sweep's server which case comes next.
const MARK: &str = "/__case__/";

fn marked(seen: &Seen) -> Option<usize> {
    seen.path().strip_prefix(MARK)?.parse().ok()
}

/// A server that answers for whichever of `calls` is running.
struct SweepServer {
    server: Server,
    current: Arc<AtomicUsize>,
}

impl SweepServer {
    fn start(answers: Vec<Answer>) -> Self {
        let current = Arc::new(AtomicUsize::new(0));
        let running = current.clone();
        let server = Server::start(Arc::new(move |seen: &Seen| match marked(seen) {
            Some(index) => {
                running.store(index, Ordering::SeqCst);
                Answer::new(200, "", b"")
            }
            None => answers[running.load(Ordering::SeqCst)].clone(),
        }));
        Self { server, current }
    }
}

/// The requests between one mark and the next, by case.
fn split_at_marks(seen: Vec<Seen>, count: usize) -> Vec<Vec<Seen>> {
    let mut by_case: Vec<Vec<Seen>> = vec![Vec::new(); count];
    let mut current = 0;
    for request in seen {
        match marked(&request) {
            Some(index) => current = index,
            None => by_case[current].push(request),
        }
    }
    by_case
}

fn typescript_list(calls: &[Swept]) -> Vec<CallOutcome> {
    let sweep = SweepServer::start(calls.iter().map(|call| call.answer.clone()).collect());
    let origin = sweep.server.origin();
    let sandboxes: Vec<Sandbox> = calls
        .iter()
        .map(|_| Sandbox::with_server(&origin))
        .collect();
    let cases: Vec<Case> = calls.iter().map(|call| call.case.clone()).collect();
    let outcomes = run_in_one_process(&cases, &sandboxes, |index| {
        Some(format!("{origin}{MARK}{index}"))
    });
    let requests = split_at_marks(sweep.server.take_seen(), calls.len());
    outcomes
        .into_iter()
        .zip(requests)
        .zip(calls.iter().zip(&sandboxes))
        .map(|((outcome, seen), (call, sandbox))| {
            settled(outcome, &requests_text(&seen, call.loose_headers), sandbox)
        })
        .collect()
}

pub fn run_live_typescript_sweep(calls: &[Swept]) -> Vec<CallOutcome> {
    let size = calls.len().div_ceil(workers()).max(1);
    thread::scope(|scope| {
        let handles: Vec<_> = calls
            .chunks(size)
            .map(|chunk| scope.spawn(move || typescript_list(chunk)))
            .collect();
        handles
            .into_iter()
            .flat_map(|handle| handle.join().expect("a batch run must finish"))
            .collect()
    })
}

fn rust_outcome(sweep: &SweepServer, index: usize, call: &Swept) -> CallOutcome {
    sweep.current.store(index, Ordering::SeqCst);
    let sandbox = Sandbox::with_server(&sweep.server.origin());
    let outcome = run_in(Cli::Rust, &call.case, &sandbox);
    let requests = requests_text(&sweep.server.take_seen(), call.loose_headers);
    settled(outcome, &requests, &sandbox)
}

/// Run the Rust CLI on every call, one server per worker, and report what
/// differs from `expected`.
fn differences(calls: &[Swept], expected: &[CallOutcome]) -> Vec<(usize, String)> {
    let answers: Vec<Answer> = calls.iter().map(|call| call.answer.clone()).collect();
    let next = AtomicUsize::new(0);
    let reports: Mutex<Vec<(usize, String)>> = Mutex::new(Vec::new());
    thread::scope(|scope| {
        for _ in 0..workers() {
            scope.spawn(|| {
                let sweep = SweepServer::start(answers.clone());
                loop {
                    let index = next.fetch_add(1, Ordering::SeqCst);
                    let Some(call) = calls.get(index) else {
                        return;
                    };
                    let rust = rust_outcome(&sweep, index, call);
                    if let Some(report) = judge(&call.case, &expected[index], &rust) {
                        reports.lock().unwrap().push((index, report));
                    }
                }
            });
        }
    });
    let mut reports = reports.into_inner().unwrap();
    reports.sort_by_key(|(index, _)| *index);
    reports
}

impl Oracle {
    /// Every call the two CLIs do not agree on, with what differs.
    pub fn swept_differences(&self, calls: &[Swept]) -> Vec<(usize, String)> {
        assert!(!calls.is_empty(), "a sweep needs calls");
        require_network_jail();
        differences(calls, &self.typescript_sweep(calls))
    }

    /// Both CLIs must do the same with every call.
    pub fn assert_same_sweep(&self, what: &str, calls: Vec<Swept>) {
        self.assert_same_sweep_except(what, calls, &[]);
    }

    /// The same, except for the endpoints in `known`, given as provider and dot
    /// path. Those must still differ: one that no longer does comes off the list.
    pub fn assert_same_sweep_except(&self, what: &str, calls: Vec<Swept>, known: &[(&str, &str)]) {
        let calls_endpoint = |index: usize, (provider, dot_path): (&str, &str)| {
            let args = &calls[index].case.args;
            args[0] == provider && args[1] == dot_path
        };
        let (expected, unexpected): (Vec<_>, Vec<_>) = self
            .swept_differences(&calls)
            .into_iter()
            .partition(|(index, _)| {
                known
                    .iter()
                    .any(|endpoint| calls_endpoint(*index, *endpoint))
            });
        let still_differs = |endpoint| {
            expected
                .iter()
                .any(|(index, _)| calls_endpoint(*index, endpoint))
        };
        let agreed = known.iter().filter(|endpoint| !still_differs(**endpoint));
        let reports = unexpected.into_iter().map(|(_, report)| report);
        let stale = agreed.map(|(provider, path)| format!("{provider} {path} no longer differs"));
        assert_no_reports(what, calls.len(), reports.chain(stale).collect());
    }
}
