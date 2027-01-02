//! The rates of MachGen and the quotes of Seedance 2.6 on WaveSpeed, held
//! against the pages and price books they were read from
//! (`tests/unit/machgen-pricing.test.ts`,
//! `tests/unit/wavespeed-seedance-2p6.test.ts`).

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use apicity_cost::pricing::pricing_table;
use apicity_cost::slugs::{model_display_names, model_slugs};
use apicity_cost::{compute_estimate, EstimateRequest};
use serde_json::{json, Value};

fn evidence(file: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures")
        .join(file);
    let text = std::fs::read_to_string(&path).expect(file);
    serde_json::from_str(&text).expect(file)
}

/// The models whose price was read later than that of the page of 2026-10-25,
/// or on another page, each with a test of its own.
const PRICED_LATER: [&str; 19] = [
    "GPT-Image-2",
    "GPT-Image-2.5-Sunburst",
    "GPT-Image-2.5-Flare",
    "GPT-Image-2.6-Sunburst",
    "GPT-Image-2.6-Flare",
    "Nano-Banana-2",
    "Nano-Banana-2.1",
    "Seedream-5.5",
    "MAI-Image-2.7",
    "MAI-Image-2.7-Flash",
    "Gemini-Omni-1.2-Flash",
    "Seedance-2.5-Flash",
    "Kling-v4",
    "Seedance-2.6",
    "Kling-v4.5-preview",
    "Muse-Image-2.0",
    "Eleven-v4",
    "Fish-S3-Pro",
    "Fish-Drama-3",
];

#[test]
fn machgen_prices_exactly_the_models_of_the_evidence() {
    let page = evidence("machgen-evidence/machgen-pricing-2026-10-25.json");
    let rows = page["rows"].as_array().expect("rows");
    let name = |row: &Value| row["apiModel"].as_str().expect("a model").to_string();
    let has_prices = |row: &&Value| row.get("prices").is_some_and(|prices| !prices.is_null());
    let mut priced: BTreeSet<String> = rows.iter().filter(has_prices).map(name).collect();
    assert!(!priced.is_empty());
    priced.extend(PRICED_LATER.map(String::from));
    let table = pricing_table("machgen").expect("MachGen's rates");
    let found: BTreeSet<String> = table.keys().cloned().collect();
    assert_eq!(found, priced);
    for row in rows {
        // A row without a price says why.
        if let Some(reason) = row.get("unpriced") {
            assert!(!reason.as_str().expect("a reason").is_empty(), "{row}");
        }
    }
}

/// The day of the price book that a row was read from, where it is not that
/// of the first one.
const PRICE_BOOKS: [(&str, &str); 15] = [
    ("GPT-Image-2.6-Sunburst", "2026-11-18"),
    ("GPT-Image-2.6-Flare", "2026-11-18"),
    ("Seedance-2.5", "2026-11-25"),
    ("Seedance-2.0", "2026-10-29"),
    ("MiniMax-H3", "2026-12-17"),
    ("MiniMax-H3-Turbo", "2027-01-01"),
    ("Gemini-Omni-1.2-Flash", "2026-11-30"),
    ("Seedance-2.5-Flash", "2026-11-25"),
    ("Kling-v4", "2026-12-17"),
    ("Seedance-2.6", "2026-12-23"),
    ("Kling-v4.5-preview", "2026-12-28"),
    ("Muse-Image-2.0", "2026-12-23"),
    ("Eleven-v4", "2026-12-18"),
    ("Fish-S3-Pro", "2026-12-18"),
    ("Fish-Drama-3", "2026-12-18"),
];

#[test]
fn every_machgen_rate_names_the_page_it_was_read_from() {
    let page = |url: &str, day: &str| json!({"url": url, "asOf": day});
    let book = "https://api.machgen.ai/api/v0/billing/pricebook/public";
    let later = BTreeMap::from(PRICE_BOOKS);
    let table = pricing_table("machgen").expect("MachGen's rates");
    assert!(later.keys().all(|model| table.contains_key(*model)));
    for (model, row) in table {
        let row = serde_json::to_value(row).expect("a row");
        let is_image = row["kind"] == "perUnit" && row["unit"] == "images";
        let source = match (model.as_str(), later.get(model.as_str())) {
            ("Seedream-5.5", _) => page(
                "https://www.machgen.ai/docs/rest_api/models/seedream-5-5",
                "2026-11-20",
            ),
            ("MAI-Image-2.7" | "MAI-Image-2.7-Flash", _) => {
                page("https://www.machgen.ai/pricing", "2026-12-07")
            }
            (_, Some(day)) => page(book, day),
            (_, None) if is_image => page(book, "2026-10-30"),
            (_, None) => page("https://www.machgen.ai/pricing", "2026-10-25"),
        };
        assert_eq!(row["source"], source, "{model}");
    }
}

/// Every model of MachGen and its short name. The ones marked are sold by no
/// other provider: every other name is also that of the model elsewhere.
const MACHGEN_SLUGS: [(&str, &str, bool); 43] = [
    ("GPT-Image-2", "gi2", false),
    ("GPT-Image-2.5-Sunburst", "gi2p5sb", false),
    ("GPT-Image-2.5-Flare", "gi2p5fl", false),
    ("GPT-Image-2.6-Sunburst", "gi2p6sb", false),
    ("GPT-Image-2.6-Flare", "gi2p6fl", false),
    ("Nano-Banana-2", "nb2", false),
    ("Nano-Banana-2.1", "nb21", false),
    ("Seedream-5.5", "sd5p5", false),
    ("MAI-Image-2.7", "mai2p7", false),
    ("MAI-Image-2.7-Flash", "mai2p7f", false),
    ("Muse-Image-2.0", "musei2", false),
    ("MiniMax-H3", "mmh3", false),
    ("Seedance-2.5", "sd2p5", false),
    ("Seedance-2.0", "sd2", false),
    ("Alibaba-Wan-3.0", "wan3p0", false),
    ("HappyHorse-1.1", "hh1p1", false),
    ("Grok-Imagine-Video-1.5", "grokimgv1p5", false),
    ("Wan2.2-A14B", "wan2p2", false),
    ("LTX-2.3-Pro", "ltx2p3p", true),
    ("Vidu-Q3-Turbo", "viduq3t", true),
    ("Vidu-Q3-Pro", "viduq3p", true),
    ("MiniMax-H3-Turbo", "mmh3t", true),
    ("Seedance-2.0-Fast", "sd2f", false),
    ("Seedance-2.0-Mini", "sd2m", false),
    ("Kling-v3", "kling3", false),
    ("Vidu-Q4-Preview", "viduq4", false),
    ("Vidu-Q3-Pro-Fast", "viduq3pf", true),
    ("Pixverse-V6", "pixv6", false),
    ("Pixverse-C1", "pixc1", true),
    ("HappyHorse-1.0", "hh", false),
    ("Kling-o3", "klingo3", false),
    ("Vidu-Q3", "viduq3", true),
    ("Veo-3.1", "veo3p1", false),
    ("Veo-3.1-Fast", "veo3p1f", false),
    ("Grok-Imagine-Video", "grokimgv", false),
    ("Gemini-Omni-1.2-Flash", "geminiomni1p2f", false),
    ("Seedance-2.5-Flash", "sd2p5flash", false),
    ("Kling-v4", "kling4", false),
    ("Seedance-2.6", "sd2p6", false),
    ("Kling-v4.5-preview", "kling4p5", false),
    ("Eleven-v4", "elv4", false),
    ("Fish-S3-Pro", "fishs3p", true),
    ("Fish-Drama-3", "fishd3", true),
];

#[test]
fn a_model_of_machgen_has_the_name_it_has_elsewhere() {
    let slugs = model_slugs();
    let machgen: BTreeMap<&str, &str> = slugs["machgen"]
        .iter()
        .map(|(model, slug)| (model.as_str(), slug.as_str()))
        .collect();
    let named = MACHGEN_SLUGS.map(|(model, slug, _)| (model, slug));
    assert_eq!(machgen, BTreeMap::from(named));
    let elsewhere: BTreeSet<&str> = slugs
        .iter()
        .filter(|(provider, _)| *provider != "machgen")
        .flat_map(|(_, models)| models.values().map(String::as_str))
        .collect();
    for (model, slug, is_its_own) in MACHGEN_SLUGS {
        assert_eq!(!elsewhere.contains(slug), is_its_own, "{model} {slug}");
    }
    let displayed = model_display_names()["machgen"].keys();
    assert!(displayed.eq(slugs["machgen"].keys()));
}

/// WaveSpeed's quotes for `model`: those with an input of a known length, and
/// the others.
fn quotes(model: &str) -> (Vec<Value>, Vec<Value>) {
    let name = model.replace('/', "-");
    let evidence = evidence(&format!("wavespeed-evidence/{name}-2026-12-23.json"));
    assert_eq!(evidence["model"], model);
    let quotes = evidence["quotes"].as_array().expect("quotes");
    let has_length = |quote: &Value| quote.get("inputDurationSeconds").is_some();
    quotes.iter().cloned().partition(has_length)
}

fn estimate(model: &str, quote: &Value, length: Option<&Value>) -> (f64, String) {
    let request: EstimateRequest = serde_json::from_value(json!({
        "provider": "wavespeed",
        "endpoint": model,
        "payload": quote["inputs"],
        "costHints": {"inputDurationSeconds": length},
    }))
    .expect("a request");
    let found = compute_estimate(&request).expect("an estimate");
    (found.usd, found.warnings.join(" "))
}

/// A picture has no length, so neither image-to-video model has such a quote.
/// Each of the others has some, and no price without the length of the input.
#[test]
fn an_input_that_bills_has_no_price_without_its_length() {
    let tasks = [
        ("image-to-video", false),
        ("reference-to-video", true),
        ("video-edit", true),
        ("video-extend", true),
        ("text-to-video", true),
    ];
    for family in ["seedance-2.6", "seedance-2.6-flash"] {
        for (task, bills_input) in tasks {
            let model = format!("bytedance/{family}/{task}");
            let (measured, others) = quotes(&model);
            assert_eq!(!measured.is_empty(), bills_input, "{model}");
            for quote in &measured {
                let case = &quote["case"];
                let (usd, warnings) = estimate(&model, quote, None);
                assert_eq!(usd, 0.0, "{model} {case}");
                let named = warnings.contains("inputDurationSeconds");
                assert!(named, "{model} {case}: {warnings}");
                // The same call, whose length is known.
                let length = quote.get("inputDurationSeconds");
                let (usd, warnings) = estimate(&model, quote, length);
                assert!(usd > 0.0, "{model} {case}: {warnings}");
            }
            if !bills_input {
                let priced = |quote: &&Value| estimate(&model, quote, None).0 > 0.0;
                assert!(others.iter().any(|quote| priced(&quote)), "{model}");
            }
        }
    }
}
