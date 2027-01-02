//! `apicity-test`: the test suite, run by Rust.
//!
//! `vectors` replays the golden request vectors the TypeScript oracle wrote
//! (`rust/spec/vectors`) against `apicity-core` and reports every request
//! that differs by a byte.

mod bench;
mod bench_library;
mod compare;
mod gate;
mod helpers;
mod ledger;
mod load;
mod markers;
mod outcome;
mod recordings;
mod sessions;
mod silence;
mod suite;
mod vectors;

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Instant;

/// What one suite found.
#[derive(Debug, Default)]
pub struct Tally {
    pub passed: usize,
    pub failed: usize,
    pub skipped: usize,
    pub failures: Vec<String>,
    /// How many were skipped, by why.
    pub reasons: BTreeMap<&'static str, usize>,
}

impl Tally {
    pub fn pass(&mut self) {
        self.passed += 1;
    }

    pub fn skip(&mut self, reason: &'static str) {
        self.skipped += 1;
        *self.reasons.entry(reason).or_default() += 1;
    }

    pub fn fail(&mut self, message: String) {
        self.failed += 1;
        self.failures.push(message);
    }

    pub fn merge(&mut self, other: Tally) {
        self.passed += other.passed;
        self.failed += other.failed;
        self.skipped += other.skipped;
        self.failures.extend(other.failures);
        for (reason, count) in other.reasons {
            *self.reasons.entry(reason).or_default() += count;
        }
    }
}

struct Options {
    command: String,
    root: PathBuf,
    providers: Vec<String>,
    modules: Vec<String>,
    verbose: bool,
    max_failures: usize,
    rounds: usize,
    json: bool,
    check: bool,
    status: bool,
    write: bool,
    no_open: bool,
}

fn default_root() -> PathBuf {
    // The workspace root is two directories above this crate.
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    manifest
        .parent()
        .and_then(|crates| crates.parent())
        .map(PathBuf::from)
        .unwrap_or(manifest)
}

fn parse_options() -> Result<Options, String> {
    let mut options = Options {
        command: "all".to_string(),
        root: default_root(),
        providers: Vec::new(),
        modules: Vec::new(),
        verbose: false,
        max_failures: 20,
        rounds: 20,
        json: false,
        check: false,
        status: false,
        write: false,
        no_open: false,
    };
    let mut args = std::env::args().skip(1);
    let mut positional = 0;
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--root" => {
                options.root = PathBuf::from(args.next().ok_or("--root needs a path")?);
            }
            "--provider" => {
                options
                    .providers
                    .push(args.next().ok_or("--provider needs a name")?);
            }
            "--module" => {
                let name = args.next().ok_or("--module needs core, cost or har")?;
                if !matches!(name.as_str(), "core" | "cost" | "har") {
                    return Err(format!("unknown module {name}"));
                }
                options.modules.push(name);
            }
            "--verbose" | "-v" => options.verbose = true,
            "--max-failures" => {
                let value = args.next().ok_or("--max-failures needs a number")?;
                options.max_failures = value.parse().map_err(|_| "bad --max-failures")?;
            }
            "--rounds" => {
                let value = args.next().ok_or("--rounds needs a number")?;
                options.rounds = value.parse().map_err(|_| "bad --rounds")?;
            }
            "--json" => options.json = true,
            "--check" => options.check = true,
            "--status" => options.status = true,
            "--write" => options.write = true,
            "--no-open" => options.no_open = true,
            other if other.starts_with('-') => return Err(format!("unknown flag {other}")),
            other => {
                if positional == 0 {
                    options.command = other.to_string();
                }
                positional += 1;
            }
        }
    }
    if !options.modules.is_empty() && options.command != "suite" {
        return Err("--module only applies to suite".into());
    }
    Ok(options)
}

fn elapsed(start: Instant) -> String {
    format!("{:.3} s", start.elapsed().as_secs_f64())
}

fn report(name: &str, tally: &Tally, max_failures: usize, timing: &str) {
    for failure in tally.failures.iter().take(max_failures) {
        eprintln!("FAIL {failure}");
    }
    if tally.failures.len() > max_failures {
        eprintln!("… {} more failures", tally.failures.len() - max_failures);
    }
    println!(
        "{name}: {} passed, {} failed, {} skipped ({timing})",
        tally.passed, tally.failed, tally.skipped
    );
    for (reason, count) in &tally.reasons {
        println!("  skipped {count}: {reason}");
    }
}

fn main() -> ExitCode {
    let options = match parse_options() {
        Ok(options) => options,
        Err(message) => {
            eprintln!("apicity-test: {message}");
            return ExitCode::from(2);
        }
    };
    let total = Instant::now();
    if options.command == "ledger" {
        let modes =
            usize::from(options.check) + usize::from(options.status) + usize::from(options.write);
        if modes > 1 {
            eprintln!("apicity-test ledger: pass at most one of --check, --status, --write");
            return ExitCode::from(2);
        }
        let mode = if options.status {
            ledger::Mode::Status
        } else if options.write {
            ledger::Mode::Write
        } else {
            ledger::Mode::Check
        };
        return match ledger::run(&options.root, mode, options.no_open, options.max_failures) {
            Ok(true) => ExitCode::SUCCESS,
            Ok(false) => ExitCode::from(1),
            Err(message) => {
                eprintln!("apicity-test ledger: {message}");
                ExitCode::from(2)
            }
        };
    }
    let catalog = match load::load_catalog(&options.root.join("spec")) {
        Ok(catalog) => catalog,
        Err(message) => {
            eprintln!("apicity-test: {message}");
            return ExitCode::from(2);
        }
    };
    let benched = match options.command.as_str() {
        "bench" => Some(bench::run(
            &catalog,
            &options.root.join("spec/vectors"),
            &options.providers,
            options.rounds,
            options.json,
        )),
        "bench-library" => {
            let spec = options.root.join("spec");
            Some(bench_library::run(&spec, options.rounds, options.json))
        }
        _ => None,
    };
    match benched {
        Some(Ok(())) => return ExitCode::SUCCESS,
        Some(Err(message)) => {
            eprintln!("apicity-test: {message}");
            return ExitCode::from(2);
        }
        None => {}
    }
    let limit = options.max_failures;
    let mut failed = 0;
    if matches!(options.command.as_str(), "vectors" | "all") {
        let start = Instant::now();
        let tallies = vectors::run(
            &catalog,
            &options.root.join("spec/vectors"),
            &options.providers,
            options.verbose,
        );
        // The same pass checks both sides of a call and fills all five
        // tallies. These times overlap completely.
        let pass = format!("shared vector pass {}", elapsed(start));
        report("request vectors", &tallies.requests, limit, &pass);
        report("response vectors", &tallies.responses, limit, &pass);
        report("refusal vectors", &tallies.refusals, limit, &pass);
        report("silence vectors", &tallies.silences, limit, &pass);
        report("pay gate vectors", &tallies.gates, limit, &pass);
        failed += tallies.failed();
        let start = Instant::now();
        let tally = helpers::run(&catalog, &options.root.join("spec"), &options.providers);
        report("helper vectors", &tally, limit, &elapsed(start));
        failed += tally.failed;
    }
    if matches!(options.command.as_str(), "sessions" | "all") {
        let start = Instant::now();
        let tally = sessions::run(&options.root.join("spec/sessions"), &options.providers);
        report("WebSocket sessions", &tally, limit, &elapsed(start));
        failed += tally.failed;
    }
    if matches!(options.command.as_str(), "recordings" | "all") {
        let start = Instant::now();
        let tallies = recordings::run(
            &catalog,
            &options.root.join("spec/traces"),
            &recordings::repo_of(&options.root),
            &options.providers,
            options.verbose,
        );
        report("recorded calls", &tallies.calls, limit, &elapsed(start));
        println!(
            "  from {} test files, using {} recordings",
            tallies.files.len(),
            tallies.recordings.len()
        );
        failed += tallies.calls.failed;
    }
    if matches!(options.command.as_str(), "suite" | "all") {
        let start = Instant::now();
        match suite::run(&options.root, &options.providers, &options.modules) {
            Ok((tally, files)) => {
                report("Vitest cases", &tally, limit, &elapsed(start));
                println!("  from {files} test files");
                failed += tally.failed;
            }
            Err(message) => {
                eprintln!("apicity-test suite: {message}");
                return ExitCode::from(2);
            }
        }
    }
    if options.command == "all" {
        println!("all: {}", elapsed(total));
    }
    if failed > 0 {
        ExitCode::from(1)
    } else {
        ExitCode::SUCCESS
    }
}
