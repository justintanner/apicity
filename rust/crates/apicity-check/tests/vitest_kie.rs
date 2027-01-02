//! The enum branch accepts every listed model. Check each alias separately
//! so an alias that also accepts a different family's IDs cannot hide there.
use apicity_check::Schemas;
use apicity_script::Regex;
use serde_json::Value;
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

fn collect_aliases(document: &Value, out: &mut Vec<Regex>) {
    if let Some(branches) = document["anyOf"].as_array() {
        for branch in branches {
            collect_aliases(branch, out);
        }
    } else if let Some(pattern) = document["pattern"].as_str() {
        out.push(Regex::new(pattern, "").unwrap());
    }
}

#[test]
fn each_media_alias_owns_exactly_one_family() {
    let spec = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec");
    let text = fs::read_to_string(spec.join("schemas/kie.json")).unwrap();
    let schemas = Box::leak(Box::new(Schemas::read(text.leak()).unwrap()));
    let document = schemas
        .document(schemas.named()["KieMediaModelSchema"])
        .unwrap();
    let mut aliases = Vec::new();
    collect_aliases(&document, &mut aliases);
    assert_eq!(aliases.len(), FAMILIES.len());

    let bytes = fs::read(spec.join("surface/kie.json")).unwrap();
    let surface: Value = serde_json::from_slice(&bytes).unwrap();
    let models = surface["constants"]["KIE_MEDIA_MODELS"].as_array().unwrap();
    let matches: Vec<BTreeSet<&str>> = aliases
        .iter()
        .map(|alias| {
            models
                .iter()
                .map(|id| id.as_str().unwrap())
                .filter(|id| alias.test(id))
                .collect()
        })
        .collect();

    for &(family, listed) in FAMILIES {
        let expected: BTreeSet<_> = listed.iter().copied().collect();
        for id in listed {
            let owners: Vec<_> = matches.iter().filter(|ids| ids.contains(id)).collect();
            assert_eq!(owners.len(), 1, "{family} model {id}");
            // All members must have the same owner, with no foreign ID.
            assert_eq!(owners[0], &expected, "{family} model {id}");
        }
    }
}

// MEDIA_MODEL_FAMILIES[].listed in tests/unit/kie-zod.test.ts. Keep the
// expected sets independent of the patterns and the catalogue under test.
const FAMILIES: &[(&str, &[&str])] = &[
    (
        "Kling",
        &[
            "kling-3.0/video",
            "kling-3.0/motion-control",
            "kling/v3-turbo-image-to-video",
            "kling/v3-turbo-text-to-video",
            "kling-2.6/image-to-video",
            "kling-2.6/motion-control",
            "kling-2.6/text-to-video",
            "kling/ai-avatar-pro",
            "kling/ai-avatar-standard",
            "kling/v2-1-master-image-to-video",
            "kling/v2-1-master-text-to-video",
            "kling/v2-1-pro",
            "kling/v2-1-standard",
            "kling/v2-5-turbo-image-to-video-pro",
            "kling/v2-5-turbo-text-to-video-pro",
            "kling-4.0/reference-to-video",
            "kling-4.0/keyframe-to-video",
            "kling-4.0/flash-keyframe-to-video",
            "kling-4.0/flash-reference-to-video",
            "kling-4.5-preview/text-to-video",
            "kling-4.5-preview/image-to-video",
            "kling-4.5-preview/reference-to-video",
        ],
    ),
    (
        "Kling Omni",
        &[
            "kling-3.0-omni/text-to-video",
            "kling-3.0-omni/image-to-video",
            "kling-3.0-omni/reference-to-video",
            "kling-3.0-omni/transformation",
        ],
    ),
    (
        "Grok Imagine",
        &[
            "grok-imagine/text-to-image",
            "grok-imagine/image-to-image",
            "grok-imagine/text-to-video",
            "grok-imagine/image-to-video",
            "grok-imagine/extend",
            "grok-imagine/upscale",
            "grok-imagine-video-1-5-preview",
        ],
    ),
    (
        "Nano Banana",
        &[
            "nano-banana-pro",
            "nano-banana-2",
            "nano-banana-2-1",
            "nano-banana-3",
            "nano-banana-3-layer-decomposition",
            "nano-banana-3-upscale",
            "nano-banana-3-segment",
            "nano-banana-2-lite",
        ],
    ),
    (
        "GPT Image",
        &[
            "gpt-image/1.5-image-to-image",
            "gpt-image/1.5-text-to-image",
            "gpt-image-2-image-to-image",
            "gpt-image-2-text-to-image",
            "gpt-image-2-5-flare-image-to-image",
            "gpt-image-2-5-flare-text-to-image",
            "gpt-image-2-5-sunburst-image-to-image",
            "gpt-image-2-5-sunburst-text-to-image",
            "gpt-image-2-6/sunburst-text-to-image",
            "gpt-image-2-6/sunburst-image-to-image",
            "gpt-image-2-6/flare-text-to-image",
            "gpt-image-2-6/flare-image-to-image",
            "gpt-image-2-6/economy-text-to-image",
            "gpt-image-2-6/economy-image-to-image",
        ],
    ),
    (
        "Seedream",
        &[
            "seedream/5-lite-image-to-image",
            "seedream/5-lite-text-to-image",
            "seedream/5-pro-image-to-image",
            "seedream/5-pro-text-to-image",
            "seedream/5-flash-text-to-image",
            "seedream/5-flash-image-to-image",
            "seedream/5-pro-layer-decomposition",
            "seedream/5-flash-layer-decomposition",
            "seedream/5-5-image-to-image",
            "seedream/5-5-text-to-image",
            "seedream/5-5-layer-decomposition",
            "seedream/4.5-text-to-image",
            "seedream/4.5-edit",
        ],
    ),
    (
        "Qwen",
        &[
            "qwen2/text-to-image",
            "qwen2/image-edit",
            "qwen2-1/text-to-image",
            "qwen2-1/image-to-image",
            "qwen3/text-to-image",
            "qwen3/image-to-image",
            "qwen3/pro-text-to-image",
            "qwen3/pro-image-to-image",
        ],
    ),
    (
        "Seedance",
        &[
            "bytedance/seedance-2-fast",
            "bytedance/seedance-2",
            "bytedance/seedance-2-mini",
        ],
    ),
    (
        "Wan",
        &[
            "wan/3-0-video",
            "wan/3-0-video-prime",
            "wan/2-7-image-to-video",
            "wan/2-7-text-to-video",
            "wan/2-7-r2v",
            "wan/2-7-videoedit",
            "wan/2-7-image",
            "wan/2-7-image-pro",
            "wan/2-2-a14b-image-to-video-turbo",
            "wan/2-2-a14b-speech-to-video-turbo",
            "wan/2-2-a14b-text-to-video-turbo",
            "wan/2-2-animate-move",
            "wan/2-2-animate-replace",
            "wan/2-5-image-to-video",
            "wan/2-5-text-to-video",
            "wan/2-6-flash-image-to-video",
            "wan/2-6-flash-video-to-video",
            "wan/2-6-image-to-video",
            "wan/2-6-text-to-video",
            "wan/2-6-video-to-video",
        ],
    ),
    (
        "HappyHorse",
        &[
            "happyhorse/text-to-video",
            "happyhorse/image-to-video",
            "happyhorse/reference-to-video",
            "happyhorse/video-edit",
            "happyhorse-1-1/text-to-video",
            "happyhorse-1-1/image-to-video",
            "happyhorse-1-1/reference-to-video",
        ],
    ),
    (
        "ElevenLabs",
        &[
            "elevenlabs/audio-isolation",
            "elevenlabs/text-to-dialogue-v3",
            "elevenlabs/text-to-speech-multilingual-v2",
            "elevenlabs/text-to-speech-turbo-2-5",
            "elevenlabs/text-to-speech-v4",
            "elevenlabs/text-to-speech-v4-turbo",
            "elevenlabs/sound-effect-v2",
        ],
    ),
    (
        "PixVerse",
        &[
            "pixverse-v6/text-to-video",
            "pixverse-v6/image-to-video",
            "pixverse-v6/transition",
            "pixverse-v6/extend",
            "pixverse-v6/reference-to-video",
            "pixverse-v6-max/text-to-video",
            "pixverse-v6-max/image-to-video",
            "pixverse-v7/text-to-video",
            "pixverse-v7/image-to-video",
            "pixverse-v7/reference-to-video",
        ],
    ),
];
