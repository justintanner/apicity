//! Tier 3, differential: `apicity har cost`, over the repository's own
//! recordings, over the folders the TypeScript package tests itself with,
//! and over hand-made ones (`common/corpora.rs`).

#![cfg(unix)]

use std::fs;

use crate::common;
use common::corpora::{
    capture, chat, exchange, fixture_folders, over_awkward_files, over_corpora, recording,
    with_files,
};
use common::oracle::Oracle;
use common::{both_forms, case, line, repo_root, Case};
use serde_json::{json, Value};

static ORACLE: Oracle = Oracle::new(module_path!());

fn recordings_folder() -> String {
    repo_root()
        .join("tests/recordings")
        .to_string_lossy()
        .into_owned()
}

#[test]
fn every_recording_of_the_repository_costs_the_same() {
    let folder = recordings_folder();
    let cost = |flags: &str| line(&format!("har cost {folder} {flags}"));
    let filters = [
        "",
        "--json",
        "--json --provider kie,xai --tolerance 0.5",
        "--json --endpoint v1.chat.completions --since 2026-06-01",
        "--json --tolerance=0 --model grok-4",
    ];
    ORACLE.assert_same_batched("the repository's recordings", filters.map(cost).to_vec());
}

#[test]
fn the_fixture_folders_cost_the_same() {
    let cases = fixture_folders()
        .iter()
        .flat_map(|folder| ["", "--json"].map(|form| line(&format!("har cost {folder} {form}"))))
        .collect();
    ORACLE.assert_same_batched("the fixture folders", cases);
}

#[test]
fn hand_made_corpora_cost_the_same() {
    let flags = [
        "",
        "--json",
        "--json --since 2026-12-21",
        "--json --provider openai",
        "--json --provider kie --endpoint api.v1.jobs.createTask",
        "--json --model from-context",
    ];
    ORACLE.assert_same_batched("hand-made corpora", over_corpora("har cost", &flags));
}

#[test]
fn awkward_files_are_found_the_same() {
    ORACLE.assert_same_batched("awkward files", over_awkward_files("har cost --json"));
}

#[test]
fn every_usage_error_is_the_same() {
    let commands = [
        "har cost",
        "har cost --json",
        "har cost --bogus x",
        "har cost --json=1 x",
        "har cost x --since",
        "har cost x --since --json",
        "har cost x --since soon",
        "har cost x --since=",
        "har cost x --tolerance -1",
        "har cost x --tolerance some",
        "har cost x --tolerance Infinity",
        "har cost x --tolerance 0x1",
        "har cost x --provider nobody",
        "har cost x --provider openai,",
        "har cost x --provider=openai,openai",
        "har cost x",
        "har cost -v",
        "har cost .",
        "har cost --help",
        "har --help",
    ];
    let mut cases: Vec<Case> = commands.iter().map(|command| line(command)).collect();
    cases.push(case(&["har", "cost", ""]));
    ORACLE.assert_same_batched("usage errors", both_forms(cases));
}

/// A number after `name` in a JSON text, however it is escaped, times
/// `factor`.
fn scale_numbers(text: &str, name: &str, factor: f64) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find(name) {
        let from = at + name.len();
        let start = from
            + rest[from..]
                .find(|ch: char| !"\\\": ".contains(ch))
                .unwrap_or(0);
        let length = rest[start..]
            .find(|ch: char| !"0123456789.".contains(ch))
            .unwrap_or(0);
        let number: Option<f64> = rest[start..start + length].parse().ok();
        out.push_str(&rest[..start]);
        match number {
            Some(number) => out.push_str(&(number * factor).to_string()),
            None => out.push_str(&rest[start..start + length]),
        }
        rest = &rest[start + length..];
    }
    out + rest
}

/// The recordings that state a charge, with every charge scaled and every
/// call made after the rates were read: the bills then disagree with the
/// tables, and the report says what the rates would have to be.
fn scaled_charges(factor: f64) -> Vec<(String, String)> {
    let mut files = Vec::new();
    for provider in [
        "kie",
        "xai",
        "machgen",
        "fal",
        "wavespeed",
        "openai",
        "anthropic",
    ] {
        let recordings = repo_root().join("tests/recordings");
        let mut paths = Vec::new();
        let mut folders = vec![recordings];
        while let Some(folder) = folders.pop() {
            for entry in fs::read_dir(&folder).expect("a readable folder").flatten() {
                let path = entry.path();
                let name = path.to_string_lossy().into_owned();
                if path.is_dir() {
                    folders.push(path);
                } else if name.ends_with(".har") && name.contains(&format!("recordings/{provider}"))
                {
                    paths.push(path);
                }
            }
        }
        paths.sort();
        for path in paths {
            let text = fs::read_to_string(&path).expect("a readable recording");
            let charged = ["creditsConsumed", "cost_in_usd_ticks", "credits_consumed"];
            if !charged.iter().any(|charge| text.contains(charge)) {
                continue;
            }
            let scaled = charged
                .iter()
                .fold(text, |text, charge| scale_numbers(&text, charge, factor))
                .replace("\"startedDateTime\": \"20", "\"startedDateTime\": \"21");
            files.push((format!("work/c/{}.har", files.len()), scaled));
        }
    }
    files
}

#[test]
fn bills_that_disagree_propose_the_same_corrections() {
    let cases: Vec<Case> = [1.5, 0.5, 1.008]
        .iter()
        .map(|factor| {
            let files = scaled_charges(*factor);
            assert!(
                files.len() > 50,
                "enough recordings state a charge: {}",
                files.len()
            );
            with_files(line("har cost c --json"), &files)
        })
        .collect();
    let printed = common::run(common::Cli::Rust, &cases[0]).stdout;
    let report: Value = serde_json::from_str(&printed).expect("a JSON report");
    let corrections = report["data"]["corrections"].as_array().map_or(0, Vec::len);
    assert!(
        corrections > 3,
        "the solver has something to say: {corrections} corrections"
    );
    ORACLE.assert_same_batched("scaled charges", cases);
}

/// xAI chats whose bill holds parts the tables have no rate for.
fn token_bills() -> Vec<(String, String)> {
    let bill = |model: &str, usage: Value, sent: Value| {
        let mut payload = json!({"model": model, "messages": []});
        for (name, value) in sent.as_object().into_iter().flatten() {
            payload[name] = value.clone();
        }
        exchange(
            "POST https://api.x.ai/v1/chat/completions",
            Some(payload),
            200,
            json!({"model": model, "usage": usage}),
        )
    };
    let usage = |ticks: f64, cached: u32| {
        json!({
            "prompt_tokens": 1000, "completion_tokens": 100, "total_tokens": 1100,
            "prompt_tokens_details": {"cached_tokens": cached},
            "cost_in_usd_ticks": ticks,
        })
    };
    let models = [
        "grok-4",
        "grok-4-fast",
        "grok-4.3",
        "grok-4.5",
        "grok-4.6",
        "constructor",
    ];
    let mut files = Vec::new();
    for model in models {
        for (index, ticks) in [1e7, 3e7, 4.5e7, 9e8].into_iter().enumerate() {
            let entries = vec![
                bill(model, usage(ticks, 0), json!({})),
                bill(model, usage(ticks, 400), json!({})),
                bill(
                    model,
                    usage(ticks, 400),
                    json!({"service_tier": "priority"}),
                ),
            ];
            let later = |entry: Value| common::corpora::at_time(entry, "2027-01-01T00:00:00.000Z");
            let entries = entries.into_iter().map(later).collect();
            files.push((
                format!("work/c/{model}-{index}.har"),
                recording("xai", entries),
            ));
        }
    }
    files
}

#[test]
fn token_bills_are_solved_the_same() {
    let files = token_bills();
    let whole = with_files(line("har cost c --json"), &files);
    let single = files
        .iter()
        .map(|file| with_files(line("har cost c"), std::slice::from_ref(file)));
    ORACLE.assert_same_batched("token bills", single.chain([whole]).collect());
}

/// Exchanges that break the format in ways a hand-edited file can.
#[test]
fn broken_exchanges_are_skipped_the_same() {
    let broken = |pointer: &str, value: Value| {
        let entry = common::corpora::changed(chat("broken"), &[(pointer, value)]);
        let meta = json!({"provider": "openai", "endpoint": "v1.chat.completions"});
        let files = vec![
            (
                "work/c/a.har".to_string(),
                recording("openai", vec![entry.clone(), chat("whole")]),
            ),
            ("work/c/b.har".to_string(), capture(meta, vec![entry])),
        ];
        with_files(line("har cost c --json"), &files)
    };
    ORACLE.assert_same_or_crashed(
        "broken exchanges",
        vec![
            broken("/response/headers", json!([{}])),
            broken("/response/headers", json!([{"name": "x"}])),
            broken("/response/headers", json!(null)),
            broken("/response/content", json!(null)),
            broken(
                "/response/content",
                json!({"text": "", "mimeType": "text/event-stream"}),
            ),
            broken("/response/status", json!(200.5)),
            broken("/response/status", json!(-1)),
            broken("/request/url", json!("")),
            broken("/request/url", json!("/v1/chat/completions")),
            broken("/request/method", json!("post")),
            broken("/request/postData", json!(null)),
            broken("/request/postData", json!({"mimeType": "application/json"})),
            broken("/request/postData/mimeType", json!("text/plain")),
            broken(
                "/request/postData/text",
                json!("{\"_apicity_placeholder\":{\"bytes\":3}}"),
            ),
            broken("/startedDateTime", json!(5)),
            broken("/_apicity", json!(null)),
            broken("/_apicity", json!({"bodyTruncated": true})),
            broken(
                "/_apicity",
                json!({"responseCut": true, "streamIncomplete": true}),
            ),
        ],
    );
}
