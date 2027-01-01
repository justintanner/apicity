//! The batch runner the large differential tests use must answer exactly as
//! the TypeScript CLI does when it is started once per case.

#![cfg(unix)]

use crate::common;
use common::oracle::Oracle;
use common::{both_forms, case, check_all, describe_difference, line, Case};

static ORACLE: Oracle = Oracle::new(module_path!());

#[test]
fn a_batch_answers_as_separate_processes_do() {
    let mut cases: Vec<Case> = [
        "",
        "help environment",
        "help nope --json",
        "version",
        "commands --provider openai",
        "commands --provider nope --json",
        "providers",
        "describe openai v1.models --method GET",
        "describe openai v1.chat.completions",
        "frontier",
        "frontier image --json",
        "skill",
        "doctor --nope",
        "har list --json",
        "openai v1.models --method GET",
        "--nope",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    cases.push(
        case(&["providers", "--env-file", "keys.env", "--json"])
            .file("work/keys.env", "OPENAI_API_KEY=test-key\n"),
    );
    cases.push(case(&["openai", "v1.embeddings", "--data", "-"]).stdin("{"));
    let cases = both_forms(cases);
    let batched = ORACLE.run_typescript_batch(&cases);
    let pairs: Vec<_> = cases.iter().zip(&batched).collect();
    let reports = check_all(&pairs, |(case, answer)| {
        describe_difference(case, &ORACLE.typescript_outcome(case), answer)
    });
    assert!(
        reports.is_empty(),
        "the batch runner answers differently (\"typescript\" is the real process, \"rust\" the \
         batch):\n{}",
        reports.join("\n")
    );
}
