//! Three families of schemas of WaveSpeed held against the catalogue their
//! models were read from (`tests/unit/wavespeed.test.ts`).

use std::fs;
use std::path::{Path, PathBuf};

use apicity_check::Schemas;
use serde_json::Value;

fn from_root(file: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .join(file)
}

fn evidence(file: &str) -> Value {
    let path = from_root("tests/fixtures/wavespeed-evidence").join(file);
    let text = fs::read_to_string(path).expect(file);
    serde_json::from_str(&text).expect(file)
}

/// What was read of the catalogue that day, model by model.
fn catalogue(file: &str) -> Vec<Value> {
    let models = &evidence(file)["models"];
    models.as_array().expect("models").clone()
}

/// The name of the schema of a request to `model`, whose family has this one.
fn request_to(family: &str, model: &str) -> String {
    let task = model.rsplit('/').next().expect("a task");
    let camel: String = task
        .split('-')
        .map(|word| word[..1].to_uppercase() + &word[1..])
        .collect();
    format!("WaveSpeed{family}{camel}RequestSchema")
}

/// The fields of the schema of this name, in their order, each with what its
/// description says.
fn fields(schemas: &'static Schemas, name: &str) -> Vec<(String, String)> {
    let schema = *schemas.named().get(name).expect(name);
    let document = schemas.document(schema).expect(name).to_string();
    let document: Value = serde_json::from_str(&document).expect(name);
    let properties = document["properties"].as_object().expect("properties");
    let said = |field: &Value| {
        field["description"]
            .as_str()
            .unwrap_or_default()
            .to_string()
    };
    properties
        .iter()
        .map(|(key, field)| (key.clone(), said(field)))
        .collect()
}

fn schemas() -> &'static Schemas {
    let file = from_root("rust/spec/schemas/wavespeed.json");
    let text = fs::read_to_string(file).expect("WaveSpeed's schemas");
    let schemas = Schemas::read(Box::leak(text.into_boxed_str())).expect("schemas that read");
    Box::leak(Box::new(schemas))
}

#[test]
fn seedance_2_5_has_the_fields_of_the_catalogue_in_their_order() {
    let models = catalogue("bytedance-seedance-2-5-2026-11-30.json");
    assert_eq!(models.len(), 4);
    let schemas = schemas();
    for model in &models {
        let id = model["id"].as_str().expect("an id");
        let order: Vec<&str> = model["order"]
            .as_array()
            .expect("an order")
            .iter()
            .map(|key| key.as_str().expect("a field"))
            .collect();
        let found = fields(schemas, &request_to("BytedanceSeedance2p5", id));
        let keys: Vec<&str> = found.iter().map(|(key, _)| key.as_str()).collect();
        assert_eq!(keys, order, "{id}");
        let (last, said) = found.last().expect("a field");
        assert_eq!(last, "output_format", "{id}");
        assert!(said.contains("WaveSpeed default: `mp4`."), "{id}: {said}");
    }
}

#[test]
fn wan_3_states_every_default_of_the_catalogue() {
    let models = catalogue("alibaba-wan-3-0-2026-11-30.json");
    assert_eq!(models.len(), 4);
    let schemas = schemas();
    let mut defaults = 0;
    for model in &models {
        let id = model["id"].as_str().expect("an id");
        let found = fields(schemas, &request_to("AlibabaWan3p0", id));
        let listed = &model["catalog"]["request_schema"]["properties"];
        for (name, property) in listed.as_object().expect("properties") {
            let field = found.iter().find(|(key, _)| key == name);
            let (_, said) = field.expect("a field of the schema");
            let shown = match property.get("default") {
                None => {
                    assert!(!said.contains("WaveSpeed default"), "{id} {name}: {said}");
                    continue;
                }
                Some(Value::String(text)) => format!("`{text}`"),
                Some(other) => other.to_string(),
            };
            defaults += 1;
            let words = format!("WaveSpeed default: {shown}.");
            assert!(said.contains(&words), "{id} {name}: {said}");
        }
    }
    assert_eq!(defaults, 17);
}

#[test]
fn eleven_v4_and_its_turbo_take_the_same_request() {
    let catalogue = |model: &str| {
        let file = format!("elevenlabs-{model}-2026-12-25.json");
        let schema = evidence(&file)["request_schema"].clone();
        assert!(schema.is_object(), "{file}");
        schema
    };
    assert_eq!(catalogue("eleven-v4"), catalogue("eleven-v4-turbo"));
    let schemas = schemas();
    let [plain, turbo] =
        ["", "Turbo"].map(|variant| format!("WaveSpeedElevenlabsElevenV4{variant}RequestSchema"));
    // Two schemas, so that one can change without the other.
    assert_ne!(schemas.named()[&plain], schemas.named()[&turbo]);
    let keys = |name: &str| -> Vec<String> {
        let fields = fields(schemas, name).into_iter();
        fields.map(|(key, _)| key).collect()
    };
    assert!(keys(&plain).contains(&"text".to_string()));
    assert_eq!(keys(&plain), keys(&turbo));
}
