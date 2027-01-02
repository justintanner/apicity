//! KIE's discovery data is carried beside the generated client. These cases
//! read the checked-in JSON and the recordings directly, with no JS runtime.

use apicity_check::Schemas;
use flate2::read::GzDecoder;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

fn rust() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn surface() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        let bytes = fs::read(rust().join("spec/surface/kie.json")).unwrap();
        serde_json::from_slice(&bytes).unwrap()
    })
}

// schema-documents.mjs reads these directly from the built TypeScript
// modules, independently of the surface used to generate the client.
fn discovery() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        let file = fs::File::open(rust().join("spec/kie-discovery.json.gz")).unwrap();
        serde_json::from_reader(GzDecoder::new(file)).unwrap()
    })
}

fn recordings() -> PathBuf {
    rust().join("../tests/recordings/kie_2079838932")
}

fn entries(name: &str) -> Vec<Value> {
    let bytes = fs::read(recordings().join(name).join("recording.har")).unwrap();
    let mut har: Value = serde_json::from_slice(&bytes).unwrap();
    serde_json::from_value(har["log"]["entries"].take()).unwrap()
}

fn catalog() -> Vec<Value> {
    let rows = entries("models-catalog_3489975681");
    let mut body: Value =
        serde_json::from_str(rows[0]["response"]["content"]["text"].as_str().unwrap()).unwrap();
    serde_json::from_value(body["data"]["models"].take()).unwrap()
}

#[test]
fn discovery_matches_the_typescript_descriptors() {
    let expected = discovery()["modelInputSchemas"].as_object().unwrap();
    let data = &surface()["members"]["modelInputSchemas"];
    let descriptors = data.as_object().unwrap();
    assert!(descriptors.len() >= 18);
    assert_eq!(
        descriptors.keys().collect::<Vec<_>>(),
        expected.keys().collect::<Vec<_>>()
    );
    for (model, entry) in descriptors {
        // Compare one model at a time, retaining nested field order.
        assert_eq!(entry.to_string(), expected[model].to_string(), "{model}");
        assert!(
            matches!(
                entry["type"].as_str(),
                Some("image" | "video" | "audio" | "transcription")
            ),
            "{model}"
        );
        let fields = entry["fields"].as_object().unwrap();
        assert!(!fields.is_empty(), "{model}");
        assert!(!fields.contains_key("callBackUrl"), "{model}");
    }
    let text = data.to_string();
    let js = fs::read_to_string(rust().join("bindings/js/kie/members.js")).unwrap();
    let encoded = js
        .lines()
        .find_map(|line| line.trim().strip_prefix("modelInputSchemas: "))
        .unwrap();
    let held: String = serde_json::from_str(encoded.trim_end_matches(',')).unwrap();
    assert!(
        text == held,
        "the generated KIE descriptors differ from the spec"
    );
}

#[test]
fn media_models_and_guards_agree_in_listing_order() {
    let models = &surface()["constants"]["KIE_MEDIA_MODELS"];
    assert_eq!(models, &discovery()["KIE_MEDIA_MODELS"]);
    let js = fs::read_to_string(rust().join("bindings/js/kie/zod.js")).unwrap();
    let encoded = js
        .lines()
        .find_map(|line| line.strip_prefix("export const KIE_MEDIA_MODELS = "))
        .unwrap();
    assert_eq!(encoded.strip_suffix(';').unwrap(), models.to_string());
    let text = fs::read_to_string(rust().join("spec/schemas/kie.json")).unwrap();
    let schemas = Box::leak(Box::new(Schemas::read(text.leak()).unwrap()));
    let guards = &schemas.maps()["CREATE_TASK_GUARDS"];
    let descriptors = surface()["members"]["modelInputSchemas"]
        .as_object()
        .unwrap();
    let listed: Vec<_> = models
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m.as_str().unwrap())
        .collect();
    assert_eq!(
        guards.keys().map(String::as_str).collect::<Vec<_>>(),
        listed
    );
    assert_eq!(descriptors.len(), listed.len());
    for model in listed {
        assert!(descriptors.contains_key(model), "{model}");
        let schema = guards[model];
        assert_eq!(schemas.guard(model), Some(schema), "{model}");
        let document = schemas.document(schema).unwrap();
        assert_eq!(document["properties"]["model"]["const"], model);
    }
    let retired = "bytedance/seedance-1.5-pro";
    assert!(!guards.contains_key(retired));
    assert!(!descriptors.contains_key(retired));
}

#[test]
fn codex_responses_list_matches_the_typescript() {
    assert_eq!(
        surface()["constants"]["KIE_RESPONSES_MODELS"],
        serde_json::json!([
            "gpt-5-4",
            "gpt-5-5",
            "gpt-5-6-luna",
            "gpt-5-6-sol",
            "gpt-5-6-terra",
            "gpt-6-astra",
            "gpt-6-luna",
            "gpt-6-sol",
            "gpt-6-1-sol",
            "gpt-6-3-astra",
        ])
    );
}

#[test]
fn messages_and_responses_follow_recorded_listing_order() {
    for (name, recording) in [
        (
            "KIE_ANTHROPIC_MESSAGES_MODELS",
            "anthropic-models_3079786156",
        ),
        ("KIE_XAI_RESPONSES_MODELS", "xai-models_454940422"),
    ] {
        let mut ids = Vec::new();
        for entry in entries(recording) {
            let response = &entry["response"];
            if response["status"] != 200 {
                continue;
            }
            let body: Value =
                serde_json::from_str(response["content"]["text"].as_str().unwrap_or("null"))
                    .unwrap();
            for model in body["data"].as_array().into_iter().flatten() {
                let id = model["id"].as_str().unwrap().to_owned();
                if !ids.contains(&id) {
                    ids.push(id);
                }
            }
        }
        assert!(!ids.is_empty(), "{name}");
        assert_eq!(surface()["constants"][name], serde_json::json!(ids));
    }
}

#[test]
fn task_types_follow_first_appearance_in_the_recorded_catalog() {
    let mut types = Vec::new();
    for model in catalog() {
        for name in model["taskType"].as_array().unwrap() {
            if !types.contains(name) {
                types.push(name.clone());
            }
        }
    }
    assert!(!types.is_empty());
    assert_eq!(
        surface()["constants"]["KIE_MODEL_TASK_TYPES"],
        Value::Array(types)
    );
}

#[test]
fn per_model_recordings_use_one_two_segment_catalog_id() {
    let mut ids = BTreeSet::new();
    let operations = ["schema", "price", "success-rate"];
    for item in fs::read_dir(recordings()).unwrap() {
        let name = item.unwrap().file_name().into_string().unwrap();
        let Some((prefix, suffix)) = name.rsplit_once('_') else {
            continue;
        };
        let Some(op) = prefix.strip_prefix("models-") else {
            continue;
        };
        if !operations.contains(&op.strip_suffix("-auth-error").unwrap_or(op))
            || suffix.is_empty()
            || !suffix.bytes().all(|b| b.is_ascii_digit())
        {
            continue;
        }
        for entry in entries(&name) {
            let url = entry["request"]["url"].as_str().unwrap();
            let rest = url
                .strip_prefix("https://api.kie.ai/api/v1/models/")
                .expect("KIE model URL");
            let (id, method) = rest.rsplit_once('/').unwrap();
            assert!(operations.contains(&method), "{name}");
            ids.insert(id.to_owned());
        }
    }
    assert_eq!(ids.len(), 1);
    let id = ids.first().unwrap();
    assert_eq!(id.split('/').count(), 2);
    assert!(catalog().iter().any(|row| row["model"] == *id));
}

#[test]
fn historical_grok_extend_recording_preserves_the_numeric_and_string_forms() {
    let bytes = fs::read(recordings().join("grok-video-extend_884144663/recording.har")).unwrap();
    assert_eq!(
        hex::encode(Sha256::digest(&bytes)),
        "994e2713d18af423bed0cdd71dcdcfb723484261d2c34818d01b9612588e47f6"
    );
    let har: Value = serde_json::from_slice(&bytes).unwrap();
    let entry = &har["log"]["entries"][0];
    let request: Value =
        serde_json::from_str(entry["request"]["postData"]["text"].as_str().unwrap()).unwrap();
    assert_eq!(request["input"]["extend_at"], 0);
    assert_eq!(request["input"]["extend_times"], "6");
    assert_eq!(entry["response"]["status"], 200);
}
