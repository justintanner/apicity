//! The module driven the way a host drives it, with the golden vectors of
//! the pay gate's tokens.

use std::path::Path;

use apicity_abi::apicity_free;
use apicity_abi::host::{read, write};
use apicity_vectors::read_vectors;
use serde_json::{json, Value};

use super::apicity_call;

fn call(name: &str, input: &Value) -> Value {
    let (name_ptr, name_len) = write(name.as_bytes());
    let (input_ptr, input_len) = write(input.to_string().as_bytes());
    // SAFETY: both blocks were just written, and are freed once.
    unsafe {
        let answer = read(apicity_call(name_ptr, name_len, input_ptr, input_len));
        apicity_free(name_ptr, name_len);
        apicity_free(input_ptr, input_len);
        answer
    }
}

#[test]
fn a_function_is_called_by_its_name() {
    let request = json!({"provider": "openai", "method": "POST", "dotPath": "v1.responses"});
    assert_eq!(
        call("endpointBilling", &request)["value"]["kind"],
        "metered"
    );
    let none = json!({"provider": "openai", "method": "POST", "dotPath": "nowhere"});
    assert_eq!(call("lookupPaidEndpoint", &none), json!({}));
    let error = &call(
        "modelSlug",
        &json!({"provider": "openai", "model": "nothing"}),
    )["error"];
    assert_eq!(error["name"], "Error");
    assert!(call("nothing", &json!({}))["error"]["message"].is_string());
}

/// What the TypeScript gave is what the module gives, the throws included.
#[test]
fn the_tokens_of_the_gate_are_those_of_the_typescript() {
    // The rest is for the host alone, which JavaScript's own values reach.
    let directory = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec/cost/vectors");
    let mut vectors = read_vectors(&directory, "gate");
    vectors.retain(|vector| !vector["in"].is_null());
    let mut failed = Vec::new();
    for vector in &vectors {
        let answer = call(vector["fn"].as_str().expect("a name"), &vector["in"]);
        let is_same = match vector.get("throws") {
            Some(message) => answer["error"]["message"] == *message,
            None => answer.get("value") == vector.get("out"),
        };
        if !is_same {
            failed.push(format!(
                "{}\n  expected {vector}\n  got {answer}",
                vector["id"]
            ));
        }
    }
    eprintln!(
        "gate vectors: {} run, {} failed",
        vectors.len(),
        failed.len()
    );
    assert!(!vectors.is_empty());
    assert!(
        failed.is_empty(),
        "{}",
        failed[..failed.len().min(10)].join("\n")
    );
}
