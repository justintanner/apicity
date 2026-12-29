//! Every vector file has a test that replays it, so an area a generator
//! gains cannot go unproven.

mod common;

use std::fs;
use std::path::Path;

fn file_names(directory: &Path) -> Vec<String> {
    fs::read_dir(directory)
        .unwrap_or_else(|error| panic!("{}: {error}", directory.display()))
        .map(|entry| entry.expect("a directory entry").file_name())
        .map(|name| name.into_string().expect("a UTF-8 file name"))
        .collect()
}

/// The source of every test file, one after another, and of the tests of the
/// WebAssembly module: the tokens of the pay gate are made there.
fn test_sources() -> String {
    let own = Path::new(env!("CARGO_MANIFEST_DIR"));
    let tests = own.join("tests");
    let module = own.join("../apicity-cost-wasm/src/tests.rs");
    let own_files = file_names(&tests)
        .into_iter()
        .filter(|name| name.ends_with(".rs"))
        .map(|name| tests.join(name));
    own_files
        .chain([module])
        .map(|file| fs::read_to_string(file).expect("a test file"))
        .collect()
}

#[test]
fn every_vector_file_is_replayed() {
    let sources = test_sources();
    let unplayed: Vec<String> = file_names(&common::spec_dir().join("vectors"))
        .into_iter()
        .filter_map(|name| name.strip_suffix(".jsonl.gz").map(str::to_string))
        .filter(|area| !sources.contains(&format!("\"{area}\"")))
        .collect();
    assert!(unplayed.is_empty(), "no test replays {unplayed:?}");
}
