//! Facts in the saved KIE price cards, separate from the migrated rate table.
use serde_json::Value;
use std::path::Path;

fn evidence(name: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures/kie-pricing-evidence")
        .join(format!("{name}.json"));
    serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap()
}

fn rows(card: &Value) -> &[Value] {
    card["feed"]["rows"].as_array().unwrap()
}

#[test]
fn gemini_extend_has_two_resolutions() {
    let card = evidence("google-gemini-omni-flash-1-2-extend-2026-11-19");
    let mut names: Vec<_> = rows(&card)
        .iter()
        .map(|r| r["modelDescription"].as_str().unwrap())
        .collect();
    names.sort_unstable();
    assert_eq!(
        names,
        [
            "google/gemini-omni-flash-1-2-extend, video, 360p",
            "google/gemini-omni-flash-1-2-extend, video, 720p",
        ]
    );
}

#[test]
fn kling_long_image_has_eight_tiers_and_one_input_charge() {
    let card = evidence("kling-4-0-long-image-2026-11-19");
    let all = rows(&card);
    assert_eq!(all.len(), 9);
    let tiers = all.iter().filter(|r| {
        !r["modelDescription"]
            .as_str()
            .unwrap()
            .contains("input image")
    });
    assert_eq!(tiers.count(), 8);
}

#[test]
fn muse_video_price_description_agrees_with_the_feed() {
    let card = evidence("muse-video-2-0-2026-12-19");
    let all = rows(&card);
    assert_eq!(all.len(), 1);
    let row = &all[0];
    assert_eq!(
        row["modelDescription"],
        "Muse Video 2.0, video generation, 720p"
    );
    assert_eq!(row["creditPrice"], "6");
    assert_eq!(row["creditUnit"], "per second");
    assert_eq!(row["usdPrice"], "0.03");
    let description = card["model_price"]["pricingDesc"].as_str().unwrap();
    assert!(description.contains("6 credits ($0.03)/s"));
}
