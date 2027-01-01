//! Checks that the evaluator knows everything the exported checks use, also
//! what no vector happens to reach.

use std::fs;
use std::path::Path;

use apicity_script::survey::Survey;
use apicity_script::{Library, Regex};
use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
struct Tables {
    nodes: Vec<Value>,
    code: Library,
}

fn tables() -> Vec<Tables> {
    let directory = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec/schemas");
    fs::read_dir(directory)
        .expect("the schemas")
        .map(|entry| fs::read_to_string(entry.expect("an entry").path()).expect("a file"))
        .map(|text| serde_json::from_str(Box::leak(text.into_boxed_str())).expect("tables"))
        .collect()
}

#[test]
fn the_evaluator_knows_everything_the_checks_use() {
    let mut survey = Survey::default();
    // The one method of the context a `superRefine` function is given, and the
    // one of a schema.
    survey.define("addIssue");
    survey.define("safeParse");
    let mut functions = 0;
    for tables in tables() {
        functions += tables.code.functions.len();
        survey.library_beside(&tables.code, tables.nodes.len());
    }
    let missing = survey.missing();
    assert!(functions > 300, "{functions} functions");
    assert!(
        missing.is_empty(),
        "the evaluator does not know: {missing:#?}"
    );
}

/// The patterns a rule holds: `[source, flags]` in one of these places.
fn patterns(rule: &Value) -> Vec<(String, String)> {
    ["/regex", "/date", "/url/protocol", "/url/hostname"]
        .iter()
        .filter_map(|place| rule.pointer(place))
        .map(|pattern| serde_json::from_value(pattern.clone()).expect("a pattern"))
        .collect()
}

#[test]
fn every_pattern_compiles() {
    let tables = tables();
    let checks = tables
        .iter()
        .flat_map(|tables| &tables.nodes)
        .filter_map(|node| node["checks"].as_array())
        .flatten();
    let problems: Vec<String> = checks
        .flat_map(|check| patterns(&check["rule"]))
        .filter_map(|(source, flags)| Regex::new(&source, &flags).err())
        .collect();
    assert!(problems.is_empty(), "{problems:#?}");
}
