//! Tier 3, differential: `frontier`, bare and for every task type under
//! every name it goes by.

#![cfg(unix)]

use std::collections::BTreeSet;

use crate::common;
use apicity_cost::frontier::{frontier, frontier_types, FrontierOptions, FrontierTypeInfo};
use common::oracle::Oracle;
use common::{both_forms, case, line, Case};

static ORACLE: Oracle = Oracle::new(module_path!());

/// Every name of a type: its code, its long name and its aliases.
fn names(info: &FrontierTypeInfo) -> Vec<String> {
    let mut names = vec![info.kind.as_str().to_string(), info.name.clone()];
    names.extend(info.aliases.iter().cloned());
    names
}

fn providers_of(info: &FrontierTypeInfo) -> BTreeSet<String> {
    frontier(info.kind.as_str(), &FrontierOptions::default())
        .expect("a listed type has rows")
        .into_iter()
        .map(|row| row.provider)
        .collect()
}

fn typed(name: &str) -> Case {
    case(&["frontier", name])
}

#[test]
fn frontier_lists_the_same_types() {
    ORACLE.assert_same(
        "frontier",
        both_forms(vec![
            line("frontier"),
            line("frontier --json"),
            line("frontier --quiet"),
            line("frontier --json --quiet"),
            line("frontier").env("OPENAI_API_KEY", "k"),
        ]),
    );
}

#[test]
fn frontier_ranks_every_type_the_same_under_every_name() {
    let cases = frontier_types()
        .iter()
        .flat_map(names)
        .map(|name| typed(&name))
        .collect();
    ORACLE.assert_same("frontier by name", both_forms(cases));
}

#[test]
fn frontier_narrows_every_type_to_each_of_its_providers() {
    let cases = frontier_types()
        .iter()
        .flat_map(|info| {
            providers_of(info)
                .into_iter()
                .map(|provider| typed(info.kind.as_str()).arg("--provider").arg(&provider))
        })
        .collect();
    ORACLE.assert_same("frontier by provider", both_forms(cases));
}

#[test]
fn frontier_says_what_is_configured() {
    let keys = |case: Case| {
        case.env("FAL_API_KEY", "k")
            .env("XAI_API_KEY", "")
            .env("KIE_API_KEY", "k")
    };
    ORACLE.assert_same(
        "frontier with credentials",
        both_forms(vec![
            keys(line("frontier t2i")),
            keys(line("frontier t2v --json --quiet")),
            line("frontier t2v --env-file keys")
                .file("work/keys", "FAL_API_KEY=1\nOPENAI_API_KEY=2\n"),
            line("frontier t2v --env-file missing"),
            line("frontier tts --op-vault Work --op-token t"),
        ]),
    );
}

#[test]
fn frontier_refuses_the_same() {
    ORACLE.assert_same(
        "frontier refusals",
        both_forms(vec![
            line("frontier nonsense"),
            line("frontier T2I"),
            case(&["frontier", ""]),
            line("frontier t2i --provider nobody"),
            line("frontier text-to-image --provider s3"),
            line("frontier t2i --provider="),
            line("frontier t2i i2i"),
            line("frontier t2i --type x"),
            line("frontier --provider fal"),
            line("frontier --help"),
        ]),
    );
}
