//! The TypeScript CLI asked many questions in one Node process.
//!
//! Starting Node takes longer than answering a discovery command, so the
//! tests that compare thousands of answers hand Node the whole list. The
//! Rust CLI still runs once per case, as a real process.

use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;

use serde_json::{json, Value};

use super::crash::as_reported;
use super::shapes;
use super::{
    assert_no_reports, check_all, describe_difference, environment, jail, node, oracle_script, run,
    take_turn, workers, write_case_files, Case, Cli, Outcome, Sandbox,
};

fn batch_script() -> &'static Path {
    Path::new(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/common/oracle_batch.mjs"
    ))
}

fn case_json(case: &Case, sandbox: &Sandbox, mark: Option<String>) -> Value {
    let args: Vec<String> = case.args.iter().map(|arg| sandbox.expand(arg)).collect();
    let env: serde_json::Map<String, Value> = environment(case, sandbox)
        .into_iter()
        .map(|(name, value)| (name, Value::String(value)))
        .collect();
    json!({
        "args": args,
        "env": env,
        "cwd": sandbox.work(),
        "stdin": case.stdin.as_ref().map(|bytes| String::from_utf8_lossy(bytes).into_owned()),
        "tty": case.tty,
        "mark": mark,
    })
}

fn outcome_of(answer: &Value, sandbox: &Sandbox) -> Outcome {
    let text = |key: &str| sandbox.normalise(answer[key].as_str().unwrap_or_default());
    Outcome {
        stdout: text("stdout"),
        stderr: shapes::without_node_notes(&text("stderr")),
        code: answer["code"].as_i64().unwrap_or(-1) as i32,
    }
}

/// Run a list of cases through one Node process, in order.
fn run_list(cases: &[Case]) -> Vec<Outcome> {
    let sandboxes: Vec<Sandbox> = cases.iter().map(|_| Sandbox::new()).collect();
    run_in_one_process(cases, &sandboxes, |_| None)
}

/// Run a list of cases through one Node process, in order, each in its own
/// sandbox. `mark` is a URL to request just before a case starts.
pub fn run_in_one_process(
    cases: &[Case],
    sandboxes: &[Sandbox],
    mark: impl Fn(usize) -> Option<String>,
) -> Vec<Outcome> {
    let list: Vec<Value> = cases
        .iter()
        .zip(sandboxes)
        .enumerate()
        .map(|(index, (case, sandbox))| {
            write_case_files(case, sandbox);
            case_json(case, sandbox, mark(index))
        })
        .collect();
    let home = Sandbox::new();
    let cases_path = home.root.join("cases.json");
    std::fs::write(&cases_path, Value::Array(list).to_string()).expect("the case list is writable");
    let main = oracle_script().with_file_name("main.js");
    let mut words: Vec<std::ffi::OsString> = Vec::new();
    words.extend(jail().unwrap_or_default().iter().map(|word| word.into()));
    words.extend([
        node().into(),
        batch_script().into(),
        main.into(),
        cases_path.into(),
    ]);
    let _turn = take_turn();
    let output = Command::new(&words[0])
        .args(&words[1..])
        .env_clear()
        .env("HOME", home.home())
        .env("TMPDIR", home.tmp())
        .env("PATH", super::SAFE_PATH)
        .current_dir(home.work())
        .stdin(Stdio::null())
        .output()
        .expect("Node must start");
    assert!(
        output.status.success(),
        "the batch run of the TypeScript CLI failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let answers: Vec<Value> =
        serde_json::from_slice(&output.stdout).expect("the batch run prints a JSON array");
    assert_eq!(answers.len(), cases.len(), "one answer per case");
    answers
        .iter()
        .zip(sandboxes)
        .map(|(answer, sandbox)| outcome_of(answer, sandbox))
        .collect()
}

/// What the TypeScript CLI answers to each case, from a few Node processes.
pub fn run_typescript_batch(cases: &[Case]) -> Vec<Outcome> {
    let size = cases.len().div_ceil(workers()).max(1);
    thread::scope(|scope| {
        let handles: Vec<_> = cases
            .chunks(size)
            .map(|chunk| scope.spawn(move || run_list(chunk)))
            .collect();
        handles
            .into_iter()
            .flat_map(|handle| handle.join().expect("a batch run must finish"))
            .collect()
    })
}

/// Both CLIs must print the same and exit the same for every case, with the
/// TypeScript side answered in batches.
pub fn assert_same_batched(what: &str, cases: Vec<Case>) {
    let expected = run_typescript_batch(&cases);
    assert_as_expected(what, cases, expected);
}

/// The same for commands the TypeScript CLI can crash in: see
/// [`super::crash`].
pub fn assert_same_or_crashed(what: &str, cases: Vec<Case>) {
    let outcomes = run_typescript_batch(&cases);
    let expected = cases
        .iter()
        .zip(outcomes)
        .map(|(case, outcome)| as_reported(case, outcome));
    let expected = expected.collect();
    assert_as_expected(what, cases, expected);
}

fn assert_as_expected(what: &str, cases: Vec<Case>, expected: Vec<Outcome>) {
    assert!(!cases.is_empty(), "{what}: no cases");
    let pairs: Vec<(&Case, &Outcome)> = cases.iter().zip(&expected).collect();
    let reports = check_all(&pairs, |(case, typescript)| {
        describe_difference(case, typescript, &run(Cli::Rust, case))
    });
    assert_no_reports(what, cases.len(), reports);
}
