//! Cases from the TypeScript cost suite that call no Rust endpoint.
#[path = "vitest/evidence.rs"]
mod evidence;
#[path = "vitest/helpers.rs"]
mod helpers;
#[path = "vitest/inventory.rs"]
mod inventory;
#[path = "vitest/wavespeed.rs"]
mod wavespeed;

use apicity_cost::pricing::pricing_table;
use serde_json::Value;
use std::path::Path;

fn read(path: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests")
        .join(path);
    let bytes = std::fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_slice(&bytes).unwrap()
}

fn fixture(name: &str) -> Value {
    read(&format!("fixtures/{name}.json"))
}

fn price(provider: &str, model: &str) -> Value {
    serde_json::to_value(&pricing_table(provider).unwrap()[model]).unwrap()
}

fn array(value: &Value) -> &[Value] {
    value.as_array().unwrap()
}

fn keys(value: &Value) -> Vec<&str> {
    value
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect()
}
