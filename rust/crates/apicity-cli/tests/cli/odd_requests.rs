//! Tier 3, differential: requests with several odd values at once. The
//! vectors `apicity-core` is tested with change one thing at a time. Here up
//! to three places of a request hold a value that does not belong there, and
//! now and then a path argument does. The same ones in every run.

#![cfg(unix)]

use crate::common;
use common::dice::Dice;
use common::mutations::{places, with_stand_in};
use common::oracle::Oracle;
use common::sweep::Swept;
use common::vectors::{calls_named, ordinary_answer};
use serde_json::{json, Value};

static ORACLE: Oracle = Oracle::new(module_path!());

/// How often each endpoint is called.
const ROUNDS: usize = 2;

const ODD_PATHS: [&str; 12] = [
    "", " ", "a/b", "..", ".", "%2F", "%", "ü", "a b", "\\", "+", "a:b@c",
];

/// Fields whose odd values are known to end differently, by endpoint. The
/// TypeScript package mostly fails on them before it sends anything, where
/// Rust sends what it was given.
const KNOWN: [(&str, &str, &[&str]); 19] = [
    ("anthropic", "v1.files", &["file"]),
    ("anthropic", "v1.skills.create", &["files"]),
    ("anthropic", "v1.skills.versions.create", &["files"]),
    (
        "dolthub",
        "api.v2.databases.pulls.create",
        &["from_branch", "to_branch"],
    ),
    (
        "elevenlabs",
        "v1.convai.agents.branches.merge",
        &["target_branch_id"],
    ),
    (
        "elevenlabs",
        "v1.convai.agents.drafts.create",
        &["branch_id"],
    ),
    (
        "elevenlabs",
        "v1.convai.agents.update",
        &["branch_id", "enable_versioning_if_not_enabled"],
    ),
    (
        "elevenlabs",
        "v1.textToDialogue.withTimestamps",
        &["enable_logging", "output_format"],
    ),
    (
        "elevenlabs",
        "v1.textToSpeech.withTimestamps",
        &["enable_logging", "output_format"],
    ),
    ("elevenlabs", "v1.textToVoice.remix", &["output_format"]),
    ("fal", "v1.queue.result", &["endpoint_id"]),
    ("fal", "v1.queue.status", &["endpoint_id"]),
    ("fal", "v1.queue.submit", &["endpoint_id"]),
    ("fal", "v1.serverless.files.uploadLocal", &["target_path"]),
    ("fal", "v1.serverless.files.uploadUrl", &["file"]),
    ("x", "v2.media.upload", &["mediaId"]),
    (
        "xai",
        "managementApi.v1.collections.documents.batchGet",
        &["fileIds"],
    ),
    ("xai", "v1.files", &["file", "filename", "purpose"]),
    ("xai", "v1.images.edits", &["image", "images"]),
];

/// The fields of the call `args` that keep their values.
fn left_alone(args: &[String]) -> &'static [&'static str] {
    let (provider, dot_path) = (args[0].as_str(), args[1].as_str());
    KNOWN
        .iter()
        .find(|known| (known.0, known.1) == (provider, dot_path))
        .map_or(&[], |known| known.2)
}

/// Whether `place`, a JSON pointer, is in one of `fields`.
fn is_in(place: &str, fields: &[&str]) -> bool {
    let field = place.split('/').nth(1).unwrap_or_default();
    fields.contains(&field)
}

/// What can stand where a value is; `None` takes it away.
fn odd_values() -> Vec<Option<Value>> {
    let values = [
        json!(null),
        json!(null),
        json!(""),
        json!(" "),
        json!("text"),
        json!("a,b"),
        json!("ü &=?/#%中"),
        json!(0),
        json!(5),
        json!(-1),
        json!(0.5),
        json!(1e21),
        json!(1e-7),
        json!(true),
        json!(false),
        json!([]),
        json!([null]),
        json!(["a", null, "b"]),
        json!([1, 2]),
        json!([[1], [2]]),
        json!([{"a": 1}]),
        json!({}),
        json!({"a": 1}),
        json!({"a": null, "b": [null]}),
        json!({"url": "https://a.example/x"}),
        json!("https://a.example/x.png"),
    ];
    values.into_iter().map(Some).chain([None]).collect()
}

/// `body` with one to three of its values replaced or taken away, none of
/// them in the fields `kept`.
fn with_odd_values(body: Value, kept: &[&str], dice: &mut Dice, values: &[Option<Value>]) -> Value {
    (0..=dice.roll(3)).fold(body, |body, _| {
        let mut places = places(&body, "");
        places.retain(|place| !is_in(place, kept));
        if places.is_empty() {
            return body;
        }
        let place = &places[dice.roll(places.len())];
        with_stand_in(&body, place, values[dice.roll(values.len())].clone())
    })
}

/// Whether an argument is a path argument, as `--id=some-id`.
fn is_path_argument(argument: &str) -> bool {
    argument.starts_with("--") && argument.contains('=')
}

/// The call with odd values in its request and, one time in three, in one of
/// its path arguments; `None` when it has neither.
fn made_odd(mut call: Swept, dice: &mut Dice, values: &[Option<Value>]) -> Option<Swept> {
    let args = &mut call.case.args;
    let data = args
        .iter()
        .position(|argument| argument == "--data")
        .map(|flag| flag + 1);
    let paths: Vec<usize> = (0..args.len())
        .filter(|index| Some(*index) != data && is_path_argument(&args[*index]))
        .collect();
    if let Some(index) = data {
        let body = serde_json::from_str(&args[index]).expect("a request is JSON");
        args[index] = with_odd_values(body, left_alone(args), dice, values).to_string();
    }
    if !paths.is_empty() && dice.one_in(3) {
        let index = paths[dice.roll(paths.len())];
        let (flag, _) = args[index].split_once('=').expect("a path argument");
        args[index] = format!("{flag}={}", dice.pick(&ODD_PATHS));
    }
    (data.is_some() || !paths.is_empty()).then_some(call)
}

#[test]
fn a_request_with_several_odd_values_does_the_same() {
    let values = odd_values();
    let mut dice = Dice::new(0x0DD_5EED);
    let calls = (0..ROUNDS)
        .flat_map(|_| calls_named("full", &[ordinary_answer()]))
        .filter_map(|call| made_odd(call, &mut dice, &values))
        .collect();
    ORACLE.assert_same_sweep("odd requests", calls);
}
