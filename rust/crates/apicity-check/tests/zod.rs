//! Holds the validator against zod: requests `rust/migrate/schema-vectors.mjs`
//! made up or took from the test suite, each with what the package's own
//! schema said about it.
//!
//! `APICITY_SCHEMA_VECTORS` names another directory, for a larger run than
//! the committed one.

use std::collections::BTreeMap;
use std::env;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use apicity_check::{Failure, Issue, SchemaId, Schemas};
use apicity_script::{from_json, to_json};
use flate2::read::GzDecoder;
use serde_json::{json, Value};

fn spec() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec")
}

fn vectors() -> PathBuf {
    env::var_os("APICITY_SCHEMA_VECTORS")
        .map_or_else(|| spec().join("schema-vectors"), PathBuf::from)
}

fn unpacked(path: &Path) -> String {
    let mut text = String::new();
    GzDecoder::new(File::open(path).expect("a vector file"))
        .read_to_string(&mut text)
        .expect("a readable vector file");
    text
}

fn schemas_of(provider: &str) -> &'static Schemas {
    let file = spec().join(format!("schemas/{provider}.json"));
    let text: &'static str = Box::leak(fs::read_to_string(file).expect("schemas").into_boxed_str());
    Box::leak(Box::new(Schemas::read(text).expect("schemas that read")))
}

fn schema_of(schemas: &Schemas, key: &str) -> SchemaId {
    let found = match key.strip_prefix("guard ") {
        Some(model) => schemas.guard(model),
        None => schemas.endpoint(key),
    };
    found.unwrap_or_else(|| panic!("no schema {key}"))
}

/// The JSON with its numbers written one way, so that texts can be compared:
/// the order of the keys counts.
fn canonical(value: &Value) -> String {
    let written = to_json(&from_json(value)).expect("plain JSON");
    written.unwrap_or_default().to_string()
}

fn verdict_of(schemas: &'static Schemas, key: &str, input: &Value) -> Value {
    let is_missing = input.get("$undefined").is_some();
    let judged = schemas.judge(schema_of(schemas, key), (!is_missing).then_some(input));
    let objects = |issues: Vec<Issue>| -> Vec<Value> {
        issues
            .iter()
            .map(|issue| Value::Object(issue.as_object().clone()))
            .collect()
    };
    match judged {
        Ok(Ok(Value::Null)) if is_missing => json!({}),
        Ok(Ok(data)) => json!({ "data": data }),
        Ok(Err(issues)) => json!({ "issues": objects(issues) }),
        Err(Failure::Thrown(message)) => json!({ "thrown": message }),
        Err(Failure::Unsupported(message)) => json!({ "unsupported": message }),
    }
}

/// What a wrong verdict looks like, short enough to print.
fn difference(key: &str, input: &Value, wanted: &str, found: &str) -> String {
    let cut = |text: &str| text.chars().take(700).collect::<String>();
    format!(
        "{key}\n  input  {}\n  wanted {}\n  found  {}",
        cut(&input.to_string()),
        cut(wanted),
        cut(found)
    )
}

#[test]
fn every_schema_judges_as_zod_does() {
    let mut passed = 0;
    let mut failed: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let files = fs::read_dir(vectors()).expect("the vectors");
    for file in files.map(|entry| entry.expect("an entry").path()) {
        let name = file
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("");
        let Some(provider) = name.strip_suffix(".jsonl.gz") else {
            continue;
        };
        let schemas = schemas_of(provider);
        for line in unpacked(&file).lines() {
            let (key, input, wanted): (String, Value, Value) =
                serde_json::from_str(line).expect("a vector");
            let (wanted, found) = (
                canonical(&wanted),
                canonical(&verdict_of(schemas, &key, &input)),
            );
            if wanted == found {
                passed += 1;
                continue;
            }
            let problem = difference(&key, &input, &wanted, &found);
            failed
                .entry(format!("{provider} {key}"))
                .or_default()
                .push(problem);
        }
    }
    let count: usize = failed.values().map(Vec::len).sum();
    println!(
        "schema vectors: {passed} agree, {count} differ in {} schemas",
        failed.len()
    );
    for problems in failed.values().take(25) {
        println!("{}", problems[0]);
    }
    assert!(passed > 0, "no vectors were read");
    assert_eq!(count, 0, "verdicts that differ from zod's");
}
