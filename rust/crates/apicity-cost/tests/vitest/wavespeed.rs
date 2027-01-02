//! Dated WaveSpeed pages, published terms and example quotes.
use super::{array, fixture, price};
use serde_json::{json, Value};

fn evidence(name: &str) -> Value {
    fixture(&format!("wavespeed-evidence/{name}"))
}

fn source(id: &str, date: &str) {
    assert_eq!(
        price("wavespeed", id)["source"],
        json!({
            "url":format!("https://wavespeed.ai/models/{id}"),"asOf":date
        }),
        "{id}"
    );
}

fn page(id: &str, date: &str) -> Value {
    let name = id
        .replace('/', "-")
        .replace("lyria-3.5", "lyria-3p5")
        .replace("v9.5", "v9-5");
    let doc = evidence(&format!("{name}-2026-12-{date}"));
    assert_eq!(doc["model"], id);
    doc
}

#[test]
fn wan3_discounts_inputs_and_sources() {
    let doc = evidence("alibaba-wan-3-0-2026-11-30");
    let models = array(&doc["models"]);
    let inputs = json!(["duration", "resolution"]);
    let expected = [
        ("text-to-video", 95, 100000, inputs.clone()),
        ("image-to-video", 95, 100000, inputs),
        (
            "reference-to-video",
            95,
            300000,
            json!(["duration", "reference_videos", "resolution"]),
        ),
        (
            "video-edit",
            100,
            100000,
            json!(["duration", "resolution", "video"]),
        ),
    ];
    assert_eq!(models.len(), expected.len());
    for (model, (path, prior, base, fields)) in models.iter().zip(expected) {
        let id = format!("alibaba/wan-3.0/{path}");
        assert_eq!(model["id"], id);
        assert_eq!(model["prior_discount_rate"], prior);
        let page = &model["page"];
        assert_eq!(page["discount_rate"], 90);
        assert_eq!(page["base_price_micros"], base);
        assert_eq!(page["price_inputs"], fields);
        source(&id, "2026-11-30");
    }

    let doc = evidence("alibaba-wan-3-0-prime-2026-12-09");
    let models = array(&doc["models"]);
    let paths = [
        "image-to-video",
        "image-to-video-spicy",
        "reference-to-video",
        "text-to-video",
        "video-edit",
    ];
    assert_eq!(models.len(), paths.len());
    for (model, path) in models.iter().zip(paths) {
        let id = format!("alibaba/wan-3.0-prime/{path}");
        assert_eq!(model["id"], id);
        assert_eq!(
            model["base_price"],
            if path == "reference-to-video" {
                0.42
            } else {
                0.14
            }
        );
        source(&id, "2026-12-09");
    }
}

#[test]
fn image_and_speech_price_inputs() {
    for (id, file_day, as_of, inputs, usd) in [
        (
            "google/nano-banana-3/text-to-vector",
            "13",
            "13",
            json!([]),
            0.12,
        ),
        (
            "google/nano-banana-3/layer-decomposition",
            "13",
            "13",
            json!(["num_layers", "resolution"]),
            0.04,
        ),
        (
            "google/nano-banana-3/upscale",
            "13",
            "13",
            json!(["resolution"]),
            0.05,
        ),
        ("elevenlabs/eleven-v4", "25", "21", json!(["text"]), 0.12),
        (
            "elevenlabs/eleven-v4-turbo",
            "25",
            "21",
            json!(["text"]),
            0.06,
        ),
        ("heygen/voice", "12", "11", json!(["text"]), 0.035),
        ("heygen/voice/turbo", "12", "11", json!(["text"]), 0.005),
        (
            "elevenlabs/scribe-v3",
            "25",
            "25",
            json!(["audio", "keyterms"]),
            0.01,
        ),
    ] {
        let data = &page(id, file_day)["page"];
        assert_eq!(data["price_inputs"], inputs);
        assert_eq!(data["base_price"].as_f64().unwrap() / 1e6, usd);
        if id == "heygen/voice/turbo" {
            assert_eq!(data["formula_shape"], "08eaa13d0b86b95e");
        }
        if id == "elevenlabs/scribe-v3" {
            assert_eq!(data["price_unit"], "second");
        }
        source(id, &format!("2026-12-{as_of}"));
    }
}

#[test]
fn mureka_per_run_and_per_song() {
    for (version, op, micros, usd) in [
        ("v9.5", "generate-bgm", 225000, 0.225),
        ("v9.5", "generate-song", 225000, 0.225),
        ("v9.5", "prompt-to-song", 750000, 0.75),
        ("v9", "generate-bgm", 70000, 0.07),
        ("v9", "generate-song", 70000, 0.07),
    ] {
        let id = format!("mureka-ai/mureka-{version}/{op}");
        let per_song = version == "v9";
        let data = &page(&id, if per_song { "12" } else { "29" })["page"];
        assert_eq!(data["base_price"], micros);
        assert_eq!(data["min_price"], micros);
        assert_eq!(data["base_price"].as_f64().unwrap() / 1e6, usd);
        assert_eq!(data["variable_price"], per_song);
        assert_eq!(
            data["price_inputs"],
            if per_song {
                json!(["number_of_songs"])
            } else {
                json!([])
            }
        );
        source(&id, if per_song { "2026-12-11" } else { "2026-12-29" });
    }
}

#[test]
fn lyria_fixed_music_and_unvalidated_quotes() {
    for (id, micros, usd, count) in [
        ("google/lyria-3-pro/music", 80000, 0.08, 7),
        ("google/lyria-3.5/music", 100000, 0.1, 8),
        ("google/lyria-4/music", 125000, 0.125, 9),
    ] {
        let latest = id == "google/lyria-4/music";
        let doc = page(id, if latest { "25" } else { "12" });
        let data = &doc["page"];
        assert_eq!(data["base_price"], micros);
        assert_eq!(data["base_price"].as_f64().unwrap() / 1e6, usd);
        assert_eq!(data["min_price"], micros);
        assert_eq!(data["variable_price"], false);
        assert_eq!(data["price_unit"], "run");
        assert_eq!(data["price_inputs"], json!([]));
        let words = doc["llmsPricing"].as_str().unwrap();
        match id {
            "google/lyria-3-pro/music" => {
                assert!(words.contains("$0.08"));
                assert!(
                    words.contains("Adding an optional reference image does not change the price.")
                );
            }
            "google/lyria-3.5/music" => {
                assert!(words.contains("$0.10 per generated song"));
                assert!(words.contains("Billed per generation, not per second or token."));
            }
            _ => {
                assert_eq!(data["discount_rate"], 100);
                assert_eq!(words, "**$0.125 per generated song**, whatever its length.");
            }
        }
        source(id, if latest { "2026-12-25" } else { "2026-12-11" });
        let quotes = array(&doc["unvalidated"]);
        assert_eq!(quotes.len(), count);
        for item in quotes {
            assert_eq!(item["status"], 200);
            assert_eq!(item["price"], usd);
        }
    }
}

#[test]
fn elevenlabs_minimum_and_minute_steps() {
    for (id, base, min, usd) in [
        ("elevenlabs/music", 100000, 50000, 0.1),
        ("elevenlabs/music-v2", 750000, 750000, 0.75),
    ] {
        let doc = page(id, "13");
        let data = &doc["page"];
        assert_eq!(data["base_price"], base);
        assert_eq!(data["min_price"], min);
        assert_eq!(data["base_price"].as_f64().unwrap() / 1e6, usd);
        assert_eq!(data["variable_price"], true);
        assert_eq!(data["price_unit"], "run");
        assert_eq!(data["price_inputs"], json!(["music_length_ms"]));
        source(id, "2026-12-11");
        if id == "elevenlabs/music" {
            assert_eq!(data["min_price"].as_f64().unwrap() / 1e6, 0.05);
            continue;
        }
        assert!(doc["llmsPricing"]
            .as_str()
            .unwrap()
            .contains("rounded up to the next whole minute"));
        let mut steps: Vec<_> = array(&doc["quotes"])
            .iter()
            .map(|q| q["price"].as_f64().unwrap())
            .collect();
        steps.sort_by(f64::total_cmp);
        steps.dedup();
        assert_eq!(steps, [0.75, 1.5, 2.25, 3.75, 7.5]);
        let unvalidated = array(&doc["unvalidated"]);
        assert!(!unvalidated.is_empty());
        assert!(unvalidated.iter().all(|q| q["price"] == 0.75));
    }
}

fn quote<'a>(doc: &'a Value, case: &str) -> &'a Value {
    array(&doc["quotes"])
        .iter()
        .find(|q| q["case"].as_str().unwrap().contains(case))
        .unwrap()
}

fn close_to(quote: &Value, usd: f64) {
    assert!((quote["price"].as_f64().unwrap() - usd).abs() < 0.5e-9);
}

#[test]
fn happywan_and_pixverse_rounding_and_caps() {
    for (model, amount, cap) in [
        ("happywan", 0.8, (2.0 + 45.0) * 0.05),
        ("happywan-prime", 0.728, (2.0 + 0.6 * 45.0) * 0.07),
    ] {
        let doc = page(&format!("alibaba/{model}/reference-to-video"), "16");
        assert_eq!(
            doc["page"]["price_inputs"],
            json!(["duration", "reference_videos", "resolution"])
        );
        let combined = quote(&doc, "combined, then rounded");
        assert_eq!(combined["inputDurationSeconds"], 13.1);
        assert_eq!(combined["price"], amount);
        close_to(quote(&doc, "over 45"), cap);
    }
    for op in ["text", "image", "reference"] {
        let doc = page(&format!("pixverse/pixverse-v7/{op}-to-video"), "16");
        assert_eq!(doc["page"]["discount_rate"], 100);
        let inputs = &doc["page"]["price_inputs"];
        if op != "reference" {
            assert_eq!(inputs, &json!(["duration", "resolution"]));
            continue;
        }
        assert_eq!(inputs, &json!(["duration", "resolution", "videos"]));
        let combined = quote(&doc, "combined, then rounded");
        assert_eq!(combined["inputDurationSeconds"], 13.1);
        close_to(combined, (3.0 + 14.0) * 0.04);
        close_to(quote(&doc, "jump x4"), (3.0 + 30.0) * 0.04);
        close_to(quote(&doc, "jump x5"), (60.0 + 30.0) * 0.04);
    }
}

#[test]
fn video_page_inputs_prices_and_formula_ids() {
    let duration = ["duration"];
    let sizes = ["duration", "resolution"];
    let refs = ["duration", "reference_images", "reference_videos"];
    let sized_refs = [
        "duration",
        "reference_images",
        "reference_videos",
        "resolution",
    ];
    let audio_refs = [
        "duration",
        "reference_audios",
        "reference_images",
        "reference_videos",
        "resolution",
    ];
    let cases: [(&str, &[&str], i32, i32, i32, &str); 13] = [
        (
            "alibaba/wan-3.0-prime/video-extend",
            &sizes,
            140000,
            70000,
            90,
            "7455abfba686eec1",
        ),
        (
            "alibaba/wan-3.0/video-extend",
            &sizes,
            100000,
            50000,
            90,
            "7455abfba686eec1",
        ),
        (
            "minimax/h3-highspeed/image-to-video",
            &duration,
            60000,
            60000,
            100,
            "4bf315dbf181df1b",
        ),
        (
            "minimax/h3-lite/image-to-video",
            &sizes,
            40000,
            25000,
            100,
            "a91750340917d168",
        ),
        (
            "wavespeed-ai/minimax-h3-singularity/image-to-video",
            &sizes,
            100000,
            50000,
            50,
            "ac7f16e0e99b8326",
        ),
        (
            "wavespeed-ai/minimax-h3/image-to-video",
            &sizes,
            80000,
            40000,
            50,
            "ac7f16e0e99b8326",
        ),
        (
            "minimax/h3-highspeed/text-to-video",
            &duration,
            60000,
            60000,
            100,
            "4bf315dbf181df1b",
        ),
        (
            "minimax/h3-lite/text-to-video",
            &sizes,
            40000,
            25000,
            100,
            "a91750340917d168",
        ),
        (
            "wavespeed-ai/minimax-h3/text-to-video",
            &sizes,
            80000,
            40000,
            50,
            "ac7f16e0e99b8326",
        ),
        (
            "minimax/h3-highspeed/reference-to-video",
            &refs,
            60000,
            60000,
            100,
            "c4780e2e9aaa55fb",
        ),
        (
            "minimax/h3-lite/reference-to-video",
            &sized_refs,
            40000,
            25000,
            100,
            "018a59e408054cdc",
        ),
        (
            "wavespeed-ai/minimax-h3-singularity/reference-to-video",
            &audio_refs,
            300000,
            50000,
            50,
            "73613d68d23ba0ed",
        ),
        (
            "wavespeed-ai/minimax-h3/reference-to-video",
            &audio_refs,
            300000,
            50000,
            50,
            "73613d68d23ba0ed",
        ),
    ];
    for (model, inputs, base, min, discount, formula) in cases {
        let data = &page(model, "17")["page"];
        assert_eq!(data["price_inputs"], json!(inputs), "{model}");
        assert_eq!(data["base_price"], base, "{model}");
        assert_eq!(data["min_price"], min, "{model}");
        assert_eq!(data["discount_rate"], discount, "{model}");
        assert_eq!(data["formula_shape"], formula, "{model}");
        source(model, "2026-12-17");
    }
}

#[test]
fn muse_video_terms() {
    for (op, field, terms) in [
        ("text-to-video", "duration", None),
        (
            "reference-to-video",
            "duration",
            Some("Reference images and audio add no separate charge."),
        ),
        (
            "video-edit",
            "video",
            Some("Reference images and audio carry no extra charge."),
        ),
    ] {
        let doc = page(&format!("meta/muse-video-2/{op}"), "18");
        let data = &doc["page"];
        assert_eq!(data["price_inputs"], json!([field]));
        assert_eq!(data["discount_rate"], 100);
        assert_eq!(data["base_price"], 80000);
        if let Some(text) = terms {
            assert!(doc["llmsPricing"].as_str().unwrap().contains(text));
        }
    }
}
