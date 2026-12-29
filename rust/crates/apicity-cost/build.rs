//! Embed the cost tables: every JSON file under `rust/spec/cost` that an
//! enabled feature reads, as a name-sorted table of `include_str!`s.
//!
//! Nothing is parsed here or at startup. `src/data.rs` parses a file the first
//! time something asks for it.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

/// The files of one feature, as path prefixes below `rust/spec/cost`.
const ALWAYS: &[&str] = &[
    "manifest.json",
    "paid-endpoints.json",
    "endpoint-billing/",
    "endpoint-cost-policy.json",
    "endpoint-pricing-keys.json",
];
const SCRIPT: &[&str] = &[
    "pricing/",
    "constants/",
    "script/",
    "slugs.json",
    "display.json",
];
const FRONTIER: &[&str] = &["frontier/"];

fn feature_enabled(name: &str) -> bool {
    env::var_os(format!("CARGO_FEATURE_{name}")).is_some()
}

fn wanted_prefixes() -> Vec<&'static str> {
    let mut prefixes: Vec<&'static str> = ALWAYS.to_vec();
    if feature_enabled("SCRIPT") {
        prefixes.extend_from_slice(SCRIPT);
    }
    if feature_enabled("FRONTIER") {
        prefixes.extend_from_slice(FRONTIER);
    }
    prefixes
}

fn collect_json(root: &Path, directory: &Path, found: &mut Vec<(String, PathBuf)>) {
    let entries =
        fs::read_dir(directory).unwrap_or_else(|error| panic!("{}: {error}", directory.display()));
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        if path.is_dir() {
            collect_json(root, &path, found);
            continue;
        }
        if path.extension().is_none_or(|extension| extension != "json") {
            continue;
        }
        let relative = path
            .strip_prefix(root)
            .expect("a file below the spec directory")
            .to_string_lossy()
            .replace('\\', "/");
        found.push((relative, path));
    }
}

fn main() {
    let manifest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("manifest dir"));
    let spec_dir = manifest.join("../../spec/cost");
    let spec_dir = spec_dir
        .canonicalize()
        .unwrap_or_else(|error| panic!("{}: {error}", spec_dir.display()));
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("out dir"));
    // Each embedded file or folder, not all of `rust/spec/cost`: the test
    // vectors live there too, and a new vector is no reason to rebuild.
    let prefixes = wanted_prefixes();
    for prefix in &prefixes {
        println!("cargo:rerun-if-changed={}", spec_dir.join(prefix).display());
    }
    let mut files: Vec<(String, PathBuf)> = Vec::new();
    collect_json(&spec_dir, &spec_dir, &mut files);
    files.retain(|(name, _)| prefixes.iter().any(|prefix| name.starts_with(prefix)));
    files.sort();

    let mut table = String::from("pub(crate) static EMBEDDED: &[(&str, &str)] = &[\n");
    for (name, path) in &files {
        table.push_str(&format!(
            "    ({name:?}, include_str!({:?})),\n",
            path.display().to_string()
        ));
    }
    table.push_str("];\n");
    fs::write(out_dir.join("embedded.rs"), table).expect("write the embedded table");
}
