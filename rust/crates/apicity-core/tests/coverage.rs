//! Checks that the evaluator knows everything the packages' error functions
//! use, also what no vector happens to reach.

use std::fs;
use std::path::Path;

use apicity_core::ProviderSpec;
use apicity_script::survey::Survey;

fn providers() -> Vec<ProviderSpec> {
    let directory = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec/providers");
    fs::read_dir(directory)
        .expect("the specs")
        .map(|entry| fs::read_to_string(entry.expect("an entry").path()).expect("a file"))
        .map(|text| serde_json::from_str(&text).expect("a spec"))
        .collect()
}

#[test]
fn the_evaluator_knows_everything_the_error_functions_use() {
    let mut survey = Survey::default();
    let mut functions = 0;
    for code in providers().iter().filter_map(|provider| provider.code) {
        let library = code.library().expect("a library");
        functions += library.functions.len();
        survey.library(library);
    }
    let missing = survey.missing();
    assert!(functions > 200, "{functions} functions");
    assert!(
        missing.is_empty(),
        "the evaluator does not know: {missing:#?}"
    );
}
