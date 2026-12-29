//! Checks that the evaluator knows everything the exported modules use.

use std::collections::HashMap;

use apicity_script::survey::{Names, Survey};
use apicity_script::{parse_expr, parse_function, parse_stmt};
use serde::Deserialize;
use serde_json::value::RawValue;

use crate::data;
use crate::pricing::manifest;

/// A top-level item or a table row: its kind, its name and its tree.
type Entry<'a> = (String, String, &'a RawValue);

#[derive(Deserialize)]
struct ModuleFile<'a> {
    imports: HashMap<String, (String, String)>,
    #[serde(borrow)]
    items: Vec<Entry<'a>>,
}

fn survey_item(survey: &mut Survey, kind: &str, body: &'static RawValue, names: &Names) {
    match kind {
        "fn" => survey.function(&parse_function(body.get()).expect("a function"), names),
        "const" => survey.expr(&parse_expr(body.get()).expect("an expression"), names),
        "do" => survey.block(&[parse_stmt(body.get()).expect("a statement")], names),
        "table" => {
            let rows: Vec<Entry<'static>> = serde_json::from_str(body.get()).expect("a table");
            for (_, key, value) in rows {
                survey.define(&key);
                survey.expr(&parse_expr(value.get()).expect("an expression"), names);
            }
        }
        other => panic!("an unknown item kind {other}"),
    }
}

fn survey_module(survey: &mut Survey, name: &str) {
    let stem = name.rsplit('/').next().unwrap_or(name);
    let text = data::text(&format!("script/{stem}.json")).expect("an embedded module");
    let file: ModuleFile<'static> = serde_json::from_str(text).expect("a module that reads");
    let names: Names = file
        .imports
        .into_keys()
        .chain(file.items.iter().map(|(_, name, _)| name.clone()))
        .collect();
    for (kind, _, body) in &file.items {
        survey_item(survey, kind, body, &names);
    }
}

#[test]
fn the_evaluator_knows_everything_the_modules_use() {
    let manifest = manifest();
    let modules = manifest["scriptModules"].as_array().expect("scriptModules");
    assert!(modules.len() > 20, "{} modules", modules.len());
    let mut survey = Survey::default();
    for module in modules {
        survey_module(&mut survey, module.as_str().expect("a module name"));
    }
    let missing = survey.missing();
    assert!(
        missing.is_empty(),
        "the evaluator does not know: {missing:#?}"
    );
}
