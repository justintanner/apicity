//! Every stored answer of the TypeScript CLI must prove something. A case
//! that names no endpoint, or whose request nobody sees, is green for any
//! Rust CLI that fails at the same place: see `common/blank.rs`.
//!
//! This looks at the files and not at the tests, so a new test file is held
//! to the same rule as soon as its answers are written. Nothing is started.

#![cfg(unix)]

use crate::common;
use common::blank::{fault_of, fault_to_mend, Meant, MEANT};
use common::check_all;
use common::oracle::{answer_files, mode, stored_answers, OracleMode};

/// A run that rewrites the answers still has the old ones on disk. It holds
/// each new one to the same rule as it is asked for.
fn is_rewriting() -> bool {
    mode() == OracleMode::Write
}

fn blanks_in(name: &str) -> Option<String> {
    let blanks: Vec<String> = stored_answers(name)
        .iter()
        .filter_map(|(key, answer)| {
            let fault = fault_to_mend(name, key, answer)?;
            Some(format!("    {}: {}", key.args.join(" "), fault.explained()))
        })
        .collect();
    let first = blanks.iter().take(10).cloned().collect::<Vec<_>>();
    let found = format!("  {name}: {} cases\n{}", blanks.len(), first.join("\n"));
    (!blanks.is_empty()).then_some(found)
}

#[test]
fn every_stored_answer_proves_something() {
    if is_rewriting() {
        return;
    }
    let names = answer_files();
    assert!(!names.is_empty(), "rust/spec/oracle holds no answers");
    let found = check_all(&names, |name| blanks_in(name));
    assert!(
        found.is_empty(),
        "stored answers that prove nothing. Mend the case, or name it in MEANT with its reason:\n{}",
        found.join("\n")
    );
}

/// An exception nobody needs any more would hide the next blank case.
#[test]
fn every_exception_is_still_needed() {
    if is_rewriting() {
        return;
    }
    let is_needed = |entry: &Meant, words: &'static [&'static str]| {
        let only = Meant {
            commands: words,
            ..*entry
        };
        stored_answers(only.answers).iter().any(|(key, answer)| {
            fault_of(key, answer).is_some_and(|fault| only.covers(fault, only.answers, key))
        })
    };
    let stale = check_all(&MEANT, |entry| {
        let each = entry.commands.chunks(1);
        let lines: Vec<String> = each
            .filter(|words| !is_needed(entry, words))
            .map(|words| format!("  {} {words:?} ({})", entry.answers, entry.why))
            .collect();
        (!lines.is_empty()).then(|| lines.join("\n"))
    });
    assert!(stale.is_empty(), "no longer needed:\n{}", stale.join("\n"));
}
