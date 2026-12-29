//! Embed the spec: one compact document per provider, with the examples split
//! off so listing commands never parses them, and the tables requests are
//! validated with.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{Map, Value};

/// The tables of a provider that declares no schema.
const NO_SCHEMAS: &str = r#"{"endpoints":{},"guards":{},"parameters":{},"checks":{},"carried":{},"named":{},"maps":{},"nodes":[],"code":{"functions":[],"values":[]}}"#;

/// Take the examples out of the spec: by `"METHOD dotPath"`.
fn split_examples(spec: &mut Value) -> Value {
    let mut examples = Map::new();
    let Some(endpoints) = spec.get_mut("endpoints").and_then(Value::as_array_mut) else {
        return Value::Object(examples);
    };
    for endpoint in endpoints {
        let Some(map) = endpoint.as_object_mut() else {
            continue;
        };
        let method = map.get("method").and_then(Value::as_str).unwrap_or("");
        let dot_path = map.get("dotPath").and_then(Value::as_str).unwrap_or("");
        let key = format!("{method} {dot_path}");
        if let Some(example) = map.remove("example") {
            examples.insert(key, example);
        }
    }
    Value::Object(examples)
}

fn provider_files(dir: &Path) -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = fs::read_dir(dir)
        .unwrap_or_else(|error| panic!("{}: {error}", dir.display()))
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    paths.sort();
    paths
}

/// The order of the catalog, as a Rust table of `(provider, how many)`.
fn catalog_table(file: &Path) -> String {
    let text = fs::read_to_string(file).expect("read the catalog");
    let runs: Vec<(String, usize)> = serde_json::from_str(&text).expect("parse the catalog");
    let rows = runs
        .iter()
        .map(|(provider, count)| format!("    ({provider:?}, {count}),\n"));
    format!(
        "/// The order the TypeScript CLI lists the endpoints in: runs of one\n\
         /// provider's, `(provider, how many)`. A provider can have several.\n\
         pub static CATALOG_RUNS: &[(&str, usize)] = &[\n{}];\n",
        rows.collect::<String>()
    )
}

fn main() {
    let manifest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("manifest dir"));
    let spec_dir = manifest.join("../../spec/providers");
    let schema_dir = manifest.join("../../spec/schemas");
    let catalog = manifest.join("../../spec/catalog.json");
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("out dir"));
    println!("cargo:rerun-if-changed={}", spec_dir.display());
    println!("cargo:rerun-if-changed={}", schema_dir.display());
    println!("cargo:rerun-if-changed={}", catalog.display());

    let mut table = String::from("pub static EMBEDDED: &[Embedded] = &[\n");
    for path in provider_files(&spec_dir) {
        let name = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .expect("provider file name")
            .to_string();
        let text = fs::read_to_string(&path).expect("read spec");
        let mut spec: Value = serde_json::from_str(&text).expect("parse spec");
        let examples = split_examples(&mut spec);
        let endpoints = spec
            .get("endpoints")
            .and_then(Value::as_array)
            .map(Vec::len)
            .unwrap_or(0);
        fs::write(out_dir.join(format!("{name}.spec.json")), spec.to_string()).expect("write");
        fs::write(
            out_dir.join(format!("{name}.examples.json")),
            examples.to_string(),
        )
        .expect("write");
        let schemas = match fs::read_to_string(schema_dir.join(format!("{name}.json"))) {
            Ok(schemas) => schemas,
            Err(_) => NO_SCHEMAS.to_string(),
        };
        fs::write(out_dir.join(format!("{name}.schemas.json")), schemas).expect("write");
        let text = |part: &str| {
            format!("include_str!(concat!(env!(\"OUT_DIR\"), \"/{name}.{part}.json\"))")
        };
        table.push_str(&format!(
            "    Embedded {{ name: {name:?}, endpoints: {endpoints}, spec: {}, examples: {}, schemas: {} }},\n",
            text("spec"),
            text("examples"),
            text("schemas"),
        ));
    }
    table.push_str("];\n");
    table.push_str(&catalog_table(&catalog));
    fs::write(out_dir.join("embedded.rs"), table).expect("write table");
}
