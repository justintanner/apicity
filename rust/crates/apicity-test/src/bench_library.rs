//! In-process throughput of the two libraries beside the clients: what a
//! call costs, and a recording without its secrets.
//!
//! The cases are inputs of their golden vectors, so
//! `rust/bench/library.mjs` can time the TypeScript packages and the
//! generated JavaScript on the same ones.

use std::hint::black_box;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use apicity_cost::types::EstimateRequest;
use serde_json::{json, Value};

use crate::load::read_lines;

/// One call, ready to be made again and again; whether it answered.
type Case = Box<dyn Fn() -> bool>;

/// One kind of work: calls of one function with the inputs of its vectors.
struct Work {
    name: &'static str,
    /// The files under `spec` whose names start like this.
    vectors: (&'static str, &'static str),
    function: &'static str,
    /// Make a call ready, which the clock does not see.
    ready: fn(Value) -> Case,
}

const WORKS: [Work; 2] = [
    Work {
        name: "estimate what a call costs",
        vectors: ("cost/vectors", "estimate-"),
        function: "computeEstimate",
        ready: estimate,
    },
    Work {
        name: "read a recording and scrub it",
        vectors: ("har/vectors", "scrub-hars"),
        function: "scrubHar",
        ready: read_and_scrub,
    },
];

fn estimate(input: Value) -> Case {
    let request = serde_json::from_value::<EstimateRequest>(input).ok();
    Box::new(move || {
        let request = request.as_ref();
        request.is_some_and(|request| black_box(apicity_cost::compute_estimate(request)).is_ok())
    })
}

/// The text is read each time: scrubbing changes the recording in place.
fn read_and_scrub(input: Value) -> Case {
    let text = input.to_string();
    Box::new(move || {
        let Ok(input) = serde_json::from_str::<Value>(&text) else {
            return false;
        };
        black_box(apicity_har::named::call("scrubHar", &input)).is_ok()
    })
}

fn files_of(spec: &Path, (folder, start): (&str, &str)) -> Result<Vec<PathBuf>, String> {
    let folder = spec.join(folder);
    let entries = std::fs::read_dir(&folder).map_err(|e| format!("{}: {e}", folder.display()))?;
    let named = |path: &PathBuf| {
        let name = path.file_name().and_then(|name| name.to_str());
        name.is_some_and(|name| name.starts_with(start))
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(named)
        .collect();
    files.sort();
    Ok(files)
}

/// The inputs of the vectors that came back with an answer.
fn cases_of(spec: &Path, work: &Work) -> Result<Vec<Case>, String> {
    let mut cases = Vec::new();
    for file in files_of(spec, work.vectors)? {
        for mut vector in read_lines(&file)? {
            if vector["fn"] != work.function || vector.get("out").is_none() {
                continue;
            }
            cases.push((work.ready)(vector["in"].take()));
        }
    }
    Ok(cases)
}

fn time(cases: &[Case], rounds: usize) -> (usize, Duration) {
    let started = Instant::now();
    let answered = |_| cases.iter().filter(|case| case()).count();
    ((0..rounds).map(answered).sum(), started.elapsed())
}

/// Time the libraries over the vectors in `spec` and print the figures.
pub fn run(spec: &Path, rounds: usize, as_json: bool) -> Result<(), String> {
    let mut timings = Vec::new();
    for work in &WORKS {
        let cases = cases_of(spec, work)?;
        // One untimed round, as `bench` does.
        time(&cases, 1);
        let (calls, elapsed) = time(&cases, rounds);
        timings.push(json!({
            "name": work.name,
            "cases": cases.len(),
            "calls": calls,
            "milliseconds": elapsed.as_secs_f64() * 1000.0,
            "nanosPerCall": elapsed.as_nanos() as f64 / calls.max(1) as f64,
        }));
    }
    if as_json {
        println!(
            "{}",
            json!({ "runtime": "rust", "rounds": rounds, "timings": timings })
        );
        return Ok(());
    }
    for timing in &timings {
        println!(
            "{}: {} cases, {:.0} ns a call",
            timing["name"].as_str().unwrap_or_default(),
            timing["cases"],
            timing["nanosPerCall"].as_f64().unwrap_or_default(),
        );
    }
    Ok(())
}
