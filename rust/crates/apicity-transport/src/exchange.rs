//! One request and its answer, as they happen.
//!
//! The provider packages give every request a timer, and they do not agree
//! on what it covers: most stop it when the answer's status and headers
//! arrive, so a long stream is never cut off; a few keep it until the body
//! is read. `ureq` has one deadline for the whole exchange. The request
//! therefore runs on a worker thread, and the caller waits for the head, and
//! for each stretch of the body, only as long as the package's timer would.
//!
//! `ureq` decodes a gzip body itself. Two things differ from `fetch` for
//! that: the answer's `content-encoding` and `content-length` are gone, so a
//! recording lacks them, and a gzip stream cut short ends the read where
//! `fetch` hands over what it has.

use std::io::{ErrorKind, Read};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use apicity_core::{HttpResponse, PreparedRequest, Timer};

use crate::environment::now_ms;
use crate::fetch::{head_of, send_once, Refused};
use crate::redirect::{follow, NotFollowed};
use crate::wire::Outgoing;

/// How long one request may take.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(crate) struct SendPlan {
    /// `None` is no timer at all.
    timeout: Option<Duration>,
    /// Whether the timer runs until the body is read. The others stop when
    /// the status and headers are in.
    covers_body: bool,
}

/// A timer's length. JavaScript has none shorter than a millisecond; one too
/// long to count is none.
fn length_of(timer: &Timer) -> Option<Duration> {
    Duration::try_from_secs_f64(timer.ms.max(1.0) / 1000.0).ok()
}

impl SendPlan {
    /// The plan of a request that leaves `elapsed` after the call's first,
    /// on the timer its package gives it.
    pub fn new(timer: Option<Timer>, elapsed: Duration) -> Self {
        let Some(timer) = timer else {
            return Self::default();
        };
        let used = if timer.shared {
            elapsed
        } else {
            Duration::ZERO
        };
        Self {
            timeout: length_of(&timer).map(|length| length.saturating_sub(used)),
            covers_body: timer.whole,
        }
    }
}

/// Why a request got no answer, or not all of it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SendFailure {
    /// The request is one `fetch` does not send.
    Refused(Refused),
    /// No answer arrived: refused, reset, unresolved. `fetch failed`.
    NoAnswer,
    /// The timer ran out, before the head or in the body.
    TimedOut,
    /// The answer broke off while its body was read.
    Terminated,
}

impl From<NotFollowed> for SendFailure {
    fn from(_: NotFollowed) -> Self {
        Self::NoAnswer
    }
}

/// One request and what came of it.
#[derive(Debug, Clone)]
pub struct Exchange<'a> {
    /// What the call asked for.
    pub request: &'a PreparedRequest,
    /// The same as it went out, before any redirect.
    pub sent: Arc<Outgoing>,
    /// When it left, in milliseconds since the epoch.
    pub started_ms: i64,
    /// How long the head of the answer took, or the failure before one.
    pub elapsed: Duration,
    /// The answer, or why there is none. Its body holds what was read of it,
    /// which is nothing when nobody needed it.
    pub answer: Result<HttpResponse, SendFailure>,
    /// Why the body ends early, when it does.
    pub cut: Option<SendFailure>,
}

/// How many stretches of a body may wait for a caller that is slower than
/// the network, and how long each can be.
const STRETCHES_AHEAD: usize = 16;
const STRETCH: usize = 64 * 1024;

/// What the worker reports, in this order. A failure is the last report.
enum Progress {
    Head(HttpResponse),
    Stretch(Vec<u8>),
    End,
}

type Report = Result<Progress, SendFailure>;

/// The part of an answer that is still to come.
pub(crate) struct Arriving {
    /// `None` once the last report is in.
    reports: Option<Receiver<Report>>,
    /// When the caller stops waiting.
    deadline: Option<Instant>,
}

/// The next report, or that `deadline` has passed. A worker that went away
/// without a word counts as no answer.
fn next_report(reports: &Receiver<Report>, deadline: Option<Instant>) -> Report {
    let Some(deadline) = deadline else {
        return reports.recv().unwrap_or(Err(SendFailure::NoAnswer));
    };
    let left = deadline.saturating_duration_since(Instant::now());
    reports.recv_timeout(left).unwrap_or_else(|error| {
        Err(match error {
            RecvTimeoutError::Timeout => SendFailure::TimedOut,
            RecvTimeoutError::Disconnected => SendFailure::NoAnswer,
        })
    })
}

impl Arriving {
    /// The next report. After the last one, that the answer has ended.
    fn next(&mut self) -> Report {
        let Some(reports) = &self.reports else {
            return Ok(Progress::End);
        };
        let report = next_report(reports, self.deadline);
        if matches!(report, Ok(Progress::End) | Err(_)) {
            self.reports = None;
        }
        report
    }

    /// The status and headers, or why there are none.
    fn head(&mut self) -> Result<HttpResponse, SendFailure> {
        match self.next()? {
            Progress::Head(head) => Ok(head),
            Progress::Stretch(_) | Progress::End => Err(SendFailure::NoAnswer),
        }
    }

    /// Wait for the rest without a timer.
    pub fn stop_timer(&mut self) {
        self.deadline = None;
    }
}

impl Exchange<'_> {
    /// Why there is no answer, or not all of it.
    pub fn failure(&self) -> Option<&SendFailure> {
        self.answer.as_ref().err().or(self.cut.as_ref())
    }

    /// Read the next stretch of the body and answer it. `None` is the end of
    /// it, or where it breaks off: then `cut` says why.
    pub(crate) fn read_on(&mut self, arriving: &mut Arriving) -> Option<&[u8]> {
        let body = &mut self.answer.as_mut().ok()?.body;
        match arriving.next() {
            Ok(Progress::Stretch(bytes)) => {
                let start = body.len();
                body.extend_from_slice(&bytes);
                Some(&body[start..])
            }
            Ok(Progress::Head(_) | Progress::End) => None,
            Err(failure) => {
                self.cut = Some(failure);
                None
            }
        }
    }

    /// Read what is left of the body.
    pub(crate) fn read_rest(&mut self, arriving: &mut Arriving) {
        while self.read_on(arriving).is_some() {}
    }
}

/// The next stretch of the body, its end, or that the connection broke.
fn next_stretch(body: &mut impl Read) -> Report {
    let mut bytes = vec![0; STRETCH];
    loop {
        match body.read(&mut bytes) {
            Ok(0) => return Ok(Progress::End),
            Ok(length) => {
                bytes.truncate(length);
                return Ok(Progress::Stretch(bytes));
            }
            Err(error) if error.kind() == ErrorKind::Interrupted => {}
            Err(_) => return Err(SendFailure::Terminated),
        }
    }
}

/// The worker: send the request, then report the answer as it arrives, until
/// it ends or nobody listens any more.
fn work(agent: &ureq::Agent, outgoing: &Outgoing, report: &SyncSender<Report>) {
    let send = |sent: &Outgoing| send_once(agent, sent, None).map_err(|_| SendFailure::NoAnswer);
    let response = match follow(outgoing, send) {
        Ok(response) => response,
        Err(failure) => {
            let _ = report.send(Err(failure));
            return;
        }
    };
    let mut next = Ok(Progress::Head(head_of(&response)));
    let mut body = response.into_reader();
    loop {
        let is_last = matches!(next, Ok(Progress::End) | Err(_));
        if report.send(next).is_err() || is_last {
            return;
        }
        next = next_stretch(&mut body);
    }
}

/// Start a worker on the request and wait for the head of its answer.
///
/// The worker is not joined. One whose caller has stopped listening ends when
/// the server next says something, or has been silent for too long.
fn send(
    agent: &ureq::Agent,
    sent: &Arc<Outgoing>,
    plan: &SendPlan,
) -> (Result<HttpResponse, SendFailure>, Arriving) {
    let deadline = plan
        .timeout
        .and_then(|length| Instant::now().checked_add(length));
    let (report, reports) = sync_channel(STRETCHES_AHEAD);
    let (agent, sent) = (agent.clone(), Arc::clone(sent));
    thread::spawn(move || work(&agent, &sent, &report));
    let mut arriving = Arriving {
        reports: Some(reports),
        deadline,
    };
    let head = arriving.head();
    if !plan.covers_body {
        arriving.stop_timer();
    }
    (head, arriving)
}

/// Send `request`, once it is due, and wait for the head of its answer. An
/// error is a request that could not even be written down.
pub(crate) fn open<'a>(
    agent: &ureq::Agent,
    request: &'a PreparedRequest,
    plan: &SendPlan,
) -> apicity_core::Result<(Exchange<'a>, Arriving)> {
    let sent = Arc::new(Outgoing::new(request)?);
    // A call that asks again until its work is done waits before it does.
    thread::sleep(Duration::from_millis(request.wait_ms));
    let started_ms = now_ms();
    let started = Instant::now();
    let nothing = Arriving {
        reports: None,
        deadline: None,
    };
    let (answer, arriving) = match sent.refusal() {
        Some(refused) => (Err(SendFailure::Refused(refused)), nothing),
        None => send(agent, &sent, plan),
    };
    let exchange = Exchange {
        request,
        sent,
        started_ms,
        elapsed: started.elapsed(),
        answer,
        cut: None,
    };
    Ok((exchange, arriving))
}

/// Send `request` without a timer and read its whole answer.
pub(crate) fn whole<'a>(
    agent: &ureq::Agent,
    request: &'a PreparedRequest,
) -> apicity_core::Result<Exchange<'a>> {
    let (mut exchange, mut arriving) = open(agent, request, &SendPlan::default())?;
    exchange.read_rest(&mut arriving);
    match exchange.failure() {
        Some(failure) => Err(failure.into()),
        None => Ok(exchange),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn left(ms: f64, shared: bool) -> Option<Duration> {
        let timer = Timer {
            ms,
            whole: false,
            shared,
            optional_with_signal: false,
        };
        SendPlan::new(Some(timer), Duration::from_secs(2)).timeout
    }

    #[test]
    fn only_a_shared_timer_runs_on() {
        assert_eq!(left(5000.0, true), Some(Duration::from_secs(3)));
        assert_eq!(left(1000.0, true), Some(Duration::ZERO));
        assert_eq!(left(5000.0, false), Some(Duration::from_secs(5)));
    }

    #[test]
    fn a_timer_can_be_too_short_or_too_long_to_count() {
        assert_eq!(left(0.2, false), Some(Duration::from_millis(1)));
        assert_eq!(left(1e300, false), None);
        assert_eq!(SendPlan::new(None, Duration::ZERO), SendPlan::default());
    }
}
