//! One integration binary. Add a sibling file and declare its module here.
//! Unix suites use a static Oracle::new(module_path!()) so concurrent tests
//! and their worker threads always use the answer file of the calling suite.
//! Run just one suite with `cargo test --release -p apicity-cli --test cli -- grammar::`.

#[cfg(unix)]
#[path = "../common/mod.rs"]
mod common;

mod agents;
mod answers;
mod calls;
mod credentials;
mod discovery;
mod every_endpoint;
mod foundations;
mod frontier;
mod grammar;
mod har;
mod har_cost;
mod har_report;
mod https;
mod media;
mod odd_requests;
mod oracle_batch;
mod paygate;
mod stdout;
mod uploads;
mod vitest_credentials;
mod vitest_discovery;
mod vitest_har;
mod windows;
