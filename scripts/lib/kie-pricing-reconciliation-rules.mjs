/**
 * Family-specific rules for the Kie pricing reconciliation.
 *
 * The reconciliation engine owns inventory discovery, validation, and
 * rendering. This module owns the intentionally uneven upstream vocabulary
 * and the representative payloads needed to exercise it.
 */

export const MODEL_FAMILY_REGISTRATIONS = Object.freeze([
  {
    family: "explicit-operation",
    mapping: "EXPLICIT_OPERATION_MAPPINGS",
    payloadStrategy: "generic-create-task-or-endpoint",
    exceptionDisposition: "none",
  },
  {
    family: "marketplace-family",
    mapping: "FAMILY_MAPPING_RULES",
    payloadStrategy: "generic-create-task-or-endpoint",
    exceptionDisposition: "known-false-mapping",
  },
  {
    family: "seedance",
    mapping: "marketplace-family",
    payloadStrategy: "seedance-2-5-override",
    exceptionDisposition: "rate-conflict",
  },
  {
    family: "resolution-and-duration",
    mapping: "marketplace-family",
    payloadStrategy: "generic-create-task-or-endpoint",
    exceptionDisposition: "pricing-only",
  },
  {
    family: "selector-vocabulary",
    mapping: "marketplace-family",
    payloadStrategy: "selector-aware",
    exceptionDisposition: "known-false-mapping",
  },
  {
    family: "audio-and-reference-inputs",
    mapping: "marketplace-family",
    payloadStrategy: "reference-aware",
    exceptionDisposition: "known-false-mapping",
  },
  {
    family: "suno-operations",
    mapping: "explicit-or-marketplace-family",
    payloadStrategy: "operation-aware",
    exceptionDisposition: "known-false-mapping",
  },
  {
    family: "image-and-video-inputs",
    mapping: "marketplace-family",
    payloadStrategy: "media-input-aware",
    exceptionDisposition: "known-false-mapping",
  },
]);

export function validateFamilyRegistrations() {
  const requiredFields = [
    "family",
    "mapping",
    "payloadStrategy",
    "exceptionDisposition",
  ];
  const seen = new Set();
  for (const registration of MODEL_FAMILY_REGISTRATIONS) {
    for (const field of requiredFields) {
      if (
        typeof registration[field] !== "string" ||
        registration[field].length === 0
      ) {
        throw new Error(
          `Kie family registration ${registration.family ?? "unknown"} lacks ${field}`
        );
      }
    }
    if (seen.has(registration.family)) {
      throw new Error(
        `duplicate Kie family registration: ${registration.family}`
      );
    }
    seen.add(registration.family);
  }
  return MODEL_FAMILY_REGISTRATIONS;
}

// Shared by the six Kling 4.0 variants below (ac-0t56dd).
const KLING_40_EXCEPTION = Object.freeze({
  status: "pricing-only",
  provenance:
    "tests/fixtures/kie-pricing-evidence/kling-4-0-2026-10-25.json: feed rows and https://kie.ai/kling-4-0 tabs read 2026-10-25: 28.5/42.5 credits = 0.1425/0.2125 USD/s at 720p/1080p, 17/25.5 credits = 0.085/0.1275 USD/s with video input",
  rationale:
    "Kling 4.0 was added after the frozen September catalog; the dated feed and page capture supplies the rates, and the docs callback examples (285 and 425 credits for 10 s) confirm them.",
});

// Shared by the sixteen PixVerse V6 Max variants below (ac-hp0emr).
const PIXVERSE_V6_MAX_EXCEPTION = Object.freeze({
  status: "pricing-only",
  provenance:
    "tests/fixtures/kie-pricing-evidence/pixverse-v6-max-2026-10-25.json: feed rows and both https://kie.ai/pixverse-v6-max tabs read 2026-10-25: 4.8-22.4 credits = 0.024-0.112 USD/s by quality and audio",
  rationale:
    "PixVerse V6 Max was added after the frozen September catalog; the dated feed and page capture supplies the rates, and the docs callback examples (44 credits for 5 s at 720p) confirm them.",
});

// KIE repriced these Kling models on 2026-11-05, when a promotion ended, so their
// frozen September rows no longer say what KIE bills (ac-6jp17g). The Omni keys
// have no frozen row and keep their own entries below.
const KLING_REPRICED_2026_11_05 = Object.freeze({
  "kling-3.0/video": ["std", "std|sound", "pro", "pro|sound", "4K", "4K|sound"],
  "kling-3.0/motion-control": ["720p", "1080p"],
  "kling/v3-turbo-image-to-video": ["720p", "1080p"],
  "kling/v3-turbo-text-to-video": ["720p", "1080p"],
  "kling-2.6/text-to-video": ["5|silent", "10|silent", "5|sound", "10|sound"],
  "kling-2.6/image-to-video": ["5|silent", "10|silent", "5|sound", "10|sound"],
  "kling-2.6/motion-control": ["720p", "1080p"],
  "kling/ai-avatar-standard": [""],
  "kling/ai-avatar-pro": [""],
  "kling/v2-5-turbo-text-to-video-pro": ["5", "10"],
  "kling/v2-5-turbo-image-to-video-pro": ["5", "10"],
  "kling/v2-1-standard": ["5", "10"],
  "kling/v2-1-pro": ["5", "10"],
  "kling/v2-1-master-text-to-video": ["5", "10"],
  "kling/v2-1-master-image-to-video": ["5", "10"],
});
const KLING_REPRICE_PROVENANCE =
  "tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-05.json: the feed and page read 2026-11-05 print the new credit figures";

// KIE republished gemini-omni-video and google/gemini-omni-flash-1-1 per second
// of output by resolution on 2026-12-09, the shape google/gemini-omni-flash-1-2
// has, so their frozen September per-video rows no longer say what KIE bills
// (ac-8xslvw).
const GEMINI_OMNI_PER_SECOND_2026_12_09 = Object.freeze({
  "gemini-omni-video": ["720p", "1080p", "4k"],
  "google/gemini-omni-flash-1-1": ["360p", "720p", "1080p", "4k"],
});
const GEMINI_OMNI_PER_SECOND_PROVENANCE = Object.freeze({
  "gemini-omni-video":
    "tests/fixtures/kie-pricing-evidence/gemini-omni-per-second-2026-12-09.json: feed rows and models pricingDesc read 2026-12-09: 9/10/22 credits = 0.045/0.05/0.11 USD per output second at 720p/1080p/4k",
  "google/gemini-omni-flash-1-1":
    "tests/fixtures/kie-pricing-evidence/gemini-omni-per-second-2026-12-09.json: feed rows and models pricingDesc read 2026-12-09: 4/9/10/22 credits = 0.02/0.045/0.05/0.11 USD per output second at 360p/720p/1080p/4k",
});

export const RUNTIME_VARIANT_EXCEPTIONS = Object.freeze([
  {
    key: "veo/extend",
    variant: "lite",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/veo-extend-lite-2026-12-10.json: the feed and GET /api/v1/models/veo/extend/price read 2026-12-10 print Extend Lite at 30 credits = 0.15 USD per extension",
    rationale:
      "The frozen September feed printed the same 30 credits but spelled the unit 'per vedio', so its cell cannot be reconciled. KIE retired fast and quality on 2026-12-09, leaving lite its only extension tier. No recording bills this cell.",
  },
  ...Object.entries(GEMINI_OMNI_PER_SECOND_2026_12_09).flatMap(
    ([key, variants]) =>
      variants.map((variant) => ({
        key,
        variant,
        status: "pricing-only",
        provenance: GEMINI_OMNI_PER_SECOND_PROVENANCE[key],
        rationale:
          "KIE moved this model from per-video to per-second billing after the frozen September catalog; the dated feed capture supplies the rates. The September recording shows the old bill.",
      }))
  ),
  ...Object.entries(KLING_REPRICED_2026_11_05).flatMap(([key, variants]) =>
    variants.map((variant) => ({
      key,
      variant,
      status: "pricing-only",
      provenance: KLING_REPRICE_PROVENANCE,
      rationale:
        "The frozen September feed predates the 2026-11-05 reprice, so the dated feed and the page are the witnesses. Recordings from before that date still show the old bills.",
    }))
  ),
  ...[
    "wan/2-6-text-to-video",
    "wan/2-6-image-to-video",
    "wan/2-6-video-to-video",
  ].flatMap((key) =>
    ["5|1080p", "10|1080p"].map((variant) => ({
      key,
      variant,
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-04.json: the feed and page read 2026-11-04 print 105 and 210 credits = 0.525 and 1.05 USD per video",
      rationale:
        "The frozen September feed printed 104.5 and 209.5 credits. No recording bills these cells, so the feed and the page are the witnesses.",
    }))
  ),
  ...[
    "360p|no-audio",
    "360p|audio",
    "540p|no-audio",
    "540p|audio",
    "720p|no-audio",
    "720p|audio",
    "1080p|no-audio",
    "1080p|audio",
  ].map((variant) => ({
    key: "pixverse-v6/reference-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/pixverse-v6-reference-2026-11-04.json: the feed read 2026-11-04 prints 4-18.4 credits = 0.02-0.092 USD/s by quality and audio",
    rationale:
      "The frozen September feed printed 4.5-20.7 credits, and the committed recording billed the current 4 credits per second at 360p without audio, so the frozen cells are superseded (cost learning pass 1).",
  })),
  ...["image", "video"].flatMap((mode) =>
    (mode === "image" ? ["5", "10", "15"] : ["5", "10"]).flatMap((duration) =>
      ["720p", "1080p"].flatMap((resolution) =>
        ["no-audio", "audio"].map((audio) => ({
          key: `wan/2-6-flash-${mode}-to-video`,
          variant: `${duration}|${resolution}|${audio}`,
          status: "pricing-only",
          provenance:
            "tests/fixtures/kie-pricing-evidence/wan-2-6-flash-2026-11-04.json: current feed and both product-page tabs publish twenty cells at 20-180 credits per video",
          rationale:
            "Wan 2.6 Flash rates postdate the frozen September feed; current published credit prices supersede the earlier no-price disposition.",
        }))
      )
    )
  ),
  {
    key: "grok-imagine-video-1-5-preview",
    variant: "1080p",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/grok-imagine-video-1-5-preview-2026-10-25.json: https://kie.ai/grok-imagine-video-1.5 pricingDesc read 2026-10-25 lists 8 credits = 0.04 USD/s as a second 720p tier; a 1 s 1080p task billed 8 credits",
    rationale:
      "The feed lists only 480p and 720p for this model; the page's mislabeled third tier is the documented 1080p rate, and the billed recording confirms it until the feed carries a 1080p row.",
  },
  {
    key: "omnihuman-2-0",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/omnihuman-2-0-2026-10-25.json: feed row and https://kie.ai/omnihuman-2-0 read 2026-10-25: 14 credits = 0.07 USD per output second",
    rationale:
      "OmniHuman 2.0 was added after the frozen September catalog; the dated feed and page capture supplies the flat rate, and the billed recording confirms it.",
  },
  {
    key: "suno/generate",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/suno-music-generate-2026-12-12.json: feed row 'Suno, Generate Music' and GET /api/v1/models/ai-music-api/generate/price read 2026-12-12: 12 credits = 0.06 USD per request",
    rationale:
      "The frozen Generate Music row is anchored on ai-music-api/generate, the createTask id KIE moved Suno generation to, so it now maps to that key; the legacy /api/v1/generate route bills the same Generate Music product at the same rate.",
  },
  ...[
    "ai-music-api/generate",
    "suno/extend",
    "suno/upload-cover",
    "suno/mashup-generate",
    "suno/replace-music-section-generate",
    "suno/add-vocals-generate",
    "suno/add-instrumental-generate",
  ].map((key) => ({
    key,
    variant: "max",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/suno-max-mode-2026-12-14.json: the feed read 2026-12-14 prints Max Mode at 24 credits = 0.12 USD per request, and Replace Music Section Max Mode at 10 credits = 0.05 USD",
    rationale:
      "KIE added the eight Suno Max Mode rows on 2026-12-14, after the frozen September catalog. The base rates are unchanged, and no recording bills Max Mode. Upload and Extend Audio Max Mode shares the suno/extend cell with Extend Music Max Mode.",
  })),
  {
    key: "elevenlabs/text-to-speech-v4",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/elevenlabs-text-to-speech-v4-2026-12-12.json: feed row 'Elevenlabs Text to Speech, v4' and GET /api/v1/models/elevenlabs/text-to-speech-v4/price read 2026-12-12: 11.2 credits = 0.056 USD per 1,000 characters, billed by actual character count",
    rationale:
      "Eleven v4 was added after the frozen September catalog; the dated feed and price capture supplies the per-character rate, and the billed recording confirms it.",
  },
  {
    key: "elevenlabs/text-to-speech-v4-turbo",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/elevenlabs-text-to-speech-v4-turbo-2026-12-12.json: feed row 'Elevenlabs Text to Speech, v4 turbo' and GET /api/v1/models/elevenlabs/text-to-speech-v4-turbo/price read 2026-12-12: 5.6 credits = 0.028 USD per 1,000 characters, billed by actual character count",
    rationale:
      "Eleven v4 Turbo was added after the frozen September catalog; the dated feed and price capture supplies the per-character rate, and the billed recording confirms it.",
  },
  {
    key: "gpt-image-2-6/economy-text-to-image",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/gpt-image-2-6-economy-text-to-image-2026-11-19.json: feed row and models pricingDesc read 2026-11-19: 5 credits = 0.025 USD per 1K image, png only",
    rationale:
      "GPT Image 2.6 economy was added after the frozen September catalog; the dated feed capture supplies the flat rate (kie states no gif price, so only png is priced), and the billed recording confirms it.",
  },
  {
    key: "gpt-image-2-6/economy-image-to-image",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/gpt-image-2-6-economy-image-to-image-2026-11-19.json: feed row and models pricingDesc read 2026-11-19: 5 credits = 0.025 USD per 1K image, png only",
    rationale:
      "GPT Image 2.6 economy image-to-image was added after the frozen September catalog; the dated feed capture supplies the flat rate (png is its only output format), and the billed recording confirms it.",
  },

  ...["1K", "1.5K", "2K"].map((variant) => ({
    key: "seedream/5-5-image-to-image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedream-5-5-image-to-image-2026-11-12.json: feed and models pricingDesc read 2026-11-12: 3.6/3.6/6.3 credits = 0.018/0.018/0.0315 USD per image at 1K/1.5K/2K, plus 1.44 credits per input image",
    rationale:
      "Seedream 5.5 was added after the frozen September catalog; the dated feed capture supplies the rates, the docs callback example (7.74 credits for a 2K edit of one image) matches them, and the billed recording confirms the 1K cell.",
  })),

  ...["1K", "1.5K", "2K"].map((variant) => ({
    key: "seedream/5-5-text-to-image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedream-5-5-text-to-image-2026-11-12.json: feed and models pricingDesc read 2026-11-12: 3.6/3.6/6.3 credits = 0.018/0.018/0.0315 USD per image at 1K/1.5K/2K",
    rationale:
      "Seedream 5.5 was added after the frozen September catalog; the dated feed capture supplies the rates, the docs callback example (6.3 credits at the 2K default) matches them, and the billed recording confirms the 1K cell.",
  })),

  ...["seedream/5-5-text-to-image", "seedream/5-5-image-to-image"].map(
    (key) => ({
      key,
      variant: "3K",
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/seedream-5-5-3k-2026-11-27.json: feed and model pricingDesc list 14.2 credits ($0.071) per 3K output image",
      rationale:
        "The 3K tier for Seedream 5.5 generation and editing postdates the frozen catalog. Both request schemas document the size.",
    })
  ),

  ...["1K", "1.5K", "2K"].map((variant) => ({
    key: "seedream/5-5-layer-decomposition",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedream-5-5-layer-decomposition-2026-11-12.json: feed and models pricingDesc read 2026-11-12: 3.6/3.6/6.3 credits = 0.018/0.018/0.0315 USD per returned image at 1K/1.5K/2K",
    rationale:
      "Seedream 5.5 was added after the frozen September catalog; the dated feed capture supplies the rates (auto bills at 2K), the docs callback example (20.34 credits = 1.44 + 3 x 6.3 at auto) matches them, and the billed recording confirms the 1K cell.",
  })),

  ...["1K", "2K", "4K"].map((variant) => ({
    key: "minimax-h3/text-to-image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/minimax-h3-text-to-image-2026-11-12.json: feed and models pricingDesc read 2026-11-12: 1.8/1.8/5.5 credits = 0.009/0.009/0.0275 USD per image at 1K/2K/4K",
    rationale:
      "MiniMax H3 Image was added after the frozen September catalog; the dated feed capture supplies the rates (1K and 2K share the 4.5 MP cell, a custom size bills by its pixels), and the billed recording confirms the 1K cell.",
  })),

  ...["1K", "2K", "4K"].map((variant) => ({
    key: "minimax-h3/image-edit",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/minimax-h3-image-edit-2026-11-12.json: feed and models pricingDesc read 2026-11-12: 1.8/1.8/5.5 credits = 0.009/0.009/0.0275 USD per image at 1K/2K/4K, plus 0.5 credits per reference image",
    rationale:
      "MiniMax H3 Image was added after the frozen September catalog; the dated feed capture supplies the rates (1K and 2K share the 4.5 MP cell, each reference image adds 0.5 credits), and the billed recording confirms the 1K cell.",
  })),

  {
    key: "kling-4.0/flash-keyframe-to-video",
    variant: "720p",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-40-flash-keyframe-to-video-2026-11-12.json: feed row and models pricingDesc read 2026-11-12: 17 credits = 0.085 USD per output second at 720p (the only resolution)",
    rationale:
      "Kling 4.0 Flash was added after the frozen September catalog; the dated feed capture supplies the rate (the docs callback examples are non-Flash copies), and the billed recording confirms it.",
  },

  ...["720p", "720p|video"].map((variant) => ({
    key: "kling-4.0/flash-reference-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-40-flash-reference-to-video-2026-11-12.json: feed rows and models pricingDesc read 2026-11-12: 17 / 11.3 credits = 0.085 / 0.0565 USD per billed second at 720p without / with video input",
    rationale:
      "Kling 4.0 Flash was added after the frozen September catalog; the dated feed capture supplies the rates (docs callback examples are non-Flash copies), and the billed recording confirms the no-video cell.",
  })),

  ...["480p", "1080p"].map((variant) => ({
    key: "kling-4.5-preview/text-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-5-preview-text-to-video-2026-12-27.json: feed cells, the GET /api/v1/models pricingDesc, GET /api/v1/models/{model}/price and the product page read 2026-12-27: 11.8 / 44.2 credits = 0.059 / 0.221 USD per output second at 480p / 1080p, sound included",
    rationale:
      "Kling 4.5 Preview was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture, and the billed recording confirms the 480p cell.",
  })),

  ...["480p", "1080p"].map((variant) => ({
    key: "kling-4.5-preview/image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-5-preview-image-to-video-2026-12-27.json: feed cells, the GET /api/v1/models pricingDesc, GET /api/v1/models/{model}/price and the product page read 2026-12-27: 11.8 / 44.2 credits = 0.059 / 0.221 USD per output second at 480p / 1080p, sound included",
    rationale:
      "Kling 4.5 Preview was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture, and the billed recording confirms the 480p cell.",
  })),

  ...["480p", "1080p"].map((variant) => ({
    key: "kling-4.5-preview/reference-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-5-preview-reference-to-video-2026-12-27.json: feed cells, the GET /api/v1/models pricingDesc, GET /api/v1/models/{model}/price and the product page read 2026-12-27: 11.8 / 44.2 credits = 0.059 / 0.221 USD per output second at 480p / 1080p, sound included",
    rationale:
      "Kling 4.5 Preview was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture, and the billed recording confirms the 480p cell.",
  })),

  ...["2K", "4K", "8K"].map((variant) => ({
    key: "kie/image-upscale",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kie-image-upscale-2026-11-12.json: feed rows and models pricingDesc read 2026-11-12: 1.5/4/12 credits = 0.0075/0.02/0.06 USD per image at the 2K/4K/8K output tiers",
    rationale:
      "KIE Image Upscale was added after the frozen September catalog; the dated feed capture supplies the rates, the tier follows the output pixels (input width x height x upscale_factor squared, from costHints.inputWidth and inputHeight), and the billed recording confirms the 2K cell.",
  })),

  ...["1080P", "2K", "4K"].map((variant) => ({
    key: "video/upscale",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/video-upscale-2026-11-12.json: feed rows and models pricingDesc read 2026-11-12: 1.5/3/6 credits = 0.0075/0.015/0.03 USD per input second at 1080P/2K/4K",
    rationale:
      "KIE Video Upscale was added after the frozen September catalog; the dated feed capture supplies the rates (each second of input video, declared as costHints.durationSeconds, bills at the output box's rate), and the billed recording confirms the 1080P cell.",
  })),

  ...["360p", "720p", "1080p", "4k"].map((variant) => ({
    key: "google/gemini-omni-flash-1-2",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/google-gemini-omni-flash-1-2-2026-11-12.json: feed rows and the GET /api/v1/models pricingDesc read 2026-11-12: 4/9/10/22 credits = 0.02/0.045/0.05/0.11 USD per output second at 360p/720p/1080p/4k",
    rationale:
      "Gemini Omni Flash 1.2 was added after the frozen September catalog; the dated feed capture supplies the rates, and the billed recording confirms the 360p cell.",
  })),

  ...[
    "pixverse-v6-max/text-to-video",
    "pixverse-v6-max/image-to-video",
  ].flatMap((key) =>
    ["360p", "540p", "720p", "1080p"].flatMap((quality) =>
      ["no-audio", "audio"].map((audio) => ({
        key,
        variant: `${quality}|${audio}`,
        ...PIXVERSE_V6_MAX_EXCEPTION,
      }))
    )
  ),

  ...["720p", "720p|video", "1080p", "1080p|video"].map((variant) => ({
    key: "kling-4.0/reference-to-video",
    variant,
    ...KLING_40_EXCEPTION,
  })),
  ...["4k", "4k|video"].map((variant) => ({
    key: "kling-4.0/reference-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-0-2026-11-21.json: feed rows and GET /api/v1/models/{id}/price pricingDesc read 2026-11-21: 99/59 credits = 0.495/0.295 USD/s at 4K without/with video input; HDR add-on +8.5/+14 credits = +0.0425/+0.07 USD/s at 1080p/4k on output seconds",
    rationale:
      "Kling 4.0's 4K tier was added after the frozen September catalog; the dated feed and models pricing capture supply the rates (with video input, output + max(output, input) seconds are billed).",
  })),
  ...["720p", "1080p"].map((variant) => ({
    key: "kling-4.0/keyframe-to-video",
    variant,
    ...KLING_40_EXCEPTION,
  })),
  {
    key: "kling-4.0/keyframe-to-video",
    variant: "4k",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-0-2026-11-21.json: feed row and GET /api/v1/models/{id}/price pricingDesc read 2026-11-21: 99 credits = 0.495 USD/s at 4K; HDR add-on +8.5/+14 credits = +0.0425/+0.07 USD/s at 1080p/4k on output seconds",
    rationale:
      "Kling 4.0's 4K tier was added after the frozen September catalog; the dated feed and models pricing capture supply the rate.",
  },

  ...["480p|video", "480p|no-video", "720p|video", "720p|no-video"].map(
    (variant) => ({
      key: "bytedance/seedance-2-5-flash",
      variant,
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/seedance-2-5-flash-2026-11-19.json: feed rows and models pricingDesc read 2026-11-19: 11.5/18.5/25.5/41 credits = 0.0575/0.0925/0.1275/0.205 USD per billed second at 480p/720p with/without video input",
      rationale:
        "Seedance 2.5 Flash was added after the frozen September catalog; the dated feed capture supplies the rates (with video input, the input and output seconds are billed), and the billed recording confirms the 480p no-video cell.",
    })
  ),

  ...["720p", "1080p", "4k"].flatMap((resolution) =>
    ["video", "no-video"].map((videoInput) => ({
      key: "bytedance/seedance-2-6",
      variant: `${resolution}|${videoInput}`,
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/seedance-2-6-2026-12-23.json: feed rows and models pricingDesc read 2026-12-23: 40.5/66.5, 100.5/167.5 and 165.5/267 credits = 0.2025/0.3325, 0.5025/0.8375 and 0.8275/1.335 USD per billed second at 720p, 1080p and 4K with/without video input",
      rationale:
        "Seedance 2.6 was added after the frozen September catalog; the dated feed capture supplies the rates (with video input, the input and output seconds are billed), and the billed recording confirms the 720p no-video cell.",
    }))
  ),

  ...["720p", "1080p"].flatMap((resolution) =>
    ["video", "no-video"].map((videoInput) => ({
      key: "bytedance/seedance-2-6-flash",
      variant: `${resolution}|${videoInput}`,
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json: feed rows and models pricingDesc read 2026-12-24/25: 13.2/22 and 27.2/45.2 credits = 0.066/0.11 and 0.136/0.226 USD per billed second at 720p and 1080p with/without video input (20% off promo until 2027-01-31T16:00:00Z / 2027-01-31 24:00 UTC+8; regular 16.5/27.5 and 34/56.5 credits)",
      rationale:
        "Seedance 2.6 Flash was added after the frozen September catalog; the 2026-12-25 feed capture supplies the active 20% promo rates (with video input, the input and output seconds are billed). The committed 2026-12-23 recording billed 27.5 credits/s at the regular rate prior to the promo.",
    }))
  ),

  ...["360p", "720p"].map((variant) => ({
    key: "google/gemini-omni-flash-1-2-extend",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/google-gemini-omni-flash-1-2-extend-2026-11-19.json: feed rows and models pricingDesc read 2026-11-19: 4/9 credits = 0.02/0.045 USD per added second at 360p/720p",
    rationale:
      "Gemini Omni Flash 1.2 Extend was added after the frozen September catalog; the dated feed capture supplies the rates (only the added seconds bill, at the source's resolution), and the billed recording confirms the 360p cell.",
  })),

  ...[
    "ecommerce|short|1k",
    "ecommerce|short|2k",
    "ecommerce|medium|1k",
    "ecommerce|medium|2k",
    "ecommerce|long|1k",
    "ecommerce|long|2k",
    "webpage|1k",
    "webpage|2k",
  ].map((variant) => ({
    key: "kling-4-0/long-image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-0-long-image-2026-11-19.json: feed rows and models pricingDesc read 2026-11-19: ecommerce Short 42.5/51, Medium 84.5/99, Long 141/155 and webpage 99/107.5 credits per long image at 1K/2K, plus 0.5 credits per input image",
    rationale:
      "Kling 4.0 Long Image was added after the frozen September catalog; the dated feed capture supplies the rates by skill, length and resolution (the docs' 'resolution only' sentence disagrees with the feed, which is followed), and the billed recording confirms the ecommerce Short 1K cell.",
  })),

  ...["2k", "4k", "8k"].map((variant) => ({
    key: "kling-4-0/image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/kling-4-0-image-2026-11-19.json: feed rows and models pricingDesc read 2026-11-19: 11.3/17/28.3 credits = 0.0565/0.085/0.1415 USD per output image at 2K/4K/8K, plus 0.5 credits per reference image or element",
    rationale:
      "Kling 4.0 Image was added after the frozen September catalog; the dated feed capture supplies the rates (each output image is billed, and each reference image or element adds 0.5 credits), and the billed recording confirms the 2K cell.",
  })),

  ...["480P", "720P", "1080P"].map((variant) => ({
    key: "happywan/video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/happywan-2026-12-08.json: feed rows and models pricingDesc read 2026-12-08: 10/20/40 credits = 0.05/0.10/0.20 USD per second at 480P/720P/1080P, on output seconds plus reference_video_urls seconds at the same rate",
    rationale:
      "HappyWan Video was added after the frozen September catalog; the dated feed capture supplies the rates (seconds of output and of input video by resolution), and the billed recording confirms the 480P cell.",
  })),

  ...["480P", "720P", "1080P", "4K", "4K|hdr"].map((variant) => ({
    key: "happywan/video-prime",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/happywan-2026-12-08.json and tests/fixtures/kie-pricing-evidence/happywan-prime-4k-2026-12-17.json: feed rows and models pricingDesc (re-read 2026-12-18): output video 13.6/28/56/102/118 credits = 0.068/0.14/0.28/0.51/0.59 USD per second at 480P/720P/1080P/4K/4K HDR, plus input reference video 8.16/16.8/33.6/62/62 credits = 0.0408/0.084/0.168/0.31/0.31 USD per second",
    rationale:
      "HappyWan Video Prime was added after the frozen September catalog and widened with 4K and 4K HDR on 2026-12-17; the dated feed captures supply the output rates (the cells) and the input-video rates (the extra), and the billed recordings confirm the 480P and 4K SDR output cells.",
  })),

  ...["720p", "1080p"].map((variant) => ({
    key: "ltx/2-5-pro-image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/ltx-2-5-pro-image-to-video-2026-11-20.json: feed rows and models pricingDesc read 2026-11-20: 14.4/20.4 credits = 0.072/0.102 USD per second of video at 720p/1080p; the first-frame image and fps do not change the price",
    rationale:
      "LTX 2.5 Pro image-to-video was added after the frozen September catalog; the dated feed capture supplies the rates (seconds of output by resolution), and the billed recording confirms the 720p cell.",
  })),

  ...["720p", "1080p"].map((variant) => ({
    key: "ltx/2-5-pro-text-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/ltx-2-5-pro-text-to-video-2026-11-20.json: feed rows and models pricingDesc read 2026-11-20: 14.4/20.4 credits = 0.072/0.102 USD per second of video at 720p/1080p; fps does not change the price",
    rationale:
      "LTX 2.5 Pro text-to-video was added after the frozen September catalog; the dated feed capture supplies the rates (seconds of output by resolution), and the billed recording confirms the 720p cell.",
  })),

  ...["720p", "1080p", "1440p"].map((variant) => ({
    key: "ltx/2-5-fast-audio-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/ltx-2-5-fast-audio-to-video-2026-11-20.json: feed rows and models pricingDesc read 2026-11-20: 10.8/15.6/22.8 credits = 0.054/0.078/0.114 USD per second at 720p/1080p/1440p, billed on the actual video length (follows the audio, to 0.01 s)",
    rationale:
      "LTX 2.5 Fast audio-to-video was added after the frozen September catalog; the dated feed capture supplies the rates (seconds of output by resolution, the output following the input audio), and the billed recording confirms the 720p cell.",
  })),

  ...["720p", "1080p", "1440p"].map((variant) => ({
    key: "ltx/2-5-fast-image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/ltx-2-5-fast-image-to-video-2026-11-20.json: feed rows and models pricingDesc read 2026-11-20: 10.8/15.6/22.8 credits = 0.054/0.078/0.114 USD per second of video at 720p/1080p/1440p; the first-frame image and fps do not change the price",
    rationale:
      "LTX 2.5 Fast image-to-video was added after the frozen September catalog; the dated feed capture supplies the rates (seconds of output by resolution), and the billed recording confirms the 720p cell.",
  })),

  ...["720p", "1080p", "1440p"].map((variant) => ({
    key: "ltx/2-5-fast-text-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/ltx-2-5-fast-text-to-video-2026-11-20.json: feed rows and models pricingDesc read 2026-11-20: 10.8/15.6/22.8 credits = 0.054/0.078/0.114 USD per second of video at 720p/1080p/1440p; fps does not change the price",
    rationale:
      "LTX 2.5 Fast text-to-video was added after the frozen September catalog; the dated feed capture supplies the rates (seconds of output by resolution), and the billed recording confirms the 720p cell.",
  })),

  ...["4k|video", "4k|no-video"].map((variant) => ({
    key: "bytedance/seedance-2-5",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedance-2-5-4k-2026-11-19.json: feed rows and models pricingDesc read 2026-11-19: 155/251 credits = 0.775/1.255 USD per billed second at 4K with/without video input",
    rationale:
      "Seedance 2.5's 4K tier was added on 2026-11-19, after the frozen September catalog; the dated feed capture supplies the rates (with video input, the input and output seconds are billed). The draft render model stays 1080p only.",
  })),

  ...["bytedance/seedance-2-5", "bytedance/seedance-2-5-draft"].flatMap((key) =>
    ["1080p|video", "1080p|no-video"].map((variant) => ({
      key,
      variant,
      status: "pricing-only",
      provenance:
        "https://kie.ai/seedance-2-5 model-tab pricing cards captured 2026-10-22 in tests/fixtures/kie-pricing-evidence/seedance-2-5-draft-2026-10-22.json: 95 credits/s ($0.475) with video, 158 credits/s ($0.790) without video; draft render inherits the source billing mode",
      rationale:
        "The live 1080p rates supersede the frozen September cells; the draft-render model is absent from that snapshot.",
    }))
  ),

  ...["flux-3/klein-text-to-image", "flux-3/klein-edit-image"].flatMap((key) =>
    ["1K", "2K", "4K"].map((variant) => ({
      key,
      variant,
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/flux3-klein-2026-10-21.json: official product page lists 1.6/2.5/6.5 credits = 0.008/0.0125/0.0325 USD per image",
      rationale:
        "FLUX 3 Klein was added after the frozen September catalog; dated product-page evidence supplies the resolution tiers, and successful 1K HARs confirm 1.6 credits per image.",
    }))
  ),
  ...["540p", "720p", "1080p", "2k", "4k"].map((variant) => ({
    key: "vidu-q4/image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/vidu-q4-image-to-video-2026-10-14.json: 7.2/15.2/19.2/30.4/62.4 credits = 0.036/0.076/0.096/0.152/0.312 USD per second",
    rationale:
      "Vidu Q4 was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...["540p", "720p", "1080p", "2k", "4k"].map((variant) => ({
    key: "vidu-q4/reference-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/vidu-q4-reference-to-video-2026-10-14.json: 7.2/15.2/19.2/30.4/62.4 credits = 0.036/0.076/0.096/0.152/0.312 USD per second",
    rationale:
      "Vidu Q4 was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...["1K", "2K", "4K"].map((variant) => ({
    key: "nano-banana-2-1",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/nano-banana-2-1-2026-10-08.json: official feed cells at 4 credits ($0.020) for 1K, 6 credits ($0.030) for 2K, and 9 credits ($0.045) for 4K",
    rationale:
      "Nano Banana 2.1 was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...["1K", "2K", "4K", "8K"].map((variant) => ({
    key: "nano-banana-3",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/nano-banana-3-2026-12-09.json: official feed cells at 4 credits ($0.020) for 1K, 6 credits ($0.030) for 2K, 9 credits ($0.045) for 4K, and 18 credits ($0.090) for 8K",
    rationale:
      "Nano Banana 3 was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...["1K", "2K", "4K", "8K"].map((variant) => ({
    key: "nano-banana-3-layer-decomposition",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/nano-banana-3-2026-12-09.json: feed cells at 4 credits ($0.020) for 1K, 6 ($0.030) for 2K, 9 ($0.045) for 4K, 18 ($0.090) for 8K per output image",
    rationale:
      "Nano Banana 3 Layer Decomposition was added after the frozen September catalog; these live per-output-image rates are backed by the dated supplemental feed capture.",
  })),
  ...["2K", "4K", "8K"].map((variant) => ({
    key: "nano-banana-3-upscale",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/nano-banana-3-upscale-2026-12-11.json: feed cells at 6 credits ($0.030) for 2K, 9 ($0.045) for 4K, 18 ($0.090) for 8K per upscaled image",
    rationale:
      "Nano Banana 3 Upscale was added after the frozen September catalog; these live per-upscaled-image rates are backed by the dated supplemental feed capture.",
  })),
  ...["480p", "720p", "1080p", "2k"].map((variant) => ({
    key: "pixverse-v7/text-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/pixverse-v7-2026-12-15.json: feed cells, the GET /api/v1/models pricingDesc and the docs read 2026-12-15: 7.2/14.2/28.4/53.4 credits = 0.036/0.071/0.142/0.267 USD per output second at 480p/720p/1080p/2K, audio free",
    rationale:
      "PixVerse V7 was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture.",
  })),
  ...["480p", "720p", "1080p", "2k"].map((variant) => ({
    key: "pixverse-v7/image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/pixverse-v7-image-to-video-2026-12-16.json: feed cells, the GET /api/v1/models pricingDesc, GET /api/v1/models/{model}/price and the docs read 2026-12-16: 7.2/14.2/28.4/53.4 credits = 0.036/0.071/0.142/0.267 USD per output second at 480p/720p/1080p/2K, input image and audio free",
    rationale:
      "PixVerse V7 image-to-video was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture.",
  })),
  ...["480p", "720p", "1080p", "2k"].map((variant) => ({
    key: "pixverse-v7/reference-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/pixverse-v7-reference-to-video-2026-12-16.json: feed cells, the GET /api/v1/models pricingDesc, GET /api/v1/models/{model}/price and the docs read 2026-12-16: 7.2/14.2/28.4/53.4 credits = 0.036/0.071/0.142/0.267 USD per billed second at 480p/720p/1080p/2K, billed seconds = output + summed reference video length rounded up once, up to 90; reference images, reference audio and generated audio free",
    rationale:
      "PixVerse V7 reference-to-video was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture.",
  })),
  {
    key: "muse/image-2-0",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/muse-image-2-0-2026-12-28.json records the live feed, GET /api/v1/models and GET /api/v1/models/muse/image-2-0/price. All three list 1 credit ($0.005) per image for both 1K and 2K.",
    rationale:
      "Muse Image 2.0 joined the catalog after the September snapshot. The dated feed row covers both resolutions at one flat rate.",
  },
  {
    key: "muse/video-2-0",
    variant: "720p",
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/muse-video-2-0-2026-12-19.json: the feed row "Muse Video 2.0, video generation, 720p", the GET /api/v1/models pricingDesc and GET /api/v1/models/muse/video-2-0/price, read 2026-12-18 and 2026-12-19: 6 credits = 0.03 USD per second of generated video at 720p, sound and reference images included',
    rationale:
      "Muse Video 2.0 was added after the frozen September catalog; this live per-second rate is backed by the dated supplemental feed capture.",
  },
  {
    key: "magi-2/image-to-video",
    variant: "1080p",
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/magi-2-image-to-video-2026-12-27.json: the feed row "MAGI-2, image to video, 1080p", the GET /api/v1/models pricingDesc, GET /api/v1/models/magi-2/image-to-video/price and the product page read 2026-12-27: 17.6 credits = 0.088 USD per second of output video at 1080p, with or without sound',
    rationale:
      "MAGI-2 was added after the frozen September catalog; this live per-second rate is backed by the dated supplemental feed capture, and the billed recording confirms it.",
  },
  {
    key: "magi-2/reference-to-video",
    variant: "1080p",
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/magi-2-reference-to-video-2026-12-27.json: the feed row "MAGI-2, reference to video, 1080p", GET /api/v1/models/magi-2/reference-to-video/price and the product page read 2026-12-27: 17.6 credits = 0.088 USD per second of output video at 1080p, with or without sound; reference images, videos and audio add nothing',
    rationale:
      "MAGI-2 was added after the frozen September catalog; this live per-second rate is backed by the dated supplemental feed capture, and the billed recording confirms it.",
  },
  ...["480p", "720p"].map((variant) => ({
    key: "longcat/avatar-1-6",
    variant,
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/longcat-avatar-1-6-2026-12-20.json: the feed rows "LongCat Avatar 1.6, avatar video, 480p" (6 credits = 0.03 USD/s) and "LongCat Avatar 1.6, avatar video, 720p" (12 credits = 0.06 USD/s), GET /api/v1/models pricingDesc and GET /api/v1/models/longcat/avatar-1-6/price, read 2026-12-20',
    rationale:
      "LongCat Avatar 1.6 was added after the frozen September catalog; these live per-second rates are backed by the dated supplemental feed capture.",
  })),
  {
    key: "nvidia/nemotron-3-5-transcribe",
    variant: "",
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/nvidia-nemotron-3-5-transcribe-2026-12-28.json: the feed row "nemotron-3-5-transcribe, speech-to-text, all features" (0.3 credits = $0.0015 per minute), GET /api/v1/models pricingDesc, GET /api/v1/models/nvidia/nemotron-3-5-transcribe/price and https://kie.ai/nemotron-3-5-transcribe read 2026-12-28: 0.005 credits = $0.000025 per decoded input second, all features included',
    rationale:
      "Nemotron 3.5 Transcribe was added after the frozen September catalog; this live per-second rate (equivalent to 0.3 credits = $0.0015 per minute in the feed) is backed by the dated supplemental feed capture.",
  },
  {
    key: "bytedance/seed-audio-1-5-text-to-audio",
    variant: "",
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/bytedance-seed-audio-1-5-text-to-audio-2026-12-28.json: the feed row "Seed Audio 1.5, text to audio, output audio" (0.45 credits = $0.00225 per second), GET /api/v1/models pricingDesc, GET /api/v1/models/bytedance/seed-audio-1-5-text-to-audio/price and https://kie.ai/seed-audio-1-5?model=bytedance%2Fseed-audio-1-5-text-to-audio read 2026-12-28',
    rationale:
      "Seed Audio 1.5 Text to Audio was added after the frozen September catalog; this live per-second output audio rate is backed by the dated supplemental feed capture.",
  },
  {
    key: "ai-music-api/speech",
    variant: "",
    status: "pricing-only",
    provenance:
      'tests/fixtures/kie-pricing-evidence/suno-speech-2026-12-28.json: the feed row "Suno, Generate Speech" (12 credits = $0.06 per request), GET /api/v1/models pricingDesc, GET /api/v1/models/ai-music-api/speech/price and https://kie.ai/suno-api?model=ai-music-api%2Fspeech read 2026-12-28',
    rationale:
      "Suno Speech (ai-music-api/speech) was added after the frozen September catalog; this live per-request flat rate (all modes and versions, no Max Mode multiplier) is backed by the dated supplemental feed capture.",
  },
  ...["1K", "2K", "4K", "8K"].map((variant) => ({
    key: "nano-banana-3-segment",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/nano-banana-3-segment-2026-12-11.json: feed cells at 4 credits ($0.020) for 1K, 6 ($0.030) for 2K, 9 ($0.045) for 4K, 18 ($0.090) for 8K per output image",
    rationale:
      "Nano Banana 3 Segment was added after the frozen September catalog; these live per-output-image rates are backed by the dated supplemental feed capture.",
  })),
  ...["1K", "1.5K", "2K"].map((variant) => ({
    key: "seedream/5-flash-text-to-image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedream-5-flash-text-to-image-2026-10-05.json: official feed cells at 3.24 credits ($0.0162) per image",
    rationale:
      "Seedream 5 Flash was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...["1K", "1.5K", "2K"].map((variant) => ({
    key: "seedream/5-flash-layer-decomposition",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedream-5-flash-layer-decomposition-2026-10-05.json: official feed cells at 3.24 credits ($0.0162) per image",
    rationale:
      "Seedream 5 Flash was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...["1K", "1.5K", "2K"].map((variant) => ({
    key: "seedream/5-flash-image-to-image",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedream-5-flash-image-to-image-2026-10-05.json: official feed cells at 3.24 credits ($0.0162) per image",
    rationale:
      "Seedream 5 Flash was added after the frozen September catalog; these live rates are backed by the dated supplemental feed capture.",
  })),
  ...[
    "360p|no-audio",
    "360p|audio",
    "540p|no-audio",
    "540p|audio",
    "720p|no-audio",
    "720p|audio",
    "1080p|no-audio",
    "1080p|audio",
  ].map((variant) => ({
    key: "pixverse-v6/image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "the 2026-08-22 KIE catalog's official PixVerse V6 Text /Image to Video cell for this quality/audio variant",
    rationale:
      "One combined official occurrence must retain one canonical key; text-to-video owns the row while the identically priced image-to-video operation is an explicit sibling exception.",
  })),
  {
    key: "grok-imagine/image-to-video",
    variant: "1080p",
    status: "pricing-only",
    provenance:
      "frozen Grok image-to-video 1080p cell publishes $0.004/s; live Kie 1080p tier is $0.04/s",
    rationale:
      "No exact official USD evidence matches the reachable runtime tier; the malformed official row is upstream-unmappable.",
  },
  {
    key: "grok-imagine/text-to-image",
    variant: "",
    status: "pricing-only",
    provenance:
      "frozen snapshot contains a $0.02 default row whose URL query names text-to-video, plus a separate $0.025 quality bundle row",
    rationale:
      "The live non-pro default bundle has no conflict-free official cell; the query-conflicted row remains upstream-unmappable and the quality bundle is audited separately.",
  },
  {
    key: "grok-imagine-image-2-0/segment-map",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/recordings/kie_2079838932/grok-imagine-image-2-lifecycle_1692809741/recording.har terminal recordInfo reports " +
      "0.0 credits",
    rationale:
      "The reachable $0.00 per generation variant is supported by live billing evidence but remains absent from the 2026-08-22 pricing catalog.",
  },
  {
    key: "grok-imagine-image-2-0/segment-edit",
    variant: "",
    status: "pricing-only",
    provenance:
      "tests/recordings/kie_2079838932/grok-imagine-image-2-segment-edit_1829777927/recording.har terminal recordInfo reports " +
      "4.0 credits",
    rationale:
      "The reachable $0.02 per generation variant is supported by live billing evidence but remains absent from the 2026-08-22 pricing catalog, which lists no segment-edit row at all.",
  },
  {
    key: "hailuo/02-image-to-video-standard",
    variant: "6|768P",
    status: "pricing-only",
    provenance:
      "frozen snapshot contains 6s/512p and 10s/768p, but no 6s/768p cell",
    rationale:
      "WI6 records the live variant as pricing-only because the frozen source has no exact cell for this selector combination.",
  },
  {
    key: "bytedance/seedance-2",
    variant: "480p|video",
    status: "pricing-only",
    provenance:
      "frozen Seedance 2 480p reference-video cell publishes $0.057; live runtime rate is $0.0575",
    rationale:
      "The official/runtime USD conflict is explicit in WI6 and is not rounded or treated as exact evidence.",
  },
  {
    key: "wan/3-0-video",
    variant: "720P",
    status: "pricing-only",
    provenance:
      "frozen 2026-09-11 Wan 3.0 standard 720P cell publishes $0.09/s at 16 credits; https://kie.ai/wan3.0-video prints 16 credits/s ($0.08/s) on 2026-09-11, which is the callable runtime rate",
    rationale:
      "The official/runtime USD conflict is explicit (feed 0.09 vs page and credit basis 0.08) and is not rounded or treated as exact evidence; revisit with a real invoice.",
  },
  {
    key: "pixverse-v6/extend",
    variant: "540p|audio",
    status: "pricing-only",
    provenance:
      "frozen 2026-09-11 PixVerse V6 Extend 540p(with aiduo) cell publishes usdPrice 0.028 at 7.2 credits, the falPrice/usdPrice pair of the adjacent 5.6-credit rows; https://kie.ai/pixverse-v6?model=pixverse-v6%2Fextend prints 540P 7.2 credits/s ($0.036/s, with audio) on 2026-09-16, the 7.2 x $0.005 credit basis and the feed's own 720P(no aiduo) extend cell price 7.2 credits at $0.036/s",
    rationale:
      "The official/runtime USD conflict is explicit (feed 0.028 vs page, credit basis and sibling ladders 0.036) and is not rounded or treated as exact evidence; revisit with a real 540p audio-on extend invoice.",
  },
  ...[
    ["kling-3.0-omni/image-to-video", "720p"],
    ["kling-3.0-omni/image-to-video", "720p|audio"],
    ["kling-3.0-omni/image-to-video", "1080p"],
    ["kling-3.0-omni/image-to-video", "1080p|audio"],
    ["kling-3.0-omni/image-to-video", "4k"],
    ["kling-3.0-omni/image-to-video", "4k|audio"],
    ["kling-3.0-omni/reference-to-video", "720p"],
    ["kling-3.0-omni/reference-to-video", "720p|audio"],
    ["kling-3.0-omni/reference-to-video", "720p|video"],
    ["kling-3.0-omni/reference-to-video", "1080p"],
    ["kling-3.0-omni/reference-to-video", "1080p|audio"],
    ["kling-3.0-omni/reference-to-video", "1080p|video"],
    ["kling-3.0-omni/reference-to-video", "4k"],
    ["kling-3.0-omni/reference-to-video", "4k|audio"],
    ["kling-3.0-omni/reference-to-video", "4k|video"],
    ["kling-3.0-omni/text-to-video", "720p"],
    ["kling-3.0-omni/text-to-video", "720p|audio"],
    ["kling-3.0-omni/text-to-video", "1080p"],
    ["kling-3.0-omni/text-to-video", "1080p|audio"],
    ["kling-3.0-omni/text-to-video", "4k"],
    ["kling-3.0-omni/text-to-video", "4k|audio"],
    ["kling-3.0-omni/transformation", "720p"],
    ["kling-3.0-omni/transformation", "1080p"],
    ["kling-3.0-omni/transformation", "4k"],
  ].map(([key, variant]) => ({
    key,
    variant,
    status: "pricing-only",
    provenance: KLING_REPRICE_PROVENANCE,
    rationale:
      "This runtime variant was added after the frozen snapshot, first verified on 2026-08-20 (plans/ac-qq2ykq/build/kling-omni-pricing-capture-2026-08-20.json), and re-read when KIE repriced it on 2026-11-05.",
  })),
  ...[
    ["qwen2-1/text-to-image", "1K"],
    ["qwen2-1/text-to-image", "2K"],
    ["qwen2-1/image-to-image", "1K"],
    ["qwen2-1/image-to-image", "2K"],
  ].map(([key, variant]) => ({
    key,
    variant,
    status: "pricing-only",
    provenance:
      "the https://kie.ai/qwen-image-2.1 pricingDesc observed 2026-09-28 prices 4 credits per 1K image and 8 credits per 2K image at the $0.005 credit basis; the recorded qwen21-* create-task HARs report 4.0 creditsConsumed at the 1K default",
    rationale:
      "This runtime variant is a post-snapshot addition priced from the live product page and recording billing evidence; the frozen 2026-09-11 snapshot predates the model.",
  })),
  {
    key: "grok-imagine/upscale",
    variant: "480p|720p",
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/grok-imagine-upscale-2026-11-19.json: feed row and models pricingDesc read 2026-11-19: 480p→720p 10 credits = 0.05 USD per upscale",
    rationale:
      "The frozen September pull prices this 10-credit tier as 360p→720p, a source no grok-imagine video has; the dated feed capture names it 480p→720p (the source is costHints.inputResolution).",
  },
  {
    key: "topaz/image-upscale",
    variant: "",
    status: "unreachable",
    provenance:
      "live PRICING.kie contains a zero-rate fail-closed sentinel; the frozen Topaz image rows are not expressible by the callable request",
    rationale:
      "The zero entry is an unreachable sentinel, never a free estimate, because output-resolution billing cannot be derived from the request schema.",
  },
  ...[
    "360p|no-audio",
    "360p|audio",
    "540p|no-audio",
    "540p|audio",
    "720p|no-audio",
    "720p|audio",
    "1080p|no-audio",
    "1080p|audio",
  ].map((variant) => ({
    key: "pixverse-v6/transition",
    variant,
    status: "pricing-only",
    provenance:
      "https://kie.ai/pixverse-v6 groupData declares the transition tab and prints this cell (ac-4v9ck1 re-fetch evidence); no official occurrence in the frozen 2026-09-11 pull",
    rationale:
      "Page-sourced under the pricing/kie.ts page-evidence rule: printed credits x 0.005 equal the cell and match the feed-evidenced text/image ladder; no feed row names transition.",
  })),
  ...[
    ["bytedance/seedream", "https://kie.ai/seedream", ""],
    ["bytedance/seedream-v4-edit", "https://kie.ai/seedream-api", ""],
    ["bytedance/seedream-v4-text-to-image", "https://kie.ai/seedream-api", ""],
    ...[
      "bytedance/v1-lite-image-to-video",
      "bytedance/v1-lite-text-to-video",
    ].flatMap((key) =>
      ["480p", "720p", "1080p"].map((variant) => [
        key,
        "https://kie.ai/bytedance/seedance-v1",
        variant,
      ])
    ),
  ].map(([key, page, variant]) => ({
    key,
    variant,
    status: "pricing-only",
    provenance: `${page} groupData declares this id and prints this cell (ac-egs1ww re-fetch evidence); no official occurrence in the frozen 2026-09-11 pull`,
    rationale:
      "Page-sourced under the pricing/kie.ts page-evidence rule: printed credits x 0.005 equal the cell; no feed row names this id.",
  })),
  ...[
    "bytedance/v1-pro-image-to-video",
    "bytedance/v1-pro-text-to-video",
  ].flatMap((key) =>
    ["480p", "720p", "1080p"].map((variant) => ({
      key,
      variant,
      status: "pricing-only",
      provenance:
        "tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json: feed rows and models pricingDesc read 2026-12-24/25: 4.62/10.26/23.26 credits = 0.0231/0.0513/0.1163 USD/s at 480p/720p/1080p; no official occurrence in the frozen 2026-09-11 pull",
      rationale:
        "KIE added feed rows and raised Seedance V1 Pro rates after the frozen September catalog (ac-qkpmgo); the dated feed capture supplies the current credit and USD cells.",
    }))
  ),
  ...["5|720p", "10|720p", "5|1080p", "10|1080p"].map((variant) => ({
    key: "bytedance/v1-pro-fast-image-to-video",
    variant,
    status: "pricing-only",
    provenance:
      "tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json: feed rows and models pricingDesc read 2026-12-24/25: 20.52/41.04 credits = 0.1026/0.2052 USD at 720p and 46.51/93.02 credits = 0.23255/0.4651 USD at 1080p for 5 s / 10 s clips; no official occurrence in the frozen 2026-09-11 pull",
    rationale:
      "KIE added feed rows and raised Seedance V1 Pro Fast rates after the frozen September catalog (ac-qkpmgo); the dated feed capture supplies the current per-video credit and USD cells.",
  })),
  ...[
    ["runway/extend", "720p"],
    ["runway/extend", "1080p"],
  ].map(([key, variant]) => ({
    key,
    variant,
    status: "pricing-only",
    provenance:
      "no matching official occurrence in the frozen 408-row Kie snapshot",
    rationale:
      "WI6 records the live runtime option as pricing-only because no exact official cell identifies this variant.",
  })),
  {
    key: "nano-banana",
    variant: "",
    status: "legacy",
    provenance:
      "frozen snapshot contains nano-banana family rows, but they identify google/nano-banana, nano-banana-2, nano-banana-pro, or google/nano-banana-edit rather than the legacy nano-banana runtime key",
    rationale:
      "The legacy family key is retained as legacy; family-name collapse must not substitute it for a concrete official model operation.",
  },
  ...[
    "square",
    "square_hd",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
  ].map((variant) => ({
    key: "qwen/text-to-image",
    variant,
    status: "pricing-only",
    provenance:
      "billed recordings tests/recordings/kie_2079838932/qwen-text-to-image-<preset>_* (2026-10-16): square 1, square_hd 5, portrait_4_3 3, portrait_16_9 2, landscape_4_3 3, landscape_16_9 2 credits per image",
    rationale:
      "KIE bills this model a fixed credit amount per image_size preset, charged at submission; the frozen 2026-09-11 cell priced it per megapixel, which the billed recordings contradict.",
  })),
  ...[
    "square",
    "square_hd",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
  ].map((variant) => ({
    key: "qwen/image-edit",
    variant,
    status: "pricing-only",
    provenance:
      "billed recordings tests/recordings/kie_2079838932/qwen-image-edit-<preset>_* (2026-10-16): square 2, square_hd 7, portrait_4_3 5, portrait_16_9 4, landscape_4_3 5, landscape_16_9 4 credits per image",
    rationale:
      "KIE bills this model a fixed credit amount per image_size preset, charged at submission; the frozen 2026-09-11 cell priced it per megapixel, which the billed recordings contradict.",
  })),
  {
    key: "qwen/image-to-image",
    variant: "",
    status: "pricing-only",
    provenance:
      "live feed, https://kie.ai/qwen-image groupData pricingDesc and KIE /models/{id}/price read 2026-10-16 (plans/ac-dgvqms/evidence): 4 credits ($0.02) per image; the frozen 2026-09-11 cell was per megapixel",
    rationale:
      "Upstream changed the billing unit after the frozen pull. The runtime prices the live per-image cell under the pricing/kie.ts page-evidence rule, and the frozen per-megapixel row stays upstream-unmappable.",
  },
]);

export const EXPLICIT_OPERATION_MAPPINGS = Object.freeze([
  {
    key: "pixverse-v6/text-to-video",
    patterns: [/pixverse-v6,\s*Text \/Image to Video/i],
  },
  {
    key: "qwen3/pro-image-to-image",
    patterns: [/qwen image 3\.0 pro,\s*(?:output|input),/i],
  },
  {
    key: "qwen3/image-to-image",
    patterns: [/qwen image 3\.0,\s*(?:output|input),/i],
  },
  {
    key: "seedream/5-pro-image-to-image",
    patterns: [/seedream 5 pro,\s*input image/i],
  },
  {
    key: "elevenlabs/text-to-dialogue-v3",
    patterns: [/elevenlabs.*text to dialogue/i],
  },
  {
    key: "wan/2-2-animate-move",
    patterns: [/wan 2\.2.*animate.*move/i],
  },
  {
    key: "wan/2-2-animate-replace",
    patterns: [/wan 2\.2.*animate.*replace/i],
  },
  {
    key: "wan/2-2-a14b-image-to-video-turbo",
    patterns: [/wan 2\.2,\s*image-to-video/i],
  },
  {
    key: "veo3_lite",
    patterns: [/google veo 3\.1.*(?:text-to-video|image-to-video).*lite-/i],
  },
  {
    key: "nano-banana-2",
    patterns: [/google nano banana 2\b/i],
  },
  {
    key: "nano-banana-pro",
    patterns: [/google nano banana pro\b/i],
  },
  {
    key: "suno/lyrics",
    patterns: [/suno,\s*generate lyrics\b/i],
  },
  {
    key: "suno/upload-extend",
    patterns: [/suno,\s*upload-and-extend-audio/i],
  },
  {
    key: "suno/vocal-removal-generate",
    patterns: [/suno,\s*vocal\s+separate/i],
  },
  {
    key: "wan/2-2-a14b-speech-to-video-turbo",
    patterns: [/wan 2\.2.*speech to video/i],
  },
  {
    key: "veo/extend",
    patterns: [/google veo 3\.1,\s*extend\b/i],
  },
  {
    key: "veo/get-1080p-video",
    patterns: [/google veo 3\.1,\s*get 1080p video/i],
  },
  {
    key: "veo/get-4k-video",
    patterns: [/google veo 3\.1,\s*get 4k video/i],
  },
  {
    key: "veo3_lite",
    patterns: [/google veo 3\.1.*reference-to-video.*lite/i],
  },
  {
    key: "google/imagen4-fast",
    patterns: [/google imagen4.*\bfast\b/i],
  },
  {
    key: "google/imagen4-ultra",
    patterns: [/google imagen4.*\bultra\b/i],
  },
  {
    key: "google/imagen4",
    patterns: [/google imagen4.*\bdefault\b/i],
  },
  {
    key: "suno/persona-generate",
    patterns: [/suno,\s*generate persona/i],
  },
  {
    key: "suno/midi-generate",
    patterns: [/suno,\s*generate midi/i],
  },
  {
    key: "suno/sounds-generate",
    patterns: [/suno,\s*generate sounds?/i],
  },
  // Suno Generate Speech must resolve to ai-music-api/speech before
  // descriptionNamesKey can substring-match legacy "suno/generate"
  // ("sunogenerate" inside "sunogeneratespeech").
  {
    key: "ai-music-api/speech",
    patterns: [/suno,\s*generate speech\b/i],
  },
  {
    key: "kling-4.0/keyframe-to-video",
    patterns: [/kling 4\.0,\s*HDR add-on/i],
  },
]);

const FAMILY_MAPPING_RULES = Object.freeze([
  [/kling 3\.0 turbo.*image-to-video/i, "kling/v3-turbo-image-to-video"],
  [/kling 3\.0 turbo.*text-to-video/i, "kling/v3-turbo-text-to-video"],
  [/kling 3\.0, video/i, "kling-3.0/video"],
  [/kling 3\.0 motion/i, "kling-3.0/motion-control"],
  [/mini.?max h3.*image to video/i, "minimax-h3/image-to-video"],
  [/mini.?max h3.*reference to video/i, "minimax-h3/reference-to-video"],
  [/mini.?max h3.*text to video/i, "minimax-h3/text-to-video"],
  [/mini.?max h3.*video input/i, "minimax-h3/text-to-video"],
  [/mini.?max h3.*image input/i, "minimax-h3/reference-to-video"],
  [/happyhorse-1\.1.*image-to-video/i, "happyhorse-1-1/image-to-video"],
  [/happyhorse-1\.1.*reference-to-video/i, "happyhorse-1-1/reference-to-video"],
  [/happyhorse-1\.1.*text-to-video/i, "happyhorse-1-1/text-to-video"],
  [/happyhorse-1\.0.*image-to-video/i, "happyhorse/image-to-video"],
  [/happyhorse-1\.0.*reference-to-video/i, "happyhorse/reference-to-video"],
  [/happyhorse-1\.0.*text-to-video/i, "happyhorse/text-to-video"],
  [/happyhorse-1\.0.*video-edit/i, "happyhorse/video-edit"],
  [/google veo 3\.1.*extend/i, "veo/extend"],
  [/google veo 3\.1.*get 1080/i, "veo/get-1080p-video"],
  [/google veo 3\.1.*get 4k/i, "veo/get-4k-video"],
  [/google veo 3\.1.*lite/i, "veo3_lite"],
  [/gemini-omni-video/i, "gemini-omni-video"],
  [/^runway,/i, "runway/generate"],
  [/4o image/i, "gpt4o-image/generate"],
  [/flux1-kontext.*pro/i, "flux-kontext-pro"],
  [/flux1-kontext.*max/i, "flux-kontext-max"],
  [/kling ai avtar.*standard/i, "kling/ai-avatar-standard"],
  [/kling ai avtar.*pro/i, "kling/ai-avatar-pro"],
  [/mei.?gen-ai infinitetalk/i, "infinitalk/from-audio"],
  [/volcengine.*lip sync/i, "volcengine/video-to-video-lip-sync"],
  [/topaz image upscaler/i, "topaz/image-upscale"],
  [/topaz video upscaler/i, "topaz/video-upscale"],
  [/recraft crisp upscale/i, "recraft/crisp-upscale"],
  [/recraft remove background/i, "recraft/remove-background"],
  // Qwen-Image-2.1 text-to-image rows anchor on https://kie.ai/qwen-image-2.1
  // with no model query (the image-to-image rows carry one), and "seedream 3.0"
  // anchors on https://kie.ai/seedream, so neither row names its key
  // (ac-616jau). These two rules map them. The hyphenated "Qwen-Image" and
  // "text to image" keep the first rule clear of the Qwen Image rule below.
  [/^qwen-image-2\.1,\s*text to image\b/i, "qwen2-1/text-to-image"],
  [/^seedream 3\.0$/i, "bytedance/seedream"],
  // Nemotron 3.5 Transcribe anchors on https://kie.ai/nemotron-3-5-transcribe
  // with no model query and omits the `nvidia/` vendor prefix from its feed
  // description.
  [/^nemotron-3-5-transcribe(?:\s*,|$)/i, "nvidia/nemotron-3-5-transcribe"],
  // Seed Audio 1.5 Text to Audio anchors with ?model=bytedance%2Fseed-audio-1-5-text-to-audio;
  // this rule keeps the exact mapping even if an anchor query is ever omitted,
  // while leaving sibling rows (video dubbing, video to audio, audio separation)
  // untouched.
  [
    /^seed audio 1\.5,\s*text to audio\b/i,
    "bytedance/seed-audio-1-5-text-to-audio",
  ],
  [/qwen image.*text-to-image/i, "qwen/text-to-image"],
  [/qwen image.*image-to-image/i, "qwen/image-to-image"],
  [/qwen image-edit/i, "qwen/image-edit"],
  [/google nano banana edit/i, "google/nano-banana-edit"],
  [/google nano banana,/i, "google/nano-banana"],
  [/gpt image 1\.5.*image-to-image/i, "gpt-image/1.5-image-to-image"],
  [/gpt image 1\.5.*text-to-image/i, "gpt-image/1.5-text-to-image"],
  [/ideogram character-remix/i, "ideogram/character-remix"],
  [/ideogram character-edit/i, "ideogram/character-edit"],
  [/ideogram character,/i, "ideogram/character"],
  [/ideogram v3-remix/i, "ideogram/v3-remix"],
  [/ideogram v3-edit/i, "ideogram/v3-edit"],
  [/ideogram v3,.*text-to-image/i, "ideogram/v3-text-to-image"],
  [/wan 2\.7 video.*videoedit/i, "wan/2-7-videoedit"],
  [/wan 2\.7 video.*r2v/i, "wan/2-7-r2v"],
  [/wan 2\.7 video.*image-to-video/i, "wan/2-7-image-to-video"],
  [/wan 2\.7 video.*text-to-video/i, "wan/2-7-text-to-video"],
  [/wan 2\.7 image pro/i, "wan/2-7-image-pro"],
  [/wan 2\.7 image/i, "wan/2-7-image"],
  [/suno,.*boost music style/i, "suno/style-generate"],
  [
    /suno,.*advanced split|suno,.*vocal separate|suno,.*multi-stem/i,
    "suno/vocal-removal-generate",
  ],
  [/suno,.*timestamped lyrics/i, "suno/timestamped-lyrics"],
  [/suno,.*cover generate/i, "suno/cover-generate"],
  [/suno,.*generate persona/i, "suno/persona-generate"],
  [/suno,.*generate midi/i, "suno/midi-generate"],
  [/suno,.*generate sounds/i, "suno/sounds-generate"],
  [/suno,.*generate speech\b/i, "ai-music-api/speech"],
  [/suno,.*mashup/i, "suno/mashup-generate"],
  [/suno,.*replace music section/i, "suno/replace-music-section-generate"],
  [/suno,.*convert-to-wav/i, "suno/wav-generate"],
  [/suno,.*generate lyrics/i, "suno/lyrics"],
  [/suno,.*upload-and-cover/i, "suno/upload-cover"],
  [/suno,.*create-music-video/i, "suno/mp4-generate"],
  [/suno,.*upload-and-extend|suno,.*extend music/i, "suno/extend"],
  [/suno,.*add-instrumental/i, "suno/add-instrumental-generate"],
  [/suno,.*add-vocals/i, "suno/add-vocals-generate"],
  [/suno,.*generate\s*$/i, "suno/generate"],
  [/kling 4\.0,\s*HDR add-on/i, "kling-4.0/keyframe-to-video"],
]);

export function explicitOperationKey(description, pricing) {
  for (const mapping of EXPLICIT_OPERATION_MAPPINGS) {
    if (
      pricing.has(mapping.key) &&
      mapping.patterns.some((pattern) => pattern.test(description))
    ) {
      return mapping.key;
    }
  }
  return undefined;
}

export function familyMappingCandidates({ description, anchor, pricing }) {
  const candidates = [];
  const add = (key) => {
    if (pricing.has(key) && !candidates.includes(key)) candidates.push(key);
  };
  for (const [pattern, key] of FAMILY_MAPPING_RULES) {
    if (pattern.test(description)) add(key);
  }
  const lower = description.toLowerCase();
  if (anchor.includes("/suno-api") && lower.includes("extend")) {
    add("suno/extend");
  }
  if (anchor.includes("/suno-api") && lower.includes("add-vocals")) {
    add("suno/add-vocals-generate");
  }
  return candidates;
}

const SELECTOR_RULES = Object.freeze([
  {
    family: "wan-flash-audio",
    matches: (key) => key.startsWith("wan/2-6-flash-"),
    apply: (_key, text, candidates) => {
      candidates.audio = /with audio/i.test(text);
    },
  },
  {
    family: "pixverse-quality-audio",
    matches: (key) =>
      key.startsWith("pixverse-v6/") || key.startsWith("pixverse-v6-max/"),
    apply: (_key, text, candidates) => {
      // PixVerse omits a separator before the opening parenthesis on Extend
      // and Reference rows ("1080p(with audio)"), and 360p/540p are outside
      // the legacy generic resolution vocabulary. Read this family's exact
      // schema enum directly rather than weakening every family's parser.
      const quality = text.match(/\b(360p|540p|720p|1080p)\b/i);
      if (quality) {
        candidates.quality = quality[1].toLowerCase();
        delete candidates.resolution;
      }
      if (/with (?:audio|aiduo)/i.test(text)) {
        candidates.generate_audio_switch = true;
      } else if (/no (?:audio|aiduo)/i.test(text)) {
        candidates.generate_audio_switch = false;
      }
    },
  },
  {
    family: "pixverse-v7-quality",
    matches: (key) => key.startsWith("pixverse-v7/"),
    apply: (_key, text, candidates) => {
      // PixVerse V7 rows read "pixverse-v7, Text to Video, 2K" while the
      // request's quality enum spells the top tier "2k", and the generic
      // parser files 480p-1080p under resolution. Read this family's exact
      // schema enum into quality, as V6 does. Audio has no price of its own.
      const quality = text.match(/\b(480p|720p|1080p|2k)\b/i);
      if (quality) {
        candidates.quality = quality[1].toLowerCase();
        delete candidates.resolution;
      }
    },
  },
  {
    family: "ltx-2-5-resolution",
    matches: (key) => key.startsWith("ltx/2-5-"),
    apply: (_key, text, candidates) => {
      // LTX 2.5 rows read "LTX 2.5 Fast, text to video, 1440p", and 1440p is
      // outside the generic resolution vocabulary. Read this family's exact
      // schema enum, as pixverse does, rather than widening every family's
      // parser (ac-ujmlmh).
      const resolution = text.match(/\b(720p|1080p|1440p)\b/i);
      if (resolution) candidates.resolution = resolution[1].toLowerCase();
    },
  },
  {
    family: "grok-upscale-target",
    matches: (key) => key === "grok-imagine/upscale",
    apply: (_key, text, candidates) => {
      // An upscale row names its source and target ("480P → 1080P",
      // "480p→720p"). The request carries only the target, in
      // input.resolution; the source is costHints.inputResolution.
      const target = grokUpscaleResolutions(text)?.target;
      if (target) candidates.resolution = target;
      else delete candidates.resolution;
    },
  },
  {
    family: "vidu-q4-resolution",
    matches: (key) => key.startsWith("vidu-q4/"),
    apply: (_key, text, candidates) => {
      // 540p is outside the generic resolution vocabulary, as on PixVerse.
      if (/(?:^|[-,\s])540p(?:$|[-,\s])/i.test(text)) {
        candidates.resolution = "540p";
      }
    },
  },
  {
    family: "kling-omni-native-audio",
    matches: (key) => key.startsWith("kling-3.0-omni/"),
    apply: (_key, text, candidates) => {
      if (/with native audio/i.test(text)) candidates.audio = true;
    },
  },
  {
    family: "kling-4-0-hdr",
    matches: (key) =>
      key === "kling-4.0/keyframe-to-video" ||
      key === "kling-4.0/reference-to-video",
    apply: (_key, text, candidates) => {
      if (/hdr add-on/i.test(text)) candidates.dynamic_range = "hdr";
    },
  },
  {
    family: "happywan-prime-hdr",
    matches: (key) => key === "happywan/video-prime",
    apply: (_key, text, candidates) => {
      if (/\bhdr\b/i.test(text)) candidates.dynamic_range = "hdr";
    },
  },
  {
    family: "seedream-quality",
    matches: (key) =>
      key === "seedream/5-pro-text-to-image" ||
      key === "seedream/5-pro-image-to-image",
    apply: (key, text, candidates) => {
      candidates.quality = /(?:^|[-,\s])2k(?:$|[-,\s])/i.test(text)
        ? "high"
        : /(?:^|[-,\s])(?:1k|1\.5k)(?:$|[-,\s])/i.test(text)
          ? "basic"
          : undefined;
      if (
        key === "seedream/5-pro-image-to-image" &&
        /input image/i.test(text)
      ) {
        candidates.quality = "basic";
      }
    },
  },
  {
    family: "grok-extend",
    matches: (key) => key === "grok-imagine/extend",
    apply: (_key, _text, candidates, context) => {
      if (context.duration) {
        candidates.extend_times = context.duration[1];
        delete candidates.duration;
      }
    },
  },
  {
    family: "kling-video",
    matches: (key) => key === "kling-3.0/video",
    apply: (_key, text, candidates, context) => {
      if (!context.resolution) return;
      candidates.mode =
        context.resolution[1].toLowerCase() === "4k"
          ? "4K"
          : context.resolution[1].toLowerCase() === "1080p"
            ? "pro"
            : "std";
      if (/with audio/i.test(text)) candidates.sound = true;
    },
  },
  {
    family: "kling-motion-control",
    matches: (key) =>
      key === "kling-3.0/motion-control" || key === "kling-2.6/motion-control",
    apply: (_key, _text, candidates, context) => {
      if (context.resolution)
        candidates.mode = context.resolution[1].toLowerCase();
    },
  },
  {
    family: "veo-extend",
    matches: (key) => key === "veo/extend",
    apply: (_key, text, candidates) => {
      if (/quality/i.test(text)) candidates.model = "quality";
      else if (/fast/i.test(text)) candidates.model = "fast";
      else if (/lite/i.test(text)) candidates.model = "lite";
    },
  },
  {
    family: "topaz-video-upscale",
    matches: (key) => key === "topaz/video-upscale",
    apply: (_key, text, candidates) => {
      const factor = text.match(/(?:^|[-/\s])([124])x(?:$|[-/\s])/i);
      if (factor) candidates.upscale_factor = factor[1];
    },
  },
  {
    family: "runway-quality",
    matches: (key) => key === "runway/generate" || key === "runway/extend",
    apply: (_key, text, candidates) => {
      if (/1080p/i.test(text)) candidates.quality = "1080p";
      else if (/720p/i.test(text)) candidates.quality = "720p";
    },
  },
  {
    family: "ideogram-rendering-speed",
    matches: (key) => key.startsWith("ideogram/"),
    apply: (_key, text, candidates) => {
      if (/\b(?:TURBO|BALANCED|QUALITY)\b/.test(text)) {
        candidates.rendering_speed = text.match(
          /\b(TURBO|BALANCED|QUALITY)\b/
        )[1];
      }
    },
  },
  {
    family: "grok-pro-bundle",
    matches: (key) => key === "grok-imagine/text-to-image",
    apply: (_key, text, candidates) => {
      if (/quality/i.test(text)) candidates.enable_pro = true;
    },
  },
  {
    family: "nano-banana-resolution",
    matches: (key) => key === "nano-banana-pro",
    apply: (_key, text, candidates) => {
      if (/1\/2k/i.test(text)) candidates.resolution = "1K";
    },
  },
  {
    family: "gpt-image-quality",
    matches: (key) =>
      key === "gpt-image/1.5-text-to-image" ||
      key === "gpt-image/1.5-image-to-image",
    apply: (_key, text, candidates) => {
      if (/\bhigh\b/i.test(text)) candidates.quality = "high";
    },
  },
  {
    family: "audio-variant",
    matches: (key) =>
      key === "kling-2.6/text-to-video" || key === "kling-2.6/image-to-video",
    apply: (_key, text, candidates) => {
      candidates.sound = /with audio/i.test(text);
    },
  },
  {
    family: "suno-vocal-type",
    matches: (key) => key === "suno/vocal-removal-generate",
    apply: (_key, text, candidates) => {
      if (/multi-stem/i.test(text)) candidates.type = "split_stem";
      if (/vocal\s+separate/i.test(text)) candidates.type = "separate_vocal";
    },
  },
  {
    family: "suno-max-mode",
    matches: (key) =>
      key === "ai-music-api/generate" ||
      key === "suno/extend" ||
      key === "suno/upload-cover" ||
      key === "suno/mashup-generate" ||
      key === "suno/replace-music-section-generate" ||
      key === "suno/add-vocals-generate" ||
      key === "suno/add-instrumental-generate",
    apply: (key, text, candidates) => {
      if (!/max mode/i.test(text)) return;
      candidates.max_mode = true;
      // Generate Music Max Mode is custom-mode only. The descriptor's
      // required boolean otherwise fills custom_mode as false.
      if (key === "ai-music-api/generate") candidates.custom_mode = true;
    },
  },
]);

// The source and target a Grok Imagine upscale feed row names, lower-cased:
// "grok-imagine, upscale, 480P → 1080P" is { source: "480p", target: "1080p" }.
export function grokUpscaleResolutions(text) {
  const match = String(text).match(/\b(\d+p)\s*→\s*(\d+p)\b/i);
  return match
    ? { source: match[1].toLowerCase(), target: match[2].toLowerCase() }
    : undefined;
}

export function applySelectorRules({ key, text, candidates, context }) {
  for (const rule of SELECTOR_RULES) {
    if (rule.matches(key, text)) rule.apply(key, text, candidates, context);
  }
  return candidates;
}

const PAYLOAD_RULES = Object.freeze([
  {
    family: "kling-video-input",
    matches: (key) =>
      key === "kling-3.0-omni/reference-to-video" ||
      key === "kling-4.0/reference-to-video" ||
      key === "kling-4.0/flash-reference-to-video",
    apply: (input, text) => {
      if (/with video input/i.test(text)) {
        input.video_urls = ["https://example.com/a.mp4"];
      }
    },
  },
  {
    family: "pixverse-inputs",
    matches: (key) => key.startsWith("pixverse-v6/"),
    apply: (input, _text, key) => {
      if (key === "pixverse-v6/extend") input.taskId = "audit-task";
      if (key === "pixverse-v6/reference-to-video") {
        input.image_references = [
          {
            image_url: "https://example.com/a.png",
            ref_name: "subject",
          },
        ];
      }
    },
  },
  {
    family: "qwen3-image-inputs",
    matches: (key) =>
      key === "qwen3/image-to-image" || key === "qwen3/pro-image-to-image",
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
    },
  },
  {
    family: "wan-speech-frames",
    matches: (key) => key === "wan/2-2-a14b-speech-to-video-turbo",
    apply: (input) =>
      Object.assign(input, { num_frames: 80, frames_per_second: 16 }),
  },
  {
    family: "seedream-image-inputs",
    matches: (key) => key === "seedream/5-pro-image-to-image",
    apply: (input, text) => {
      input.image_urls = /input image/i.test(text)
        ? ["https://example.com/a.png", "https://example.com/b.png"]
        : ["https://example.com/a.png"];
    },
  },
  {
    // Seedream 5.5 bills every input image, the first included, so its
    // input-image row prices the extra for exactly one image.
    family: "seedream-5-5-image-inputs",
    matches: (key) => key === "seedream/5-5-image-to-image",
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
      if (input.size === "3K") input.aspect_ratio = "1:1";
    },
  },
  {
    // KIE Image Upscale rows name an output tier ("2K (≤4.19 MP)"). The docs
    // table reaches each tier from a 1024 x 1024 input at factor 2, 4 and 8;
    // the reconciliation declares that input size as cost hints, so the row's
    // factor selects its tier.
    family: "kie-image-upscale-factor",
    matches: (key) => key === "kie/image-upscale",
    apply: (input, text) => {
      const tier = text.match(/(?:^|[-,\s])(2K|4K|8K)(?:$|[-,\s])/i);
      if (tier) {
        input.upscale_factor = { "2k": "2", "4k": "4", "8k": "8" }[
          tier[1].toLowerCase()
        ];
      }
    },
  },
  {
    // Kling 4.0 Long Image rows name the skill and, for ecommerce, the
    // length. An ecommerce request needs one product image, which the
    // "input image (each)" row prices as the extra for exactly one image.
    family: "kling-4-0-long-image-skill",
    matches: (key) => key === "kling-4-0/long-image",
    apply: (input, text) => {
      const ecommerce = text.match(/E-commerce (Short|Medium|Long)/i);
      if (/Webpage/i.test(text)) {
        input.skill = "webpage";
        delete input.image_urls;
        delete input.length;
      } else {
        input.skill = "ecommerce";
        input.image_urls = ["https://example.com/a.png"];
        if (ecommerce) input.length = ecommerce[1].toLowerCase();
      }
    },
  },
  {
    // Kling 4.0 Image adds 0.5 credits per reference image or element, so its
    // "reference image or element (each)" row prices the extra for exactly
    // one reference image.
    family: "kling-4-0-image-references",
    matches: (key) => key === "kling-4-0/image",
    apply: (input, text) => {
      if (/reference image or element/i.test(text)) {
        input.image_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    // MiniMax H3 Image edit bills every reference image, the first included,
    // so its reference-image row prices the extra for exactly one image.
    family: "minimax-h3-image-edit-references",
    matches: (key) => key === "minimax-h3/image-edit",
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
    },
  },
  {
    // HappyWan Video Prime bills reference_video_urls seconds at their own
    // rate, so its input-video rows price the extra for one clip.
    family: "happywan-prime-input-video",
    matches: (key, text) =>
      key === "happywan/video-prime" && /input video/i.test(text),
    apply: (input) => {
      input.reference_video_urls = ["https://example.com/a.mp4"];
    },
  },
  {
    family: "seedance-reference-video",
    matches: (key, text) =>
      key.startsWith("bytedance/seedance-2") &&
      key !== "bytedance/seedance-2-5" &&
      /with video(?: input)?/i.test(text),
    apply: (input) => {
      input.reference_video_urls = ["https://example.com/a.mp4"];
    },
  },
  {
    family: "kling-image-video",
    matches: (key) => key === "kling-2.6/image-to-video",
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
    },
  },
  {
    family: "gemini-video-input",
    matches: (key, text) =>
      (key === "gemini-omni-video" || key === "google/gemini-omni-flash-1-1") &&
      /with video input/i.test(text),
    apply: (input) => {
      input.video_list = [
        { url: "https://example.com/a.mp4", start: 0, ends: 5 },
      ];
    },
  },
  {
    family: "kling-motion-input",
    matches: (key) => key === "kling-3.0/motion-control",
    apply: (input) => {
      input.input_urls = ["https://example.com/a.png"];
      input.video_urls = ["https://example.com/a.mp4"];
    },
  },
  {
    family: "wan-animate-input",
    matches: (key) =>
      key === "wan/2-2-animate-move" || key === "wan/2-2-animate-replace",
    apply: (input) => {
      input.video_url = "https://example.com/a.mp4";
      input.image_url = "https://example.com/a.png";
    },
  },
  {
    family: "topaz-video-input",
    matches: (key) => key === "topaz/video-upscale",
    apply: (input) => {
      input.video_url = "https://example.com/a.mp4";
    },
  },
  {
    family: "minimax-inputs",
    matches: (key) => key.startsWith("minimax-h3/"),
    apply: (input, text, key) => {
      if (!key.endsWith("image-to-video")) input.aspect_ratio = "16:9";
      if (key.endsWith("reference-to-video")) {
        // The official image-input cell is per image beyond the first five
        // free ones; the guard truncates this payload to five for its free
        // control.
        if (/image input/i.test(text)) {
          input.reference_image_urls = Array.from(
            { length: 6 },
            (_, index) => `https://example.com/${"abcdef"[index]}.png`
          );
          input.duration = 5;
        } else {
          input.reference_image_urls = ["https://example.com/a.png"];
        }
      }
      if (key.endsWith("image-to-video")) {
        input.first_frame_url = "https://example.com/a.png";
      }
    },
  },
  {
    family: "seedream-layer-input",
    matches: (key) => key === "seedream/5-pro-layer-decomposition",
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
    },
  },
  {
    family: "happyhorse-inputs",
    matches: (key) => key.includes("happyhorse"),
    apply: (input, _text, key) => {
      if (key.includes("image-to-video")) {
        input.image_urls = ["https://example.com/a.png"];
      }
      if (key.includes("reference-to-video")) {
        input.reference_image = ["https://example.com/a.png"];
      }
      if (key.endsWith("video-edit")) {
        input.video_url = "https://example.com/a.mp4";
      }
    },
  },
  {
    family: "kling-v3-input",
    matches: (key) => key.startsWith("kling/v3-turbo-image-to-video"),
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
      input.duration = "5";
    },
  },
  {
    family: "volcengine-lip-sync-input",
    matches: (key) => key === "volcengine/video-to-video-lip-sync",
    apply: (input) => {
      input.mode = "basic";
      input.video_url = "https://example.com/a.mp4";
      input.audio_url = "https://example.com/a.mp3";
    },
  },
  {
    family: "human-avatar-inputs",
    matches: (key) =>
      key === "omnihuman-1-5" ||
      key === "kling/ai-avatar-standard" ||
      key === "kling/ai-avatar-pro" ||
      key === "infinitalk/from-audio" ||
      key === "longcat/avatar-1-6",
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
      input.audio_url = "https://example.com/a.mp3";
    },
  },
  {
    family: "nemotron-transcribe-input",
    matches: (key) => key === "nvidia/nemotron-3-5-transcribe",
    apply: (input) => {
      input.audio_url = "https://example.com/a.mp3";
    },
  },
  {
    family: "seed-audio-text-to-audio-input",
    matches: (key) => key === "bytedance/seed-audio-1-5-text-to-audio",
    apply: (input) => {
      input.prompt = 'A narrator says: "Hello."';
    },
  },
  {
    family: "suno-speech-input",
    matches: (key) => key === "ai-music-api/speech",
    apply: (input) => {
      input.customMode = false;
      input.prompt = "audit";
    },
  },
  {
    family: "kling-multi-shot",
    matches: (key) => key === "kling-3.0/video",
    apply: (input) => {
      input.multi_shots = false;
    },
  },
  {
    family: "grok-video-preview-input",
    matches: (key) => key === "grok-imagine-video-1-5-preview",
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
    },
  },
  {
    family: "grok-video-inputs",
    matches: (key) =>
      key === "grok-imagine/text-to-video" ||
      key === "grok-imagine/image-to-video",
    apply: (input, _text, key) => {
      input.duration = 6;
      if (key === "grok-imagine/image-to-video") {
        input.image_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    family: "grok-image-inputs",
    matches: (key) =>
      key === "grok-imagine/text-to-image" ||
      key === "grok-imagine/image-to-image",
    apply: (input, _text, key) => {
      input.prompt = "audit";
      if (key === "grok-imagine/image-to-image") {
        input.image_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    family: "grok-extend-input",
    matches: (key) => key === "grok-imagine/extend",
    apply: (input) => {
      input.task_id = "audit-task";
      input.prompt = "audit";
      input.extend_at = 0;
      delete input.resolution;
    },
  },
  {
    family: "gemini-default-duration",
    matches: (key) =>
      key === "gemini-omni-video" || key === "google/gemini-omni-flash-1-1",
    apply: (input) => {
      if (!Object.hasOwn(input, "duration")) input.duration = "4";
    },
  },
  {
    family: "hailuo-image-input",
    matches: (key) => key.includes("hailuo") && key.includes("image-to-video"),
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
    },
  },
  {
    family: "kling-v2-5-image-input",
    matches: (key) => key.includes("kling/v2-5-turbo-image-to-video"),
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
    },
  },
  {
    family: "wan-image-input",
    matches: (key) => key.includes("wan/2-2-a14b-image-to-video"),
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
    },
  },
  {
    family: "wan-duration-inputs",
    matches: (key) =>
      key.includes("wan/2-5-image-to-video") ||
      key.includes("wan/2-5-text-to-video"),
    apply: (input, text, key) => {
      if (key.includes("image-to-video")) {
        input.image_url = "https://example.com/a.png";
      }
      input.duration = /10(?:\.0)?s/i.test(text) ? "10" : "5";
    },
  },
  {
    family: "wan-v2-7-image-input",
    matches: (key) => key === "wan/2-7-image-to-video",
    apply: (input) => {
      input.first_frame_url = "https://example.com/a.png";
    },
  },
  {
    family: "wan-speech-media-inputs",
    matches: (key) => key.includes("wan/2-2-a14b-speech"),
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
      input.audio_url = "https://example.com/a.mp3";
    },
  },
  {
    family: "recraft-image-input",
    matches: (key) => key.includes("recraft/"),
    apply: (input) => {
      input.image = "https://example.com/a.png";
    },
  },
  {
    family: "ideogram-image-inputs",
    matches: (key) => key.startsWith("ideogram/"),
    apply: (input, _text, key) => {
      if (key.includes("edit") || key.includes("remix")) {
        input.image_url = "https://example.com/a.png";
        if (key.includes("edit")) input.mask_url = "https://example.com/m.png";
      }
      if (key.includes("character")) {
        input.reference_image_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    family: "gpt-image-input",
    matches: (key) => key === "gpt-image-2-image-to-image",
    apply: (input) => {
      input.input_urls = ["https://example.com/a.png"];
    },
  },
  {
    family: "qwen-image-input",
    matches: (key) => key === "qwen/image-edit" || key === "qwen2/image-edit",
    apply: (input) => {
      input.image_url = "https://example.com/a.png";
    },
  },
  {
    family: "google-image-input",
    matches: (key) => key === "google/nano-banana-edit",
    apply: (input) => {
      input.image_urls = ["https://example.com/a.png"];
    },
  },
  {
    family: "flux-inputs",
    matches: (key) => key.includes("flux-2/"),
    apply: (input, _text, key) => {
      input.aspect_ratio = "1:1";
      if (key.includes("image-to-image")) {
        input.input_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    family: "z-image-aspect-ratio",
    matches: (key) => key === "z-image",
    apply: (input) => {
      input.aspect_ratio = "1:1";
    },
  },
  {
    family: "seedream-4-5-inputs",
    matches: (key) => key.includes("seedream/4.5"),
    apply: (input, _text, key) => {
      input.quality = "basic";
      if (key.includes("image-to-image")) {
        input.image_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    family: "seedream-5-lite-inputs",
    matches: (key) => key.includes("seedream/5-lite"),
    apply: (input, _text, key) => {
      input.quality = "basic";
      if (key.includes("image-to-image")) {
        input.image_urls = ["https://example.com/a.png"];
      }
    },
  },
  {
    family: "nano-banana-3-segment-objects",
    matches: (key) => key === "nano-banana-3-segment",
    apply: (input) => {
      if (!Object.hasOwn(input, "objects")) {
        input.objects = ["audit object"];
      }
    },
  },
]);

export function applyPayloadRules({ key, text, input }) {
  for (const rule of PAYLOAD_RULES) {
    if (rule.matches(key, text)) rule.apply(input, text, key);
  }
  return input;
}

// Seedance 2.5's official cells are keyed resolution x video input: the page's
// "with video" column bills (input + output) seconds and generate_audio
// selects no rate (ac-u8y5xg), so a "with video" row carries one reference
// clip and no row carries an audio flag. The clip's length reaches the
// estimator as costHints.inputDurationSeconds on the row's
// representativePricingMetadata.
export function representativePayloadOverride(key, selectors) {
  if (key !== "bytedance/seedance-2-5") return undefined;
  return {
    model: key,
    input: {
      prompt: "audit",
      resolution: selectors.resolution,
      ...(selectors.videoInput === "video"
        ? { reference_video_urls: ["https://example.com/a.mp4"] }
        : {}),
      duration: 5,
    },
  };
}

export function endpointPayloadOverrides(key, selectors) {
  if (key === "runway/generate") return { prompt: "audit" };
  if (key === "grok-imagine/extend") {
    return {
      task_id: "audit-task",
      prompt: "audit",
      extend_at: 0,
      input: { extend_times: selectors.extend_times },
    };
  }
  return {};
}

// The last clause of a token row that states the cached-input rate, as
// check:kie-feed-drift reads it ("Cached Input", "Cached Image Input",
// "Cache Read", "Cache Hit"). Shared so a rule names the same cell the
// comparison would.
export const CACHED_INPUT_CLAUSE =
  /cached? (?:(?:text|image|audio) )?(?:input|read)|cache[ -]?hit/i;

// An entry may also carry an `unmatchedNotice`: when no row of a pull matches
// the rule, check:kie-feed-drift prints that notice. It never fails the check,
// so a row KIE drops or renames cannot turn a release red on its own.
const KNOWN_FALSE_MAPPING_RULES = Object.freeze([
  {
    // Retain the frozen rows without comparing them to live rates. If a
    // tier returns, check:kie-feed-drift prints the reason under NOT COMPARED.
    family: "veo-3-1-fast-quality-retired",
    matches: (description) =>
      /^google veo 3\.1,\s*(?:(?:text|image|reference)-to-video,\s*(?:fast|quality)-|extend,\s*(?:fast|quality)\s*$)/i.test(
        description
      ),
    message:
      'KIE retired Veo 3.1 Fast and Quality on 2026-12-09. Its docs say "please use veo3_lite" and /api/v1/veo/extend returns code 505, "fast and quality are no longer available. Please use lite." Apicity 0.34.0 removed the veo3 and veo3_fast pricing keys and the fast and quality rates for veo/extend. A new feed row would mean KIE lists the tier again.',
  },
  {
    family: "topaz-image-upscale",
    matches: (description) => /Topaz Image Upscaler/i.test(description),
    message:
      "Topaz image pricing is keyed by output resolution, but the callable request only carries an unmapped upscale factor; the estimator must fail closed.",
  },
  {
    family: "grok-upscale-360p",
    matches: (description) =>
      /grok-imagine,\s*upscale,\s*360p/i.test(description),
    message:
      "The frozen Grok upscale row names a 360p source, which no grok-imagine video has; the 2026-11-19 feed prices the same 10-credit tier as 480p→720p, a pricing-only cell.",
  },
  {
    family: "suno-advanced-split",
    matches: (description) => /Suno,\s*Advanced Split/i.test(description),
    message:
      "Suno Advanced Split is a distinct billed operation whose stem-name selector is absent from the current request schema.",
  },
  {
    family: "wan-580p",
    matches: (description, key) =>
      /^wan 2\.2,\s*(?:image-to-video|text-to-video).*580p/i.test(
        description
      ) &&
      key?.startsWith("wan/2-2-a14b-") &&
      !key.includes("speech"),
    message:
      "The official 580p Wan 2.2 cell is not reachable because the standard request schema enum is only 480p|720p.",
  },
  {
    family: "minimax-video-input",
    liveComparable: true,
    matches: (description) => /MiniMax H3,\s*video input/i.test(description),
    message:
      "MiniMax H3 video-input billing is duration-based, but the reference video duration is not present in the callable request payload.",
  },
  {
    family: "seedance-2-rate-conflict",
    liveComparable: true,
    matches: (description, _key, official) =>
      /bytedance\/seedance-2,\s*480p with video/i.test(description) &&
      String(official.usdPrice) === "0.057",
    message:
      "The official Seedance 2 480p reference-video cell publishes $0.057 while the callable runtime rate is $0.0575; retain it as an explicit upstream rate conflict rather than rounding the evidence.",
  },
  {
    family: "wan-2-6-duration",
    matches: (description) =>
      /wan 2\.6,\s*video-to-video,\s*15\.0s/i.test(description),
    message:
      "The official Wan 2.6 15-second video-to-video rows have no callable runtime 15-second variant; the live estimator publishes only 5s and 10s tiers.",
  },
  {
    family: "grok-image-video-rate-conflict",
    liveComparable: true,
    matches: (description, _key, official) =>
      /grok-imagine,\s*image-to-video,\s*1080p/i.test(description) &&
      String(official.usdPrice) === "0.004",
    message:
      "The official Grok image-to-video cell publishes $0.004/s while the callable 1080p runtime tier is $0.04/s; retain the upstream rate conflict explicitly.",
  },
  {
    family: "wan-3-0-720p-rate-conflict",
    liveComparable: true,
    matches: (description, _key, official) =>
      /^wan 3\.0 video,\s*720p,\s*video$/i.test(description) &&
      String(official.usdPrice) === "0.09",
    message:
      "The official Wan 3.0 standard 720P cell publishes $0.09/s (16 credits) while https://kie.ai/wan3.0-video and the $0.005 credit basis print $0.08/s, the callable runtime rate; retain the upstream rate conflict explicitly rather than quoting either figure as exact evidence.",
  },
  {
    family: "pixverse-v6-extend-540p-rate-conflict",
    liveComparable: true,
    matches: (description, key, official) =>
      key === "pixverse-v6/extend" &&
      /^pixverse-v6,\s*Extend,\s*540p\(with aiduo\)$/i.test(description) &&
      String(official.usdPrice) === "0.028",
    message:
      "The official PixVerse V6 Extend 540p-with-audio cell publishes $0.028/s beside a 7.2-credit price, the falPrice/usdPrice pair of the adjacent 5.6-credit rows; the $0.005 credit basis, https://kie.ai/pixverse-v6?model=pixverse-v6%2Fextend (540P: 7.2 credits/s, $0.036/s, with audio) and the feed's own 7.2-credit 720P extend cell all print $0.036/s, the callable runtime rate; retain the upstream rate conflict explicitly rather than quoting either figure as exact evidence.",
  },
  {
    family: "pixverse-v6-reference-refreshed",
    liveComparable: true,
    matches: (description, key) =>
      key === "pixverse-v6/reference-to-video" &&
      /^pixverse-v6,\s*Reference To Video,/i.test(description),
    message:
      "The frozen September Reference To Video rates are superseded by the 2026-11-04 feed (4-18.4 credits/s), which the committed recording's 4 credits per second confirms; current rates are documented pricing-only exceptions.",
  },
  {
    family: "seedance-2-5-1080p-refreshed",
    liveComparable: true,
    matches: (description, key) =>
      key === "bytedance/seedance-2-5" && /1080p/i.test(description),
    message:
      "The frozen September 1080p rates are superseded by the 2026-10-22 model-tab card (95 credits/s with video, 158 without); current rates are documented pricing-only exceptions.",
  },
  {
    family: "kling-repriced-2026-11-05",
    liveComparable: true,
    matches: (_description, key) =>
      Object.hasOwn(KLING_REPRICED_2026_11_05, key ?? ""),
    message:
      "The frozen September Kling rates are superseded by the 2026-11-05 feed and product pages, after a promotion ended; see tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-05.json.",
  },
  {
    family: "gemini-omni-per-second-2026-12-09",
    liveComparable: true,
    matches: (description, key) =>
      Object.hasOwn(GEMINI_OMNI_PER_SECOND_2026_12_09, key ?? "") &&
      /(?:with|no) video input$/i.test(description.trim()),
    message:
      "The frozen September per-video Gemini Omni rows are superseded by the 2026-12-09 feed, product pages and models pricingDesc, which bill per output second by resolution; see tests/fixtures/kie-pricing-evidence/gemini-omni-per-second-2026-12-09.json.",
  },
  {
    family: "wan-2-6-1080p-refreshed",
    liveComparable: true,
    matches: (description, key) =>
      /^wan\/2-6-(?:text|image|video)-to-video$/.test(key ?? "") &&
      /,\s*(?:5|10)\.0s-1080p$/i.test(description),
    message:
      "The frozen September 5 s and 10 s 1080p rates (104.5 and 209.5 credits) are superseded by the 2026-11-04 feed and https://kie.ai/wan-2-6 (105 and 210); see tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-04.json.",
  },
  {
    family: "qwen-image-per-preset",
    matches: (description) =>
      /^Qwen Image\s*,\s*text-to-image$/i.test(description) ||
      /^Qwen image-edit,\s*image-to-image$/i.test(description),
    message:
      "The frozen per-megapixel Qwen Image cell is contradicted by KIE's billed recordings, which charge a fixed amount per image_size preset (2026-10-16); the runtime per-preset rates are pricing-only exceptions, not this row.",
  },
  {
    family: "qwen-image-area",
    matches: (description) => /Qwen Image,\s*image-to-image/i.test(description),
    message:
      "The frozen Qwen image-to-image cell is per megapixel, but the callable schema has no output-area field that can derive megapixel units, and upstream has since moved this model to per-image billing (live evidence 2026-10-16); the runtime per-image rate is a pricing-only exception, not this row.",
  },
  {
    // The 2026-11-07 feed added these beside the chat rows. The clause after
    // "SVG output" names the text model, and that name is a pricing key, so
    // the row was read as a move on gpt-5-6-luna, gpt-6-sol, or gpt-5-6-terra.
    // The chat cells still match the chat rows. The gpt-image-2-6 pricing
    // keys carry the image product's own text and image token rates; the SVG
    // author's tokens bill on top and have no cell, so these rows stay
    // unmapped.
    family: "gpt-image-2-6-svg",
    matches: (description) =>
      /^gpt-image-2-6-[^,]+,\s*SVG output,/i.test(description),
    message:
      "gpt-image-2-6 SVG output names a chat model as its text model. Those token rates are not that chat model's, and they bill on top of the image tokens; the gpt-image-2-6 ApiCity pricing keys carry only the image product's own text and image token rates, so the row stays unmapped.",
  },
  {
    // The 2026-11-19 feed added a Cached Input row for Gemini 4 Argon. The
    // table does not apply it (mayor ruling ac-on0k4o; confirmed permanently
    // by paired cache-hit probes on 2026-11-22 in ac-o8ihgj / ac-pillso):
    // neither the OpenAI-compat nor native Gemini endpoint reports any cached
    // token count on repeated ~5.7k-token prefixes 3 s apart, and
    // credits_consumed billed all four probe calls at the full uncached
    // 160 credits/1M ($0.80/1M) input rate with no cache discount. Not
    // liveComparable, so the live comparison skips this one cell too. It is
    // matched by key and component rather than by today's words, so a reworded
    // row ("Cache Read") cannot stop a release. Input and Output stay compared.
    family: "gemini-4-argon-cached-input",
    matches: (description, key) =>
      key === "gemini-4-argon" &&
      CACHED_INPUT_CLAUSE.test(description.split(",").at(-1) ?? ""),
    message:
      "KIE has published a cached-input rate for Gemini 4 Argon since 2026-11-19 (8 credits, 0.04 USD per million tokens). Permanently unapplied (ac-o8ihgj / ac-pillso): 2026-11-22 paired cache-hit probes (~5.7k-token prefix, 3 s gap) on both OpenAI-compat and native Gemini routes reported no cached token count and billed credits_consumed at the full uncached 0.80 USD/1M input rate with no discount.",
    unmatchedNotice:
      "gemini-4-argon-cached-input matched no row of this pull: KIE has dropped or renamed the Gemini 4 Argon Cached Input row. Review the permanent disposition recorded in ac-o8ihgj / ac-pillso.",
  },
  {
    // Gemini 4 Neon came to the feed with a Cached Input row (12 credits,
    // $0.06/1M). The table does not apply it: a paired cold+warm probe on
    // the native streamGenerateContent route on 2026-12-13 (ac-hdwswi; ~6.9k-
    // token static prefix, 3 s apart) reported no cached token count, and
    // credits_consumed billed both calls 1.67 credits, the full uncached
    // 240 credits/1M input. Same treatment as gemini-4-argon-cached-input.
    family: "gemini-4-neon-cached-input",
    matches: (description, key) =>
      key === "gemini-4-neon" &&
      CACHED_INPUT_CLAUSE.test(description.split(",").at(-1) ?? ""),
    message:
      "KIE publishes a cached-input rate for Gemini 4 Neon (12 credits, 0.06 USD per million tokens). Unapplied (ac-hdwswi): a 2026-12-13 paired cache-hit probe (~6.9k-token prefix, 3 s gap) on the native Gemini route reported no cached token count and billed credits_consumed at the full uncached 1.20 USD/1M input rate with no discount.",
    unmatchedNotice:
      "gemini-4-neon-cached-input matched no row of this pull: KIE has dropped or renamed the Gemini 4 Neon Cached Input row. Review the disposition recorded in ac-hdwswi.",
  },
]);

// A feed row that prints a different billing unit from the table's cell, with
// what one table unit holds of the feed's. Wan 2.2 Turbo's table cell is one
// fixed 5 s clip, and the 2026-11-04 feed prints the same 40 and 80 credits per
// video as 8 and 16 credits per second.
const FEED_UNIT_RULES = Object.freeze([
  {
    family: "wan-2-2-turbo-per-second",
    matches: (description, key) =>
      /^wan\/2-2-a14b-(?:text|image)-to-video-turbo$/.test(key) &&
      /^Wan 2\.2 A14B Turbo API (?:text|image) to Video,/i.test(description),
    feedUnitsPerTableUnit: 5,
  },
  // HappyWan Video Prime input-video rows print credits/USD per input second,
  // while the representative case declares a 5 s clip
  // (costHints.inputDurationSeconds), so the extra holds five feed units.
  {
    family: "happywan-prime-input-video",
    matches: (description, key) =>
      key === "happywan/video-prime" &&
      /^HappyWan Prime,.*input video/i.test(description),
    feedUnitsPerTableUnit: 5,
  },
  // Kling 4.0 HDR add-on feed rows print credits/USD per output second, while
  // the schema-valid representative payload defaults to duration: 5 (min 3).
  {
    family: "kling-4-0-hdr-add-on",
    matches: (description, key) =>
      (key === "kling-4.0/keyframe-to-video" ||
        key === "kling-4.0/reference-to-video") &&
      /kling 4\.0,\s*HDR add-on/i.test(description),
    feedUnitsPerTableUnit: 5,
  },
]);

export function feedUnitsPerTableUnit({ description, key }) {
  return FEED_UNIT_RULES.find((rule) => rule.matches(description, key))
    ?.feedUnitsPerTableUnit;
}

// A liveComparable rule keeps a row out of the frozen guard, where its price is
// older than the table's or disagrees with its own credits. It must not hide that
// row from a comparison against a newer pull (`live`), which reads both figures.
export function knownFalseMapping({
  description,
  key,
  official,
  live = false,
}) {
  const rule = KNOWN_FALSE_MAPPING_RULES.find(
    (candidate) =>
      !(live && candidate.liveComparable) &&
      candidate.matches(description, key, official)
  );
  return rule?.message;
}

// The notices of rules that carry an `unmatchedNotice` and matched no row of
// this manifest. A matched row's rationale is its rule's message
// (classifyRawRow), so that is what is looked for.
export function unmatchedFalseMappingNotices(rows) {
  return KNOWN_FALSE_MAPPING_RULES.filter(
    (rule) =>
      rule.unmatchedNotice &&
      !rows.some((row) => row.rationale === rule.message)
  ).map((rule) => ({ family: rule.family, notice: rule.unmatchedNotice }));
}
