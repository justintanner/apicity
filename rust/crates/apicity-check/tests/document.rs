//! Holds the JSON Schema documents against those the TypeScript CLI makes of
//! the same schemas (`rust/migrate/schema-documents.mjs`).

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use apicity_check::{SchemaId, Schemas};
use flate2::read::GzDecoder;
use serde_json::Value;

fn spec() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec")
}

fn lines() -> Vec<Value> {
    let file = File::open(spec().join("schema-documents.jsonl.gz")).expect("the documents");
    let mut text = String::new();
    GzDecoder::new(file)
        .read_to_string(&mut text)
        .expect("readable documents");
    text.lines()
        .map(|line| serde_json::from_str(line).expect("a line of JSON"))
        .collect()
}

fn schemas_of(provider: &str) -> &'static Schemas {
    let file = spec().join(format!("schemas/{provider}.json"));
    let text: &'static str = Box::leak(fs::read_to_string(file).expect("schemas").into_boxed_str());
    Box::leak(Box::new(Schemas::read(text).expect("schemas that read")))
}

/// The schema a line is about, and what to call it.
fn schema_of(schemas: &Schemas, line: &Value) -> (SchemaId, String) {
    let text = |field: &str| line[field].as_str().map(str::to_string);
    let endpoint = text("endpoint").map(|key| (schemas.endpoint(&key), key));
    let carried = text("carried").map(|key| {
        let name = text("as").expect("the name a function carries it by");
        let place = schemas
            .carried(&key)
            .and_then(|held| held.get(&name).copied());
        (place, format!("{name} of {key}"))
    });
    let named = text("named").map(|name| (schemas.named().get(&name).copied(), name));
    let (found, name) = endpoint
        .or(carried)
        .or(named)
        .expect("a line about a schema");
    (found.unwrap_or_else(|| panic!("no schema {name}")), name)
}

#[test]
fn every_document_is_the_one_the_typescript_cli_writes() {
    let mut read: HashMap<String, &'static Schemas> = HashMap::new();
    let mut wrong: Vec<String> = Vec::new();
    let lines = lines();
    for line in &lines {
        let provider = line["provider"].as_str().expect("a provider");
        let schemas = *read
            .entry(provider.to_string())
            .or_insert_with(|| schemas_of(provider));
        let (schema, name) = schema_of(schemas, line);
        let ours = schemas.document(schema).expect("a document").to_string();
        let theirs = line["document"].to_string();
        if ours != theirs {
            wrong.push(format!(
                "{provider} {name}\n  ours   {ours}\n  theirs {theirs}"
            ));
        }
    }
    assert!(lines.len() > 4000, "only {} documents", lines.len());
    let shown: Vec<&String> = wrong.iter().take(5).collect();
    assert!(
        wrong.is_empty(),
        "{} of {} differ: {shown:#?}",
        wrong.len(),
        lines.len()
    );
}
