//! The tests of the packages' tables that call no endpoint: the constants the
//! spec carries for the bindings, beside the captures they were read from.

use std::collections::BTreeSet;
use std::path::Path;

use serde_json::{json, Value};

fn read(path: &str) -> Value {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    let text = std::fs::read_to_string(root.join(path)).expect(path);
    serde_json::from_str(&text).expect(path)
}

fn surface(provider: &str) -> Value {
    read(&format!("rust/spec/surface/{provider}.json"))
}

fn machgen() -> Value {
    surface("machgen")["constants"].take()
}

fn evidence(name: &str) -> Value {
    read(&format!("tests/fixtures/machgen-evidence/{name}.json"))
}

fn keys(value: &Value) -> Vec<&str> {
    let object = value.as_object().expect("an object");
    object.keys().map(String::as_str).collect()
}

fn items(value: &Value) -> &[Value] {
    value.as_array().expect("a list")
}

fn without(value: &Value, name: &str) -> Value {
    let mut value = value.clone();
    let taken = value.as_object_mut().expect("an object").shift_remove(name);
    assert!(taken.is_some(), "{name}");
    value
}

/// The settings of a model as its row of MachGen's model list has them.
fn settings(row: &Value, has_identifier: bool, outputs: &Value) -> Value {
    let mut settings = json!({
        "qualities": row["image_qualities"],
        "complexities": row["image_complexities"],
        "backgrounds": row["image_backgrounds"],
        "outputFormats": row["output_formats"],
        "defaultOutputFormat": row["default_output_format"],
        "autoSize": row["supports_auto_image_size"],
        "mask": row["supports_image_mask"],
        "markup": row["supports_image_markup"],
        "continuation": !row["image_continuation"].is_null(),
        "safetyIdentifier": has_identifier,
        "maxImageOutputs": outputs,
    });
    if row["default_output_format"].is_null() {
        settings = without(&settings, "defaultOutputFormat");
    }
    settings
}

const TASKS: [&str; 2] = ["T2I", "I2I"];
const MUSE: &str = "Muse-Image-2.0";

#[test]
fn machgen_image_settings_are_the_captured_ones() {
    let constants = machgen();
    let surfaces = &constants["MACHGEN_IMAGE_SURFACES"];
    let models: Vec<&str> = items(&constants["MACHGEN_IMAGE_MODELS"])
        .iter()
        .map(|model| model.as_str().expect("an id"))
        .collect();
    assert_eq!(keys(surfaces), models);

    let captured = evidence("machgen-image-settings-2026-11-18");
    let outputs = evidence("machgen-image-n-2026-12-18");
    let later = [
        ("Seedream-5.5", None),
        ("MAI-Image-2.7", Some("machgen-mai-image-2-7-2026-12-07")),
        (
            "MAI-Image-2.7-Flash",
            Some("machgen-mai-image-2-7-flash-2026-12-07"),
        ),
    ];
    let mut registered = json!({});
    for model in models.iter().filter(|model| **model != MUSE) {
        let most = |task: &str| &outputs["modelList"][model][task]["max_image_outputs"];
        let row = later.iter().find(|(name, _)| name == model);
        for task in TASKS {
            let found = &surfaces[model][task];
            assert!(most(task).is_u64(), "{model} {task}");
            assert_eq!(&found["maxImageOutputs"], most(task), "{model} {task}");
            let expected = match row {
                None => {
                    registered[model][task] = without(found, "maxImageOutputs");
                    let row = &captured["modelList"]["models"][model][task];
                    settings(row, model.starts_with("GPT-Image-"), most(task))
                }
                Some((_, Some(file))) => {
                    let page = evidence(file);
                    assert_eq!(page["contract"]["modelId"], *model);
                    let identifier = page["contract"]["safetyIdentifier"].as_bool();
                    let row = &page["modelList"][model][task];
                    settings(row, identifier.expect("a flag"), most(task))
                }
                Some((_, None)) => json!({
                    "qualities": [],
                    "complexities": [],
                    "backgrounds": ["auto", "opaque", "transparent"],
                    "outputFormats": ["png", "jpeg"],
                    "defaultOutputFormat": "png",
                    "autoSize": true,
                    "mask": false,
                    "markup": false,
                    "continuation": false,
                    "safetyIdentifier": true,
                    "safetyIdentifierMax": 64,
                    "resolutionTiers": ["1K", "1.5K", "2K"],
                    "maxImageOutputs": 1,
                }),
            };
            assert_eq!(found, &expected, "{model} {task}");
        }
    }
    assert_eq!(registered, captured["surfaces"]);
    let wallet = &outputs["wallet"];
    assert!(wallet["before"]["balance_micros"].is_u64());
    assert_eq!(
        wallet["after"]["balance_micros"],
        wallet["before"]["balance_micros"]
    );
}

#[test]
fn machgen_source_caps_are_the_captured_ones() {
    let constants = machgen();
    let caps = &constants["MACHGEN_I2I_MAX_IMAGES"];
    let mut expected = json!({
        "Seedream-5.5": 10,
        "MAI-Image-2.7": 5,
        "MAI-Image-2.7-Flash": 5,
        "Muse-Image-2.0": 10,
    });
    let first = evidence("machgen-image-caps-2026-11-01");
    let second = evidence("machgen-gpt-image-2-6-2026-11-18");
    for contract in [&first["contract"], &second["contract"]["models"]] {
        for (model, entry) in contract.as_object().expect("contracts") {
            if caps.get(model).is_some() {
                expected[model] = entry["i2i"]["maxInputImages"].clone();
            }
        }
    }
    assert!(items(&json!(keys(&first["contract"])))
        .iter()
        .all(|model| caps.get(model.as_str().expect("an id")).is_some()));
    assert_eq!(caps, &expected);
    assert_eq!(json!(keys(caps)), constants["MACHGEN_IMAGE_MODELS"]);
}

#[test]
fn machgen_videos_have_the_captured_grids() {
    let constants = machgen();
    let of = |model: &str| {
        let tasks = &constants["MACHGEN_VIDEO_MODEL_TASK_TYPES"][model];
        (tasks.clone(), &constants["MACHGEN_VIDEO_GRIDS"][model])
    };

    let list = evidence("machgen-kling-v4-5-preview-2026-12-23")["modelList"].take();
    let (tasks, grid) = of("Kling-v4.5-preview");
    assert_eq!(list["surfaces"], json!(["I2V", "T2V"]));
    assert_eq!(tasks, json!(["T2V", "I2V"]));
    assert_eq!(keys(grid), ["T2V", "I2V"]);
    assert!(list["maxPromptChars"].is_u64());
    assert_eq!(grid["T2V"]["promptChars"]["ascii"], list["maxPromptChars"]);
    assert!(list["i2v"]["supportsLastFrame"].is_boolean());
    assert_eq!(grid["I2V"]["endFrame"], list["i2v"]["supportsLastFrame"]);

    let list = evidence("machgen-seedance-2-6-2026-12-23")["modelList"].take();
    let (tasks, grid) = of("Seedance-2.6");
    assert_eq!(list["surfaces"], json!(["F2F", "I2V", "R2V", "T2V"]));
    assert_eq!(tasks, json!(["T2V", "I2V", "R2V"]));
    assert!(list["r2vReferences"].is_object());
    assert_eq!(grid["R2V"]["references"], list["r2vReferences"]);
    let operations: BTreeSet<&str> = items(&grid["R2V"]["operations"])
        .iter()
        .map(|operation| operation.as_str().expect("a name"))
        .collect();
    assert_eq!(operations, keys(&list["operations"]).into_iter().collect());
    assert!(list["lastFrame"].is_boolean());
    assert_eq!(grid["I2V"]["endFrame"], list["lastFrame"]);
}

#[test]
fn muse_image_sizes_are_the_captured_ones() {
    let constants = machgen();
    let list = evidence("machgen-muse-image-2-2026-12-23")["modelList"].take();
    for task in TASKS {
        let found = &constants["MACHGEN_IMAGE_SURFACES"][MUSE][task];
        let row = &list[task];
        assert!(row["default_output_format"].is_null(), "{task}");
        let expected = settings(row, false, &row["max_image_outputs"]);
        assert_eq!(without(found, "sizes"), expected, "{task}");

        let sizes = found["sizes"].as_object().expect("sizes");
        let pairs: Vec<&Value> = sizes.values().flat_map(items).collect();
        assert_eq!(pairs.len(), 20, "{task}");
        let text = |sizes: Vec<&Value>| -> BTreeSet<String> {
            sizes.into_iter().map(Value::to_string).collect()
        };
        assert_eq!(text(pairs), text(items(&row["sizes"]).iter().collect()));
        let ratios: BTreeSet<&str> = items(&row["aspect_ratios"])
            .iter()
            .map(|ratio| ratio.as_str().expect("a ratio"))
            .collect();
        assert_eq!(
            sizes.keys().map(String::as_str).collect::<BTreeSet<_>>(),
            ratios
        );
        for (ratio, pair) in sizes {
            let (wide, high) = ratio.split_once(':').expect("a ratio");
            let side = |of: &Value, at: usize| of[at].as_u64().expect("pixels");
            let part = |text: &str| text.parse::<u64>().expect("a number");
            let (one, two) = (&pair[0], &pair[1]);
            assert_eq!(
                side(one, 0) * part(high),
                side(one, 1) * part(wide),
                "{ratio}"
            );
            assert_eq!(two, &json!([side(one, 0) * 2, side(one, 1) * 2]), "{ratio}");
        }
    }
}

#[test]
fn the_machgen_probes_were_refused_and_cost_nothing() {
    let muse = evidence("machgen-muse-image-2-2026-12-23");
    let kling = evidence("machgen-kling-v4-5-preview-2026-12-23");
    assert_eq!(items(&muse["probes"]).len(), 22);
    let of_image = |probe: &&Value| {
        let label = probe["label"].as_str().expect("a label");
        label.split('-').next() == Some("i2v")
    };
    let probes = items(&kling["probes"]);
    assert_eq!(probes.iter().filter(of_image).count(), 21);
    assert_eq!(probes.len(), 21 + 18);
    for probe in items(&muse["probes"]).iter().chain(probes) {
        assert_eq!(probe["status"], 400, "{}", probe["label"]);
    }
    for wallet in [&muse["wallet"], &kling["wallet"], &kling["i2vWallet"]] {
        assert!(wallet["before"].is_object());
        assert_eq!(wallet["after"], wallet["before"]);
    }
}

/// The table, and what the schema makes of a text one character longer.
#[test]
fn elevenlabs_caps_a_text_by_its_model() {
    let caps =
        surface("elevenlabs")["constants"]["ELEVENLABS_TEXT_TO_SPEECH_MODEL_TEXT_LIMITS"].take();
    let (_, endpoint) =
        apicity_spec::endpoint("elevenlabs", "POST", "v1.textToSpeech").expect("endpoint");
    for (model, cap) in [
        ("eleven_v3", 5_000),
        ("eleven_multilingual_v2", 10_000),
        ("eleven_turbo_v2", 30_000),
        ("eleven_flash_v2_5", 40_000),
        ("eleven_v4", 100_000),
        ("eleven_v4_turbo", 100_000),
    ] {
        assert_eq!(caps[model], cap, "{model}");
        let is_taken = |length: usize| {
            let body = json!({"model_id": model, "text": "a".repeat(length)});
            apicity_spec::issues(endpoint, &body)
                .expect("a verdict")
                .is_empty()
        };
        assert!(is_taken(cap) && !is_taken(cap + 1), "{model}");
    }
}

#[test]
fn kie_has_the_input_schema_of_both_wan_3_models() {
    let schemas = surface("kie")["members"]["modelInputSchemas"].take();
    for model in ["wan/3-0-video", "wan/3-0-video-prime"] {
        let schema = &schemas[model];
        assert_eq!(schema["type"], "video", "{model}");
        let resolutions = &schema["fields"]["resolution"]["enum"];
        assert_eq!(resolutions, &json!(["480P", "720P", "1080P"]), "{model}");
    }
}

#[test]
fn google_lists_both_gemini_omni_flash_models() {
    let models = surface("google")["constants"]["GOOGLE_INTERACTION_MODELS"].take();
    for model in ["gemini-omni-1.2-flash", "gemini-omni-1.1-flash-preview"] {
        assert!(items(&models).contains(&json!(model)), "{model}");
    }
}

/// Its sister on the same path, which needs no key, is there.
#[test]
fn binance_has_no_old_trades_of_coin_futures() {
    let has = |path: &str| {
        let spec = apicity_spec::provider("binance").expect("a provider");
        spec.endpoints.iter().any(|found| found.dot_path == path)
    };
    assert!(has("dapi.v1.trades"));
    assert!(!has("dapi.v1.historicalTrades"));
}

#[test]
fn the_example_of_a_youtube_upload_names_a_file() {
    let (_, endpoint) =
        apicity_spec::endpoint("youtube", "POST", "videos.insert").expect("endpoint");
    let example = apicity_spec::example(endpoint).expect("an example");
    assert_eq!(example["source"], "youtube/videos-insert");
    let payload = &example["payload"];
    assert_eq!(
        payload["video"],
        json!({
            "_file": true,
            "filename": "jump.mp4",
            "contentType": "video/mp4",
            "size": 1318021,
        })
    );
    assert_eq!(payload["snippet"]["title"], "Apicity jump.mp4 test upload");
    assert_eq!(payload["status"]["privacyStatus"], "unlisted");
    assert!(!payload.to_string().contains("Bearer"));
}

/// The bodies the built packages take, each beside one they do not.
#[test]
fn three_packages_take_a_plain_request() {
    let messages = json!([{"role": "user", "content": "Hello"}]);
    let picture = json!({
        "model": "gpt-image-2-text-to-image",
        "input": {
            "prompt": "A serene mountain lake at sunrise.",
            "aspect_ratio": "1:1",
            "resolution": "2K",
        },
    });
    for (provider, path, body, lacking) in [
        (
            "openai",
            "v1.chat.completions",
            json!({"messages": messages}),
            "messages",
        ),
        ("kie", "api.v1.jobs.createTask", picture, "model"),
        (
            "xai",
            "v1.chat.completions",
            json!({"model": "grok-3", "messages": messages}),
            "messages",
        ),
    ] {
        let (_, endpoint) = apicity_spec::endpoint(provider, "POST", path).expect("endpoint");
        let issues = |body: &Value| apicity_spec::issues(endpoint, body).expect("a verdict");
        assert!(issues(&body).is_empty(), "{provider}");
        assert!(!issues(&without(&body, lacking)).is_empty(), "{provider}");
    }
}
