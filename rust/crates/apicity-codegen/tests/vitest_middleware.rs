//! Rate-limiter sliding-window tests ported from `tests/functional/middleware.test.ts`.
//!
//! Uses `RateLimiter::with_manual_clock` so every minute boundary is driven
//! deterministically without waiting real time.

use std::sync::mpsc::{channel, Receiver};
use std::thread;
use std::time::{Duration, Instant};

use apicity::middleware::{Limits, RateLimiter};
use apicity::Result;

/// Dispose the limiter if a test panics mid-scope so blocked worker threads
/// unwind immediately instead of hanging `thread::scope`.
struct DisposeOnDrop<'a>(&'a RateLimiter);

impl Drop for DisposeOnDrop<'_> {
    fn drop(&mut self) {
        self.0.dispose();
    }
}

/// Wait briefly for a worker thread to enter the limiter's queue (returns in
/// microseconds on the happy path; fails loudly instead of hanging on a bug).
fn wait_queued(limiter: &RateLimiter, expected: usize) {
    let deadline = Instant::now() + Duration::from_secs(2);
    while limiter.queued() != expected {
        assert!(
            Instant::now() < deadline,
            "expected limiter.queued() == {expected}, still {}",
            limiter.queued()
        );
        thread::yield_now();
    }
    limiter.settle();
}

/// Receive a completed call result that must already be ready (returns in
/// microseconds on the happy path; fails cleanly if a bug left the caller
/// stuck waiting).
fn recv_ready<T>(rx: &Receiver<Result<T>>, label: &str) -> Result<T> {
    rx.recv_timeout(Duration::from_secs(2))
        .unwrap_or_else(|err| panic!("expected {label} to complete after window slid: {err}"))
}

/// Mirrors `tests/functional/middleware.test.ts`:
/// `kimicoding middleware > rate limiting > reschedules rpm drain after a concurrency release`
/// and `fireworks middleware > rate limiting > reschedules rpm drain after a concurrency release`.
#[test]
fn a_place_freed_by_concurrency_waits_for_the_minute_to_slide() {
    let limiter = RateLimiter::with_manual_clock(Limits {
        per_minute: Some(1),
        at_once: Some(1),
        max_wait: Duration::from_secs(120),
    });

    thread::scope(|scope| {
        let _cleanup = DisposeOnDrop(&limiter);
        let limiter = &limiter;

        let (started1_tx, started1_rx) = channel();
        let (release1_tx, release1_rx) = channel();
        let p1 = scope.spawn(move || {
            limiter.run(|| {
                started1_tx.send(()).expect("notify first started");
                release1_rx.recv().expect("wait to release first");
                Ok("first")
            })
        });
        started1_rx
            .recv_timeout(Duration::from_secs(2))
            .expect("first call started");
        limiter.advance_clock(Duration::from_millis(1));

        let (done2_tx, done2_rx) = channel();
        let p2 = scope.spawn(move || {
            let result = limiter.run(|| Ok("next"));
            let _ = done2_tx.send(result);
        });
        wait_queued(limiter, 1);
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!((limiter.active(), limiter.queued()), (1, 1));

        // Release concurrency slot while the 1-rpm minute is still full.
        release1_tx.send(()).expect("release first");
        assert_eq!(p1.join().expect("first thread").expect("first ok"), "first");
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.active(), 0);
        assert_eq!(limiter.queued(), 1);
        assert!(
            done2_rx.try_recv().is_err(),
            "second call must not take the freed concurrency slot while the minute is full"
        );

        // 1ms before the 60,000ms minute ends (t = 59,999ms), the call still waits.
        limiter.advance_clock(Duration::from_millis(59_996));
        assert_eq!(limiter.queued(), 1);
        assert!(
            done2_rx.try_recv().is_err(),
            "second call must not run before the full minute elapses"
        );

        // Once the minute slides (t = 60,000ms), the queued call runs and resolves.
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 0);
        assert_eq!(
            recv_ready(&done2_rx, "second call").expect("next ok"),
            "next"
        );
        p2.join().expect("second thread");
        assert_eq!((limiter.active(), limiter.queued()), (0, 0));
    });
}

/// Mirrors `tests/functional/middleware.test.ts`:
/// `kimicoding middleware > rate limiting > drains queued requests after the rpm window slides`
/// and `fireworks middleware > rate limiting > drains queued requests after the rpm window slides`.
#[test]
fn queued_calls_drain_one_by_one_as_the_minute_slides() {
    let limiter = RateLimiter::with_manual_clock(Limits {
        per_minute: Some(1),
        at_once: None,
        max_wait: Duration::from_secs(180),
    });

    assert_eq!(limiter.run(|| Ok("ok")).expect("first ok"), "ok");
    assert_eq!((limiter.active(), limiter.queued()), (0, 0));

    thread::scope(|scope| {
        let _cleanup = DisposeOnDrop(&limiter);
        let limiter = &limiter;

        let (done2_tx, done2_rx) = channel();
        let p2 = scope.spawn(move || {
            let result = limiter.run(|| Ok("ok"));
            let _ = done2_tx.send(result);
        });
        wait_queued(limiter, 1);

        let (done3_tx, done3_rx) = channel();
        let p3 = scope.spawn(move || {
            let result = limiter.run(|| Ok("ok"));
            let _ = done3_tx.send(result);
        });
        wait_queued(limiter, 2);

        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 2);
        assert!(done2_rx.try_recv().is_err());
        assert!(done3_rx.try_recv().is_err());

        // 1ms before the first minute ends (t = 59,999ms), both calls still wait.
        limiter.advance_clock(Duration::from_millis(59_998));
        assert_eq!(limiter.queued(), 2);
        assert!(done2_rx.try_recv().is_err());
        assert!(done3_rx.try_recv().is_err());

        // First window slide (t = 60,000ms): exactly one waiting call (p2) drains.
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 1);
        assert_eq!(
            recv_ready(&done2_rx, "second call").expect("second ok"),
            "ok"
        );
        p2.join().expect("second thread");
        limiter.settle();
        assert_eq!(limiter.queued(), 1);
        assert_eq!(limiter.active(), 0);
        assert!(
            done3_rx.try_recv().is_err(),
            "third call must still wait after the first window slide lets only one call in"
        );

        // 1ms before the second minute ends (t = 119,999ms), p3 still waits.
        limiter.advance_clock(Duration::from_millis(59_999));
        assert_eq!(limiter.queued(), 1);
        assert!(done3_rx.try_recv().is_err());

        // Second window slide (t = 120,000ms): p3 drains and the queue empties.
        limiter.advance_clock(Duration::from_millis(1));
        assert_eq!(limiter.queued(), 0);
        assert_eq!(recv_ready(&done3_rx, "third call").expect("third ok"), "ok");
        p3.join().expect("third thread");
        assert_eq!((limiter.active(), limiter.queued()), (0, 0));
    });
}
