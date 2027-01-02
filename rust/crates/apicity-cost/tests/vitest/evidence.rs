//! Check the sources of the rate tables independently of the table vectors.
use super::{array, fixture, keys, price, read};
use apicity_cost::pricing::pricing_table;
use serde_json::{json, Value};

fn kie(file: &str) -> Value {
    fixture(&format!("kie-pricing-evidence/{file}"))
}

fn rows(feed: &Value) -> &[Value] {
    array(&feed["feed"]["rows"])
}

fn descriptions(feed: &Value) -> Vec<&str> {
    rows(feed)
        .iter()
        .map(|r| r["modelDescription"].as_str().unwrap())
        .collect()
}

#[test]
fn fireworks_models_are_exactly_the_snapshot_keys() {
    let pin = fixture("fireworks-pricing-2026-11-04");
    let mut expected: Vec<_> = ["standard", "modelSizes", "embeddingInput"]
        .iter()
        .flat_map(|group| keys(&pin[group]))
        .collect();
    let mut found: Vec<_> = pricing_table("fireworks")
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    expected.sort_unstable();
    found.sort_unstable();
    assert!(!expected.is_empty());
    assert_eq!(found, expected);
}

#[test]
fn luna_credits_are_per_million() {
    let doc = kie("chat-models-2026-12-08");
    let luna = &doc["models"][0];
    assert_eq!(luna["id"], "gpt-5-6-luna");
    let mut amounts = json!({});
    for row in array(&luna["feedRows"]) {
        let kind = row["modelDescription"]
            .as_str()
            .unwrap()
            .rsplit(", ")
            .next()
            .unwrap();
        let credits: f64 = row["creditPrice"].as_str().unwrap().parse().unwrap();
        amounts[kind] = json!(credits * doc["creditUsd"].as_f64().unwrap());
    }
    let rates = &luna["ratesUsdPerMillion"];
    assert_eq!(
        amounts,
        json!({"Input":rates["input"],"Output":rates["output"],
        "Cached Input":rates["cacheRead"],"Cache Writes":rates["cacheWrite"]})
    );
    assert_eq!(price("kie", "gpt-5-6-luna")["source"]["asOf"], "2026-12-08");
}

#[test]
fn economy_image_feed_and_requests() {
    for mode in ["text-to-image", "image-to-image"] {
        let doc = kie(&format!("gpt-image-2-6-economy-{mode}-2026-11-19"));
        let [row] = rows(&doc) else {
            panic!("expected one {mode} price")
        };
        assert_eq!(
            row["modelDescription"],
            format!("gpt-image-2-6-economy, {mode}, 1K")
        );
        assert_eq!(row["creditUnit"], "per image");
        let text = format!(
            "{} credits (${}) per 1K image",
            row["creditPrice"].as_str().unwrap(),
            row["usdPrice"].as_str().unwrap()
        );
        assert!(doc["models_api"]["entry"]["pricingDesc"]
            .as_str()
            .unwrap()
            .contains(&text));
        assert_eq!(row["anchor"], doc["source"]);
        let model = format!("gpt-image-2-6/economy-{mode}");
        assert_eq!(
            price("kie", &model)["source"],
            json!({"url":doc["source"],"asOf":"2026-11-19"})
        );
        if mode == "text-to-image" {
            let inputs: Vec<_> = array(&doc["recordings"])
                .iter()
                .map(|r| keys(&r["request"]))
                .collect();
            assert_eq!(
                inputs,
                [
                    vec![
                        "prompt",
                        "aspect_ratio",
                        "background",
                        "output_format",
                        "frame_count",
                        "frame_duration_ms"
                    ],
                    vec!["prompt", "aspect_ratio"]
                ]
            );
        }
    }
}

#[test]
fn happywan_lists_standard_and_prime() {
    for (name, n) in [
        ("happywan-2026-12-08", 9),
        ("happywan-prime-4k-2026-12-17", 13),
    ] {
        let doc = kie(name);
        assert_eq!(rows(&doc).len(), n);
        let models: Vec<_> = array(&doc["models_api"]["entries"])
            .iter()
            .map(|m| m["model"].as_str().unwrap())
            .collect();
        assert_eq!(models, ["happywan/video", "happywan/video-prime"]);
    }
}

#[test]
fn upscale_tiers_anchors_and_examples() {
    for (file, model, unit, url, tiers, rates) in [
        (
            "kie-image-upscale",
            "kie/image-upscale",
            "images",
            "https://kie.ai/image-upscaler",
            ["2K", "4K", "8K"],
            json!({"2K":0.0075,"4K":0.02,"8K":0.06}),
        ),
        (
            "video-upscale",
            "video/upscale",
            "seconds",
            "https://kie.ai/video-upscaler",
            ["1080P", "2K", "4K"],
            json!({"1080P":0.0075,"2K":0.015,"4K":0.03}),
        ),
    ] {
        let doc = kie(&format!("{file}-2026-11-12"));
        let labels: Vec<_> = descriptions(&doc)
            .iter()
            .map(|s| s.split(", ").nth(2).unwrap().split(' ').next().unwrap())
            .collect();
        assert_eq!(labels, tiers);
        let entry = price("kie", model);
        assert_eq!(entry["kind"], "perUnit");
        assert_eq!(entry["unit"], unit);
        assert_eq!(entry["rates"], rates);
        assert_eq!(entry["source"], json!({"url":url,"asOf":"2026-11-12"}));
        assert!(rows(&doc).iter().all(|row| row["anchor"] == url));
        let examples = array(&doc["docs"][0]["callbackExamples"]);
        assert_eq!(examples.len(), 1);
        assert_eq!(examples[0].get("creditsConsumed"), Some(&Value::Null));
        assert!(rows(&doc).iter().all(|r| r["creditPrice"].is_string()));
    }
}

#[test]
fn kling_and_minimax_image_options() {
    let pin = kie("kling-4-0-image-2026-11-19");
    let mut names = descriptions(&pin);
    names.sort_unstable();
    assert_eq!(
        names,
        [
            "kling image 4.0, image, 2K",
            "kling image 4.0, image, 4K",
            "kling image 4.0, image, 8K",
            "kling image 4.0, image, reference image or element (each)"
        ]
    );
    for mode in ["text-to-image", "image-edit"] {
        let doc = kie(&format!("minimax-h3-{mode}-2026-11-12"));
        let mut tiers = Vec::new();
        let mut references = Vec::new();
        for row in rows(&doc) {
            let desc = row["modelDescription"].as_str().unwrap();
            if desc.contains("reference image") {
                references.push(row["creditPrice"].as_str().unwrap());
            } else {
                let tier = desc
                    .rsplit(", ")
                    .next()
                    .unwrap()
                    .split(" (")
                    .next()
                    .unwrap();
                tiers.extend(tier.split(" / "));
            }
        }
        tiers.sort_unstable();
        assert_eq!(tiers, ["1K", "2K", "4K"]);
        if mode == "image-edit" {
            assert_eq!(references, ["0.5"]);
        } else {
            assert!(references.is_empty());
        }
    }
}

#[test]
fn ltx_video_feed_order() {
    for (name, tier, inputs, resolutions) in [
        (
            "fast",
            "Fast",
            &["audio", "image", "text"][..],
            &["720p", "1080p", "1440p"][..],
        ),
        ("pro", "Pro", &["image", "text"][..], &["720p", "1080p"][..]),
    ] {
        for input in inputs {
            let doc = kie(&format!("ltx-2-5-{name}-{input}-to-video-2026-11-20"));
            let expected: Vec<_> = resolutions
                .iter()
                .map(|res| format!("LTX 2.5 {tier}, {input} to video, {res}"))
                .collect();
            assert_eq!(descriptions(&doc), expected);
        }
    }
}

#[test]
fn seedance_video_feed_and_4k_description() {
    for (suffix, model, resolutions) in [
        (
            "4k",
            "bytedance/seedance-2-5",
            &["4K", "1080p", "720p", "480p"][..],
        ),
        (
            "flash",
            "bytedance/seedance-2-5-flash",
            &["720p", "480p"][..],
        ),
    ] {
        let doc = kie(&format!("seedance-2-5-{suffix}-2026-11-19"));
        let mut expected = Vec::new();
        for res in resolutions {
            expected.push(format!("{model}, {res} with video"));
            expected.push(format!("{model}, {res} no video"));
        }
        assert_eq!(descriptions(&doc), expected);
        if suffix == "4k" {
            assert!(doc["models_api"]["entry"]["pricingDesc"]
                .as_str()
                .unwrap()
                .contains(
                    "4K: 155 credits/s ($0.775/s, with video) | 251 credits/s ($1.255/s, no video)"
                ));
        }
    }
}

#[test]
fn wan3_public_and_keyed_feeds_agree() {
    let doc = fixture("nunchux-evidence/nunchux-wan-3-0-prime-2026-11-30");
    let feeds: Vec<_> = doc["feeds"].as_object().unwrap().values().collect();
    assert_eq!(feeds.len(), 2);
    let billing = |feed: &Value| {
        let mut result = json!({});
        for model in keys(feed) {
            let row = &feed[model];
            result[model] = json!([
                row["prices"],
                row["input_video_billed"],
                row["max_billable_input_video_seconds"]
            ]);
        }
        result
    };
    assert!(!keys(feeds[0]).is_empty());
    assert_eq!(billing(feeds[0]), billing(feeds[1]));
}

#[test]
fn xai_rates_change_from_the_historical_catalog() {
    let har = read("recordings/xai_3613880225/language-models-list_3294070707/recording.har");
    let response: Value = serde_json::from_str(
        har["log"]["entries"][0]["response"]["content"]["text"]
            .as_str()
            .unwrap(),
    )
    .unwrap();
    let catalog = array(&response["models"]);
    for (id, historical, input, output) in [
        ("grok-4", 3.0, 1.25, 2.5),
        ("grok-4-fast", 0.2, 1.25, 2.5),
        ("grok-code-fast-1", 0.2, 1.0, 2.0),
        ("grok-4.20-0309-reasoning", 2.0, 1.25, 2.5),
    ] {
        let row = catalog
            .iter()
            .find(|r| {
                r["id"] == id
                    || (matches!(id, "grok-4" | "grok-4-fast")
                        && array(&r["aliases"]).iter().any(|a| a == id))
            })
            .unwrap();
        assert_eq!(
            row["prompt_text_token_price"].as_f64().unwrap() / 1e4,
            historical
        );
        let rate = &price("xai", id)["rate"];
        assert_eq!(rate["input"].as_f64().unwrap(), input);
        assert_eq!(rate["cacheRead"], 0.2);
        assert_eq!(rate["output"].as_f64().unwrap(), output);
    }
}
