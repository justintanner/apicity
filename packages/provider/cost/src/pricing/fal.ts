import {
  SEEDANCE_2P0_SIZES,
  SEEDANCE_2P5_SIZES,
  SEEDANCE_2P6_SIZES,
  seedanceTokens,
  type SeedanceSizes,
} from "../seedance";
import type { CostEstimate, CostHints } from "../types";
import type { ModelPricing } from "./types";
import {
  asNumber,
  asObject,
  asString,
  hintInputSeconds,
  hintSeconds,
} from "./helpers";

// fal bills image generation per generated image, not per token. Unlike the
// other per-unit providers, the payload carries no model field — the model
// *is* the endpoint path ("fal-ai/nano-banana"), so callers must pass the
// `endpoint` discriminator on the estimate request. Keys below are those
// endpoint ids verbatim.
//
// Two billing shapes appear upstream:
//
//   - per image      — a flat (or resolution-tiered) price per output image.
//   - per megapixel  — price scales with output area, counted in binary
//                      megapixels (1024 x 1024 px each); see megapixels()
//                      for how each endpoint rounds.
//
// Rates were read from each model's own fal.ai page on the `asOf` date; the
// flux/dev rate additionally matches the recorded
// GET /v1/models/pricing response in tests/recordings/fal_*/pricing_*.

const asOf = "2026-07-20";

// Entries from the ac-h7kvm.7 pricing sweep were read on this later date
// (evidence recorded on bead ac-rx647: page pricingInfoOverride +
// endpointBilling JSON, corroborated by live GET /v1/models/pricing).
const sweepAsOf = "2026-07-22";

// FLUX 3 family, read from each model's fal.ai page pricingInfoOverride and
// its OpenAPI input schema on this date.
const flux3AsOf = "2026-08-21";

// FLUX 3 Max list rates, read from each model's fal.ai pricingInfoOverride and
// GET /v1/models/pricing on this date, the day its last promotion ended.
const flux3MaxAsOf = "2026-12-08";

// HeyGen Video list rates, read from each card's llms.txt, the model page's
// pricingInfoOverride and GET /v1/models/pricing on this date (ac-56i8d6).
const heygenVideoAsOf = "2026-12-09";

// Audio endpoints were read directly from each model's fal.ai pricing card on
// this date.
const audioAsOf = "2026-08-22";

// Frontier video cards re-read on this date (fal.ai pricingInfoOverride,
// corroborated by GET /v1/models/pricing). Promos below name their end date.
const videoCardAsOf = "2026-10-29";
// Cost learning pass 1 re-read these cards and the pricing API on this date.
const learningPass1AsOf = "2026-11-04";
// MiniMax H3 Max list rates, and the Vidu Q4 list-rate policy, re-read on
// this date (ac-cukhhs). The November H3 Max promotion had ended.
const cardRereadAsOf = "2026-11-16";

// The five per-megapixel entries were re-read on this date: each model's
// fal.ai page and GET /v1/models/pricing, with the megapixel definition and
// rounding checked against billed usage (ac-hntqm6).
const megapixelAsOf = "2026-10-15";

// Grok Imagine v1 image pricing was re-pulled from fal's pricing API on this
// date, which is when the folded input component was found to be gone.
const grokImagineV1AsOf = "2026-08-25";

// Google Virtual Try-On pricing was pulled from fal's pricing API
// (GET /v1/models/pricing?endpoint_id=google/virtual-try-on) on this date.
const virtualTryOnAsOf = "2026-08-27";

// Grok Imagine video edit was rechecked against its fal.ai pricing card on
// this date. Both the source-video input and edited output bill for the same
// hinted clip length, so their per-second components can be summed exactly.
const grokEditAsOf = "2026-08-22";

// Seedance 2.0, 2.0 Fast and 2.5: the fal cards were re-read, and ByteDance's
// output-size table read, on this date (ac-j3d6ki.3).
const seedanceAsOf = "2026-10-17";
const resolutionRatesAsOf = "2026-11-27";

const source = (endpointId: string, on: string = asOf) => ({
  url: `https://fal.ai/models/${endpointId}`,
  asOf: on,
});

// fal's `image_size` is either a named preset or an explicit
// { width, height }. Presets are the documented fal defaults.
const PRESET_DIMENSIONS: Record<string, readonly [number, number]> = {
  square_hd: [1024, 1024],
  square: [512, 512],
  portrait_4_3: [768, 1024],
  portrait_16_9: [576, 1024],
  landscape_4_3: [1024, 768],
  landscape_16_9: [1024, 576],
};

function imageCount(p: Record<string, unknown>): number {
  return asNumber(p.num_images) ?? 1;
}

// Wan 2.7 text-to-image (base and pro) has no `num_images` field — its
// schema caps output with `max_images` instead, so that is the payload's
// only image-count signal.
function maxImageCount(p: Record<string, unknown>): number {
  return asNumber(p.max_images) ?? 1;
}

// Mureka song generates 1–3 outputs per request (`num_outputs`, integer 1–3,
// default 1); the queue OpenAPI states each song is billed separately.
// Non-integer or out-of-range values fail closed.
function murekaOutputs(p: Record<string, unknown>): number | undefined {
  if (p.num_outputs === undefined) return 1;
  const count = asNumber(p.num_outputs);
  return count !== undefined &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= 3
    ? count
    : undefined;
}

// fal counts a megapixel as 1024 x 1024 = 1,048,576 pixels, not 1,000,000.
// Every billed record that tells the two apart agrees: fal-ai/qwen-image
// billed a square_hd (1024x1024) image as 1 megapixel, the two edit endpoints
// below billed approximately 1024x1024-area outputs as 1; FLUX 3 billed 1024x1024
// as 1. fal's own FLUX.2 [pro] card also prices a 512x512 output at 0.25
// megapixels.
const PIXELS_PER_MEGAPIXEL = 1024 * 1024;

// How one image's area becomes billable megapixels:
//   - "ceil":  the card says images are billed by rounding up to the nearest
//              megapixel, so each image rounds up on its own.
//   - "whole": the card gives a per-megapixel rate but no rounding rule, and
//              every billed call so far was exactly one megapixel, which
//              cannot tell rounding up from fractional billing. Only an area
//              of a whole number of megapixels is priced; any other area warns.
type MegapixelRounding = "ceil" | "whole";

// One image's area in pixels. When `image_size` is absent, use only an
// endpoint default verified from that endpoint's own fal.ai page. An endpoint
// with no documented fixed default leaves `defaultPreset` undefined and warns
// instead of silently guessing. An `image_size` that is present but
// unrecognized follows the same warning path.
function imageArea(
  p: Record<string, unknown>,
  defaultPreset?: string
): number | undefined {
  const size = p.image_size ?? defaultPreset;
  if (size === undefined) return undefined;

  const preset = asString(size);
  const dims = preset ? PRESET_DIMENSIONS[preset] : undefined;
  const explicit = preset ? undefined : asObject(size);
  const width = dims ? dims[0] : asNumber(explicit?.width);
  const height = dims ? dims[1] : asNumber(explicit?.height);
  if (width === undefined || height === undefined) return undefined;

  return width * height;
}

// Billable megapixels across the whole request: each image's megapixels under
// the endpoint's rounding, multiplied by the image count.
function megapixels(
  p: Record<string, unknown>,
  rounding: MegapixelRounding,
  defaultPreset?: string
): number | undefined {
  const area = imageArea(p, defaultPreset);
  if (area === undefined) return undefined;

  const perImage = area / PIXELS_PER_MEGAPIXEL;
  if (rounding === "ceil") return Math.ceil(perImage) * imageCount(p);
  return Number.isInteger(perImage) ? perImage * imageCount(p) : undefined;
}

// Resolution tier for models whose per-image price scales with output
// resolution. fal defaults to 1K when the field is omitted.
const resolution = {
  name: "resolution",
  pick: (p: Record<string, unknown>) => asString(p.resolution) ?? "1K",
};

const perImage = (
  endpointId: string,
  usd: number,
  on?: string,
  units: (p: Record<string, unknown>) => number | undefined = imageCount
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units,
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

const perImageByResolution = (
  endpointId: string,
  rates: Record<string, number>,
  on?: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: imageCount,
  select: [resolution],
  rates,
  source: source(endpointId, on),
});

const perMegapixel = (
  endpointId: string,
  usd: number,
  on?: string,
  defaultPreset?: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "megapixels",
  units: (p) => megapixels(p, "ceil", defaultPreset),
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

// Per-megapixel entry whose card states no rounding rule ("whole" above). A
// size that is not a whole number of megapixels gets its own warning. An
// absent, "auto" or unrecognized size keeps the generic units warning.
const perWholeMegapixel = (
  endpointId: string,
  usd: number,
  on: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "megapixels",
  units: (p) => megapixels(p, "whole"),
  warn: (p) => {
    const area = imageArea(p);
    if (area === undefined || Number.isInteger(area / PIXELS_PER_MEGAPIXEL)) {
      return [];
    }
    const perImage = (area / PIXELS_PER_MEGAPIXEL).toFixed(4);
    return [
      `fal '${endpointId}': image_size is ${perImage} megapixels per image; fal publishes no rounding rule for this endpoint, so only whole-megapixel sizes are priced`,
    ];
  },
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

// Alibaba Qwen Image 3.5 edit (card and pricing API read 2026-12-31,
// ac-rz6fea). Card: $0.008 per input image plus $0.012 per output image up to
// 2,250,000 pixels (1K) or $0.024 above that threshold (2K), counted on output
// width x height. Pricing API lists $0.004 per unit (2 units per input image;
// 3 units per 1K output or 6 units per 2K output).
//
// Without `image_size` (omitted or null) the model chooses output dimensions
// automatically, so the 1K vs 2K tier is not known from the request: fail
// closed (`units` returns `undefined` with a warning) instead of silently
// quoting 1K and potentially under-quoting a 2K output by 2x. All six named
// presets are at most 1,048,576 pixels (<= 2,250,000), so every preset
// resolves to the 1K ($0.012) tier. Explicit `{ width, height }` follows fal's
// shared ImageSize default of 512 per side when omitted individually and must
// satisfy 512x512..2048x2048 total pixels and 1:8..8:1 aspect ratio.
const QWEN_IMAGE_3P5_EDIT = "alibaba/qwen-image-3.5/edit";
const QWEN_IMAGE_3P5_TEXT_TO_IMAGE = "alibaba/qwen-image-3.5/text-to-image";
const QWEN_IMAGE_3P5_AS_OF = "2026-12-31";
const QWEN_IMAGE_3P5_1K_MAX_PIXELS = 2_250_000;
const QWEN_IMAGE_3P5_MIN_PIXELS = 512 * 512;
const QWEN_IMAGE_3P5_MAX_PIXELS = 2048 * 2048;
const QWEN_IMAGE_3P5_INPUT_IMAGE_USD = 0.008;
const QWEN_IMAGE_3P5_OUTPUT_1K_USD = 0.012;
const QWEN_IMAGE_3P5_OUTPUT_2K_USD = 0.024;

function qwenImage3p5ReferenceCount(
  p: Record<string, unknown>
): number | undefined {
  if (
    !Array.isArray(p.image_urls) ||
    p.image_urls.length < 1 ||
    p.image_urls.length > 10
  ) {
    return undefined;
  }
  return p.image_urls.length;
}

function qwenImage3p5OutputCount(
  p: Record<string, unknown>
): number | undefined {
  if (p.num_images === undefined) return 1;
  const count = asNumber(p.num_images);
  return count !== undefined &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= 6
    ? count
    : undefined;
}

function qwenImage3p5SizeTier(
  p: Record<string, unknown>,
  defaultWhenOmitted?: "1K"
): "1K" | "2K" | undefined {
  const size = p.image_size;
  if (size === undefined) return defaultWhenOmitted;
  if (size === null) return undefined;
  const preset = asString(size);
  if (preset !== undefined) {
    const dims = PRESET_DIMENSIONS[preset];
    if (!dims) return undefined;
    return dims[0] * dims[1] <= QWEN_IMAGE_3P5_1K_MAX_PIXELS ? "1K" : "2K";
  }
  const explicit = asObject(size);
  if (!explicit) return undefined;
  const width = explicit.width === undefined ? 512 : asNumber(explicit.width);
  const height =
    explicit.height === undefined ? 512 : asNumber(explicit.height);
  if (
    width === undefined ||
    height === undefined ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 14142 ||
    height > 14142
  ) {
    return undefined;
  }
  const area = width * height;
  if (
    area < QWEN_IMAGE_3P5_MIN_PIXELS ||
    area > QWEN_IMAGE_3P5_MAX_PIXELS ||
    width > 8 * height ||
    height > 8 * width
  ) {
    return undefined;
  }
  return area <= QWEN_IMAGE_3P5_1K_MAX_PIXELS ? "1K" : "2K";
}

const qwenImage3p5Edit = (): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (p) => {
    if (qwenImage3p5ReferenceCount(p) === undefined) return undefined;
    if (qwenImage3p5SizeTier(p) === undefined) return undefined;
    return qwenImage3p5OutputCount(p);
  },
  warn: (p) => {
    const messages: string[] = [];
    if (qwenImage3p5ReferenceCount(p) === undefined) {
      messages.push(
        `fal '${QWEN_IMAGE_3P5_EDIT}': image_urls must list 1 to 10 reference images`
      );
    }
    if (qwenImage3p5OutputCount(p) === undefined) {
      messages.push(
        `fal '${QWEN_IMAGE_3P5_EDIT}': num_images must be an integer from 1 to 6`
      );
    }
    if (qwenImage3p5SizeTier(p) === undefined) {
      messages.push(
        `fal '${QWEN_IMAGE_3P5_EDIT}': image_size is omitted, null, or outside the 512x512..2048x2048 (1:8..8:1) range; pass an explicit image_size to select the 1K ($0.012, <= 2,250,000 px) or 2K ($0.024) tier`
      );
    }
    return messages;
  },
  extra: (p) => {
    const refs = qwenImage3p5ReferenceCount(p);
    if (refs === undefined) return undefined;
    return refs * QWEN_IMAGE_3P5_INPUT_IMAGE_USD;
  },
  select: [
    {
      name: "image_size",
      required: true,
      pick: (p) => qwenImage3p5SizeTier(p),
    },
  ],
  rates: {
    "1K": QWEN_IMAGE_3P5_OUTPUT_1K_USD,
    "2K": QWEN_IMAGE_3P5_OUTPUT_2K_USD,
  },
  source: source(QWEN_IMAGE_3P5_EDIT, QWEN_IMAGE_3P5_AS_OF),
});

// Alibaba Qwen Image 3.5 text-to-image (card and pricing API read 2026-12-31,
// ac-hcqqdz). Card: $0.012 per output image up to 2,250,000 pixels (1K) or
// $0.024 above that threshold (2K), counted on output width x height. Pricing
// API lists $0.004 per unit (3 units per 1K output or 6 units per 2K output).
//
// Unlike edit, text-to-image defaults `image_size` to `"square_hd"` (1024x1024
// = 1,048,576 px <= 2,250,000 px), so an omitted `image_size` resolves to 1K
// ($0.012). An explicit `null` tells the model to choose dimensions
// automatically, so it fails closed (`units` returns `undefined` with a
// warning) rather than under-quoting a 2K output by 2x.
const qwenImage3p5TextToImage = (): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (p) => {
    if (qwenImage3p5SizeTier(p, "1K") === undefined) return undefined;
    return qwenImage3p5OutputCount(p);
  },
  warn: (p) => {
    const messages: string[] = [];
    if (qwenImage3p5OutputCount(p) === undefined) {
      messages.push(
        `fal '${QWEN_IMAGE_3P5_TEXT_TO_IMAGE}': num_images must be an integer from 1 to 6`
      );
    }
    if (qwenImage3p5SizeTier(p, "1K") === undefined) {
      messages.push(
        `fal '${QWEN_IMAGE_3P5_TEXT_TO_IMAGE}': image_size is null or outside the 512x512..2048x2048 (1:8..8:1) range; omit image_size for the default square_hd (1K, $0.012) or pass an explicit image_size to select the 1K ($0.012, <= 2,250,000 px) or 2K ($0.024) tier`
      );
    }
    return messages;
  },
  select: [
    {
      name: "image_size",
      required: true,
      pick: (p) => qwenImage3p5SizeTier(p, "1K"),
    },
  ],
  rates: {
    "1K": QWEN_IMAGE_3P5_OUTPUT_1K_USD,
    "2K": QWEN_IMAGE_3P5_OUTPUT_2K_USD,
  },
  source: source(QWEN_IMAGE_3P5_TEXT_TO_IMAGE, QWEN_IMAGE_3P5_AS_OF),
});

// Krea 3 edit and text-to-image, cards re-read 2026-12-18 (fal.ai model page
// `pricingInfoOverride` and llms.txt; wording carried since 2026-12-11).
// `GET /v1/models/pricing` and `publicEndpointBilling` still report $0.025 per
// megapixel, but fal bills the per-image card by emitting
// `x-fal-billable-units = USD / 0.025` — confirmed 2026-12-18 by the
// 1024x1024 high-reasoning text-to-image recording (`x-fal-billable-units: 2.0`,
// $0.05 = $0.03 at 1K + $0.02 high; wallet delta $0.050000000).
//
// Neither llms.txt nor the OpenAPI `image_size` field states a custom pixel
// threshold for "1K", so this table uses `PIXELS_PER_MEGAPIXEL` (1024 x 1024 =
// 1,048,576 pixels), matching fal's binary megapixel convention and the
// `square_hd` preset. All six fixed presets are <= 1,048,576 pixels (1K). An
// omitted or `"auto"` `image_size` has no fixed dimensions on non-ultra tiers,
// so it stays unpriced and warns.
//
// Edit card: $0.03 at 1K and $0.06 above 1K per output image. Each reference
// image adds $0.02 at 1K and $0.07 above 1K. `high` adds $0.02. `ultra` adds
// $0.20, always bills the output at $0.06, and charges $0.07 for each of the
// first four reference images and $0.02 for each one after that, at any size.
// An omitted `reasoning_level` is the schema default, `medium`. `low` is
// retained for backwards compatibility (accepted by the live runtime) and
// bills the same base rate as `medium`.
const KREA_V3_EDIT = "krea/v3/edit";
const KREA_V3_TEXT_TO_IMAGE = "krea/v3/text-to-image";
const KREA_V3_AS_OF = "2026-12-18";
const KREA_V3_1K_MAX_PIXELS = PIXELS_PER_MEGAPIXEL;
const KREA_V3_OUTPUT_1K_USD = 0.03;
const KREA_V3_OUTPUT_ABOVE_1K_USD = 0.06;
const KREA_V3_HIGH_ADDON_USD = 0.02;
const KREA_V3_REF_1K_USD = 0.02;
const KREA_V3_REF_ABOVE_1K_USD = 0.07;
const KREA_V3_ULTRA_ADDON_USD = 0.2;
const KREA_V3_ULTRA_REF_FIRST_4_USD = 0.07;
const KREA_V3_ULTRA_REF_AFTER_4_USD = 0.02;

function kreaV3Reasoning(p: Record<string, unknown>): string | undefined {
  if (p.reasoning_level === undefined) return "medium";
  return asString(p.reasoning_level);
}

function kreaV3ReferenceCount(p: Record<string, unknown>): number | undefined {
  if (!Array.isArray(p.image_urls) || p.image_urls.length < 1) {
    return undefined;
  }
  return p.image_urls.length;
}

function kreaV3SizeTier(p: Record<string, unknown>): "1K" | ">1K" | undefined {
  const size = p.image_size;
  if (size === undefined) return undefined;
  const preset = asString(size);
  if (preset !== undefined) {
    const dims = PRESET_DIMENSIONS[preset];
    if (!dims) return undefined;
    return dims[0] * dims[1] <= KREA_V3_1K_MAX_PIXELS ? "1K" : ">1K";
  }
  const explicit = asObject(size);
  if (!explicit) return undefined;
  const width = asNumber(explicit.width);
  const height = asNumber(explicit.height);
  if (
    width === undefined ||
    height === undefined ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }
  return width * height <= KREA_V3_1K_MAX_PIXELS ? "1K" : ">1K";
}

function kreaV3UltraExtraUsd(refs: number): number {
  const firstFour = Math.min(refs, 4) * KREA_V3_ULTRA_REF_FIRST_4_USD;
  const pastFour = Math.max(refs - 4, 0) * KREA_V3_ULTRA_REF_AFTER_4_USD;
  return KREA_V3_ULTRA_ADDON_USD + firstFour + pastFour;
}

function kreaV3PricedLevel(level: string | undefined): boolean {
  return (
    level === "low" ||
    level === "medium" ||
    level === "high" ||
    level === "ultra"
  );
}

const kreaV3Edit = (): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (p) => {
    const refs = kreaV3ReferenceCount(p);
    if (refs === undefined) return undefined;
    const level = kreaV3Reasoning(p);
    if (level === "ultra") return 1;
    if (level !== "low" && level !== "medium" && level !== "high") {
      return undefined;
    }
    return kreaV3SizeTier(p) !== undefined ? 1 : undefined;
  },
  warn: (p) => {
    const level = kreaV3Reasoning(p);
    const refs = kreaV3ReferenceCount(p);
    const messages: string[] = [];
    if (refs === undefined) {
      messages.push(
        `fal '${KREA_V3_EDIT}': image_urls must list at least one reference`
      );
    }
    if (!kreaV3PricedLevel(level)) {
      messages.push(
        `fal '${KREA_V3_EDIT}': reasoning_level '${String(level)}' is not a priced tier`
      );
    }
    if (
      (level === "low" || level === "medium" || level === "high") &&
      kreaV3SizeTier(p) === undefined
    ) {
      messages.push(
        `fal '${KREA_V3_EDIT}': image_size is omitted, auto, or unrecognized; low, medium, and high bill by output size tier (1K or above 1K), so pass an explicit size`
      );
    }
    return messages;
  },
  extra: (p) => {
    const refs = kreaV3ReferenceCount(p);
    if (refs === undefined) return undefined;
    const level = kreaV3Reasoning(p);
    if (level === "ultra") return kreaV3UltraExtraUsd(refs);
    if (level !== "low" && level !== "medium" && level !== "high") {
      return undefined;
    }
    const tier = kreaV3SizeTier(p);
    if (tier === undefined) return undefined;
    const refRate =
      tier === "1K" ? KREA_V3_REF_1K_USD : KREA_V3_REF_ABOVE_1K_USD;
    const reasoning = level === "high" ? KREA_V3_HIGH_ADDON_USD : 0;
    return refs * refRate + reasoning;
  },
  select: [
    {
      name: "image_size",
      pick: (p) => (kreaV3Reasoning(p) === "ultra" ? ">1K" : kreaV3SizeTier(p)),
    },
  ],
  rates: {
    "1K": KREA_V3_OUTPUT_1K_USD,
    ">1K": KREA_V3_OUTPUT_ABOVE_1K_USD,
  },
  source: source(KREA_V3_EDIT, KREA_V3_AS_OF),
});

// Krea 3 text-to-image, card re-read 2026-12-18 (fal.ai model page
// `pricingInfoOverride` and llms.txt): $0.03 at 1K and $0.06 above 1K per
// image; `high` adds $0.02 per image ($0.05 at 1K, $0.08 above 1K). No
// reference images. An omitted `reasoning_level` is the schema default,
// `medium`; `low` is retained for backwards compatibility and bills the base
// per-image rate. An omitted or `"auto"` `image_size` has no fixed output
// dimensions and stays unpriced.
function kreaV3TextToImageLevel(
  p: Record<string, unknown>
): "low" | "medium" | "high" | undefined {
  const level = kreaV3Reasoning(p);
  if (level === "low" || level === "medium" || level === "high") return level;
  return undefined;
}

const kreaV3TextToImage = (): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (p) => {
    if (kreaV3TextToImageLevel(p) === undefined) return undefined;
    return kreaV3SizeTier(p) !== undefined ? 1 : undefined;
  },
  warn: (p) => {
    const messages: string[] = [];
    const level = kreaV3Reasoning(p);
    if (level !== "low" && level !== "medium" && level !== "high") {
      messages.push(
        `fal '${KREA_V3_TEXT_TO_IMAGE}': reasoning_level '${String(level)}' is not a priced tier`
      );
    }
    if (
      (level === "low" || level === "medium" || level === "high") &&
      kreaV3SizeTier(p) === undefined
    ) {
      messages.push(
        `fal '${KREA_V3_TEXT_TO_IMAGE}': image_size is omitted, auto, or unrecognized; pass an explicit size to select the 1K ($0.03) or above-1K ($0.06) tier`
      );
    }
    return messages;
  },
  select: [
    { name: "image_size", pick: (p) => kreaV3SizeTier(p) },
    { name: "reasoning_level", pick: (p) => kreaV3TextToImageLevel(p) },
  ],
  rates: {
    "1K|low": KREA_V3_OUTPUT_1K_USD,
    "1K|medium": KREA_V3_OUTPUT_1K_USD,
    "1K|high": KREA_V3_OUTPUT_1K_USD + KREA_V3_HIGH_ADDON_USD,
    ">1K|low": KREA_V3_OUTPUT_ABOVE_1K_USD,
    ">1K|medium": KREA_V3_OUTPUT_ABOVE_1K_USD,
    ">1K|high": KREA_V3_OUTPUT_ABOVE_1K_USD + KREA_V3_HIGH_ADDON_USD,
  },
  source: source(KREA_V3_TEXT_TO_IMAGE, KREA_V3_AS_OF),
});

const perCharacter = (
  endpointId: string,
  usd: number,
  on: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "characters",
  units: (p) => asString(p.text)?.length,
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

// ---------------------------------------------------------------------------
// Video
// ---------------------------------------------------------------------------
//
// fal video families bill per output second, flat or tiered on payload
// fields (resolution / generate_audio) whose rate keys mirror the upstream
// values verbatim; Seedance bills output tokens instead (seedanceTokens
// below). Duration shapes differ per family — number, digit string,
// "8s"-style enum — so each family gets its own reader rather than one
// guessing parser: an absent optional field falls back to fal's documented
// schema default, while a present-but-unrecognized value returns undefined /
// selects no rate so the estimate warns instead of silently mispricing (the
// megapixels() contract).
//
// Input-media billing components (wan reference-to-video input seconds,
// grok extend's $0.01/s source-video seconds, grok's $0.002 image-input
// surcharge) depend on source media not present in the payload; estimates
// cover the output component only.

// Whole digit-string seconds ("5" → 5). Kling publishes duration as a bare
// string; anything else — "5s", numbers, "auto" — is unrecognized here.
function digitSeconds(d: unknown): number | undefined {
  const s = asString(d);
  return s !== undefined && /^\d+$/.test(s) ? Number(s) : undefined;
}

// Kling duration is a digit string defaulting to "5".
const klingSeconds = (p: Record<string, unknown>): number | undefined =>
  p.duration === undefined ? 5 : digitSeconds(p.duration);

// Veo 3.1 duration is "4s" | "6s" | "8s", defaulting to "8s".
const VEO_SECONDS: Record<string, number> = { "4s": 4, "6s": 6, "8s": 8 };
const veoSeconds = (p: Record<string, unknown>): number | undefined =>
  p.duration === undefined ? 8 : VEO_SECONDS[asString(p.duration) ?? ""];

// Numeric duration (wan, grok imagine) with the endpoint's
// documented schema default when omitted.
const numericSeconds =
  (defaultSeconds: number) =>
  (p: Record<string, unknown>): number | undefined =>
    p.duration === undefined ? defaultSeconds : asNumber(p.duration);

// Kling 4.0 videos run the requested duration (5 s by default), or, with
// multi_prompt, the sum of the shot durations (each 5 s by default).
const klingV4Seconds = (p: Record<string, unknown>): number | undefined => {
  if (!Array.isArray(p.multi_prompt)) return numericSeconds(5)(p);
  let total = 0;
  for (const shot of p.multi_prompt) {
    const duration = asObject(shot)?.duration;
    const seconds = duration === undefined ? 5 : asNumber(duration);
    if (seconds === undefined) return undefined;
    total += seconds;
  }
  return total;
};

// A Kling 4.0 reference-to-video payload with a reference video or a video
// element, which the card bills on input plus output length.
const klingV4HasVideoReference = (p: Record<string, unknown>): boolean =>
  (Array.isArray(p.video_urls) && p.video_urls.length > 0) ||
  (Array.isArray(p.elements) &&
    p.elements.some((element) => Boolean(asObject(element)?.video_url)));

function klingV4BilledSeconds(
  output: number | undefined,
  withVideo: boolean,
  hints?: CostHints
): number | undefined {
  if (!withVideo || output === undefined) return output;
  const input = hintInputSeconds(hints);
  return input === undefined ? undefined : output + Math.max(input, output);
}

// Video references and edits bill at least twice the output length. The HDR
// surcharge always counts output seconds alone, even when the input is longer.
function klingV4Video(operation: string): ModelPricing {
  const edit = operation === "video-to-video/edit";
  const withVideo = (p: Record<string, unknown>) =>
    edit || (operation === "reference-to-video" && klingV4HasVideoReference(p));
  const outputSeconds = (p: Record<string, unknown>, hints?: CostHints) =>
    edit
      ? (asNumber(p.duration) ?? hintInputSeconds(hints))
      : klingV4Seconds(p);
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) =>
      klingV4BilledSeconds(outputSeconds(p, hints), withVideo(p), hints),
    select: [
      resolutionTier("1080p"),
      {
        name: "video input",
        pick: (p) => (withVideo(p) ? "video" : undefined),
      },
    ],
    rates: {
      "720p": 0.157,
      "1080p": 0.235,
      "4k": 0.549,
      "720p|video": 0.094,
      "1080p|video": 0.141,
      "4k|video": 0.329,
    },
    extra: (p, hints) => {
      if (p.hdr !== true) return 0;
      const output = outputSeconds(p, hints);
      if (output === undefined || p.resolution === "720p") return undefined;
      return output * (p.resolution === "4k" ? 0.078 : 0.047);
    },
    warn: (p, hints) => {
      if (withVideo(p) && hintInputSeconds(hints) === undefined)
        return [
          "Kling bills the input plus output duration, at least twice the output. Provide costHints.inputDurationSeconds for the source or reference clips.",
        ];
      if (p.hdr === true && p.resolution === "720p")
        return ["Kling publishes HDR rates only at 1080p and 4k."];
      return [];
    },
    source: source(`kling/v4/${operation}`, resolutionRatesAsOf),
  };
}

// Kling 4.5 Preview: every card quotes $0.066/s at 480p (Draft Mode) and
// $0.246/s at 1080p (the default). Duration is an integer 3-45 (default 10), or
// null to derive the length from the prompt (30 s when unrecognized), which
// needs costHints.durationSeconds to estimate.
function klingV4p5PreviewVideo(operation: string, asOf: string): ModelPricing {
  const endpoint = `kling/v4.5-preview/${operation}`;
  const listedSeconds = (value: unknown) => {
    const n = asNumber(value);
    return n !== undefined && Number.isInteger(n) && n >= 3 && n <= 45
      ? n
      : undefined;
  };
  return {
    kind: "perUnit",
    unit: "seconds",
    units: ({ duration = 10 }, hints) =>
      duration === null ? hintSeconds(hints) : listedSeconds(duration),
    select: [
      {
        name: "resolution",
        required: true,
        pick: ({ resolution = "1080p" }) => asString(resolution),
      },
    ],
    rates: { "480p": 0.066, "1080p": 0.246 },
    warn: ({ duration = 10 }, hints) => {
      if (duration === null)
        return hintSeconds(hints) === undefined
          ? [
              `fal '${endpoint}': duration null lets the model derive length from the prompt (defaulting to 30 s); pass the billed length in costHints.durationSeconds.`,
            ]
          : [];
      return listedSeconds(duration) === undefined
        ? [
            `fal '${endpoint}': duration must be an integer from 3 to 45 seconds or null.`,
          ]
        : [];
    },
    source: source(endpoint, asOf),
  };
}

// wan edit-video's duration defaults to 0, meaning "match the source
// video" — a length that is not in the payload, so it can only come from the
// caller's cost-only hint channel.
const wanEditSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const n = asNumber(p.duration);
  return n === undefined || n === 0 ? hintSeconds(hints) : n;
};

// FLUX 3 defaults duration to "auto" for text/image/extend variants. Use a
// caller-provided duration hint when the payload has no numeric duration.
const flux3Seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => asNumber(p.duration) ?? hintSeconds(hints);

// LTX-2.5 text-to-video's duration is 6 to 20 seconds or "auto", its
// default, which lets the model choose the length: an omitted or "auto"
// duration has no billed length to assume, so it prices only through the
// caller's cost-only hint, and without one it warns.
const ltx2p5Seconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => asNumber(p.duration) ?? hintSeconds(hints);

// Audio/video operations whose source duration is not part of the request use
// the shared cost-only channel. A missing hint still fails closed.
const hintedSeconds = (
  _p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => hintSeconds(hints);

// HappyHorse video edit bills each source second in and each output second
// out, and the output keeps the source's length, capped at 15 s. The source is
// a URL, so its length comes from costHints.durationSeconds. A longer source is
// truncated to its first 15 s, and fal does not say whether the rest of it
// bills, so it fails closed.
const HAPPY_HORSE_EDIT_MAX_SECONDS = 15;
const happyHorseEditSeconds = (
  _p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const source = hintSeconds(hints);
  return source === undefined || source > HAPPY_HORSE_EDIT_MAX_SECONDS
    ? undefined
    : 2 * source;
};
const happyHorseEditWarn = (
  _p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const source = hintSeconds(hints);
  return source !== undefined && source > HAPPY_HORSE_EDIT_MAX_SECONDS
    ? [
        `fal 'alibaba/happy-horse/video-edit': a ${source} s source is truncated to its first 15 s, and fal does not say whether the rest of it bills`,
      ]
    : [];
};

// Grok Imagine extend-video bills the new seconds at the output's rate, plus
// each source second at $0.01. The output keeps the source's resolution, at
// most 720p (docs.x.ai/developers/model-capabilities/video/extension.md), and
// the request carries neither the source's length nor its resolution, so both
// come from hints, and without them the estimate fails closed.
// xai-grok-imagine-video-extend-video_332223061 extended
// tests/fixtures/jump.mp4 (8.042 s, 193 frames, 848x480) by 4 s, returned 289
// frames, and billed 5.6 units at $0.05: $0.28 = 4 x 0.05 + 8 x 0.01. Edit-video
// also billed that file as 8 s. One length cannot say how fal rounds, so a
// fractional hint prices as declared, here $0.0004 over.
const GROK_EXTEND_RATES: Record<string, number> = {
  "480p": 0.05,
  "720p": 0.07,
};
const GROK_EXTEND_USD_PER_INPUT_SECOND = 0.01;
const grokExtendHinted = (hints?: CostHints): boolean =>
  hintInputSeconds(hints) !== undefined &&
  Object.hasOwn(GROK_EXTEND_RATES, asString(hints?.inputResolution) ?? "");

// HappyWan on fal: duration defaults to 5 and takes integers 2-45. `null`
// lets the model choose, so only costHints.durationSeconds can price it.
const happyWanSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  if (p.duration === undefined) return 5;
  const seconds =
    p.duration === null ? hintSeconds(hints) : asNumber(p.duration);
  if (p.duration !== null && !Number.isInteger(seconds)) return undefined;
  return seconds !== undefined && seconds >= 2 && seconds <= 45
    ? seconds
    : undefined;
};

// PixVerse V7 on fal: duration defaults to 5 and takes integers 3-60.
const pixverseV7Seconds = (p: Record<string, unknown>): number | undefined => {
  if (p.duration === undefined) return 5;
  const seconds = asNumber(p.duration);
  return seconds !== undefined &&
    Number.isInteger(seconds) &&
    seconds >= 3 &&
    seconds <= 60
    ? seconds
    : undefined;
};

// PixVerse V7 reference-to-video on fal bills the output seconds plus the
// reference videos' combined length, rounded up to the next whole second
// (card read 2026-12-16). The request carries no clip lengths, so a non-empty
// video_references takes its total from costHints.inputDurationSeconds; a
// missing declaration, one above the published 30 s combined, or a
// video_references that is not an array fails closed. Image and audio
// references are free.
const PIXVERSE_V7_MAX_REFERENCE_VIDEO_SECONDS = 30;
const pixverseV7ReferenceVideoSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const refs = p.video_references;
  if (refs === undefined || (Array.isArray(refs) && refs.length === 0))
    return 0;
  if (!Array.isArray(refs)) return undefined;
  const declared = hintInputSeconds(hints);
  return declared === undefined ||
    declared > PIXVERSE_V7_MAX_REFERENCE_VIDEO_SECONDS
    ? undefined
    : declared;
};
const pixverseV7ReferenceSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const output = pixverseV7Seconds(p);
  const refs = pixverseV7ReferenceVideoSeconds(p, hints);
  return output === undefined || refs === undefined
    ? undefined
    : Math.ceil(output + refs);
};
// Names the reference-video problem only: an underivable output duration
// keeps evaluatePerUnit's generic warning.
const pixverseV7ReferenceWarn = (
  p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const id = "fal 'pixverse/v7/reference-to-video'";
  if (pixverseV7Seconds(p) === undefined) return [];
  const refs = p.video_references;
  if (refs === undefined || (Array.isArray(refs) && refs.length === 0))
    return [];
  if (!Array.isArray(refs))
    return [
      `${id}: video_references is not an array, so its seconds cannot be counted; pass the references as an array and their total length in costHints.inputDurationSeconds`,
    ];
  const declared = hintInputSeconds(hints);
  if (declared === undefined)
    return [
      `${id}: video_references bill their combined seconds beside the output's, rounded up, and their length is not in the request; pass their total in costHints.inputDurationSeconds`,
    ];
  return declared > PIXVERSE_V7_MAX_REFERENCE_VIDEO_SECONDS
    ? [
        `${id}: ${declared} s of reference video exceeds the published 30 s combined`,
      ]
    : [];
};

// HappyWan edit-video bills the output, the source video and any extra
// reference videos, every second at the output resolution's rate. The output
// follows the source's length, so the source, declared in
// costHints.durationSeconds, bills twice. Extra reference videos bill their
// total, declared in costHints.inputDurationSeconds. All clips together may
// total at most 45 s, so a larger declared total fails closed.
const HAPPY_WAN_EDIT_MAX_CLIP_SECONDS = 45;
const happyWanEditReferenceSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const refs = p.reference_video_urls;
  if (refs === undefined || (Array.isArray(refs) && refs.length === 0))
    return 0;
  return Array.isArray(refs) ? hintInputSeconds(hints) : undefined;
};
// Every input video second: the source plus any extra reference videos.
// Undefined when a length is missing or the total passes the 45 s cap.
const happyWanEditInputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const source = hintSeconds(hints);
  const refs = happyWanEditReferenceSeconds(p, hints);
  return source === undefined ||
    refs === undefined ||
    source + refs > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS
    ? undefined
    : source + refs;
};
const happyWanEditSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const input = happyWanEditInputSeconds(p, hints);
  const source = hintSeconds(hints);
  return input === undefined || source === undefined
    ? undefined
    : source + input;
};
const happyWanEditWarn =
  (endpoint: string, sourceBilling: string, referenceRate: string) =>
  (p: Record<string, unknown>, hints?: CostHints): string[] => {
    const id = `fal '${endpoint}'`;
    const source = hintSeconds(hints);
    const refs = happyWanEditReferenceSeconds(p, hints);
    if (source === undefined)
      return [
        `${id}: the output follows the source video's length, which ${sourceBilling} and is not in the request; pass it in costHints.durationSeconds`,
      ];
    if (refs === undefined)
      return [
        `${id}: reference_video_urls bill their seconds at ${referenceRate}; pass their total in costHints.inputDurationSeconds`,
      ];
    return source + refs > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS
      ? [
          `${id}: ${source + refs} s of source and reference video exceeds the published 45 s total`,
        ]
      : [];
  };

// HappyWan Prime edit-video bills the output seconds at the output rate and
// every input video second, the source and any extra reference video, at the
// card's lower input rate for the same output resolution. Prime
// reference-to-video and extend-video bill input video seconds at the same
// rates. Prime adds 4k ($0.51/s output, $0.59/s 4k HDR output, $0.31/s input
// for both 4k and 4k HDR); Prime US stays on 480p/720p/1080p.
const HAPPY_WAN_PRIME_OUTPUT_RATES: Record<string, number> = {
  "480p": 0.068,
  "720p": 0.14,
  "1080p": 0.28,
  "4k": 0.51,
  "4k|hdr": 0.59,
};
const HAPPY_WAN_PRIME_INPUT_RATES: Readonly<Record<string, number>> = {
  "480p": 0.0408,
  "720p": 0.084,
  "1080p": 0.168,
  "4k": 0.31,
};
const HAPPY_WAN_PRIME_US_INPUT_RATES: Readonly<Record<string, number>> = {
  "480p": 0.0408,
  "720p": 0.084,
  "1080p": 0.168,
};
const happyWanPrimeHdrTier = {
  name: "hdr",
  pick: (p: Record<string, unknown>): string | undefined => {
    if (p.hdr === undefined || p.hdr === false) return undefined;
    return p.hdr === true ? "hdr" : "invalid";
  },
};
const happyWanPrimeEditOutputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined =>
  happyWanEditInputSeconds(p, hints) === undefined
    ? undefined
    : hintSeconds(hints);
const happyWanPrimeEditInputUsd =
  (inputRates: Readonly<Record<string, number>>) =>
  (p: Record<string, unknown>, hints?: CostHints): number | undefined => {
    const input = happyWanEditInputSeconds(p, hints);
    const resolution = asString(p.resolution) ?? "1080p";
    return input === undefined || !Object.hasOwn(inputRates, resolution)
      ? undefined
      : input * inputRates[resolution];
  };

// HappyWan reference-to-video bills the output seconds and every reference
// video second at the output resolution's rate. The reference videos'
// total, declared in costHints.inputDurationSeconds, may be at most 45 s, so
// a larger declared total fails closed. Reference images and audio are free.
const happyWanReferenceSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const output = happyWanSeconds(p, hints);
  const refs = happyWanEditReferenceSeconds(p, hints);
  return output === undefined ||
    refs === undefined ||
    refs > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS
    ? undefined
    : output + refs;
};
const happyWanReferenceWarn =
  (endpoint: string, referenceRate = "the output rate") =>
  (p: Record<string, unknown>, hints?: CostHints): string[] => {
    const id = `fal '${endpoint}'`;
    const refs = happyWanEditReferenceSeconds(p, hints);
    if (refs === undefined)
      return [
        `${id}: reference_video_urls bill their seconds at ${referenceRate}; pass their total in costHints.inputDurationSeconds`,
      ];
    return refs > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS
      ? [`${id}: ${refs} s of reference video exceeds the published 45 s total`]
      : [];
  };
// HappyWan Prime reference-to-video bills the output seconds at the output
// rate and every reference video second at the Prime input rate for the
// output resolution, under the same 45 s reference total.
const happyWanPrimeReferenceOutputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined =>
  happyWanReferenceSeconds(p, hints) === undefined
    ? undefined
    : happyWanSeconds(p, hints);
const happyWanPrimeReferenceInputUsd =
  (inputRates: Readonly<Record<string, number>>) =>
  (p: Record<string, unknown>, hints?: CostHints): number | undefined => {
    const refs = happyWanEditReferenceSeconds(p, hints);
    const resolution = asString(p.resolution) ?? "1080p";
    return refs === undefined ||
      refs > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS ||
      !Object.hasOwn(inputRates, resolution)
      ? undefined
      : refs * inputRates[resolution];
  };

// HappyWan extend-video bills the new segment, the source video and any extra
// reference videos, every second at the output resolution's rate. The new
// segment's length is the request's duration (default 5, null needs
// costHints.durationSeconds, as for image-to-video). The output leaves the
// source out, so its length is not in the request or the output: the source
// plus any extra reference videos are declared together in
// costHints.inputDurationSeconds. All clips together may total at most 45 s,
// so a missing or larger declared total fails closed.
const happyWanExtendInputSeconds = (hints?: CostHints): number | undefined => {
  const input = hintInputSeconds(hints);
  return input === undefined || input > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS
    ? undefined
    : input;
};
const happyWanExtendSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const output = happyWanSeconds(p, hints);
  const input = happyWanExtendInputSeconds(hints);
  return output === undefined || input === undefined
    ? undefined
    : output + input;
};
const happyWanExtendWarn =
  (endpoint: string, inputRate = "the output rate") =>
  (_p: Record<string, unknown>, hints?: CostHints): string[] => {
    const id = `fal '${endpoint}'`;
    const input = hintInputSeconds(hints);
    if (input === undefined)
      return [
        `${id}: the source video and any reference_video_urls bill their seconds at ${inputRate} and their length is not in the request; pass their total in costHints.inputDurationSeconds`,
      ];
    return input > HAPPY_WAN_EDIT_MAX_CLIP_SECONDS
      ? [
          `${id}: ${input} s of source and reference video exceeds the published 45 s total`,
        ]
      : [];
  };

// HappyWan Prime extend-video bills the new segment at the output rate and
// the source plus any extra reference videos, declared together in
// costHints.inputDurationSeconds, at the Prime input rate for the output
// resolution, under the same 45 s total.
const happyWanPrimeExtendOutputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined =>
  happyWanExtendInputSeconds(hints) === undefined
    ? undefined
    : happyWanSeconds(p, hints);
const happyWanPrimeExtendInputUsd =
  (inputRates: Readonly<Record<string, number>>) =>
  (p: Record<string, unknown>, hints?: CostHints): number | undefined => {
    const input = happyWanExtendInputSeconds(hints);
    const resolution = asString(p.resolution) ?? "1080p";
    return input === undefined || !Object.hasOwn(inputRates, resolution)
      ? undefined
      : input * inputRates[resolution];
  };

// Muse Video 2 video-to-video bills every second of input video processed
// plus every generated second, at one rate. The request carries only the
// video URLs, so the input total comes from costHints.inputDurationSeconds;
// the inputs may total at most 30 s, so a larger declared total fails
// closed. duration (4-30 s, default 5) is the output.
const MUSE_VIDEO_2_MAX_INPUT_SECONDS = 30;
const museVideo2OutputSeconds = (p: Record<string, unknown>): number =>
  asNumber(p.duration) ?? 5;
const museVideo2VideoToVideoSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const input = hintInputSeconds(hints);
  return input === undefined || input > MUSE_VIDEO_2_MAX_INPUT_SECONDS
    ? undefined
    : input + museVideo2OutputSeconds(p);
};
const museVideo2VideoToVideoWarn = (
  _p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const id = "fal 'meta/muse-video-2/video-to-video'";
  const input = hintInputSeconds(hints);
  if (input === undefined)
    return [
      `${id}: every second of input video processed bills beside the output; pass the video_urls total in costHints.inputDurationSeconds`,
    ];
  return input > MUSE_VIDEO_2_MAX_INPUT_SECONDS
    ? [`${id}: ${input} s of input video exceeds the published 30 s total`]
    : [];
};

// Muse Video 2 continue-video bills the input video processed plus the new
// clip, at one rate. The request carries only video_url, so the input length
// comes from costHints.inputDurationSeconds. Only the last 30 s of the input
// are sent, so a longer clip bills 30 input seconds. duration (4-30 s,
// default 5) is the new clip.
const museVideo2ContinueVideoSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const input = hintInputSeconds(hints);
  return input === undefined
    ? undefined
    : Math.min(input, MUSE_VIDEO_2_MAX_INPUT_SECONDS) +
        museVideo2OutputSeconds(p);
};
const museVideo2ContinueVideoWarn = (
  _p: Record<string, unknown>,
  hints?: CostHints
): string[] => {
  const id = "fal 'meta/muse-video-2/continue-video'";
  const input = hintInputSeconds(hints);
  if (input === undefined)
    return [
      `${id}: every second of input video processed bills beside the new clip; pass the video_url length in costHints.inputDurationSeconds`,
    ];
  return input > MUSE_VIDEO_2_MAX_INPUT_SECONDS
    ? [
        `${id}: only the last 30 s of the ${input} s input are sent, so 30 input seconds bill`,
      ]
    : [];
};

const resolutionTier = (defaultTier: string) => ({
  name: "resolution",
  pick: (p: Record<string, unknown>) => asString(p.resolution) ?? defaultTier,
});

// Kling v3 and Veo 3.1 bill higher with audio; fal defaults generate_audio
// to true, so an omitted flag selects the audio-on rate.
const generateAudio = {
  name: "generate_audio",
  pick: (p: Record<string, unknown>) =>
    typeof p.generate_audio === "boolean" ? String(p.generate_audio) : "true",
};

const perSecond = (
  endpointId: string,
  usd: number,
  seconds: (
    p: Record<string, unknown>,
    hints?: CostHints
  ) => number | undefined,
  on: string = sweepAsOf
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: seconds,
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

const perSecondTiered = (
  endpointId: string,
  select: ReadonlyArray<{
    name: string;
    pick: (payload: Record<string, unknown>) => string | undefined;
  }>,
  rates: Record<string, number>,
  seconds: (
    p: Record<string, unknown>,
    hints?: CostHints
  ) => number | undefined,
  on: string = sweepAsOf
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: seconds,
  select,
  rates,
  source: source(endpointId, on),
});

// ---------------------------------------------------------------------------
// Seedance 2.0, 2.0 Fast and 2.5
// ---------------------------------------------------------------------------
//
// fal bills Seedance in tokens of the delivered video, at each card's rate
// per 1000 tokens: tokens = width x height x frames / 1024.
//
// Width x height is ByteDance's published output size for the model,
// resolution and aspect ratio: the BytePlus ModelArk video-generation
// tutorial ("The pixel dimensions of output videos for each model are listed
// below"), read 2026-10-17,
// https://docs.byteplus.com/en/docs/ModelArk/video-generation-tutorial.
// ByteDance's own price examples reproduce that table, fal's per-1000-token
// card rates are exactly twice ByteDance's per-million rates (the US twins
// charge 1.2 x fal), and 640x640, the one size recorded on every family
// (480p, 1:1), is the table's.
//
// Frames: the video runs at 24 fps, and every committed success delivered 97
// frames for duration "4", one more than 24 x 4, so frames = 24 x d + 1.
// Other durations are unrecorded. Were one to deliver 24 x d frames, the
// estimate would be 1 / (24 x d + 1) high, at most 1% (at 4 s).
//
// Reference clips: with video_urls, fal also bills the clips' frames, 24 x
// their summed length in costHints.inputDurationSeconds, at the OUTPUT size,
// and multiplies the whole count by the endpoint's video multiplier
// (0.614 for 2.5 Flash, 0.6 for the others). 2.6 has no multiplier: its card
// gives each resolution a rate for video input. Clips under 4 s fail closed:
// ByteDance bills them at the 4 s price and fal's handling is unrecorded.
// Image- or audio-only references bill the output alone, without the 0.6.
// bytedance/seedance-2.0/us/reference-to-video divides by 1000, not the
// card's 1024, the one measured exception, so it prices only with video.
//
// Recorded identities, all at 480p, 1:1 and "4" (640x640, 97 frames):
// - 38.8 units = 640 x 640 x 97 / 1024 / 1000 on every text-to-video id and
//   on the 2.0, 2.0 Fast and 2.0 US image-to-video ids;
// - 46.32 = 0.6 x 640 x 640 x (96 + 97) / 1024 / 1000 on 2.5 and 2.5 US
//   reference-to-video, with a 4.000 s, 96-frame clip;
// - 47.43168 = 0.6 x 640 x 640 x (96 + 97) / 1000 / 1000 on 2.0 US
//   reference-to-video, with the same clip.
//
// A request fixes the output only through an explicit resolution (default
// "720p"), a fixed aspect_ratio and a digit duration, or a duration given in
// costHints.durationSeconds. Anything else fails closed with a warning that
// names the field or hint that would price it. generate_audio, bitrate_mode,
// codec and seed never change the price: fal's schema says audio costs the
// same, and neither the cards nor ByteDance price bitrate or codec. The
// cards' per-second examples ("$0.3034/second" and the like) are rough
// figures; only their per-1000-token rates are used, except 2.5's 1080p,
// which prices at the billed 0.0214 x 1.094 rather than the card's rounded
// "roughly $0.0234" (see the 2.5 entries).
//
const SEEDANCE_RATIOS = "21:9, 16:9, 4:3, 1:1, 3:4 or 9:16";

interface SeedanceSpec {
  endpointId: string;
  sizes: SeedanceSizes;
  // The longest digit duration in the endpoint's enum: 15 for the 2.0
  // series, 30 for 2.5. The shortest is 4 on every id.
  maxSeconds: number;
  // USD per token by resolution: the card's rate per 1000 tokens / 1000. A
  // "<resolution>|video" entry prices a request with video input.
  rates: Record<string, number>;
  // A completed draft inherits duration and aspect ratio; adaptive image-to-
  // video follows the input image and has no fixed size in the payload.
  operation?: "reference" | "complete" | "adaptiveImage";
  // 2.5's draft flag renders a 480p preview whatever resolution says.
  draftFlag?: boolean;
  // 2.5 reference-to-video's task: with editing or extension, fal coerces
  // aspect_ratio (and, for editing, duration) to auto.
  taskField?: boolean;
  // Applied to both input and output when video references are supplied and
  // `rates` has no "<resolution>|video" entry for them.
  videoMultiplier?: number;
  // Set only on 2.0 US reference-to-video, whose one recording (with
  // video_urls) divided by 1000. Its divisor without video is unrecorded, so
  // such a request fails closed.
  videoOnlyDivisor?: number;
  // Set only on 2.0 Mini reference-to-video, whose one recording (image
  // references alone) divided by 1024 at the full rate. Its card bills video
  // references at a reduced rate on input plus output tokens, and neither
  // that divisor nor the effect of audio references is recorded, so a
  // request with video_urls or audio_urls fails closed.
  imageOnly?: boolean;
  // When the card was read, for an id added after the family's sweep.
  asOf?: string;
}

// An own entry of a lookup table, or undefined: a request value such as
// "constructor" must not reach Object.prototype.
const own = <T>(record: Readonly<Record<string, T>>, key: string) =>
  Object.hasOwn(record, key) ? record[key] : undefined;

// payload.resolution, defaulting to the documented "720p". 2.5's draft flag
// forces 480p, and a completed draft defaults to 1080p.
function seedanceResolution(
  spec: SeedanceSpec,
  p: Record<string, unknown>
): string | undefined {
  if (spec.operation === "complete")
    return p.resolution === undefined ? "1080p" : asString(p.resolution);
  if (spec.draftFlag && p.draft === true) return "480p";
  return p.resolution === undefined ? "720p" : asString(p.resolution);
}

// Whole seconds from 4 to the endpoint's maximum: a digit duration as is,
// or, for "auto" (the default, the model picks the length), the caller's
// costHints.durationSeconds. A completed draft reads the hint alone.
function seedanceSeconds(
  spec: SeedanceSpec,
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const inRange = (n: number | undefined) =>
    n !== undefined && Number.isInteger(n) && n >= 4 && n <= spec.maxSeconds
      ? n
      : undefined;
  if (
    spec.operation !== "complete" &&
    p.duration !== undefined &&
    p.duration !== "auto"
  ) {
    return inRange(digitSeconds(p.duration));
  }
  return inRange(asNumber(hints?.durationSeconds));
}

// The 4K cards give both an approximate output-second price and a token
// rate, but no 2.5-specific pixel grid. Use declared counts when available.
const SEEDANCE_4K_TOKEN_RATE = 0.0094 / 1000;
const SEEDANCE_4K_VIDEO_TOKEN_RATE = 0.0058 / 1000;
const SEEDANCE_4K_TOKENS_PER_SECOND = 1.84 / SEEDANCE_4K_TOKEN_RATE;

// Whether the request carries video input, which the cards price apart.
function seedanceVideoInput(
  spec: SeedanceSpec,
  p: Record<string, unknown>,
  hints?: CostHints
) {
  return spec.operation === "complete"
    ? hintInputSeconds(hints) !== undefined ||
        (hints?.videoInputTokens ?? 0) > 0
    : spec.operation === "reference" &&
        Array.isArray(p.video_urls) &&
        p.video_urls.length > 0;
}

interface SeedanceTokenEstimate {
  tokens?: number;
  warning?: string;
}

function positiveTokenCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// The token counts the caller declares, or undefined when it declares none.
function declaredSeedanceTokens(
  video: boolean,
  hints?: CostHints
): SeedanceTokenEstimate | undefined {
  const output = hints?.videoOutputTokens;
  const input = hints?.videoInputTokens;
  if (output === undefined && input === undefined) return undefined;
  if (
    !positiveTokenCount(output) ||
    (video && !positiveTokenCount(input)) ||
    (!video && input !== undefined && input !== 0)
  ) {
    return {
      warning:
        "Pass a positive costHints.videoOutputTokens and, for a video reference, positive costHints.videoInputTokens.",
    };
  }
  return { tokens: output + (input ?? 0) };
}

function seedance4kTokens(
  spec: SeedanceSpec,
  p: Record<string, unknown>,
  hints?: CostHints
): SeedanceTokenEstimate {
  if (
    spec.operation === "reference" &&
    p.video_urls !== undefined &&
    !Array.isArray(p.video_urls)
  )
    return {
      warning:
        "Provide video_urls as an array so the video-input rate can be selected.",
    };
  if (
    spec.operation === "complete" &&
    hints?.inputDurationSeconds !== undefined &&
    hints.inputDurationSeconds !== 0 &&
    hintInputSeconds(hints) === undefined
  )
    return {
      warning:
        "Pass a non-negative costHints.inputDurationSeconds for the draft's video input.",
    };
  const video = seedanceVideoInput(spec, p, hints);
  const declared = declaredSeedanceTokens(video, hints);
  if (declared) return declared;
  const seconds = seedanceSeconds(spec, p, hints);
  if (seconds === undefined)
    return {
      warning:
        "Pass a fixed duration or costHints.durationSeconds for the 4K video.",
    };
  const inputSeconds = video ? hintInputSeconds(hints) : 0;
  if (inputSeconds === undefined || (video && inputSeconds < 4))
    return {
      warning:
        "Pass costHints.inputDurationSeconds (at least 4 s) for the reference clips.",
    };
  return {
    tokens: (seconds + inputSeconds) * SEEDANCE_4K_TOKENS_PER_SECOND,
    warning:
      "Estimated tokens from fal's approximate 4K price of $1.840 per output second. Actual dimensions and tokens can vary. Supply videoOutputTokens and, for video inputs, videoInputTokens in costHints to price the token count.",
  };
}

// The billed tokens, or the reason the request does not fix them. units and
// warn both read this so an approximation or missing billing input is explained.
function falSeedanceTokens(
  spec: SeedanceSpec,
  p: Record<string, unknown>,
  hints?: CostHints
): SeedanceTokenEstimate {
  const id = `fal '${spec.endpointId}'`;
  const resolution = seedanceResolution(spec, p);
  if (resolution === undefined || own(spec.rates, resolution) === undefined) {
    return {
      warning:
        `${id}: resolution '${String(p.resolution)}' has no published rate; ` +
        `the card prices ${Object.keys(spec.rates)
          .filter((key) => !key.includes("|"))
          .join(", ")}`,
    };
  }

  // The card may price video input at a rate of its own ("720p|video").
  const videoRate = own(spec.rates, `${resolution}|video`) !== undefined;

  if (spec.taskField && p.task !== undefined && p.task !== "reference") {
    const declared = videoRate
      ? declaredSeedanceTokens(seedanceVideoInput(spec, p, hints), hints)
      : undefined;
    return (
      declared ?? {
        warning:
          `${id}: task '${String(p.task)}' is not priced; with editing or ` +
          "extension fal coerces aspect_ratio (and, for editing, duration) " +
          "to auto, so the request does not fix the output size" +
          (videoRate
            ? "; declare the counts as costHints.videoOutputTokens and " +
              "costHints.videoInputTokens"
            : ""),
      }
    );
  }

  if (resolution === "4k" && spec.sizes === SEEDANCE_2P5_SIZES) {
    return seedance4kTokens(spec, p, hints);
  }
  if (spec.operation === "adaptiveImage") {
    const tokens = hints?.videoOutputTokens;
    return positiveTokenCount(tokens)
      ? { tokens }
      : {
          warning:
            "The output follows the input image. Supply costHints.videoOutputTokens or price billed units with fal.v1.models.pricing.estimate.",
        };
  }

  const ratio =
    spec.operation === "complete"
      ? asString(hints?.aspectRatio)
      : p.aspect_ratio === undefined
        ? "auto"
        : asString(p.aspect_ratio);
  const row = own(spec.sizes, resolution);
  const size = ratio === undefined || !row ? undefined : own(row, ratio);
  if (!size) {
    if (spec.operation === "complete") {
      return {
        warning:
          `${id}: a completed draft keeps the draft's aspect ratio, which the ` +
          `request does not carry; pass the draft's ratio (${SEEDANCE_RATIOS}) ` +
          "as costHints.aspectRatio",
      };
    }
    return {
      warning:
        ratio === "auto"
          ? `${id}: aspect_ratio "auto" (the default) lets the model pick the ` +
            `output size; pass a fixed aspect_ratio (${SEEDANCE_RATIOS})`
          : `${id}: aspect_ratio '${String(p.aspect_ratio)}' has no published ` +
            `output size; pass ${SEEDANCE_RATIOS}`,
    };
  }

  const seconds = seedanceSeconds(spec, p, hints);
  if (seconds === undefined) {
    const range = `4 to ${spec.maxSeconds}`;
    if (spec.operation === "complete") {
      return {
        warning:
          `${id}: a completed draft keeps the draft's duration, which the ` +
          "request does not carry; pass it as costHints.durationSeconds, " +
          `whole seconds from ${range}`,
      };
    }
    return {
      warning:
        p.duration === undefined || p.duration === "auto"
          ? `${id}: duration "auto" (the default) lets the model pick the ` +
            `length; pass a digit duration ("4" to "${spec.maxSeconds}") or ` +
            `costHints.durationSeconds as whole seconds from ${range}`
          : `${id}: duration '${String(p.duration)}' is not a digit string ` +
            `from "4" to "${spec.maxSeconds}"`,
    };
  }

  // Reference clips sent with the request, or, for a completed draft, the
  // clips the draft had (a valid inputDurationSeconds says it had them).
  let video = false;
  if (spec.operation === "reference") {
    const urls = p.video_urls;
    if (urls !== undefined && !Array.isArray(urls)) {
      return {
        warning:
          `${id}: video_urls is not an array, so the reference clips cannot ` +
          "be counted; pass the clip URLs as an array and declare their " +
          "total length as costHints.inputDurationSeconds",
      };
    }
    video = Array.isArray(urls) && urls.length > 0;
    const audio = Array.isArray(p.audio_urls) && p.audio_urls.length > 0;
    if (
      spec.imageOnly &&
      (video ||
        audio ||
        (p.audio_urls !== undefined && !Array.isArray(p.audio_urls)))
    ) {
      return {
        warning:
          `${id}: only a request whose references are images alone is ` +
          "priced; the one recorded call had a reference image and divided " +
          "by 1024 at the full rate, and the card bills video references at " +
          "a reduced rate on input plus output tokens that no call has " +
          "recorded",
      };
    }
    if (!video && spec.videoOnlyDivisor !== undefined) {
      return {
        warning:
          `${id}: only a request with video_urls is priced; the one recorded ` +
          `call had a reference clip and divided by ${spec.videoOnlyDivisor}, ` +
          "and the divisor without one is unrecorded",
      };
    }
  }
  const input = hintInputSeconds(hints);
  if (spec.operation === "complete") video = input !== undefined;
  if (video && input === undefined) {
    return {
      warning:
        `${id}: video_urls carry no clip length in the request, and fal ` +
        "bills the clips' frames beside the output; declare their total " +
        "length as costHints.inputDurationSeconds (at least 4 s)",
    };
  }
  if (video && input !== undefined && input < 4) {
    return {
      warning:
        `${id}: costHints.inputDurationSeconds is ${input} s; clips under 4 s ` +
        "are not priced, because ByteDance bills them at the 4 s price and " +
        "fal's handling is unrecorded",
    };
  }

  const tokens = seedanceTokens(
    size,
    seconds,
    video ? input : 0,
    spec.videoOnlyDivisor
  );
  // A video rate of its own already carries the discount.
  return {
    tokens:
      video && !videoRate ? tokens * (spec.videoMultiplier ?? 0.6) : tokens,
  };
}

const seedance = (spec: SeedanceSpec): ModelPricing => ({
  kind: "perUnit",
  unit: "tokens",
  units: (p, hints) => {
    const result = falSeedanceTokens(spec, p, hints);
    return result.tokens;
  },
  warn: (p, hints) => {
    const result = falSeedanceTokens(spec, p, hints);
    return result.warning ? [result.warning] : [];
  },
  select: [
    { name: "resolution", pick: (p) => seedanceResolution(spec, p) },
    {
      name: "video input",
      pick: (p, hints) =>
        own(spec.rates, `${seedanceResolution(spec, p)}|video`) !== undefined &&
        seedanceVideoInput(spec, p, hints)
          ? "video"
          : undefined,
    },
  ],
  rates: spec.rates,
  source: source(spec.endpointId, spec.asOf ?? seedanceAsOf),
});

// Rate tables shared by the variants of one family — the generation/edit
// twins and the text-to-video/image-to-video pairs bill identically, so each
// grid is named once. Sharing by reference is safe (compute.ts only reads
// `entry.rates[variantKey]`) and it keeps a re-sweep from updating one half
// of a pair while its twin silently keeps the old price.
const NANO_BANANA_2_RATES: Record<string, number> = {
  "0.5K": 0.06,
  "1K": 0.08,
  "2K": 0.12,
  "4K": 0.16,
};

const NANO_BANANA_PRO_RATES: Record<string, number> = {
  "1K": 0.15,
  "2K": 0.15,
  "4K": 0.3,
};

const WAN_2P7_VIDEO_RATES: Record<string, number> = {
  "720p": 0.1,
  "1080p": 0.15,
};

const KLING_V3_PRO_RATES: Record<string, number> = {
  true: 0.168,
  false: 0.112,
};

const KLING_V3_STANDARD_RATES: Record<string, number> = {
  true: 0.126,
  false: 0.084,
};

const VEO_3P1_RATES: Record<string, number> = {
  "720p|false": 0.2,
  "720p|true": 0.4,
  "1080p|false": 0.2,
  "1080p|true": 0.4,
  "4k|false": 0.4,
  "4k|true": 0.6,
};

const FLUX_3_RATES: Record<string, number> = {
  "720p": 0.17,
  "1080p": 0.29,
};

// Text-to-video and image-to-video also publish 2K and 4K. First-last-frame,
// keyframes and extend accept the same resolution enum but their cards still
// list only 720p and 1080p, so they keep FLUX_3_RATES and a 1440p or 2160p
// request fails closed.
const FLUX_3_VIDEO_RATES: Record<string, number> = {
  ...FLUX_3_RATES,
  "1440p": 0.32,
  "2160p": 0.47,
};

const FLUX_3_EXTEND_RATES: Record<string, number> = {
  "720p": 0.41,
  "1080p": 0.53,
};

// List rates. fal ran three promotions in a row: 75% off to 2026-11-07, 50%
// off to 2026-11-22, then 35% off ($0.1105 / $0.1885 / $0.26 / $0.52) from
// 2026-11-23 through 2026-12-07. All three cards, read 2026-12-08 at 00:07
// UTC, say "Regular rates of $0.17/s, $0.29/s, $0.40/s and $0.80/s
// respectively resume Dec 8 at 00:00 UTC". GET /v1/models/pricing the same
// minute reports the list unit_price $0.085 on all three endpoints, where
// it had reported $0.05525 during the 35% promotion. A 720p second bills 2
// units, and each recorded 5s 720p clip billed 10, so $0.85 at list. The live
// OpenAPI enum spells the upscaled tiers "2K" (1440p) and "4K" (2160p). Audio
// and reasoning_level are not separate billing dimensions.
const FLUX_3_MAX_RATES: Record<string, number> = {
  "720p": 0.17,
  "1080p": 0.29,
  "2K": 0.4,
  "4K": 0.8,
};

// FLUX 3.1 Video (Quality) list rates per output second, from the
// text-to-video card read 2026-12-16; the card says aspect ratio does not
// change the price and the output always has sound. The card offers 50% off
// until 2026-12-23 08:00 UTC, then 25% off until 2027-01-06 08:00 UTC, and
// GET /v1/models/pricing reported the discounted $0.06 per second the same
// day. The recorded 720p, 5 s call billed x-fal-billable-units 5 at that
// $0.06, $0.30, half of list under the offer. 1440p and 2160p are the card's
// 2K and 4K tiers.
const FLUX_3P1_VIDEO_RATES: Record<string, number> = {
  "720p": 0.12,
  "1080p": 0.22,
  "1440p": 0.28,
  "2160p": 0.41,
};

// FLUX 3.1 Video (Quality) reference-to-video list rates per output second,
// from its card read 2026-12-16: a cent or more above text-to-video at each
// tier. The card says the price depends only on the resolution and the video
// length, and reference images, videos and audio are not billed. It offers the
// same 50% off until 2026-12-23 08:00 UTC, then 25% off until 2027-01-06
// 08:00 UTC, and GET /v1/models/pricing reported the discounted $0.065 per
// second the same day.
const FLUX_3P1_REFERENCE_VIDEO_RATES: Record<string, number> = {
  "720p": 0.13,
  "1080p": 0.23,
  "1440p": 0.3,
  "2160p": 0.44,
};

// FLUX 3.1 Video Fast list rates per output second, from the fast
// text-to-video card read 2026-12-16: the card says the price depends only on
// the resolution and the video length, and the output always has sound. The
// card offers 50% off until 2026-12-23 08:00 UTC, then 25% off until
// 2027-01-06 08:00 UTC, and GET /v1/models/pricing reported the discounted
// $0.05 per second the same day. The recorded 720p, 5 s call billed
// x-fal-billable-units 5 at that $0.05, $0.25, half of list under the offer.
const FLUX_3P1_FAST_VIDEO_RATES: Record<string, number> = {
  "720p": 0.1,
  "1080p": 0.2,
  "1440p": 0.26,
  "2160p": 0.39,
};

// FLUX 3.1 Video Fast reference-to-video list rates per output second, from
// its card read 2026-12-16: a cent or more above fast text-to-video at each
// tier. The card says the price depends only on the resolution and the video
// length, and reference images, videos and audio are not billed. It offers the
// same 50% off until 2026-12-23 08:00 UTC, then 25% off until 2027-01-06
// 08:00 UTC, and GET /v1/models/pricing reported the discounted $0.055 per
// second the same day. The recorded 720p, 5 s call from one reference image
// billed x-fal-billable-units 5 at that $0.055, $0.275, half of list under
// the offer.
const FLUX_3P1_FAST_REFERENCE_VIDEO_RATES: Record<string, number> = {
  "720p": 0.11,
  "1080p": 0.21,
  "1440p": 0.28,
  "2160p": 0.42,
};

// Endpoints whose fal pricing is genuinely dynamic — the price is not
// derivable from the request payload at estimate time, so they are
// deliberately absent from the table below (and from MODEL_SLUGS.fal, which
// must stay key-identical to it). The estimate reports them as unpriced
// instead of guessing; the true price comes from fal's
// POST /v1/models/pricing/estimate API.
//
//   - alibaba/qwen-image-3/text-to-image, alibaba/qwen-image-3/edit: billed
//     per COMPUTE SECOND (USD 0.00017) as rechecked 2026-08-25 against fal's
//     own pricing API (GET /v1/models/pricing?endpoint_id=...). Compute
//     seconds are not a request field and cannot be derived from image_size,
//     image_urls, or num_images, so a static per-image rate would be invented.
//     The model page states 1K/2K tier rates but publishes no selector mapping
//     from image_size to a tier; the pricing API reports one flat
//     compute-second price for both operations and no tier at all, so the
//     tiers are not actionable either.
//   - xai/grok-imagine-image/v2.0/edit,
//     xai/grok-imagine-image/v2.0/text-to-image: billed per COMPUTE SECOND
//     (USD 0.00017) as rechecked 2026-08-23 against fal's own pricing API
//     (GET /v1/models/pricing?endpoint_id=...). Compute seconds are not a
//     request field and cannot be derived from quality, resolution, or
//     num_images or image_urls, so a static per-image rate would be invented.
//   - google/nano-banana-2-lite, google/nano-banana-lite/edit: billed purely
//     per token as rechecked 2026-08-22 (text input/output
//     $0.3125/$1.875 per 1M, image input/output $0.3125/$37.50 per 1M at a
//     fixed 1K size) and fal publishes no tokens-per-image constant, so any
//     static per-image rate would be invented.
//   - blackforestlabs/flux-video-upscale: billed per output second by the
//     delivered resolution and precise/creative mode as rechecked
//     2026-08-22; source duration and dimensions are not request fields, so
//     a static estimate would guess.
//   - minimax/music-3: billed per COMPUTE SECOND (USD 0.00125) as pulled
//     2026-08-28 from fal's own pricing API
//     (GET /v1/models/pricing?endpoint_id=minimax/music-3). The request
//     carries a `duration`, but that is an upper bound on OUTPUT seconds —
//     the model may stop earlier and reports the length it actually
//     produced — while billing counts wall-clock GPU seconds, so no request
//     field determines the price.
//   - topaz/upscale/image/precision: billed on OUTPUT area — "$0.08 per 24
//     megapixels of output, with any precision model", pulled 2026-08-28 from
//     the model page, and the pricing API reports the same rate as an opaque
//     USD 0.01 per "units". Output area is the source image's own dimensions
//     scaled by `upscale_factor`, and the request carries only `image_url`,
//     so no request field determines the price. This is the same shape as
//   - topaz/upscale/video/precision: billed on the DELIVERED video — "$0.10
//     per 10 seconds of output at 720p, $0.20 at 1080p, and $0.60 at 4K",
//     pulled 2026-08-28 from the model page, which closes with "the final cost
//     depends on output resolution, duration, and frame rate"; the pricing API
//     reports the same rate as an opaque USD 0.01 per "units". None of those
//     three is a request field: output resolution is the source's own
//     dimensions scaled by `upscale_factor`, duration is the source clip's,
//     and the frame rate is the source's unless `target_fps` overrides it.
//     Per-model multipliers (Proteus Natural, Gaia 2 at half price) ride on
//     top of a base the request cannot supply. Same shape as
//     blackforestlabs/flux-video-upscale above.
//   - meshy/v7/image-to-3d: billed per COMPUTE SECOND (USD 0.00007) as pulled
//     2026-08-28 from fal's own pricing API
//     (GET /v1/models/pricing?endpoint_id=...), which reports that one flat
//     rate with no tier and no selector. Compute seconds are wall-clock GPU
//     time; nothing in the request determines them — `target_polycount` sizes
//     the output mesh, and `model_type`, `should_texture`, `enable_pbr`,
//     `enable_rigging`, `enable_animation`, and `ultra_mode` only switch
//     generation stages on and off, none of which upstream publishes a
//     seconds-per-unit constant for. A static per-model rate would be invented.
//   - lightricks/ltx-2.5/image-to-video/pro: billed per COMPUTE SECOND
//     (USD 0.00017) as pulled 2026-08-28 from fal's own pricing API
//     (GET /v1/models/pricing?endpoint_id=...). The request carries an output
//     `duration` (6 | 8 | 10 | "auto"), but the billed unit is wall-clock GPU
//     time, and "auto" does not even fix the output length at request time, so
//     no request field can derive the price. The pricing API reports the same
//     unit for the endpoint's `/fast` sibling, so the tier does not change the
//     metering either. Contrast `fal-ai/kling-video/v3/pro/image-to-video` and
//   - lightricks/ltx-2.5/image-to-video/fast: billed per COMPUTE SECOND
//     (USD 0.00017) as pulled 2026-08-28 from fal's own pricing API
//     (GET /v1/models/pricing?endpoint_id=...). The request carries an output
//     `duration` (6 | 8 | 10 | 12 | 14 | 16 | 18 | 20 | "auto"), but the
//     billed unit is wall-clock GPU time, and "auto" does not even fix the
//     output length at request time, so no request field can derive the
//     price. The same pull reports the same unit and rate for the endpoint's
//     `/pro` sibling, so the tier changes neither the metering nor the rate.
//     Contrast `fal-ai/kling-video/v3/pro/image-to-video`, whose pull reports
//     `"seconds"` — OUTPUT seconds, payload-derivable — and which is priced
//     statically below.
//   - bytedance/seedream/v5/pro/layerize: billed per COMPUTE SECOND
//     (USD 0.00017) as pulled 2026-08-28 from fal's own pricing API
//     (GET /v1/models/pricing?endpoint_id=bytedance/seedream/v5/pro/layerize).
//     No request field determines wall-clock GPU time, and the layer count the
//     model returns is chosen by the model, not the payload — the statically
//     priced Seedream siblings bill per IMAGE instead, a unit their
//     `num_images` fixes exactly.
//   - minimax/h3-max/extend-video: the official card (re-read 2026-11-09)
//     bills $0.05/$0.08/$0.16/$0.32 per generated second at
//     480p/768p/1080p/2K, plus $0.02 per 1,000 reference tokens beyond the
//     4,096 included with each request. Those tokens come from the source
//     clip and the optional reference audio, which the payload carries only
//     as URLs. When the payload fixes duration and resolution,
//     falH3MaxSecondsFloor quotes the requested seconds at the card rate as
//     a lower bound and says the tokens are not counted. Two 2K calls on
//     2026-11-09 billed exactly that: 5 s was 32 units / $1.60 and 15 s was
//     96 units / $4.80, with no token surcharge. Without both fields the
//     endpoint stays dynamic. The turbo twin bills continuation seconds
//     only and stays priced statically below.
//   - minimax/h3-max/insert-video: the official card (re-read 2026-12-09)
//     bills only the new scene, $0.05/s at 480p and $0.08/s at 768p, plus
//     $0.02 per 1,000 reference tokens beyond the included 4,096; "A
//     5-second scene at 768p costs $0.40". Same floor: requested duration
//     and resolution quote the seconds, and the tokens stay a warning. The
//     card said $0.06/s at 768p until its 2026-12-09 rewrite; the pricing
//     API's unit_price stayed the 480p $0.05 throughout. There is no 1080p
//     or 2K tier.
//   - minimax/h3-max/reference-to-video: the official card (re-read
//     2026-11-09) bills the requested seconds at $0.05/$0.08/$0.16 per
//     second at 480p/768p/1080p, plus $0.02 per 1,000 reference tokens
//     beyond the 4,096 included. A 5 s 768p clip with the allowance is
//     $0.40. Reference tokens depend on each image's shape, each video's
//     frames and each audio clip's length, none of which the payload's
//     URLs carry, and the output can run about 0.7 s past the request.
//     The floor quotes the requested seconds and warns about both. The
//     recorded 0.92 s 480P call with one square reference image billed
//     0.92 units, $0.046, which is the floor.
//   - minimax/h3-max-turbo/reference-to-video: the official card (re-read
//     2026-12-17) bills each second of output video at $0.05/$0.08/$0.16 at
//     480p/768p/1080p, plus $0.02 per 1,000 reference tokens beyond the
//     4,096 included ("A 5-second 768p clip costs $0.40" before reference
//     charges). Between 2026-12-11 and 2026-12-16 the card listed
//     $0.025/$0.04/$0.08 and $0.024 per 1,000 before returning to
//     $0.05/$0.08/$0.16 (with $0.02 per 1,000, up from 2026-12-10's $0.016);
//     it names no promotion or end date. GET /v1/models/pricing on
//     2026-12-17 still returns unit_price $0.05 per second, which now agrees
//     with the card. The output can run about 0.7 s past the request. The
//     floor quotes the requested seconds and warns about both, the same
//     treatment as H3 Max reference-to-video. The recorded 2 s 480P call
//     (2026-10-31) billed 2 units, $0.10, which matches the floor.
//   - minimax/h3-max/3d-to-video: the official card (re-read 2026-11-09)
//     bills every output second at $0.05/$0.08/$0.16 at 480p/768p/1080p
//     (5 s minimum), plus input-video and reference-image tokens priced
//     as for reference-to-video, plus each reference it generates when
//     none is supplied (about $0.02–$0.04). The output length follows the
//     source video. With no costHints.durationSeconds the endpoint stays
//     dynamic. With that hint and a resolution, the floor quotes the
//     hinted seconds (at least 5) and warns that the tokens and generated
//     references are not counted. The 2026-10-07 card's $0.50 processing
//     fee is gone. The recorded 8 s 480P source with one 16:9 reference
//     image billed 15.9832 units at $0.05, $0.79916, above the $0.40 floor.
//   - minimax/h3-max/lip-sync/image-to-video: the official card (re-read
//     2026-11-09) bills each second of generated video at
//     $0.05/$0.08/$0.16/$0.32 at 480p/768p/1080p/2K, times 1.2 for a video
//     over 15 s (a 30 s 768p video is $2.88). The video runs as long as
//     the audio. With no costHints.durationSeconds the endpoint stays
//     dynamic. With that hint and a resolution, the floor quotes the
//     hinted seconds, including the 1.2 multiplier, and warns that fal
//     may bill a longer whole-second length: the recorded 480P call sent
//     5.72 s of audio and billed 6 units at $0.05, $0.30, where 5.72 s
//     predicts $0.286. The card states no rounding rule.
//   - bytedance/seedream/v5/pro/text-to-image: fal's pricing API reports a
//     bare "units" unit at USD 0.0675 (pulled 2026-08-28), and the model
//     page's card calls its own numbers "tentative": $0.0675 per image at or
//     below 1536x1536 and $0.135 above it. A recorded 1024x1024 (`square_hd`)
//     call with `num_images: 1` was billed 2 units / USD 0.135 — the card's
//     high-tier price for an image well inside its low tier, confirmed by
//     GET /v1/models/usage (quantity 2, unit_price 0.0675, cost_total 0.135)
//     and by the response's own `x-fal-billable-units: 2.0`. Every statically
//     priced per-image fal endpoint bills exactly 1 unit per image; this one
//     does not, so no request field determines the billed quantity and a
//     per-image table would contradict the observed charge.
//   - bytedance/seedream/v5/pro/edit: fal's pricing API reports a bare
//     "units" unit at USD 0.0675 (pulled 2026-08-28), where every statically
//     priced per-image fal endpoint reports "images". The model page's card
//     calls its own numbers "tentative": $0.0675 + $(0.0045 x number of
//     additional input images) per output image at or below 1536x1536, and
//     $0.135 + the same input surcharge above it, with the first input image
//     free. A recorded 1024x1024 (`square_hd`) call with `num_images: 1` and a
//     single (free) input image was billed 2 units / USD 0.135 — the card's
//     high-tier price for an output well inside its low tier, confirmed by
//     GET /v1/models/usage (quantity 2, unit_price 0.0675, cost_total 0.135)
//     and by the response's own `x-fal-billable-units: 2.0`. No request field
//     yields that 2, so a per-image table would contradict the observed
//     charge.
//   - google/gemini-omni-flash: billed purely per token as read 2026-08-28
//     (the model page states "Billing is based on total token consumption.
//     Tokens cost $21.875 per 1 million tokens"), and its "approximately
//     $0.125 per second of video" figure is both explicitly approximate and
//     conditioned on 720p — a resolution the request cannot select, since the
//     payload carries only prompt, aspect_ratio, and duration. The one
//     recorded call (duration 3) billed 0.382914 units at USD 1.00/unit =
//     USD 0.382914, where the page rate predicts USD 0.375; the delivered
//     video reports no token count, resolution, or duration, so the billed
//     quantity is observable from neither the request nor the response.
//   - google/gemini-omni-flash/edit: billed purely per token as read
//     2026-08-28 ("Billing is based on total token consumption. Input tokens
//     (text/audio/video) cost $1.875 per 1 million tokens. Output tokens cost
//     $21.875 per 1 million tokens"), and its "approximately $0.13 per second
//     of video" figure is both explicitly approximate and conditioned on 720p.
//     The request carries only `prompt` and `video_url` — no duration, no
//     resolution — so the billed quantity depends on the source video fal
//     fetches, which no request field measures, and the delivered video
//     reports no token count either. fal's own pricing API returns the bare
//     `{"unit":"units","unit_price":1}` shape for this endpoint, and the one
//     recorded call billed 0.689422 units = USD 0.689422 (confirmed by
//     GET /v1/models/usage for the same bucket) — a fractional quantity the
//     payload cannot reproduce.
//   - google/gemini-omni-flash/image-to-video: billed purely per token as read
//     2026-08-28 ("Billing is based on total token consumption. Input tokens
//     (text/audio/video) cost $1.875 per 1 million tokens. Output tokens cost
//     $21.875 per 1 million tokens"), and its "approximately $0.13 per second
//     of video" figure is both explicitly approximate and conditioned on 720p
//     — a resolution the request cannot select, since it carries only
//     `aspect_ratio` (16:9 or 9:16). The payload does carry a `duration`, but
//     the billed quantity also depends on the input image and prompt tokens,
//     which no request field measures. fal's own pricing API returns the bare
//     `{"unit":"units","unit_price":1}` shape for this endpoint, and the one
//     recorded duration-3 call billed 0.386914 units = USD 0.386914
//     (confirmed by GET /v1/models/usage for the same bucket) where that page
//     rate predicts USD 0.39 (0.79% off) — a fractional quantity no request
//     field reproduces.
//   - google/gemini-omni-flash/reference-to-video: billed purely per token as
//     read 2026-08-28 ("Billing is based on total token consumption. Input
//     tokens (text/audio/video) cost $1.875 per 1 million tokens. Output
//     tokens cost $21.875 per 1 million tokens"), and its "approximately
//     $0.13 per second of video" figure is both explicitly approximate and
//     conditioned on 720p — a resolution the request cannot select, since it
//     carries only `aspect_ratio` (16:9 or 9:16). The payload does carry a
//     `duration`, but the billed quantity also covers the prompt and the one
//     to ten reference images fal fetches from `image_urls`, whose token
//     counts no request field measures. fal's own pricing API returns the
//     bare `{"unit":"units","unit_price":1}` shape for this endpoint. Two
//     live duration-3 calls with the SAME single reference image billed
//     DIFFERENT quantities — 0.386938 units (the recorded one) and 0.387174
//     units — summing to USD 0.774112 on GET /v1/models/usage for the same
//     bucket, against a page rate that predicts USD 0.39 per call. An
//     identical payload that bills a different amount twice running is not
//     payload-derivable at all.
//   - google/gemini-omni-flash/v1.1/edit: the official card (read
//     2026-10-08) bills each second of output video at
//     $0.03/$0.10/$0.15/$0.30 at 360p/720p/1080p/4K. The request carries no
//     duration: the edit follows the source, which the payload carries only
//     as a URL. costHints.durationSeconds could declare the source's length,
//     but the billing does not follow it: the recorded 360p call sent a
//     5.000 s source, got back 5.000 s of video (120 frames at 24 fps) with a
//     generated 48 kHz audio track of 5.034667 s (236 AAC frames), and billed
//     5.034667 units at $0.03, USD 0.15104 (fal's usage API reads the same
//     5.034667 seconds), where the card predicts $0.15 for the 5 s source.
//     The billed length is the output file's, set by the audio encoder's
//     framing, so no rate is encoded.
//   - google/gemini-omni-flash/v1.1/image-to-video: the official card (read
//     2026-10-08) bills each second of output video at
//     $0.03/$0.10/$0.15/$0.30 at 360p/720p/1080p/4K, and the request
//     carries its duration (3 to 10 s), so the card predicts 3 units for a
//     3 s request. The recorded 360p call asked for 3 s from one first
//     frame and got back 3.000 s of video (72 frames at 24 fps) with a
//     generated 48 kHz audio track of 142 AAC frames, whose edit list skips
//     the encoder's 1024 priming samples, so the file plays for 3.008 s. It
//     billed 3.008 units at $0.03, USD 0.09024 (fal's usage API reads the
//     same 3.008 seconds), where the card predicts $0.09. The billed length
//     is the output file's, set by the audio encoder's framing and the
//     muxer (the reference-to-video file below carried the same 142 frames
//     with no edit list and billed 3.029333 s), not the requested
//     duration, so no rate is encoded.
//   - google/gemini-omni-flash/v1.1/reference-to-video: the official card
//     (read 2026-10-08) bills each second of output video at
//     $0.03/$0.10/$0.15/$0.30 at 360p/720p/1080p/4K, and the request
//     carries its duration (3 to 10 s), so the card predicts 3 units for a
//     3 s request. The recorded 360p call asked for 3 s with one reference
//     image and got back 3.000 s of video (72 frames at 24 fps) with a
//     generated 48 kHz audio track of 3.029333 s (142 AAC frames), and
//     billed 3.029333 units at $0.03, USD 0.09088 (fal's usage API reads
//     the same 3.029333 seconds), where the card predicts $0.09. The billed
//     length is the output file's, set by the audio encoder's framing, not
//     the requested duration, so no rate is encoded.
//   - google/gemini-omni-flash/v1.1/text-to-video: the official card (read
//     2026-10-08) bills each second of output video at
//     $0.03/$0.10/$0.15/$0.30 at 360p/720p/1080p/4K, and the request
//     carries its duration (3 to 10 s), so the card predicts 3 units for a
//     3 s request. The recorded 360p call asked for 3 s from a prompt alone
//     and got back 3.000 s of video (72 frames at 24 fps) with a generated
//     48 kHz audio track of 3.029333 s (142 AAC frames, no edit list), and
//     billed 3.029333 units at $0.03, USD 0.09088 (fal's usage API reads
//     the same 3.029333 seconds), where the card predicts $0.09. The billed
//     length is the output file's, set by the audio encoder's framing and
//     the muxer (the image-to-video file above carried the same 142 frames
//     behind an edit list and billed 3.008 s), not the requested duration,
//     so no rate is encoded.
//   - google/gemini-omni-flash/v1.2/edit: the official card (read
//     2026-11-11) bills each second of the edited output video at
//     $0.0273/$0.0819/$0.1229/$0.2457 at 360p/720p/1080p/4K, plus input
//     tokens (text, image and video) at $1.50 per 1M. As with v1.1 edit, the
//     request carries no duration: the edit follows the source, which the
//     payload carries only as a URL. The recorded 360p call sent fal's
//     5.000 s example clip (854x480 at 30 fps), got back 5.000 s of 640x360
//     video (120 frames at 24 fps) with a generated 48 kHz audio track of
//     5.034667 s, and billed 7.137917 seconds at $0.0273, USD 0.194865 (fal's
//     usage API reads the same quantity and cost). The output file accounts
//     for about 5.03 of those seconds; the rest is the input-token charge,
//     which no request field measures, so no rate is encoded.
//   - google/gemini-omni-flash/v1.2/reference-to-video: the official card
//     (read 2026-11-11) bills each second of output video at the same
//     $0.0273/$0.0819/$0.1229/$0.2457 by resolution, plus input tokens at
//     $1.50 per 1M; it says reference images and videos are not billed,
//     which holds only as no per-reference fee. The recorded 360p call asked
//     for 3 s with the owned cat photo as its one reference image, got back
//     3.000 s of video with a generated 48 kHz audio track of 3.029333 s, and
//     billed 3.401161 seconds at $0.0273, USD 0.092852 (fal's usage API
//     reads the same quantity and cost): about 3.03 seconds for the output
//     file and 0.37 for input tokens (the reference image and the prompt),
//     whose count no request field fixes, so no rate is encoded.
//   - google/gemini-omni-flash/v1.2/text-to-video: the official card (read
//     2026-11-11) bills each second of output video at the same rates by
//     resolution, plus input tokens at $1.50 per 1M. The recorded 360p call
//     asked for 3 s from an eight-word prompt, got back 3.000 s of video with
//     a generated audio track of 3.029333 s, and billed 3.252469 seconds at
//     $0.0273, USD 0.088792 (fal's usage API reads the same): about 3.03
//     seconds for the output file and 0.22 (about 4,000 tokens) for input
//     tokens, far more than the prompt's own words, so no request field
//     fixes the quantity and no rate is encoded.
//   - google/gemini-omni-flash/v1.2/image-to-video: the official card (read
//     2026-11-11) bills each second of output video at the same rates by
//     resolution, plus input tokens at $1.50 per 1M; it says input images
//     are not billed, which holds only as no per-image fee. The recorded
//     360p call asked for 3 s from the owned cat photo as the first frame,
//     got back 3.000 s of video with a generated audio track of 3.029333 s,
//     and billed 3.277456 seconds at $0.0273, USD 0.089475 (fal's usage API
//     reads the same): about 3.03 seconds for the output file and 0.25
//     (about 4,500 tokens) for input tokens, whose count no request field
//     fixes, so no rate is encoded.
//   - google/gemini-omni-flash/v1.2/extend: the official card (read
//     2026-11-11) bills each second of newly generated video at the same
//     rates by resolution, plus input tokens at $1.50 per 1M, and says the
//     input video is not billed. The recorded 360p call extended fal's
//     5.000 s example clip by 3 s and got back the whole 8.000 s video (5 s
//     source plus 3 s continuation) with a generated audio track of
//     8.042667 s. It billed 4.956952 seconds at $0.0273, USD 0.135325 (fal's
//     usage API reads the same): about 3 seconds for the new footage and
//     1.96 (about 36,000 tokens) for input tokens, close to the 2.10 the 1.2
//     edit billed for the same clip. The source, which the request carries
//     only as a URL, is billed as tokens, so no request field fixes the
//     quantity and no rate is encoded.
//   - google/gemini-omni-flash/v1.2/upscale: the official card (read
//     2026-11-11) bills each second of upscaled output video by the source
//     and target resolutions: about $0.041 from 360p to 720p or 720p to
//     1080p, $0.0819 from 360p to 1080p, and $0.1638 from 720p or 1080p to
//     4K, metered in $0.0273 units. The request carries only the target and
//     the source's URL. The recorded call upscaled the owned 3 s, 360p
//     output of the 1.2 text-to-video recording to 720p, got back 3.000 s of
//     1280x720 video with the source's 3.029333 s audio track, and billed
//     4.543215 units, USD 0.12403 (fal's usage API reads the same): about
//     1.5 units per second of the output file. Both the billed length and
//     the source resolution that picks the rate come from the source video,
//     as with blackforestlabs/flux-video-upscale and
//     topaz/upscale/video/precision above, so no rate is encoded.
// Both FLUX 3 image cards price one output by resolution alone. The
// previously accepted 512sq has no published rate.
const flux3Image = (endpointId: string): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: () => 1,
  select: [resolutionTier("1k")],
  rates: { "768sq": 0.041, "1k": 0.048, "1.5k": 0.07, "2k": 0.1, "4k": 0.607 },
  source: source(endpointId, resolutionRatesAsOf),
});

// Gemini TTS bills spoken text only: single-speaker `prompt`, or each
// dialogue turn's `text`. Style instructions and speaker aliases are
// excluded. Missing spoken text returns undefined so the estimate warns.
function spokenCharacters(p: Record<string, unknown>): number | undefined {
  const prompt = asString(p.prompt);
  const turns = Array.isArray(p.turns) ? p.turns : undefined;
  if (prompt === undefined && turns === undefined) return undefined;
  let count = prompt?.length ?? 0;
  for (const turn of turns ?? []) {
    const text = asString(asObject(turn)?.text);
    if (text !== undefined) count += text.length;
  }
  return count;
}

// ElevenLabs Music v1 composition plans fix the song length as the sum of
// their sections' duration_ms. An empty or malformed plan returns undefined
// so the estimate warns.
function compositionPlanMs(p: Record<string, unknown>): number | undefined {
  const sections = asObject(p.composition_plan)?.sections;
  if (!Array.isArray(sections) || sections.length === 0) return undefined;
  let total = 0;
  for (const section of sections) {
    const ms = asNumber(asObject(section)?.duration_ms);
    if (ms === undefined) return undefined;
    total += ms;
  }
  return total;
}

// ElevenLabs Music v2 composition plans fix the song length as the sum of
// their chunks' duration_ms. An empty or malformed plan returns undefined
// so the estimate warns.
function compositionPlanChunksMs(
  p: Record<string, unknown>
): number | undefined {
  const chunks = asObject(p.composition_plan)?.chunks;
  if (!Array.isArray(chunks) || chunks.length === 0) return undefined;
  let total = 0;
  for (const chunk of chunks) {
    const ms = asNumber(asObject(chunk)?.duration_ms);
    if (ms === undefined) return undefined;
    total += ms;
  }
  return total;
}

const perSpokenCharacter = (
  endpointId: string,
  usd: number,
  on: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "characters",
  units: spokenCharacters,
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

// Bills each returned image when the request cannot say how many images
// will come back. Callers pass that count through costHints.outputImages.
// A missing or non-positive count fails closed instead of assuming 1.
function hintedOutputImages(
  _p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const count = hints?.outputImages;
  return typeof count === "number" && Number.isInteger(count) && count > 0
    ? count
    : undefined;
}

const perOutputImage = (
  endpointId: string,
  usd: number,
  on: string
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: hintedOutputImages,
  warn: (_payload, hints) =>
    hintedOutputImages(_payload, hints) === undefined
      ? [
          `${endpointId} bills each returned image; pass a positive integer costHints.outputImages.`,
        ]
      : [],
  select: [],
  rates: { "": usd },
  source: source(endpointId, on),
});

// Tripo P2 bills one generated model. Untextured (texture and pbr both
// false) is $1.00. Otherwise the texture_quality rate applies, and pbr
// turns textures on. Quad topology does not add a charge. An unknown
// quality selects no rate.
function tripoP2Tier(p: Record<string, unknown>): string {
  const texture = p.texture === undefined ? true : p.texture === true;
  const pbr = p.pbr === undefined ? true : p.pbr === true;
  if (!texture && !pbr) return "none";
  return asString(p.texture_quality) ?? "standard";
}

const tripoP2 = (endpointId: string, on: string): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [{ name: "texture", pick: tripoP2Tier }],
  rates: { none: 1, fast: 1.1, standard: 1.1, detailed: 1.2, extreme: 1.3 },
  source: source(endpointId, on),
});

// Meshy 7.1 bills one model. preview is the untextured $0.80 base and full
// is the textured $1.20 total. Auto-rigging adds $0.20 and animation adds
// $0.12. An unknown mode selects no rate.
const meshyV71 = (endpointId: string, on: string): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: () => 1,
  select: [
    {
      name: "mode",
      pick: (p) => {
        // text-to-3d uses mode; image endpoints use should_texture.
        if (p.mode === "preview" || p.should_texture === false)
          return "preview";
        const mode = asString(p.mode);
        if (mode !== undefined && mode !== "full") return mode;
        return "full";
      },
    },
  ],
  rates: { preview: 0.8, full: 1.2 },
  extra: (p) => {
    let usd = 0;
    if (p.enable_rigging === true) usd += 0.2;
    if (p.enable_animation === true) usd += 0.12;
    return usd;
  },
  source: source(endpointId, on),
});

// openrouter/router/decisions bills input and output tokens; no request field
// fixes the output token count (card read 2026-10-16).
// xai/grok-voice: unpublished, fal dashboard. The pricing API and page list
// $0.00083/second (2026-10-16), but do not define the seconds. Our 6.008 s
// input and 2.54 s reply billed 1.897 units ($0.00157451); request audio
// duration cannot determine these units, so keep dynamic estimation.
// Three Seedance ids stay dynamic. The priced endpoints bill output tokens that
// an explicit request fixes (see seedanceTokens above; ac-j3d6ki.3).
// - bytedance/seedance-2.0/reference-to-video and
//   bytedance/seedance-2.0/fast/reference-to-video: no call is recorded, and
//   the one 2.0-series reference recording (2.0 US) divided by 1000 where the
//   card says 1024, so neither divisor is known.
// - bytedance/seedance-2.5/flash/image-to-video: aspect_ratio is the const
//   "auto", and the output follows the input image. cat1.jpg (686x667) gave
//   648x630 at 97 frames and billed 38.671 units. ByteDance publishes no
//   sizing rule for that adaptive ratio, so no request field fixes the size.
export const FAL_DYNAMIC_PRICING_ENDPOINTS = [
  "alibaba/qwen-image-3/edit",
  "alibaba/qwen-image-3/text-to-image",
  "blackforestlabs/flux-3/klein/base/edit-image/lora",
  "blackforestlabs/flux-3/klein/base/text-to-image/lora",
  "blackforestlabs/flux-3/klein/base/trainer/edit",
  "blackforestlabs/flux-3/klein/edit-image",
  "blackforestlabs/flux-3/klein/edit-image/lora",
  "blackforestlabs/flux-3/klein/text-to-image",
  "blackforestlabs/flux-3/klein/text-to-image/lora",
  "blackforestlabs/flux-video-upscale",
  "bytedance/seedance-2.0/fast/reference-to-video",
  "bytedance/seedance-2.0/reference-to-video",
  "bytedance/seedance-2.5/flash/image-to-video",
  "bytedance/seedream/v5/pro/edit",
  "bytedance/seedream/v5/pro/layerize",
  "bytedance/seedream/v5/pro/text-to-image",
  "fal-ai/flux-2-flex",
  "fal-ai/heygen/avatar3/digital-twin",
  "fal-ai/heygen/avatar4/digital-twin",
  "fal-ai/heygen/avatar4/image-to-video",
  "fal-ai/heygen/avatar5/digital-twin",
  "fal-ai/heygen/v2/translate/precision",
  "fal-ai/heygen/v2/translate/speed",
  "fal-ai/heygen/v2/video-agent",
  "fal-ai/heygen/v3/filler-word-removal",
  "fal-ai/heygen/v3/lipsync/precision",
  "fal-ai/heygen/v3/lipsync/speed",
  "fal-ai/heygen/v3/video-agent",
  "fal-ai/kandinsky6-pro/image-to-video",
  "fal-ai/kandinsky6-pro/text-to-video",
  "google/gemini-omni-flash",
  "google/gemini-omni-flash/edit",
  "google/gemini-omni-flash/image-to-video",
  "google/gemini-omni-flash/reference-to-video",
  "google/gemini-omni-flash/v1.1/edit",
  "google/gemini-omni-flash/v1.1/image-to-video",
  "google/gemini-omni-flash/v1.1/reference-to-video",
  "google/gemini-omni-flash/v1.1/text-to-video",
  "google/gemini-omni-flash/v1.2/edit",
  "google/gemini-omni-flash/v1.2/extend",
  "google/gemini-omni-flash/v1.2/image-to-video",
  "google/gemini-omni-flash/v1.2/reference-to-video",
  "google/gemini-omni-flash/v1.2/text-to-video",
  "google/gemini-omni-flash/v1.2/upscale",
  "google/nano-banana-2-lite",
  "google/nano-banana-2.1",
  "google/nano-banana-2.1/edit",
  "google/nano-banana-3",
  "google/nano-banana-3/dense-perception",
  "google/nano-banana-3/edit",
  "google/nano-banana-3/layer-decomposition",
  "google/nano-banana-3/segment",
  "google/nano-banana-3/svg-layering",
  "google/nano-banana-3/upsample",
  "google/nano-banana-3/video-to-image",
  "google/nano-banana-lite/edit",
  "lightricks/ltx-2.5/image-to-video/fast",
  "lightricks/ltx-2.5/image-to-video/pro",
  "luma/agent/ray/v3.2/reframe",
  "luma/agent/ray/v3.2/text-to-video",
  "meshy/v7/image-to-3d",
  "microsoft/mai-image-2.7/edit",
  "microsoft/mai-image-2.7/flash/edit",
  "microsoft/mai-image-2.7/flash/text-to-image",
  "microsoft/mai-image-2.7/text-to-image",
  "minimax/h3-max-turbo/reference-to-video",
  "minimax/h3-max/3d-to-video",
  "minimax/h3-max/extend-video",
  "minimax/h3-max/insert-video",
  "minimax/h3-max/lip-sync/image-to-video",
  "minimax/h3-max/reference-to-video",
  "minimax/h3-max/reframe-video",
  "minimax/music-3",
  "mirelo-ai/sfx2.0/text-to-audio",
  "mirelo-ai/sfx2.0/video-to-audio",
  "mirelo-ai/sfx2.0/video-to-video",
  "mureka/api/generate/instrumental",
  "mureka/api/generate/podcast",
  "openai/gpt-image-2",
  "openai/gpt-image-2/edit",
  "openai/gpt-image-2.5/flare/edit",
  "openai/gpt-image-2.5/flare/text-to-image",
  "openai/gpt-image-2.5/sunburst/edit",
  "openai/gpt-image-2.5/sunburst/text-to-image",
  "openai/gpt-image-2.6/flare/edit",
  "openai/gpt-image-2.6/flare/text-to-image",
  "openai/gpt-image-2.6/sunburst/edit",
  "openai/gpt-image-2.6/sunburst/text-to-image",
  "openrouter/router/decisions",
  "topaz/upscale/image/precision",
  "topaz/upscale/video/precision",
  "xai/grok-imagine-image/v2.0/edit",
  "xai/grok-imagine-image/v2.0/text-to-image",
  "xai/grok-voice",
] as const;

/** What a dynamically priced fal endpoint bills, and why a request cannot fix it. */
export interface FalDynamicBilledUnit {
  /** The billed unit and its price, as fal's card and pricing API name it. */
  unit: string;
  /** Why no request field determines the quantity, from the recorded bill. */
  why: string;
}

// The billed unit of each dynamically priced fal endpoint whose card and
// recorded bill were checked, and why the request cannot fix the quantity.
// computeEstimate names both in its dynamic warning. Cards, OpenAPIs and the
// pricing API were re-read on 2026-10-17 and matched the 2026-10-15 reads
// behind each recording (ac-j3d6ki.4).
export const FAL_DYNAMIC_BILLED_UNITS = {
  // Public card read 2026-10-30. Canonical image cells are examples;
  // actual billing depends on text/image input, cached and output tokens.
  "openai/gpt-image-2": {
    unit: "per 1M tokens: text $5 input / $1.25 cached / $10 output; image $8 input / $2 cached / $30 output, rounded up to $0.0001",
    why: "quality and dimensions do not fix actual token usage; canonical image prices exclude variable prompt/reasoning usage",
  },
  "openai/gpt-image-2/edit": {
    unit: "per 1M tokens: text $5 input / $1.25 cached / $10 output; image $8 input / $2 cached / $30 output, rounded up to $0.0001",
    why: "quality and dimensions do not fix actual token usage; input images and prompt/reasoning add variable token usage",
  },
  // Public card read 2026-11-11: the same token card as 2.5. 2.6 adds
  // reasoning_effort, which changes how many tokens a call uses.
  "openai/gpt-image-2.6/sunburst/text-to-image": {
    unit: "per 1M tokens: text $5 input / $1.25 cached / $10 output; image $8 input / $2 cached / $30 output, rounded up to $0.0001",
    why: "quality, reasoning_effort and dimensions do not fix actual token usage; prompt and reasoning tokens vary per call",
  },
  // Public card read 2026-11-20 (llms.txt; pricing API 1 USD per unit). The
  // card's own example: 1,024 input and 1,024 output image tokens = $0.043008
  // plus text tokens.
  "microsoft/mai-image-2.7/edit": {
    unit: "per 1M tokens: text $5 input; image $8 input / $34 output, rounded up to $0.0001",
    why: "the output size can be left to the model and the input images and prompt set the input tokens, so the request does not fix the token count",
  },
  // Public card read 2026-11-20 (llms.txt; pricing API 1 USD per unit). The
  // card's own example: 1,024 input and 1,024 output image tokens = $0.0128
  // plus text tokens.
  "microsoft/mai-image-2.7/flash/edit": {
    unit: "per 1M tokens: text $1.75 input; image $2.50 input / $10 output, rounded up to $0.0001",
    why: "the output size can be left to the model and the input images and prompt set the input tokens, so the request does not fix the token count",
  },
  // https://fal.ai/models/microsoft/mai-image-2.7/flash/text-to-image/llms.txt
  // A 1024x1024 output uses 1,024 image tokens ($0.01024) before input tokens.
  "microsoft/mai-image-2.7/flash/text-to-image": {
    unit: "per 1M tokens: text $1.75 input; image $10 output, rounded up to $0.0001",
    why: "fal bills the actual prompt and output image tokens",
  },
  // Public card read 2026-11-20 (llms.txt; pricing API 1 USD per unit): a
  // 1024x1024 output uses 1,024 image tokens ($0.034816) before input tokens.
  "microsoft/mai-image-2.7/text-to-image": {
    unit: "per 1M tokens: text $5 input; image $34 output, rounded up to $0.0001",
    why: "the prompt sets the input tokens and fal's output size can differ from the requested one, so the request does not fix the token count",
  },
  // Public card read 2026-11-11: the token card of the 2.6 text-to-image.
  "openai/gpt-image-2.6/sunburst/edit": {
    unit: "per 1M tokens: text $5 input / $1.25 cached / $10 output; image $8 input / $2 cached / $30 output, rounded up to $0.0001",
    why: "quality, reasoning_effort and dimensions do not fix actual token usage; input images, prompt and reasoning tokens vary per call",
  },
  // Public card read 2026-11-11: the same token card as Sunburst edit.
  "openai/gpt-image-2.6/flare/edit": {
    unit: "per 1M tokens: text $5 input / $1.25 cached / $10 output; image $8 input / $2 cached / $30 output, rounded up to $0.0001",
    why: "quality, reasoning_effort and dimensions do not fix actual token usage; input images, prompt and reasoning tokens vary per call",
  },
  // Public card read 2026-11-11: the same token card as Sunburst
  // text-to-image.
  "openai/gpt-image-2.6/flare/text-to-image": {
    unit: "per 1M tokens: text $5 input / $1.25 cached / $10 output; image $8 input / $2 cached / $30 output, rounded up to $0.0001",
    why: "quality, reasoning_effort and dimensions do not fix actual token usage; prompt and reasoning tokens vary per call",
  },
  // Public card read 2026-11-11. The recorded 360p edit of fal's 5 s example
  // clip billed 7.137917 seconds: about 5.03 for the output file, the rest
  // for input tokens.
  "google/gemini-omni-flash/v1.2/edit": {
    unit: "seconds of output video at $0.0273/$0.0819/$0.1229/$0.2457 (360p/720p/1080p/4K), plus input tokens (text, image, video) at $1.50 per 1M",
    why: "the edit follows the source video, which the request carries only as a URL, and no request field measures the source's input tokens",
  },
  // Public card read 2026-11-11. The recorded 3 s, 360p call with one
  // reference image billed 3.401161 seconds: about 3.03 for the output file,
  // the rest for input tokens.
  "google/gemini-omni-flash/v1.2/reference-to-video": {
    unit: "seconds of output video at $0.0273/$0.0819/$0.1229/$0.2457 (360p/720p/1080p/4K), plus input tokens (text, image, video) at $1.50 per 1M",
    why: "the billed seconds follow the output file, whose generated audio track runs past the requested duration, and no request field measures the input tokens of the prompt and reference media",
  },
  // Public card read 2026-11-11. The recorded 3 s, 360p call billed
  // 3.252469 seconds: about 3.03 for the output file, the rest for input
  // tokens.
  "google/gemini-omni-flash/v1.2/text-to-video": {
    unit: "seconds of output video at $0.0273/$0.0819/$0.1229/$0.2457 (360p/720p/1080p/4K), plus input tokens at $1.50 per 1M",
    why: "the billed seconds follow the output file, whose generated audio track runs past the requested duration, and the billed input tokens far exceed the prompt's own text",
  },
  // Public card read 2026-11-11. The recorded 3 s, 360p call from the owned
  // cat photo billed 3.277456 seconds: about 3.03 for the output file, the
  // rest for input tokens.
  "google/gemini-omni-flash/v1.2/image-to-video": {
    unit: "seconds of output video at $0.0273/$0.0819/$0.1229/$0.2457 (360p/720p/1080p/4K), plus input tokens (text, image, video) at $1.50 per 1M",
    why: "the billed seconds follow the output file, whose generated audio track runs past the requested duration, and no request field measures the input tokens of the prompt and frame images",
  },
  // Public card read 2026-11-11. The recorded 3 s, 360p extension of fal's
  // 5 s example clip billed 4.956952 seconds: about 3 for the new footage,
  // the rest for input tokens.
  "google/gemini-omni-flash/v1.2/extend": {
    unit: "seconds of newly generated video at $0.0273/$0.0819/$0.1229/$0.2457 (360p/720p/1080p/4K), plus input tokens (text, image, video) at $1.50 per 1M",
    why: "the source video, which the request carries only as a URL, is billed as input tokens, and no request field measures them",
  },
  // Public card read 2026-11-11. The recorded 360p-to-720p upscale of a
  // 3 s clip billed 4.543215 units at $0.0273: about 1.5 per output second.
  "google/gemini-omni-flash/v1.2/upscale": {
    unit: "seconds of upscaled output video by source and target: about $0.041 (360p to 720p, 720p to 1080p), $0.0819 (360p to 1080p) or $0.1638 (720p or 1080p to 4K), metered in $0.0273 units",
    why: "the source video, which the request carries only as a URL, sets both the billed length and the source resolution that picks the rate",
  },
  // 2026-10-28: an edit of the owned cat photo at 256x256 billed 0.8889
  // megapixels ($0.0080001), while the card prices output images per
  // resolution tier ($0.008 at 768x768).
  "blackforestlabs/flux-3/klein/edit-image": {
    unit: "megapixels at $0.009",
    why: "the card prices output images per resolution tier, the recorded bill counts megapixels, and no request field states the billed megapixels",
  },
  // 2026-10-28: a 256x256 image billed 0.8889 megapixels ($0.0080001), while
  // the card prices output images per resolution tier ($0.008 at 768x768).
  "blackforestlabs/flux-3/klein/text-to-image": {
    unit: "megapixels at $0.009",
    why: "the card prices output images per resolution tier, the recorded bill counts megapixels, and no request field states the billed megapixels",
  },
  // 2026-10-28: the owned Klein edit LoRA at 256x256 billed 0.8889 megapixels
  // ($0.0106668), contradicting the published one-megapixel minimum.
  "blackforestlabs/flux-3/klein/edit-image/lora": {
    unit: "megapixels at $0.012",
    why: "the published image-size minimum does not match the recorded bill, and no request field states the billed megapixels",
  },
  // 2026-10-28: the owned Klein LoRA at 256x256 billed 0.8889 megapixels
  // ($0.0106668), contradicting the published one-megapixel minimum.
  "blackforestlabs/flux-3/klein/text-to-image/lora": {
    unit: "megapixels at $0.012",
    why: "the published image-size minimum does not match the recorded bill, and no request field states the billed megapixels",
  },
  // 2026-10-28: a 256x256 image with the owned Klein edit LoRA billed 0.8889
  // megapixels ($0.0311115), not the published one-megapixel minimum.
  "blackforestlabs/flux-3/klein/base/edit-image/lora": {
    unit: "megapixels at $0.035",
    why: "the published image-size minimum does not match the recorded bill, and no request field states the billed megapixels",
  },
  // 2026-10-28: a 256x256 image with the owned Klein LoRA billed 0.8889
  // megapixels ($0.0311115), not the published one-megapixel minimum.
  "blackforestlabs/flux-3/klein/base/text-to-image/lora": {
    unit: "megapixels at $0.035",
    why: "the published image-size minimum does not match the recorded bill, and no request field states the billed megapixels",
  },
  // 2026-10-28: 100 steps with one reference image per pair billed
  // 211 units at $0.002 ($0.422), confirmed by the HAR and usage API.
  "blackforestlabs/flux-3/klein/base/trainer/edit": {
    unit: "training steps at $0.002, times x2.11 with 1 reference image per pair up to x23.44 with 10",
    why: "the multiplier follows the reference images per pair inside the images_data_url zip, which the request does not carry",
  },
  // publicEndpointBilling and pricing API checked 2026-10-23: $0.034 per
  // output second (no card). Asked to keep a five-second clip under ten
  // seconds, the agent returned 3.22 s and billed 4 units ($0.136): whole
  // output seconds of a length it chose.
  "fal-ai/heygen/v3/video-agent": {
    unit: "seconds of output video at $0.034",
    why: "the agent decides the output length and no request field fixes it",
  },
  // Card and pricing API checked 2026-10-23: $0.034 per output video second.
  // Asked for about 5 s (config.duration 5), the agent returned 3.93 s and
  // billed 4 units ($0.136): whole output seconds of a length it chose.
  "fal-ai/heygen/v2/video-agent": {
    unit: "seconds of output video at $0.034",
    why: "the agent decides the output length; config.duration is only approximate",
  },
  // Card, llms.txt and pricing API read 2026-11-25: $0.014 per 1,000 tokens
  // (480p and 720p, 4-30 s). Like the standard 2.5 image-to-video, the
  // output follows the input image (aspect_ratio is the const "auto").
  "bytedance/seedance-2.5/flash/image-to-video": {
    unit: "1000 tokens at $0.014",
    why: "the output size follows the input image, and ByteDance publishes no sizing rule for that adaptive ratio",
  },
  // Card and pricing API checked 2026-10-23: $0.01 per second of input video,
  // with a 60-second minimum, and no charge when no cut is made. Our 2.96 s
  // avatar clip came back unchanged (num_cuts 0, a byte-identical file) and
  // billed 0 units, so the input's length and content set the bill.
  "fal-ai/heygen/v3/filler-word-removal": {
    unit: "seconds of input video at $0.01, with a 60-second minimum",
    why: "the charge follows the input video's length (no request field states it), and nothing is charged when no cut is made",
  },
  // Card checked 2026-10-23: $0.10 per output video second, while
  // publicEndpointBilling and the pricing API list $0.05 per second.
  // Translating our 2.96 s avatar clip into Spanish returned 3.28 s and billed
  // 8 units at $0.05 ($0.40): the card's $0.10 for each of 4 whole output
  // seconds, so each billed second is two of the pricing API's units.
  "fal-ai/heygen/v2/translate/precision": {
    unit: "units at $0.05, two per whole second of output video (the card's $0.10 a second)",
    why: "the source video and the translation set the output length, and no request field fixes it",
  },
  // Card and pricing API checked 2026-10-23: $0.05 per output video second.
  // Translating our 2.96 s avatar clip into Spanish returned 3.24 s and billed
  // 4 units ($0.20): whole output seconds of a length the translation sets.
  "fal-ai/heygen/v2/translate/speed": {
    unit: "seconds of output video at $0.05",
    why: "the source video and the translation set the output length, and no request field fixes it",
  },
  // publicEndpointBilling and pricing API checked 2026-10-23: $0.10 per
  // second (no card). The speed tier's recorded inputs returned 2.88 s here
  // too and billed 3 units ($0.30): whole output seconds.
  "fal-ai/heygen/v3/lipsync/precision": {
    unit: "seconds of output video at $0.10",
    why: "the source video and replacement audio set the output length, and no request field fixes it",
  },
  // publicEndpointBilling and pricing API checked 2026-10-23: $0.05 per
  // second (no card). Lip-syncing our 2.96 s avatar video to our 2.90 s HeyGen
  // Voice clip returned 2.88 s and billed 3 units ($0.15): whole output seconds.
  "fal-ai/heygen/v3/lipsync/speed": {
    unit: "seconds of output video at $0.05",
    why: "the source video and replacement audio set the output length, and no request field fixes it",
  },
  // Card and pricing API checked 2026-10-23: $0.10 per second of generated
  // output video. The 41-character recording returned 2.96 s at 720p and
  // billed 3 units ($0.30), so whole output seconds bill.
  "fal-ai/heygen/avatar5/digital-twin": {
    unit: "seconds of output video at $0.10",
    why: "the spoken script or audio sets the final output length, and no request field fixes it",
  },
  // Card and pricing API checked 2026-10-23: $0.10 per output video second.
  // The recording (cat1.jpg speaking the 41-character prompt) returned 2.96 s
  // and billed 3 units ($0.30), so whole output seconds bill.
  "fal-ai/heygen/avatar4/image-to-video": {
    unit: "seconds of output video at $0.10",
    why: "the spoken script or audio sets the output length, and no request field fixes it",
  },
  // Card and pricing API checked 2026-10-23: $0.10 per output video second.
  // The 41-character recording returned 2.96 s of video and billed 3 units
  // ($0.30), so whole output seconds bill and the script sets them.
  "fal-ai/heygen/avatar4/digital-twin": {
    unit: "seconds of output video at $0.10",
    why: "the spoken script or audio sets the output length, and no request field fixes it",
  },
  // Card and pricing API checked 2026-10-23: $0.034 per output video second.
  // The 41-character recording returned 2.96 s of video and billed 3 units
  // ($0.102), so whole output seconds bill and the script sets them.
  "fal-ai/heygen/avatar3/digital-twin": {
    unit: "seconds of output video at $0.034",
    why: "the spoken script or audio sets the output length, and no request field fixes it",
  },
  // Card and queue result checked 2026-10-21: a four-second 480p clip
  // billed 4 units ($0.20); longer clips also bill generated overlap.
  "minimax/h3-max/reframe-video": {
    unit: "units at $0.05, with the card quoting generated seconds at $0.05 for 480p and $0.08 for 768p",
    why: "the request does not fix generated duration, and overlapping processing windows are also billable",
  },
  "google/nano-banana-2.1": {
    unit: "units of $1, summed from text, thinking and image tokens at the card's per-million-token rates",
    why: "no request field fixes the thinking or output image token counts",
  },
  "google/nano-banana-2.1/edit": {
    unit: "units of $1, summed from text, thinking and input and output image tokens at the card's per-million-token rates",
    why: "no request field fixes the thinking or output image token counts",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // Recorded 1K minimal-thinking call billed x-fal-billable-units 0.041770316.
  "google/nano-banana-3": {
    unit: "units of $1, summed from input ($1.764/1M), text+thinking ($8.823/1M) and output image ($35.294/1M) tokens",
    why: "no request field fixes the thinking or output image token counts",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // Recorded 1K minimal-thinking edit of one cat1.jpg billed
  // x-fal-billable-units 0.044024801.
  "google/nano-banana-3/edit": {
    unit: "units of $1, summed from input text+image ($1.764/1M), text+thinking ($8.823/1M) and output image ($35.294/1M) tokens",
    why: "no request field fixes the input image, thinking or output image token counts",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // Recorded 2K upsample of one cat1.jpg billed x-fal-billable-units
  // 0.059293920: exactly 1680 output image tokens, with no input image charge.
  "google/nano-banana-3/upsample": {
    unit: "units of $1, summed from input image ($1.764/1M) and output image ($35.294/1M) tokens",
    why: "only the 2K tier is recorded (1680 output image tokens, no input charge); the card still lists an input image rate and no 4K or 8K call has been billed",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // Recorded 1K minimal-thinking cutout of one object ("cat") from cat1.jpg
  // billed x-fal-billable-units 0.044190656: at those rates, the one integer
  // split with a 1K image's 1120 output image tokens is 1162 input, 296
  // text+thinking and 1120 output image tokens.
  "google/nano-banana-3/segment": {
    unit: "units of $1, summed from input text+image ($1.764/1M), text+thinking ($8.823/1M) and output image ($35.294/1M) tokens",
    why: "no request field fixes the input image, thinking or output image token counts, and the card says the total varies with the generated cutouts",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // Google counts each layer as a separate output image. The recorded 1K
  // minimal-thinking split of cat1.jpg into num_layers 3 returned three
  // 864x1152 PNG layers and billed x-fal-billable-units 0.127531866 (the
  // wallet fell by exactly that USD): three 1K layers are 3360 output image
  // tokens ($0.1186), and the whole-token splits of the rest are 1219 input
  // with 770 text+thinking, or 4160 input with 182 text+thinking tokens.
  "google/nano-banana-3/layer-decomposition": {
    unit: "units of $1, summed from input text+image ($1.764/1M), text+thinking ($8.823/1M) and output image ($35.294/1M) tokens, each layer billed as one output image",
    why: "num_layers or layers fixes the layer count, but no request field fixes the input image or thinking token counts, and only the 1K tier with three layers is recorded",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // Google bills the layered SVG at the text and image output rates, with no
  // separate tier. The recorded 1K minimal-thinking call (a short prompt, no
  // image_urls) returned a 1231-byte SVG and an 800x800 PNG preview (the
  // SVG's viewBox) and billed x-fal-billable-units 0.015609645 (the wallet
  // fell by exactly that USD): less than one 1K output image (1120 tokens,
  // $0.0395). Without image tokens, the whole-token splits are 11, 2952, 5893
  // or 8834 input with 1767, 1179, 591 or 3 text+thinking tokens.
  "google/nano-banana-3/svg-layering": {
    unit: "units of $1, summed from input text+image ($1.764/1M), text+thinking ($8.823/1M, including the SVG markup) and output image ($35.294/1M) tokens",
    why: "no request field fixes the input, thinking or SVG token counts, and the recorded 1K call billed less than one 1K output image, so the PNG preview is no fixed image charge",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens.
  // The recorded 1K minimal-thinking metric depth map of cat1.jpg (an 864x1152
  // PNG) billed x-fal-billable-units 0.049230278 (the wallet fell by exactly
  // that USD): one 1K output image (1120 tokens, $0.0395) plus 1288 input and
  // 842 text+thinking tokens, the only other whole-token split being 4229
  // input with 254.
  "google/nano-banana-3/dense-perception": {
    unit: "units of $1, summed from input text+image ($1.764/1M), text+thinking ($8.823/1M) and output image ($35.294/1M) tokens, the perception map billed as one output image",
    why: "resolution fixes the map's output image tokens, but no request field fixes the input image or thinking token counts (thinking defaults to high), and only the 1K minimal-thinking tier is recorded",
  },
  // Card and pricing API read 2026-12-09 (llms.txt; $1/unit): input text+image
  // $1.764/1M, output text+thinking $8.823/1M, output image $35.294/1M tokens;
  // the input video bills at the input rate. The recorded 1K minimal-thinking
  // call (the 3 s cat1 clip, a 27-character prompt, one 832x1248 PNG) billed
  // x-fal-billable-units 0.048937988: one 1K output image (1120 tokens,
  // $0.0395) plus 232 input and 1020 text+thinking tokens, the only other
  // whole-token split being 3173 input with 432.
  "google/nano-banana-3/video-to-image": {
    unit: "units of $1, summed from input text+image+video ($1.764/1M), text+thinking ($8.823/1M) and output image ($35.294/1M) tokens",
    why: "resolution and num_images fix the output image tokens, but no request field fixes the video's input tokens (its length and frames) or the thinking token count, and only the 1K minimal-thinking tier is recorded",
  },
  "fal-ai/flux-2-flex": {
    unit: "processed megapixels at $0.05",
    why: "a recorded 1024x768 output billed 0.834, neither the card's rounded-up 1 megapixel nor the output's own area",
  },
  "fal-ai/kandinsky6-pro/text-to-video": {
    unit: "units at $1.35, one unit being a 50-step 5-second 480p video",
    why: "the bill follows compute, not the card's step and upscale points (an 8-step call billed 0.1756 units where the card's $0.24 implies 0.1778)",
  },
  "fal-ai/kandinsky6-pro/image-to-video": {
    unit: "units at $1.40, one unit being a 50-step 5-second 480p video",
    why: "the bill follows compute, not the card's step and upscale points (an 8-step call billed 0.1756 units where the card's $0.25 implies 0.1786)",
  },
  "mirelo-ai/sfx2.0/video-to-video": {
    unit: "output seconds times samples, $0.01 per second until 2026-12-13 and $0.015 from 2026-12-14",
    why: "a 1.5-second request billed 2 seconds, and fal publishes no rounding rule",
  },
} as const satisfies Partial<
  Record<(typeof FAL_DYNAMIC_PRICING_ENDPOINTS)[number], FalDynamicBilledUnit>
>;

/** The billed unit recorded for a dynamically priced fal endpoint, if any. */
export function falDynamicBilledUnit(
  endpoint: string
): FalDynamicBilledUnit | undefined {
  return Object.hasOwn(FAL_DYNAMIC_BILLED_UNITS, endpoint)
    ? FAL_DYNAMIC_BILLED_UNITS[
        endpoint as keyof typeof FAL_DYNAMIC_BILLED_UNITS
      ]
    : undefined;
}

/**
 * List rates from the 2026-11-09 H3 Max cards. The November 2026 promotion
 * (0.035 / 0.0175 USD/s at 480P) is the text and image-to-video cards, not
 * these endpoints. Resolution keys are the schema's strings, not folded.
 * insert-video's card was rewritten on 2026-12-09 and Turbo
 * reference-to-video's on 2026-12-17; each carries its own date.
 */
const H3_MAX_CARD_AS_OF = "2026-11-09";
const H3_INSERT_CARD_AS_OF = "2026-12-09";
const H3_TURBO_REFERENCE_CARD_AS_OF = "2026-12-17";

const H3_EXTEND_RATES: Record<string, number> = {
  "480P": 0.05,
  "768P": 0.08,
  "1080P": 0.16,
  "2K": 0.32,
};

const H3_REFERENCE_RATES: Record<string, number> = {
  "480P": 0.05,
  "768P": 0.08,
  "1080P": 0.16,
};

const H3_TURBO_REFERENCE_RATES: Record<string, number> = {
  "480P": 0.05,
  "768P": 0.08,
  "1080P": 0.16,
};

const H3_INSERT_RATES: Record<string, number> = {
  "480p": 0.05,
  "768p": 0.08,
};

function h3LowerBound(endpoint: string, detail: string): string {
  return `fal '${endpoint}': ${detail}, so this estimate is a lower bound`;
}

function h3RequestedSeconds(perThousand: string, overrun: boolean): string {
  const overrunClause = overrun
    ? "the output can run about 0.7 s longer, and "
    : "";
  return (
    "prices the requested seconds only; " +
    overrunClause +
    "reference tokens beyond the included 4,096 (" +
    perThousand +
    " per 1,000) are not counted"
  );
}

function h3HasReferenceImages(payload: Record<string, unknown>): boolean {
  const urls = payload.reference_image_urls;
  return Array.isArray(urls) && urls.length > 0;
}

function h3ThreeDWarning(
  endpoint: string,
  _seconds: number,
  payload: Record<string, unknown>
): string {
  const generated = h3HasReferenceImages(payload)
    ? ""
    : ", and generated reference images are not counted when none are supplied";
  return h3LowerBound(
    endpoint,
    "prices the hinted seconds only, at least 5; reference tokens for the " +
      "input video and images are not counted" +
      generated
  );
}

function h3LipSyncWarning(endpoint: string, seconds: number): string {
  const multiplier =
    seconds > 15 ? ", with the card's 1.2 multiplier over 15 seconds" : "";
  return h3LowerBound(
    endpoint,
    "prices the hinted audio seconds only" +
      multiplier +
      "; fal may bill a longer whole-second length than the hint"
  );
}

interface H3MaxFloorSpec {
  rates: Record<string, number>;
  /** The card read the rates come from. Default `H3_MAX_CARD_AS_OF`. */
  asOf?: string;
  /** Payload `duration`, or `costHints.durationSeconds`. No schema default. */
  lengthFrom: "payload" | "hint";
  /** 3d bills at least this many seconds. */
  minimumSeconds?: number;
  /**
   * Lip-sync multiplies seconds strictly above `above`. The factor is folded
   * into `units` so `perUnitUsd` stays the card's per-second rate.
   */
  longVideo?: { above: number; factor: number };
  warning: (
    endpoint: string,
    seconds: number,
    payload: Record<string, unknown>
  ) => string;
}

const H3_MAX_FLOORS: Record<string, H3MaxFloorSpec> = {
  "minimax/h3-max/extend-video": {
    rates: H3_EXTEND_RATES,
    lengthFrom: "payload",
    warning: (endpoint) =>
      h3LowerBound(endpoint, h3RequestedSeconds("$0.02", false)),
  },
  "minimax/h3-max/insert-video": {
    rates: H3_INSERT_RATES,
    asOf: H3_INSERT_CARD_AS_OF,
    lengthFrom: "payload",
    warning: (endpoint) =>
      h3LowerBound(endpoint, h3RequestedSeconds("$0.02", false)),
  },
  "minimax/h3-max/reference-to-video": {
    rates: H3_REFERENCE_RATES,
    lengthFrom: "payload",
    warning: (endpoint) =>
      h3LowerBound(endpoint, h3RequestedSeconds("$0.02", true)),
  },
  "minimax/h3-max-turbo/reference-to-video": {
    rates: H3_TURBO_REFERENCE_RATES,
    asOf: H3_TURBO_REFERENCE_CARD_AS_OF,
    lengthFrom: "payload",
    warning: (endpoint) =>
      h3LowerBound(endpoint, h3RequestedSeconds("$0.02", true)),
  },
  "minimax/h3-max/3d-to-video": {
    rates: H3_REFERENCE_RATES,
    lengthFrom: "hint",
    minimumSeconds: 5,
    warning: h3ThreeDWarning,
  },
  "minimax/h3-max/lip-sync/image-to-video": {
    rates: H3_EXTEND_RATES,
    lengthFrom: "hint",
    longVideo: { above: 15, factor: 1.2 },
    warning: (endpoint, seconds) => h3LipSyncWarning(endpoint, seconds),
  },
};

function h3FloorSeconds(
  spec: H3MaxFloorSpec,
  payload: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (spec.lengthFrom === "hint") return hintSeconds(hints);
  const duration = asNumber(payload.duration);
  return duration !== undefined && duration > 0 ? duration : undefined;
}

/**
 * Per-second lower bound for an H3 Max card that bills requested or hinted
 * seconds plus reference tokens the payload cannot count.
 *
 * Returns undefined unless both the length and the resolution are explicit.
 * Omitted fields do not take the schema default, and resolution is matched
 * exactly. The six ids stay on `FAL_DYNAMIC_PRICING_ENDPOINTS`: a payload
 * that does not fix both fields, and every other dynamic id, still has no
 * local rate. A positive result is the only dynamic local estimate with
 * `usd > 0`; `resolveFalDynamicEstimate` relies on that.
 */
export function falH3MaxSecondsFloor(
  endpoint: string,
  payload: Record<string, unknown>,
  hints?: CostHints
): CostEstimate | undefined {
  if (!Object.hasOwn(H3_MAX_FLOORS, endpoint)) return undefined;
  const spec = H3_MAX_FLOORS[endpoint];
  if (!spec) return undefined;
  const resolution = asString(payload.resolution);
  if (resolution === undefined || !Object.hasOwn(spec.rates, resolution)) {
    return undefined;
  }
  const perUnitUsd = spec.rates[resolution];
  if (perUnitUsd === undefined) return undefined;
  const raw = h3FloorSeconds(spec, payload, hints);
  if (raw === undefined) return undefined;
  const seconds =
    spec.minimumSeconds !== undefined
      ? Math.max(raw, spec.minimumSeconds)
      : raw;
  const units =
    spec.longVideo !== undefined && seconds > spec.longVideo.above
      ? seconds * spec.longVideo.factor
      : seconds;
  return {
    usd: units * perUnitUsd,
    currency: "USD",
    source: "per-unit-table",
    breakdown: { units, unit: "seconds", perUnitUsd },
    rateAsOf: spec.asOf ?? H3_MAX_CARD_AS_OF,
    warnings: [spec.warning(endpoint, seconds, payload)],
  };
}

// Seedream 5 Lite bills each returned image (card and publicEndpointBilling:
// $0.035 per image, re-read 2026-11-27). num_images runs that many separate
// generations. The queue OpenAPI says max_images (1-15) above 1 turns
// sequential generation on unless sequential_image_generation is "disabled",
// and each generation then returns up to max_images related images, as many
// as the model decides. A sequential request is therefore priced at that cap,
// an upper bound that never under-quotes, with a warning, unless
// costHints.outputImages states the returned count (at most the cap). A
// max_images that is not a positive integer, or a hint outside the cap, fails
// closed. With max_images at its default of 1 the count is num_images, as
// before.
const SEEDREAM_V5_LITE_USD = 0.035;

function seedreamV5LitePerGeneration(
  p: Record<string, unknown>
): number | undefined {
  if (p.max_images === undefined) return 1;
  const max = asNumber(p.max_images);
  if (max === undefined || !Number.isInteger(max) || max < 1) return undefined;
  if (p.sequential_image_generation === "disabled") return 1;
  return max;
}

function seedreamV5LiteImages(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const perGeneration = seedreamV5LitePerGeneration(p);
  if (perGeneration === undefined) return undefined;
  const cap = imageCount(p) * perGeneration;
  if (perGeneration === 1) return cap;
  const count = hints?.outputImages;
  if (count === undefined) return cap;
  return Number.isInteger(count) && count > 0 && count <= cap
    ? count
    : undefined;
}

const seedreamV5Lite = (endpointId: string, on?: string): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: seedreamV5LiteImages,
  warn: (p, hints) => {
    const perGeneration = seedreamV5LitePerGeneration(p);
    if (perGeneration === undefined) {
      return [
        `fal '${endpointId}': max_images must be a positive integer (1-15)`,
      ];
    }
    if (perGeneration === 1) return [];
    const cap = imageCount(p) * perGeneration;
    if (hints?.outputImages === undefined) {
      return [
        `fal '${endpointId}': max_images ${perGeneration} turns sequential generation on, and each generation returns up to ${perGeneration} images, as many as the model decides; this estimate assumes ${cap}, an upper bound. Pass the returned count as costHints.outputImages.`,
      ];
    }
    if (seedreamV5LiteImages(p, hints) === undefined) {
      return [
        `fal '${endpointId}': costHints.outputImages must be a positive integer no greater than ${cap} (num_images x max_images)`,
      ];
    }
    return [];
  },
  select: [],
  rates: { "": SEEDREAM_V5_LITE_USD },
  source: source(endpointId, on),
});

// Seedream 5.5 edit, card re-read 2026-11-20. Each output is $0.03 at 1K or
// 1.5K and $0.0405 at 2K, plus $0.012 for every input image on that output.
// An omitted image_size is auto_2K. A custom size is $0.03 through 2,610,000
// pixels and $0.0405 above that. square_hd is the documented 1024x1024 preset,
// inside the published area and on the $0.03 side of that split. The other
// named presets are below the 921,600-pixel minimum, so they are not priced.
// More than 10 input URLs are truncated to the last 10.
const SEEDREAM_V55_EDIT = "bytedance/seedream/v5.5/edit";
const SEEDREAM_V55_AS_OF = "2026-11-20";
const SEEDREAM_V55_INPUT_USD = 0.012;
const SEEDREAM_V55_CUSTOM_SPLIT = 2_610_000;
const SEEDREAM_V55_MIN_AREA = 921_600;
const SEEDREAM_V55_MAX_AREA = 4_624_220;
const SEEDREAM_V55_PRESETS = new Set([
  "square_hd",
  "square",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
]);

function seedreamV55Tier(p: Record<string, unknown>): "1K" | "2K" | undefined {
  const size = p.image_size ?? "auto_2K";
  if (size === "auto_1K" || size === "auto_1.5K") return "1K";
  if (size === "auto_2K") return "2K";
  if (typeof size === "string" && SEEDREAM_V55_PRESETS.has(size)) {
    const dims = PRESET_DIMENSIONS[size];
    if (!dims) return undefined;
    const area = dims[0] * dims[1];
    if (area < SEEDREAM_V55_MIN_AREA || area > SEEDREAM_V55_MAX_AREA) {
      return undefined;
    }
    return area <= SEEDREAM_V55_CUSTOM_SPLIT ? "1K" : "2K";
  }
  const explicit = asObject(size);
  const width = asNumber(explicit?.width);
  const height = asNumber(explicit?.height);
  if (
    width === undefined ||
    height === undefined ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }
  return width * height <= SEEDREAM_V55_CUSTOM_SPLIT ? "1K" : "2K";
}

function seedreamV55Inputs(p: Record<string, unknown>): number | undefined {
  if (!Array.isArray(p.image_urls) || p.image_urls.length < 1) return undefined;
  return Math.min(p.image_urls.length, 10);
}

function seedreamV55Outputs(p: Record<string, unknown>): number | undefined {
  if (p.num_images === undefined) return 1;
  const count = asNumber(p.num_images);
  if (
    count === undefined ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 6
  ) {
    return undefined;
  }
  return count;
}

// Text-to-image uses different pixel thresholds and includes a 4K custom tier.
function seedreamV55TextToImageTier(
  p: Record<string, unknown>
): string | undefined {
  const size = p.image_size;
  if (size === undefined || size === "auto_2K") return "2K";
  if (size === "auto_1K" || size === "auto_1.5K" || size === "square_hd")
    return "1K";
  const custom = asObject(size);
  if (!custom) return undefined;
  const width = custom.width === undefined ? 512 : asNumber(custom.width);
  const height = custom.height === undefined ? 512 : asNumber(custom.height);
  if (
    width === undefined ||
    height === undefined ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 14142 ||
    height > 14142 ||
    width > height * 16 ||
    height > width * 16
  )
    return undefined;
  const area = width * height;
  if (area < SEEDREAM_V55_MIN_AREA || area > 8_294_400) return undefined;
  if (area <= 2_601_123) return "1K";
  return area <= 4_624_220 ? "2K" : "4K";
}

const seedreamV55Edit = (): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (p) => {
    if (seedreamV55Tier(p) === undefined) return undefined;
    if (seedreamV55Inputs(p) === undefined) return undefined;
    return seedreamV55Outputs(p);
  },
  extra: (p) => {
    const outputs = seedreamV55Outputs(p);
    const inputs = seedreamV55Inputs(p);
    if (
      outputs === undefined ||
      inputs === undefined ||
      seedreamV55Tier(p) === undefined
    ) {
      return undefined;
    }
    return outputs * inputs * SEEDREAM_V55_INPUT_USD;
  },
  warn: (p) => {
    const messages: string[] = [];
    if (seedreamV55Inputs(p) === undefined) {
      messages.push(
        `fal '${SEEDREAM_V55_EDIT}': image_urls must list at least one reference`
      );
    }
    if (p.num_images !== undefined && seedreamV55Outputs(p) === undefined) {
      messages.push(
        `fal '${SEEDREAM_V55_EDIT}': num_images must be an integer from 1 to 6`
      );
    }
    const size = p.image_size ?? "auto_2K";
    if (seedreamV55Tier(p) === undefined) {
      messages.push(
        typeof size === "string" && SEEDREAM_V55_PRESETS.has(size)
          ? `fal '${SEEDREAM_V55_EDIT}': image_size '${size}' is below the published minimum area of 921600 pixels, so its output tier is not priced`
          : `fal '${SEEDREAM_V55_EDIT}': image_size is not a priced 1K, 1.5K, 2K, or custom size`
      );
    }
    return messages;
  },
  select: [{ name: "image_size", pick: (p) => seedreamV55Tier(p) }],
  rates: { "1K": 0.03, "2K": 0.0405 },
  source: source(SEEDREAM_V55_EDIT, SEEDREAM_V55_AS_OF),
});

// Seedream 5.5 Layerize, card re-read 2026-12-05 (re-verified 2026-12-09).
// Each returned image (base image plus every separated layer) costs $0.03 at
// 1K/1.5K or $0.0405 at 2K, plus $0.012 once per request for the input image.
// Under default `auto`, base image area up to 2,610,000 pixels bills $0.03 and
// above bills $0.0405; ByteDance's auto rule keeps the source image's size on
// the same side of the split, so `inputWidth`/`inputHeight` select the rate up
// front. Constants are written literally here so edit-card edits cannot move
// this entry.
const SEEDREAM_V55_LAYERIZE = "bytedance/seedream/v5.5/layerize";

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function seedreamV55LayerizeCap(
  p: Record<string, unknown>
): number | undefined {
  const declared = p.max_images;
  if (declared === undefined) return 30;
  return typeof declared === "number" &&
    Number.isInteger(declared) &&
    declared >= 2 &&
    declared <= 100
    ? declared
    : undefined;
}

function seedreamV55LayerizeImages(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const limit = seedreamV55LayerizeCap(p);
  if (limit === undefined) return undefined;
  const count = hints?.outputImages;
  if (count === undefined) return limit;
  return isPositiveSafeInteger(count) && count <= limit ? count : undefined;
}

type SeedreamV55LayerizeTier =
  | { kind: "exact"; tier: "1K" | "2K" }
  | { kind: "bound" }
  | { kind: "invalid"; reason: string };

function seedreamV55LayerizeTier(
  p: Record<string, unknown>,
  hints?: CostHints
): SeedreamV55LayerizeTier {
  const size = p.image_size ?? "auto";
  if (size === "auto_1K" || size === "auto_1.5K") {
    return { kind: "exact", tier: "1K" };
  }
  if (size === "auto_2K") return { kind: "exact", tier: "2K" };
  if (size !== "auto") {
    return {
      kind: "invalid",
      reason: "image_size must be auto, auto_1K, auto_1.5K or auto_2K",
    };
  }
  const width = hints?.inputWidth;
  const height = hints?.inputHeight;
  if (width === undefined && height === undefined) return { kind: "bound" };
  if (!isPositiveSafeInteger(width) || !isPositiveSafeInteger(height)) {
    return {
      kind: "invalid",
      reason:
        "costHints.inputWidth and costHints.inputHeight must both be positive integers",
    };
  }
  return { kind: "exact", tier: width * height <= 2_610_000 ? "1K" : "2K" };
}

const seedreamV55Layerize = (): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: (p, hints) =>
    seedreamV55LayerizeTier(p, hints).kind === "invalid"
      ? undefined
      : seedreamV55LayerizeImages(p, hints),
  select: [
    {
      name: "image_size",
      required: true,
      pick: (p, hints) => {
        const tier = seedreamV55LayerizeTier(p, hints);
        if (tier.kind === "bound") return "2K";
        return tier.kind === "exact" ? tier.tier : undefined;
      },
    },
  ],
  rates: { "1K": 0.03, "2K": 0.0405 },
  extra: (p) => (typeof p.image_url === "string" ? 0.012 : undefined),
  warn: (p, hints) => {
    const messages: string[] = [];
    const limit = seedreamV55LayerizeCap(p);
    if (
      limit === undefined ||
      seedreamV55LayerizeImages(p, hints) === undefined
    ) {
      messages.push(
        `fal '${SEEDREAM_V55_LAYERIZE}': max_images must be an integer from 2 to 100, and costHints.outputImages a positive integer no greater than it`
      );
    } else if (hints?.outputImages === undefined) {
      messages.push(
        `fal '${SEEDREAM_V55_LAYERIZE}': bills each returned image, the base image included; without costHints.outputImages this estimate assumes max_images (${limit}), an upper bound`
      );
    }
    const tier = seedreamV55LayerizeTier(p, hints);
    if (tier.kind === "invalid") {
      messages.push(`fal '${SEEDREAM_V55_LAYERIZE}': ${tier.reason}`);
    }
    if (tier.kind === "bound") {
      messages.push(
        `fal '${SEEDREAM_V55_LAYERIZE}': image_size auto (the default) bills every image by the base image's area, $0.03 up to 2,610,000 pixels and $0.0405 above, and the base keeps the source image's size; without costHints.inputWidth and costHints.inputHeight (the source image's pixels) this estimate uses $0.0405, an upper bound`
      );
    }
    if (typeof p.image_url !== "string") {
      messages.push(`fal '${SEEDREAM_V55_LAYERIZE}': image_url is required`);
    }
    return messages;
  },
  source: source(SEEDREAM_V55_LAYERIZE, "2026-12-05"),
});

const SEEDANCE_2P5_RATES = {
  "480p": 0.0214 / 1000,
  "720p": 0.0214 / 1000,
  "1080p": 0.0234116 / 1000,
  "4k": SEEDANCE_4K_TOKEN_RATE,
};

// Seedance 2.6: the model card's rates per 1,000 tokens, read 2026-12-23. The
// pricing API lists the 720p rate as the unit price.
const SEEDANCE_2P6_RATES = {
  "720p": 0.0234 / 1000,
  "1080p": 0.0256 / 1000,
  "4k": 0.0104 / 1000,
};
// Seedance 2.6 Flash, from its own card. 1080p is the cheaper rate per token.
const SEEDANCE_2P6_FLASH_RATES = {
  "720p": 0.0094 / 1000,
  "1080p": 0.0084 / 1000,
};

function klingV4FlashVideo(operation: string): ModelPricing {
  return perSecondTiered(
    `kling/v4/flash/${operation}`,
    [resolutionTier("720p")],
    { "720p": 0.094 },
    numericSeconds(5),
    "2026-11-30"
  );
}

// The card bills each output image. Its four-image 2K edit example costs
// $0.255: four outputs at $0.063 plus one reference at $0.003.
function klingImageCountInRange(value: unknown, min: number, max: number) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
    ? value
    : undefined;
}

function klingV4ImageCount(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const { result_type = "single", num_images = 1, series_amount = 4 } = p;
  if (result_type === "single") return klingImageCountInRange(num_images, 1, 9);
  if (result_type !== "series") return undefined;
  if (series_amount === "auto") return hintedOutputImages(p, hints);
  return klingImageCountInRange(series_amount, 2, 10);
}

function klingV4ReferenceCharge({
  image_urls,
  elements,
}: Record<string, unknown>) {
  if (!Array.isArray(image_urls) || image_urls.length < 1) return undefined;
  const refs = elements ?? [];
  if (!Array.isArray(refs) || refs.length > 7) return undefined;
  const count = image_urls.length + refs.length;
  return count <= 10 ? count * 0.003 : undefined;
}

function klingV4Image(
  operation: "text-to-image" | "image-to-image"
): ModelPricing {
  const endpoint = `kling/v4/${operation}`;
  const edit = operation === "image-to-image";
  return {
    kind: "perUnit",
    unit: "images",
    units: klingV4ImageCount,
    select: [
      {
        name: "resolution",
        required: true,
        pick: ({ resolution = "2K" }) => asString(resolution),
      },
    ],
    rates: { "2K": 0.063, "4K": 0.094, "8K": 0.157 },
    ...(edit ? { extra: klingV4ReferenceCharge } : {}),
    warn: (p, hints) => {
      if (klingV4ImageCount(p, hints) === undefined) {
        if (p.result_type === "series" && p.series_amount === "auto") {
          return [
            `fal '${endpoint}': pass the returned image count as a positive integer in costHints.outputImages for an automatic series.`,
          ];
        }
        return [
          `fal '${endpoint}': result_type 'single' takes num_images from 1 to 9, and 'series' takes series_amount from 2 to 10 or 'auto'.`,
        ];
      }
      if (edit && klingV4ReferenceCharge(p) === undefined) {
        return [
          `fal '${endpoint}': supply 1-10 image_urls and up to 7 elements, with at most 10 references in total.`,
        ];
      }
      return [];
    },
    source: source(endpoint, "2026-12-04"),
  };
}

export const fal: Record<string, ModelPricing> = {
  // The recorded 100-step training run billed 100 units, confirmed as $0.43.
  // CostUnit has no steps member; each billed step counts as one generation.
  "blackforestlabs/flux-3/klein/base/trainer": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => Math.max(100, asNumber(p.steps) ?? 1000),
    select: [],
    rates: { "": 0.0043 },
    source: source("blackforestlabs/flux-3/klein/base/trainer", "2026-10-28"),
  },
  "blackforestlabs/flux-3/edit-image": flux3Image(
    "blackforestlabs/flux-3/edit-image"
  ),
  "blackforestlabs/flux-3/text-to-image": flux3Image(
    "blackforestlabs/flux-3/text-to-image"
  ),
  // FLUX 3.1 Image (Quality) bills one output by resolution alone; aspect
  // ratio and reference image count (up to 10) do not change the price
  // (read 2026-12-03; edit card verified 2026-12-04).
  "blackforestlabs/flux-3.1/edit-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [resolutionTier("1k")],
    rates: { "1k": 0.03, "2k": 0.06, "4k": 0.28 },
    source: source("blackforestlabs/flux-3.1/edit-image", "2026-12-04"),
  },
  "blackforestlabs/flux-3.1/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [resolutionTier("1k")],
    rates: { "1k": 0.03, "2k": 0.06, "4k": 0.28 },
    source: source("blackforestlabs/flux-3.1/text-to-image", "2026-12-03"),
  },
  // FLUX 3.1 Image (Fast) bills one output by resolution alone; aspect
  // ratio and reference image count (up to 10) do not change the price
  // (edit card verified 2026-12-04).
  "blackforestlabs/flux-3.1/fast/edit-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [resolutionTier("1k")],
    rates: { "1k": 0.015, "2k": 0.04, "4k": 0.11 },
    source: source("blackforestlabs/flux-3.1/fast/edit-image", "2026-12-04"),
  },
  "blackforestlabs/flux-3.1/fast/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [resolutionTier("1k")],
    rates: { "1k": 0.015, "2k": 0.04, "4k": 0.11 },
    source: source("blackforestlabs/flux-3.1/fast/text-to-image", "2026-12-04"),
  },
  "kling/v4/long-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "skill",
        required: true,
        pick: ({ skill = "webpage" }) =>
          skill === "webpage" || skill === "ecommerce" ? skill : undefined,
      },
      {
        name: "length",
        pick: ({ skill, length = "medium" }) =>
          skill === "ecommerce" ? asString(length) : undefined,
      },
      {
        name: "resolution",
        required: true,
        pick: ({ resolution = "1K" }) => asString(resolution),
      },
    ],
    rates: {
      "webpage|1K": 0.549,
      "webpage|2K": 0.596,
      "ecommerce|short|1K": 0.235,
      "ecommerce|short|2K": 0.282,
      "ecommerce|medium|1K": 0.47,
      "ecommerce|medium|2K": 0.549,
      "ecommerce|long|1K": 0.784,
      "ecommerce|long|2K": 0.862,
    },
    extra: ({ skill, image_urls, style_image_url, subject_image_url }) => {
      const webpageRefs = [style_image_url, subject_image_url].filter(
        (ref) => ref != null
      );
      if (skill === "ecommerce") {
        if (
          webpageRefs.length ||
          !Array.isArray(image_urls) ||
          image_urls.length < 1 ||
          image_urls.length > 3
        )
          return undefined;
        return image_urls.length * 0.003;
      }
      return image_urls == null ? webpageRefs.length * 0.003 : undefined;
    },
    source: source("kling/v4/long-image", "2026-12-04"),
  },
  "kling/v4/image-to-image": klingV4Image("image-to-image"),
  "kling/v4/text-to-image": klingV4Image("text-to-image"),
  "kling/v4/reference-to-video": klingV4Video("reference-to-video"),
  "kling/v4/flash/image-to-video": klingV4FlashVideo("image-to-video"),
  // Sand.ai MAGI-2 renders 1080p only, at $0.10 per output second with or
  // without the generated audio (card and pricing API, 2026-12-09). Duration
  // is an integer from 4 to 30 seconds, 5 by default.
  "sand-ai/magi-2/image-to-video": perSecond(
    "sand-ai/magi-2/image-to-video",
    0.1,
    numericSeconds(5),
    "2026-12-09"
  ),
  // Reference-to-video bills the same $0.10 per output second; the card and
  // the pricing API name no charge for reference images, videos or audio.
  "sand-ai/magi-2/reference-to-video": perSecond(
    "sand-ai/magi-2/reference-to-video",
    0.1,
    numericSeconds(5),
    "2026-12-09"
  ),
  // Text-to-video bills the same $0.10 per output second (card and pricing
  // API read on 2026-12-10).
  "sand-ai/magi-2/text-to-video": perSecond(
    "sand-ai/magi-2/text-to-video",
    0.1,
    numericSeconds(5),
    "2026-12-10"
  ),
  "kling/v4/flash/text-to-video": klingV4FlashVideo("text-to-video"),
  // The 3 s source-only recording quotes 6 seconds at the card rate. The
  // usage receipt represents the same charge as 4.0213 units at $0.094.
  "kling/v4/flash/video-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined || input > 20) return undefined;
      // With companion clips, the total input is no longer the source length.
      const sourceSeconds = klingV4HasVideoReference(p)
        ? hintSeconds(hints)
        : input;
      const output = p.duration == null ? sourceSeconds : asNumber(p.duration);
      return klingV4BilledSeconds(output, true, hints);
    },
    select: [resolutionTier("720p")],
    rates: { "720p": 0.063 },
    source: source("kling/v4/flash/video-to-video", "2026-11-30"),
    warn: (p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined || input > 20)
        return [
          "Provide costHints.inputDurationSeconds for the combined source, reference and element videos (up to 20 seconds).",
        ];
      if (
        p.duration == null &&
        klingV4HasVideoReference(p) &&
        hintSeconds(hints) === undefined
      )
        return [
          "Provide costHints.durationSeconds for the source video's length when the edit keeps its duration and includes other video inputs.",
        ];
      return [];
    },
  },
  "kling/v4/flash/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) =>
      klingV4BilledSeconds(
        numericSeconds(5)(p),
        klingV4HasVideoReference(p),
        hints
      ),
    select: [
      resolutionTier("720p"),
      {
        name: "video input",
        pick: (p) => (klingV4HasVideoReference(p) ? "video" : undefined),
      },
    ],
    rates: { "720p": 0.094, "720p|video": 0.063 },
    warn: (p, hints) =>
      klingV4HasVideoReference(p) && hintInputSeconds(hints) === undefined
        ? [
            "Provide costHints.inputDurationSeconds for the combined reference videos, including element videos.",
          ]
        : [],
    source: source("kling/v4/flash/reference-to-video", "2026-11-30"),
  },
  "kling/v4/image-to-video": klingV4Video("image-to-video"),
  "kling/v4/text-to-video": klingV4Video("text-to-video"),
  "kling/v4/video-to-video/edit": klingV4Video("video-to-video/edit"),
  "kling/v4.5-preview/reference-to-video": klingV4p5PreviewVideo(
    "reference-to-video",
    "2026-12-23"
  ),
  "kling/v4.5-preview/text-to-video": klingV4p5PreviewVideo(
    "text-to-video",
    "2026-12-25"
  ),
  "kling/v4.5-preview/image-to-video": klingV4p5PreviewVideo(
    "image-to-video",
    "2026-12-25"
  ),
  // HeyGen Video list rates, per second (cards read 2026-12-09). Text- and
  // image-to-video: $0.02 at 480p, $0.035 at 768p and $0.075 at 1080p and 2K.
  // Reference-to-video: $0.025, $0.05, $0.08 and $0.095. The 2026-11-04 cards
  // gave $0.02 at 480p and 768p and $0.06 above for all three. No reference
  // surcharge. GET /v1/models/pricing, and the model page's endpointBilling,
  // give one unit price, $0.02 a second, for all three. That is each T2V and
  // I2V card's 480p rate but not R2V's $0.025, and no free read says whether
  // R2V bills 1.25 units a second at 480p or the price list lags the card; the
  // table keeps the published card. The 5 s 480p recordings billed exactly 5
  // units, at the October promo's $0.01.
  "heygen/heygen-video/reference-to-video": perSecondTiered(
    "heygen/heygen-video/reference-to-video",
    [resolutionTier("768p")],
    { "480p": 0.025, "768p": 0.05, "1080p": 0.08, "2k": 0.095 },
    numericSeconds(5),
    heygenVideoAsOf
  ),
  "heygen/heygen-video/image-to-video": perSecondTiered(
    "heygen/heygen-video/image-to-video",
    [resolutionTier("768p")],
    { "480p": 0.02, "768p": 0.035, "1080p": 0.075, "2k": 0.075 },
    numericSeconds(5),
    heygenVideoAsOf
  ),
  "heygen/heygen-video/text-to-video": perSecondTiered(
    "heygen/heygen-video/text-to-video",
    [resolutionTier("768p")],
    { "480p": 0.02, "768p": 0.035, "1080p": 0.075, "2k": 0.075 },
    numericSeconds(5),
    heygenVideoAsOf
  ),
  // Ideogram Vector text-to-vector bills each generated SVG by quality: low
  // $0.13, medium $0.16, high $0.20, and high with reference images $0.32
  // (low and medium unchanged; card read 2026-10-23). The one-SVG low
  // recording billed 13 units at $0.01, and the usage read confirmed $0.13.
  "ideogram/vector/text-to-vector": {
    kind: "perUnit",
    unit: "images",
    units: imageCount,
    select: [
      {
        name: "quality",
        pick: (p) => {
          const quality = asString(p.quality) ?? "medium";
          const references = Array.isArray(p.image_urls)
            ? p.image_urls.length
            : 0;
          return quality === "high" && references > 0
            ? "high_with_references"
            : quality;
        },
      },
    ],
    rates: { low: 0.13, medium: 0.16, high: 0.2, high_with_references: 0.32 },
    source: source("ideogram/vector/text-to-vector", "2026-10-23"),
  },
  // Ideogram Vector image-to-vector bills $0.10 per generated SVG in both
  // modes (card read 2026-10-23); one request converts one image into one
  // SVG. The recording billed 10 units at $0.01, and the usage read confirmed
  // the card's $0.10.
  "ideogram/vector/image-to-vector": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [],
    rates: { "": 0.1 },
    source: source("ideogram/vector/image-to-vector", "2026-10-23"),
  },
  // HeyGen Voice Turbo's card bills $0.004 per 1,000 input characters, and
  // the request's text length is the unit count: the 41-character recording
  // billed 0.041 units. As with HeyGen Voice, the pricing API and the usage
  // read charged that call half the card ($0.002 per 1,000, cost_total
  // $0.000082) with no promotion published (2026-10-23); the card's list rate
  // stands.
  "heygen/heygen-voice/turbo": perCharacter(
    "heygen/heygen-voice/turbo",
    0.004 / 1_000,
    "2026-10-23"
  ),
  // HeyGen Voice's card bills $0.03 per 1,000 input characters, and the
  // request's text length is the unit count: the 41-character recording billed
  // 0.041 units. The pricing API and the usage read charged that call at $0.015
  // per 1,000 (cost_total $0.000615), half the card, with no promotion or end
  // date published (2026-10-23), so the card's list rate stands.
  "heygen/heygen-voice": perCharacter(
    "heygen/heygen-voice",
    0.03 / 1_000,
    "2026-10-23"
  ),
  // $0.30 per retextured model, PBR maps at no extra cost. The recording
  // billed 1 generation; usage confirmed the card's $0.30.
  "meshy/v6-lite/retexture": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.3 },
    source: source("meshy/v6-lite/retexture", "2026-10-16"),
  },
  // Bills each second of the INPUT audio at the resolution tier (default
  // 720p): $0.06 at 720p and $0.09 at 1080p, rounded up to whole seconds
  // with a 10-second minimum and a 6-minute maximum. The request carries the
  // audio only as a URL, so the caller declares its length through
  // costHints.durationSeconds, as for the LTX 2.5 audio-to-video tiers, and
  // an omitted hint fails closed. The recorded 12.0 s clip at 720p billed
  // x-fal-billable-units 12, $0.72, the card's price, though the returned
  // video ran 12.16 s.
  "pixverse/music-video/vibemv": perSecondTiered(
    "pixverse/music-video/vibemv",
    [resolutionTier("720p")],
    { "720p": 0.06, "1080p": 0.09 },
    (_p, hints) => {
      const seconds = hintSeconds(hints);
      return seconds === undefined
        ? undefined
        : Math.min(360, Math.max(10, Math.ceil(seconds)));
    },
    "2026-10-16"
  ),
  // PixVerse V7 text-to-video, card read 2026-12-15: $0.03552/$0.07104/
  // $0.14208/$0.2664 per second at 480p/720p/1080p/2k (default 720p), audio
  // included. The pricing API lists $0.00444 per unit, 8 units per 480p
  // second.
  "pixverse/v7/text-to-video": perSecondTiered(
    "pixverse/v7/text-to-video",
    [resolutionTier("720p")],
    { "480p": 0.03552, "720p": 0.07104, "1080p": 0.14208, "2k": 0.2664 },
    pixverseV7Seconds,
    "2026-12-15"
  ),
  // PixVerse V7 image-to-video, card read 2026-12-16: the same per-second
  // rates as text-to-video, audio included; the input image is free.
  "pixverse/v7/image-to-video": perSecondTiered(
    "pixverse/v7/image-to-video",
    [resolutionTier("720p")],
    { "480p": 0.03552, "720p": 0.07104, "1080p": 0.14208, "2k": 0.2664 },
    pixverseV7Seconds,
    "2026-12-16"
  ),
  // PixVerse V7 reference-to-video, card read 2026-12-16: the text-to-video
  // rates per billed second, audio included. Billed seconds are the output
  // plus the reference videos' combined length, rounded up to the next whole
  // second; reference images and audio are free. The card's example, 5 s out
  // with 5 s of reference video at 720p, is $0.7104.
  "pixverse/v7/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: pixverseV7ReferenceSeconds,
    warn: pixverseV7ReferenceWarn,
    select: [resolutionTier("720p")],
    rates: { "480p": 0.03552, "720p": 0.07104, "1080p": 0.14208, "2k": 0.2664 },
    source: source("pixverse/v7/reference-to-video", "2026-12-16"),
  },
  // Re-read 2026-12-24: both GET /v1/models/pricing (unit_price 0.04/s) and
  // the llms.txt card cut all three tiers by 50% ($0.04 at 480p, $0.08 at
  // 768p, $0.16 at 1080p; motion and audio don't change the price; 5 s at
  // 1080p is $0.80). The 2026-10-16 5 s 480p recording billed 5 units at the
  // old $0.08/s rate ($0.40).
  "pixelcut/looping-video": perSecondTiered(
    "pixelcut/looping-video",
    [resolutionTier("1080p")],
    { "480p": 0.04, "768p": 0.08, "1080p": 0.16 },
    numericSeconds(5),
    "2026-12-24"
  ),
  // Bills $0.0125 per minute of INPUT audio. The card rounds the length to
  // whole seconds, then up to whole minutes, with a one-minute minimum. The
  // request carries the audio only as a URL, so the caller declares its
  // length through costHints.durationSeconds, as for scribe-v2, and an
  // omitted hint fails closed. CostUnit has no minutes member, so the entry
  // prices the billed minutes as seconds (60 per minute) at the minute rate
  // over 60, as scribe-v2 does. fal counts the charge in minutes: the
  // recorded call sent 6.008 s of audio and billed x-fal-billable-units 1,
  // one minute, so the charge is $0.0125.
  "veed/clean-audio": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const seconds = hintSeconds(hints);
      return seconds === undefined
        ? undefined
        : 60 * Math.max(1, Math.ceil(Math.round(seconds) / 60));
    },
    warn: (_p, hints) =>
      hintSeconds(hints) === undefined
        ? [
            "fal 'veed/clean-audio': input audio duration is required; pass costHints.durationSeconds",
          ]
        : [],
    select: [],
    rates: { "": 0.0125 / 60 },
    source: source("veed/clean-audio", "2026-10-16"),
  },
  // Reference output duration can be requested explicitly, otherwise needs a hint.
  "fal-ai/kling-video/o3/pro/video-to-video/reference": perSecond(
    "fal-ai/kling-video/o3/pro/video-to-video/reference",
    0.168,
    (p, hints) =>
      p.duration == null
        ? hintedSeconds(p, hints)
        : typeof p.duration === "string" &&
            /^(?:[3-9]|1[0-5])$/.test(p.duration)
          ? Number(p.duration)
          : undefined,
    "2026-10-30"
  ),
  // Generated duration is not carried in the request: use costHints.durationSeconds.
  "fal-ai/kling-video/o3/pro/video-to-video/edit": perSecond(
    "fal-ai/kling-video/o3/pro/video-to-video/edit",
    0.168,
    hintedSeconds,
    "2026-10-30"
  ),
  // Pro 1080p: $0.112/s without audio, $0.14/s with audio.
  "fal-ai/kling-video/o3/pro/reference-to-video": perSecondTiered(
    "fal-ai/kling-video/o3/pro/reference-to-video",
    [
      {
        name: "generate_audio",
        pick: (p) =>
          typeof p.generate_audio === "boolean"
            ? String(p.generate_audio)
            : "false",
      },
    ],
    { false: 0.112, true: 0.14 },
    (p) =>
      Array.isArray(p.multi_prompt) && p.multi_prompt.length > 0
        ? undefined
        : klingSeconds(p),
    "2026-10-30"
  ),
  // Pro 1080p: $0.112/s without audio, $0.14/s with audio.
  "fal-ai/kling-video/o3/pro/image-to-video": perSecondTiered(
    "fal-ai/kling-video/o3/pro/image-to-video",
    [
      {
        name: "generate_audio",
        pick: (p) =>
          typeof p.generate_audio === "boolean"
            ? String(p.generate_audio)
            : "false",
      },
    ],
    { false: 0.112, true: 0.14 },
    (p) =>
      Array.isArray(p.multi_prompt) && p.multi_prompt.length > 0
        ? undefined
        : klingSeconds(p),
    "2026-10-30"
  ),
  // Pro 1080p: $0.112/s without audio, $0.14/s with audio.
  "fal-ai/kling-video/o3/pro/text-to-video": perSecondTiered(
    "fal-ai/kling-video/o3/pro/text-to-video",
    [
      {
        name: "generate_audio",
        pick: (p) =>
          typeof p.generate_audio === "boolean"
            ? String(p.generate_audio)
            : "false",
      },
    ],
    { false: 0.112, true: 0.14 },
    (p) =>
      Array.isArray(p.multi_prompt) && p.multi_prompt.length > 0
        ? undefined
        : klingSeconds(p),
    "2026-10-30"
  ),
  // Bills each requested second (duration, a digit string defaulting to "5")
  // at $0.084 with audio off and $0.112 with audio on; generate_audio
  // defaults to false here, unlike Kling v3. fal counts the charge in
  // seconds of $0.14: the recorded 3 s call with audio off billed 1.8 units
  // ($0.252, the card's price) although the file ran 3.042 s. multi_prompt
  // shots carry their own durations, which the card does not price, so a
  // payload with shots warns.
  "fal-ai/kling-video/o3/standard/image-to-video": perSecondTiered(
    "fal-ai/kling-video/o3/standard/image-to-video",
    [
      {
        name: "generate_audio",
        pick: (p) =>
          typeof p.generate_audio === "boolean"
            ? String(p.generate_audio)
            : "false",
      },
    ],
    { false: 0.084, true: 0.112 },
    (p) =>
      Array.isArray(p.multi_prompt) && p.multi_prompt.length > 0
        ? undefined
        : klingSeconds(p),
    "2026-10-15"
  ),
  // Bills the generated length, which no request field carries, so the entry
  // needs costHints.durationSeconds: the source converted to 24 fps and
  // trimmed to the closest 17n+5 frames (at least 56). The recorded 4 s,
  // 96-frame source came back as 90 frames and billed 3.75 units of $0.05 at
  // 480P ($0.1875).
  "minimax/h3-max/relight": perSecondTiered(
    "minimax/h3-max/relight",
    [resolutionTier("768P")],
    { "480P": 0.05, "768P": 0.08, "1080P": 0.16, "2K": 0.32 },
    hintedSeconds,
    "2026-10-15"
  ),
  // Bills the requested seconds (default 5) at the resolution tier (default
  // 720p); audio does not change the price. The recorded 3 s 540p call billed
  // 27 units of $0.0035 ($0.0945) although the file played 3.042 s. List
  // rates. Re-read 2026-11-16: the card now quotes the promotional per-second
  // prices ($0.0315/$0.0665/$0.084/$0.133/$0.273) and the pricing API still
  // reports $0.0035 per unit. The table keeps list rates through that
  // promotion, which ends 2026-11-30.
  "fal-ai/vidu/q4/reference-to-video": perSecondTiered(
    "fal-ai/vidu/q4/reference-to-video",
    [resolutionTier("720p")],
    { "540p": 0.045, "720p": 0.095, "1080p": 0.12, "2K": 0.19, "4K": 0.39 },
    numericSeconds(5),
    cardRereadAsOf
  ),
  // Bills the requested seconds (default 5) at the resolution tier (default
  // 720p): the recorded 3 s 540p call billed 27 units of $0.0035 ($0.0945)
  // although the file played 3.042 s. Same list-rate policy as
  // reference-to-video, re-read 2026-11-16, through 2026-11-30.
  "fal-ai/vidu/q4/image-to-video": perSecondTiered(
    "fal-ai/vidu/q4/image-to-video",
    [resolutionTier("720p")],
    { "540p": 0.045, "720p": 0.095, "1080p": 0.12, "2K": 0.19, "4K": 0.39 },
    numericSeconds(5),
    cardRereadAsOf
  ),
  // Lyrics-mode mureka-7.6 recorded 6 units; rates follow the model page's card,
  // read 2026-11-04 with the pricing API at $0.005 a unit ($0.03). They were $0.0075
  // a unit ($0.045) on 2026-10-15, confirmed then by the usage API.
  // Queue OpenAPI (2026-12-21, re-read 2026-12-23) adds num_outputs (integer
  // 1–3, default 1): "Each song is billed separately."
  "mureka/api/generate/song": {
    kind: "perUnit",
    unit: "generations",
    units: murekaOutputs,
    select: [
      { name: "model", pick: (p) => asString(p.model) ?? "mureka-9.5" },
      { name: "mode", pick: (p) => (p.lyrics != null ? "lyrics" : "prompt") },
    ],
    rates: {
      "mureka-7.6|lyrics": 0.03,
      "mureka-o2|lyrics": 0.045,
      "mureka-8|lyrics": 0.045,
      "mureka-9|lyrics": 0.045,
      "mureka-9.5|lyrics": 0.15,
      "mureka-7.6|prompt": 0.3,
      "mureka-o2|prompt": 0.3,
      "mureka-8|prompt": 0.3,
      "mureka-9|prompt": 0.3,
      "mureka-9.5|prompt": 0.5,
    },
    source: source("mureka/api/generate/song", learningPass1AsOf),
  },
  // Card, 2026-12-28: "Each song costs $0.15 when you provide lyrics or $0.50
  // when you provide only a prompt." The pricing API lists $0.005 a unit.
  "mureka/v9.6/generate/song": {
    kind: "perUnit",
    unit: "generations",
    units: murekaOutputs,
    select: [
      { name: "mode", pick: (p) => (p.lyrics != null ? "lyrics" : "prompt") },
    ],
    rates: { lyrics: 0.15, prompt: 0.5 },
    source: source("mureka/v9.6/generate/song", "2026-12-28"),
  },
  // Card, 2026-12-28: "Each track costs $0.15." The pricing API lists $0.005 a
  // unit.
  "mureka/v9.6/generate/instrumental": {
    kind: "perUnit",
    unit: "generations",
    units: murekaOutputs,
    select: [],
    rates: { "": 0.15 },
    source: source("mureka/v9.6/generate/instrumental", "2026-12-28"),
  },
  // Card and pricing API, 2026-11-04: $0.009 per request ($0.0135 on 2026-10-15).
  // The recorded call billed one unit.
  "mureka/api/generate/lyrics": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.009 },
    source: source("mureka/api/generate/lyrics", learningPass1AsOf),
  },
  // Card, pricing API and usage read: $0.03 per image, whatever the output
  // size; recorded billable units: 1.
  "fal-ai/marigold-v2": perImage("fal-ai/marigold-v2", 0.03, "2026-10-15"),
  // Card and pricing API: $0.03 per image; recorded billable units: 1.
  "bria/guided-remove-background": perImage(
    "bria/guided-remove-background",
    0.03,
    "2026-10-15"
  ),
  // Bria Fibo Edit 1.5 expand bills $0.04 per image. The card
  // reads $0.04 per image and the pricing API bills 0.04 USD per
  // image. The recorded call billed x-fal-billable-units 1, one
  // image, so the charge is $0.04.
  "bria/fibo-edit-1.5/expand": perImage(
    "bria/fibo-edit-1.5/expand",
    0.04,
    "2026-10-15"
  ),

  // Ray 3.2 image-to-video publishes one package: $0.15 for
  // 5s at 540p. Duration defaults to 5s and resolution to
  // 540p. The schema also allows 10s, but the card does not
  // price it. The recorded 5s call billed
  // x-fal-billable-units 5. At the pricing API's $0.03 per
  // unit that is $0.15, the 5s package. HDR, EXR, 720p, and
  // 1080p warn.
  "luma/agent/ray/v3.2/image-to-video": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [
      {
        name: "package",
        pick: (p) => {
          // The card publishes only the 540p 5s package. 10s, HDR,
          // EXR, 720p, and 1080p have no price on this page.
          if (p.hdr === true || p.exr_export === true) return undefined;
          const res = asString(p.resolution) ?? "540p";
          if (res !== "540p") return undefined;
          const d = asString(p.duration) ?? "5s";
          return d === "5s" ? "5s" : undefined;
        },
      },
    ],
    rates: { "5s": 0.15 },
    source: source("luma/agent/ray/v3.2/image-to-video", "2026-10-08"),
  },

  // Ray 3.2 video-to-video publishes two 540p packages:
  // $0.72 for 5s and $1.44 for 10s. Duration defaults to 5s
  // and resolution to 540p, so an omitted pair is $0.72.
  // The recorded 5s call billed x-fal-billable-units 24.
  // At the pricing API's $0.03 per unit that is $0.72, the
  // 5s package. HDR, EXR, 720p, and 1080p are higher tiers
  // with no published price, so those payloads warn.
  "luma/agent/ray/v3.2/video-to-video": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [
      {
        name: "package",
        pick: (p) => {
          // The card publishes only 540p packages. HDR, EXR, 720p,
          // and 1080p are named as higher tiers without a price.
          if (p.hdr === true || p.exr_export === true) return undefined;
          const res = asString(p.resolution) ?? "540p";
          if (res !== "540p") return undefined;
          const d = asString(p.duration) ?? "5s";
          return d === "5s" || d === "10s" ? d : undefined;
        },
      },
    ],
    rates: { "5s": 0.72, "10s": 1.44 },
    source: source("luma/agent/ray/v3.2/video-to-video", "2026-10-08"),
  },

  // Cosmos 3 Super image-to-video bills $0.05 per generated
  // second, rounded up. num_frames defaults to 189 and
  // frames_per_second to 24. Five frames at 24 fps is 0.208s
  // of video and rounds up to one second. The recorded call
  // billed x-fal-billable-units 1, so the charge is $0.05.
  // Agentic generation bills every candidate, which the card
  // does not count, so that flag warns instead of guessing.
  // Prompt expansion is not a separate published charge.
  "nvidia/cosmos-3-super/image-to-video": perSecond(
    "nvidia/cosmos-3-super/image-to-video",
    0.05,
    (p) => {
      // Agentic mode bills every candidate. The card does not publish
      // how many renders that loop performs, so the estimate warns.
      if (p.enable_agentic_generation === true) return undefined;
      const frames = asNumber(p.num_frames) ?? 189;
      const fps = asNumber(p.frames_per_second) ?? 24;
      if (!(fps > 0)) return undefined;
      return Math.ceil(frames / fps);
    },
    "2026-10-08"
  ),

  // Muse Image edit bills $0.01 per image, the same card as
  // text-to-image. num_images defaults to 1. The recorded call
  // billed x-fal-billable-units 1, one image, so the charge is
  // $0.01.
  "meta/muse-image/edit": perImage("meta/muse-image/edit", 0.01, "2026-10-08"),

  // Alibaba Qwen Image 3.5 edit. See qwenImage3p5Edit() for the 2026-12-31
  // card ($0.008 per input image + $0.012 up to 2,250,000 px or $0.024 above;
  // pricing API $0.004/unit). Omitted or null image_size fails closed. The
  // recorded 2-image portrait_4_3 (768x1024) call billed x-fal-billable-units
  // 7 ($0.028, moving the wallet from 7.216307409 to 7.188307409 USD).
  "alibaba/qwen-image-3.5/edit": qwenImage3p5Edit(),

  // Alibaba Qwen Image 3.5 text-to-image. See qwenImage3p5TextToImage() for
  // the 2026-12-31 card ($0.012 up to 2,250,000 px or $0.024 above; pricing
  // API $0.004/unit). Omitted image_size defaults to square_hd (1K); explicit
  // null fails closed. The recorded portrait_16_9 (576x1024) call billed
  // x-fal-billable-units 3 ($0.012, moving the wallet from 7.188307409 to
  // 7.176307409 USD).
  "alibaba/qwen-image-3.5/text-to-image": qwenImage3p5TextToImage(),

  // Krea 3 edit. See kreaV3Edit() for the 2026-12-18 per-image card ($0.03 at
  // 1K / $0.06 above 1K, +$0.02 / +$0.07 per reference, high +$0.02, ultra
  // +$0.20 + $0.06 output + $0.07 first 4 refs + $0.02 past 4). The 2026-10-29
  // recording (1024x1024 low with one cat1.jpg reference) billed under the old
  // $0.025/MP card (`x-fal-billable-units: 1.75`, $0.04375); the new card
  // prices it at $0.05 ($0.03 + $0.02).
  "krea/v3/edit": kreaV3Edit(),

  // Krea 3 text-to-image. See kreaV3TextToImage() for the 2026-12-18 per-image
  // card ($0.03 at 1K / $0.06 above 1K, high +$0.02). The 2026-12-18 recording
  // (1024x1024 high) billed `x-fal-billable-units: 2.0` ($0.05, confirmed by
  // wallet delta $0.050000000). The 2026-10-29 recording (1024x1024 low) billed
  // under the old $0.025/MP card (`x-fal-billable-units: 1.0`, $0.025).
  "krea/v3/text-to-image": kreaV3TextToImage(),

  // Muse Image text-to-image bills $0.01 per image. num_images
  // defaults to 1. The recorded call billed x-fal-billable-units
  // 1, one image, so the charge is $0.01.
  "meta/muse-image/text-to-image": perImage(
    "meta/muse-image/text-to-image",
    0.01,
    "2026-10-08"
  ),

  // Meta Muse Video 2 text-to-video list rate is $0.08 per generated second
  // at 720p (card read 2026-12-17: 5 s = $0.40, 10 s = $0.80; audio is
  // included and aspect ratio does not change the price). The model page
  // offers 50% off until 2027-01-01, and GET /v1/models/pricing reported the
  // discounted $0.04 per second on 2026-12-17. The recorded 4 s 720p call
  // billed x-fal-billable-units 4 at that $0.04 ($0.16 in v1/models/usage,
  // half of the $0.32 list price under the offer).
  "meta/muse-video-2/text-to-video": perSecondTiered(
    "meta/muse-video-2/text-to-video",
    [resolutionTier("720p")],
    { "720p": 0.08 },
    numericSeconds(5),
    "2026-12-17"
  ),

  // Meta Muse Video 2 image-to-video list rate is $0.08 per generated second
  // at 720p (card read 2026-12-17: 5 s = $0.40, 10 s = $0.80; audio is
  // included and aspect ratio does not change the price). The model page
  // offers 50% off until 2027-01-01, and GET /v1/models/pricing reported the
  // discounted $0.04 per second on 2026-12-17. The recorded 4 s 720p call
  // from cat1.jpg billed x-fal-billable-units 4 at that $0.04 ($0.16 in
  // v1/models/usage, half of the $0.32 list price under the offer).
  "meta/muse-video-2/image-to-video": perSecondTiered(
    "meta/muse-video-2/image-to-video",
    [resolutionTier("720p")],
    { "720p": 0.08 },
    numericSeconds(5),
    "2026-12-17"
  ),

  // Meta Muse Video 2 reference-to-video list rate is $0.08 per generated
  // second at 720p (card read 2026-12-17: 5 s = $0.40, 10 s = $0.80; audio is
  // included, aspect ratio does not change the price, and reference images and
  // audio are not billed). The model page offers 50% off until 2027-01-01, and
  // GET /v1/models/pricing reported the discounted $0.04 per second on
  // 2026-12-17. The recorded 4 s 720p call guided by cat1.jpg billed
  // x-fal-billable-units 4 at that $0.04 ($0.16 in v1/models/usage, half of
  // the $0.32 list price under the offer).
  "meta/muse-video-2/reference-to-video": perSecondTiered(
    "meta/muse-video-2/reference-to-video",
    [resolutionTier("720p")],
    { "720p": 0.08 },
    numericSeconds(5),
    "2026-12-17"
  ),

  // Muse Video 2 video-to-video, card read 2026-12-17: $0.08 per second of
  // input video processed plus $0.08 per second of video generated; several
  // input videos add their processed seconds. 720p is the only resolution,
  // and reference images and audio are not billed. The card's banner offers
  // 50% off until Jan 1 (2027-01-01), and GET /v1/models/pricing reported
  // the discounted $0.04 per second the same day, while the page billing
  // record keeps the $0.08 list. The recorded edit of a 5.00 s clip to a
  // 4 s, 1280x720 output billed x-fal-billable-units 9 (5 s in plus 4 s
  // out), $0.36 at the offer's $0.04 per the usage API; the list estimate is
  // $0.72.
  "meta/muse-video-2/video-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: museVideo2VideoToVideoSeconds,
    warn: museVideo2VideoToVideoWarn,
    select: [],
    rates: { "": 0.08 },
    source: source("meta/muse-video-2/video-to-video", "2026-12-17"),
  },

  // Muse Video 2 continue-video, card read 2026-12-17: $0.08 per second of
  // input video processed plus $0.08 per second of new video generated (the
  // card's example: a 5 s input and a 5 s new clip cost $0.80). Only the
  // input's last 30 s are sent. 720p is the only resolution, and reference
  // images and audio are not billed. The card's banner offers 50% off until
  // Jan 1 (2027-01-01), and GET /v1/models/pricing reported the discounted
  // $0.04 per second the same day, while the page billing record keeps the
  // $0.08 list.
  "meta/muse-video-2/continue-video": {
    kind: "perUnit",
    unit: "seconds",
    units: museVideo2ContinueVideoSeconds,
    warn: museVideo2ContinueVideoWarn,
    select: [],
    rates: { "": 0.08 },
    source: source("meta/muse-video-2/continue-video", "2026-12-17"),
  },

  // ElevenLabs Music v2 (music_v2) bills $0.60 per output minute,
  // rounded up (card and pricing API read on 2026-12-11 and
  // 2026-12-13, unit "minutes"). The length is music_length_ms with a
  // prompt, or the sum of the composition_plan chunks' duration_ms;
  // with neither, the model picks the length, so the estimate warns
  // instead of guessing. The recorded 3000 ms call returned a 6.02 s
  // MP3 and billed x-fal-billable-units 1, one rounded minute, so the
  // charge is $0.60.
  "elevenlabs/music/v2": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => {
      const ms = asNumber(p.music_length_ms) ?? compositionPlanChunksMs(p);
      return ms === undefined ? undefined : Math.ceil(ms / 60_000);
    },
    select: [],
    rates: { "": 0.6 },
    source: source("elevenlabs/music/v2", "2026-12-11"),
  },

  // ElevenLabs Music v2.5 bills $0.60 per output minute, rounded
  // up. music_length_ms is optional; an omitted length is chosen
  // by the model, so the estimate warns instead of guessing. The
  // recorded 3000 ms call billed x-fal-billable-units 1, one
  // rounded minute, so the charge is $0.60.
  "elevenlabs/music/v2.5": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => {
      const ms = asNumber(p.music_length_ms);
      return ms === undefined ? undefined : Math.ceil(ms / 60_000);
    },
    select: [],
    rates: { "": 0.6 },
    source: source("elevenlabs/music/v2.5", "2026-10-08"),
  },

  // ElevenLabs Music (v1, music_v1) bills $0.60 per output minute,
  // rounded up (card and pricing API read on 2026-12-11 and
  // 2026-12-13, unit "minutes"). The length is music_length_ms with a
  // prompt, or the sum of the composition_plan sections' duration_ms
  // (the card says the plan's total is always kept); with neither,
  // the model picks the length, so the estimate warns instead of
  // guessing. The recorded 3000 ms call returned a 3.06 s MP3 and
  // billed x-fal-billable-units 1, one rounded minute, so the charge
  // is $0.60.
  "fal-ai/elevenlabs/music": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => {
      const ms = asNumber(p.music_length_ms) ?? compositionPlanMs(p);
      return ms === undefined ? undefined : Math.ceil(ms / 60_000);
    },
    select: [],
    rates: { "": 0.6 },
    source: source("fal-ai/elevenlabs/music", "2026-12-11"),
  },

  // Bria Fibo Gen 1.5 text-to-image bills $0.04 per image. The
  // model page has no price card; the pricing API bills 0.04
  // USD per image. Resolution defaults to 1MP. The recorded
  // call billed x-fal-billable-units 1, one image, so the
  // charge is $0.04.
  "bria/fibo-gen-1.5/text-to-image": perImage(
    "bria/fibo-gen-1.5/text-to-image",
    0.04,
    "2026-10-08"
  ),

  // Fibo 2 edit returns one image at $0.04 per image.
  "bria/fibo-2/edit": perImage("bria/fibo-2/edit", 0.04, "2026-10-21"),

  // Fibo 2 generate returns one image at $0.04 per image.
  "bria/fibo-2/generate": perImage("bria/fibo-2/generate", 0.04, "2026-10-21"),

  // Bria Fibo Edit 1.5 edit bills $0.04 per image. The model
  // page has no price card; the pricing API bills 0.04 USD per
  // image. The recorded call billed x-fal-billable-units 1, one
  // image, so the charge is $0.04.
  "bria/fibo-edit-1.5/edit": perImage(
    "bria/fibo-edit-1.5/edit",
    0.04,
    "2026-10-08"
  ),

  // FLUX 3 edit-video bills $0.03 per second of generated 720p
  // video. The schema has no duration; length follows the input,
  // so the estimate uses costHints.durationSeconds. The example
  // source's movie header is 10.042 s. The recorded call billed
  // x-fal-billable-units 10, so the charge is $0.30.
  "blackforestlabs/flux-3/edit-video": perSecond(
    "blackforestlabs/flux-3/edit-video",
    0.03,
    hintedSeconds,
    "2026-10-08"
  ),

  // Happy Horse 1.1 text-to-video bills $0.14/s at 720p and $0.18/s
  // at 1080p, the same card as the reference leaf. Resolution
  // defaults to 1080p and duration to 5. The recorded 3 s 720p
  // call billed x-fal-billable-units 3, the requested seconds, so
  // the charge is $0.42.
  "alibaba/happy-horse/v1.1/text-to-video": perSecondTiered(
    "alibaba/happy-horse/v1.1/text-to-video",
    [resolutionTier("1080p")],
    { "720p": 0.14, "1080p": 0.18 },
    numericSeconds(5),
    "2026-10-08"
  ),

  // Happy Horse 1.1 image-to-video bills $0.14/s at 720p and
  // $0.18/s at 1080p, the same card as the reference leaf.
  // Resolution defaults to 1080p and duration to 5. The recorded 3 s
  // 720p call billed x-fal-billable-units 3, the requested seconds,
  // so the charge is $0.42.
  "alibaba/happy-horse/v1.1/image-to-video": perSecondTiered(
    "alibaba/happy-horse/v1.1/image-to-video",
    [resolutionTier("1080p")],
    { "720p": 0.14, "1080p": 0.18 },
    numericSeconds(5),
    "2026-10-08"
  ),

  // Happy Horse 1.1 reference-to-video bills $0.14/s at 720p and
  // $0.18/s at 1080p. Resolution defaults to 1080p and duration to
  // 5. The recorded 3 s 720p call billed x-fal-billable-units 3, the
  // requested seconds, so the charge is $0.42.
  "alibaba/happy-horse/v1.1/reference-to-video": perSecondTiered(
    "alibaba/happy-horse/v1.1/reference-to-video",
    [resolutionTier("1080p")],
    { "720p": 0.14, "1080p": 0.18 },
    numericSeconds(5),
    "2026-10-08"
  ),

  // Happy Horse video edit bills $0.14 per input second plus $0.14 per
  // output second at 720p, and $0.28 each at 1080p, its default (card read
  // 2026-10-31). The recorded edit of a 3 s source at 720p billed
  // x-fal-billable-units 6, three seconds in and three out, $0.84.
  "alibaba/happy-horse/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: happyHorseEditSeconds,
    warn: happyHorseEditWarn,
    select: [resolutionTier("1080p")],
    rates: { "720p": 0.14, "1080p": 0.28 },
    source: source("alibaba/happy-horse/video-edit", "2026-10-31"),
  },

  // Happy Horse text-to-video bills $0.14/s at 720p and $0.28/s at 1080p
  // (card read 2026-10-31). Resolution defaults to 1080p and duration to 5.
  // The recorded 3 s 720p call billed x-fal-billable-units 3, the requested
  // seconds, so the charge is $0.42.
  "alibaba/happy-horse/text-to-video": perSecondTiered(
    "alibaba/happy-horse/text-to-video",
    [resolutionTier("1080p")],
    { "720p": 0.14, "1080p": 0.28 },
    numericSeconds(5),
    "2026-10-31"
  ),

  // Happy Horse image-to-video bills $0.14/s at 720p and $0.28/s at 1080p,
  // the same card as text-to-video. The recorded 3 s 720p call billed
  // x-fal-billable-units 3, the requested seconds, so the charge is $0.42.
  "alibaba/happy-horse/image-to-video": perSecondTiered(
    "alibaba/happy-horse/image-to-video",
    [resolutionTier("1080p")],
    { "720p": 0.14, "1080p": 0.28 },
    numericSeconds(5),
    "2026-10-31"
  ),

  // Happy Horse reference-to-video bills $0.14/s at 720p and $0.28/s at
  // 1080p, the same card as text-to-video. The recorded 3 s 720p call with
  // one reference billed x-fal-billable-units 3, the requested seconds, so
  // the charge is $0.42.
  "alibaba/happy-horse/reference-to-video": perSecondTiered(
    "alibaba/happy-horse/reference-to-video",
    [resolutionTier("1080p")],
    { "720p": 0.14, "1080p": 0.28 },
    numericSeconds(5),
    "2026-10-31"
  ),

  // Qwen Audio 3 bills $0.05 per 1,000 input characters (pricing API
  // unit "1000 characters"; the card is blank). The request's text
  // length is the unit count. The recorded one-character call billed
  // x-fal-billable-units 0.001, one thousandth of that unit, $0.00005.
  "alibaba/qwen-audio-3-tts": perCharacter(
    "alibaba/qwen-audio-3-tts",
    0.05 / 1_000,
    "2026-10-08"
  ),

  // Qwen-Audio-3.1-TTS Plus bills $0.03 per 1,000 input characters (card and
  // pricing API read on 2026-12-11, unit "1000 characters"). The recorded
  // 6-character call ("Hello.") billed x-fal-billable-units 0.006, $0.00018,
  // moving the wallet from 7.625056937 to 7.624876937 USD.
  "alibaba/qwen-audio-3.1-tts/plus": perCharacter(
    "alibaba/qwen-audio-3.1-tts/plus",
    0.03 / 1_000,
    "2026-12-11"
  ),

  // Kling v3 Turbo Pro image-to-video bills $0.14 per second at 720p,
  // the same card rate as the text-to-video leaf. Duration is a digit
  // string defaulting to "5". The recorded 3 s call billed
  // x-fal-billable-units 3, the requested seconds, so the charge is
  // $0.42.
  "fal-ai/kling-video/v3/turbo/pro/image-to-video": perSecond(
    "fal-ai/kling-video/v3/turbo/pro/image-to-video",
    0.14,
    klingSeconds,
    "2026-10-08"
  ),

  // Kling v3 Turbo Pro bills $0.14 per second at 720p. Duration is a
  // digit string defaulting to "5", and the card has no audio toggle.
  // The recorded 3 s call billed x-fal-billable-units 3, the requested
  // seconds, so the charge is $0.42.
  "fal-ai/kling-video/v3/turbo/pro/text-to-video": perSecond(
    "fal-ai/kling-video/v3/turbo/pro/text-to-video",
    0.14,
    klingSeconds,
    "2026-10-08"
  ),

  // Kling v3 Turbo Standard image-to-video bills $0.112 per second at
  // 720p, the same card rate as the text-to-video leaf. Duration is a
  // digit string defaulting to "5". The recorded 3 s call billed
  // x-fal-billable-units 3, the requested seconds, so the charge is
  // $0.336.
  "fal-ai/kling-video/v3/turbo/standard/image-to-video": perSecond(
    "fal-ai/kling-video/v3/turbo/standard/image-to-video",
    0.112,
    klingSeconds,
    "2026-10-08"
  ),

  // Kling v3 Turbo Standard bills $0.112 per second at 720p. Duration
  // is a digit string defaulting to "5", and the card has no audio
  // toggle. The recorded 3 s call billed x-fal-billable-units 3, the
  // requested seconds (pricing API: 0.112 USD per second), so the
  // charge is $0.336. fal does not count this charge in cents.
  "fal-ai/kling-video/v3/turbo/standard/text-to-video": perSecond(
    "fal-ai/kling-video/v3/turbo/standard/text-to-video",
    0.112,
    klingSeconds,
    "2026-10-08"
  ),

  // Bills each second of the INPUT audio (2 to 20 s on the fast tier) at
  // one rate. The request carries the audio only as a URL, so the caller
  // declares its length through costHints.durationSeconds, as for
  // scribe-v2, and an omitted hint fails closed. fal counts the charge in
  // cents: the recorded call sent 3.28 s of audio and billed 42.64 units at
  // $0.01, $0.4264, the card's price for 3.28 s, though the returned clip
  // ran 3.04 s.
  "lightricks/ltx-2.5/audio-to-video/fast": perSecond(
    "lightricks/ltx-2.5/audio-to-video/fast",
    0.13,
    hintedSeconds,
    "2026-10-08"
  ),

  // Bills each second of the INPUT audio (2 to 10 s on the pro tier) at one
  // rate. The request carries the audio only as a URL, so the caller
  // declares its length through costHints.durationSeconds, as for
  // scribe-v2, and an omitted hint fails closed. fal counts the charge in
  // cents: the recorded call sent 3.28 s of audio and billed 55.76 units at
  // $0.01, $0.5576, the card's price for 3.28 s, though the returned clip
  // ran 3.04 s.
  "lightricks/ltx-2.5/audio-to-video/pro": perSecond(
    "lightricks/ltx-2.5/audio-to-video/pro",
    0.17,
    hintedSeconds,
    "2026-10-08"
  ),

  // Bills the requested seconds at the resolution tier (default 1080p); the
  // pro tier runs 6 to 10 seconds at 720p or 1080p. fal counts the charge
  // in cents: the recorded 6 s 720p call billed 72 units at $0.01, $0.72,
  // the card's price for six seconds at 720p, though the returned clip ran
  // 6.12 s.
  "lightricks/ltx-2.5/text-to-video/pro": perSecondTiered(
    "lightricks/ltx-2.5/text-to-video/pro",
    [resolutionTier("1080p")],
    { "720p": 0.12, "1080p": 0.17 },
    ltx2p5Seconds,
    "2026-10-08"
  ),

  // Bills the requested seconds at the resolution tier (default 1080p); the
  // card's 4K is the 2160p tier. fal counts the charge in cents: the
  // recorded 6 s 720p call billed 54 units at $0.01, $0.54, the card's
  // price for six seconds at 720p, though the returned clip ran 6.12 s.
  "lightricks/ltx-2.5/text-to-video/fast": perSecondTiered(
    "lightricks/ltx-2.5/text-to-video/fast",
    [resolutionTier("1080p")],
    { "720p": 0.09, "1080p": 0.13, "1440p": 0.19, "2160p": 0.3 },
    ltx2p5Seconds,
    "2026-10-08"
  ),

  // Bills the requested seconds (default 6) at the resolution tier (default
  // 720p), plus $0.01 for the one input image. fal counts the charge in
  // cents: the recorded 1 s 480p call billed 9 units at $0.01, $0.09, the
  // card's $0.08 for one second at 480p plus its $0.01 per image.
  "xai/grok-imagine-video/v1.5/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: numericSeconds(6),
    select: [resolutionTier("720p")],
    rates: { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    extra: () => 0.01,
    source: source("xai/grok-imagine-video/v1.5/image-to-video", "2026-10-08"),
  },

  // Bills the requested seconds (default 6) at the resolution tier (default
  // 720p). fal counts the charge in cents: the recorded 1 s 480p call billed
  // 8 units at $0.01, $0.08, the card's price for one second at 480p.
  "xai/grok-imagine-video/v1.5/text-to-video": perSecondTiered(
    "xai/grok-imagine-video/v1.5/text-to-video",
    [resolutionTier("720p")],
    { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    numericSeconds(6),
    "2026-10-08"
  ),

  // Card read 2026-10-29: $0.08/s at 480p and $0.14/s at 720p, plus $0.01
  // per reference image (1-7). OpenAPI defaults duration to 8 and resolution
  // to 480p. GET /v1/models/pricing reports seconds at $0.01, the cent
  // quantum, which matches no card tier. A missing image list fails closed.
  "xai/grok-imagine-video/v1.5/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: numericSeconds(8),
    select: [resolutionTier("480p")],
    rates: { "480p": 0.08, "720p": 0.14 },
    extra: (p) => {
      const images = p.reference_image_urls;
      return Array.isArray(images) ? images.length * 0.01 : undefined;
    },
    source: source(
      "xai/grok-imagine-video/v1.5/reference-to-video",
      videoCardAsOf
    ),
  },

  // Standard rates from 2026-11-16 (card re-read that day; the 30% promotion
  // through 2026-11-15 has ended): $0.025/$0.04/$0.08 at 480P/768P/1080P.
  // The page's endpointBilling.price is the 480P floor, $0.025. GET
  // /v1/models/pricing the same day returns $0.01875/s, 25% under that floor.
  // fal documents that this authenticated call can apply an account discount,
  // and that figure is not on the card, so the table keeps the published
  // rates. The recorded 0.92 s 480P call billed 0.92 units at the promotion.
  // Default resolution is 768P and default duration is 5. Turbo siblings whose
  // cards were not this promotion (extend-video's 2K tier) stay on their own
  // rates.
  "minimax/h3-max-turbo/text-to-video": perSecondTiered(
    "minimax/h3-max-turbo/text-to-video",
    [resolutionTier("768P")],
    { "480P": 0.025, "768P": 0.04, "1080P": 0.08 },
    numericSeconds(5),
    cardRereadAsOf
  ),
  "minimax/h3-max-turbo/image-to-video": perSecondTiered(
    "minimax/h3-max-turbo/image-to-video",
    [resolutionTier("768P")],
    { "480P": 0.025, "768P": 0.04, "1080P": 0.08 },
    numericSeconds(5),
    cardRereadAsOf
  ),

  // Bills the requested seconds (default 5) at the resolution tier (default
  // 480P): the recorded 0.92 s 480P call billed 0.92 units at the promotion.
  // Standard rates from 2026-11-16, as text-to-video below: $0.05/$0.08/$0.16.
  "minimax/h3-max/camera-controls": perSecondTiered(
    "minimax/h3-max/camera-controls",
    [resolutionTier("480P")],
    { "480P": 0.05, "768P": 0.08, "1080P": 0.16 },
    numericSeconds(5),
    cardRereadAsOf
  ),

  // Standard rates from 2026-11-16 (card re-read that day; the 30% promotion
  // through 2026-11-15 has ended): $0.05/$0.08/$0.16 at 480P/768P/1080P.
  // The page's endpointBilling.price is the 480P floor, $0.05. GET
  // /v1/models/pricing the same day returns $0.0375/s, 25% under that floor.
  // fal documents that this authenticated call can apply an account discount,
  // and that figure is not on the card, so the table keeps the published
  // rates. The recorded 0.92 s 480P call billed 0.92 units at the promotion.
  // Default resolution is 768P and default duration is 5. Other H3 Max leaves
  // are outside this sweep.
  "minimax/h3-max/text-to-video": perSecondTiered(
    "minimax/h3-max/text-to-video",
    [resolutionTier("768P")],
    { "480P": 0.05, "768P": 0.08, "1080P": 0.16 },
    numericSeconds(5),
    cardRereadAsOf
  ),
  "minimax/h3-max/image-to-video": perSecondTiered(
    "minimax/h3-max/image-to-video",
    [resolutionTier("768P")],
    { "480P": 0.05, "768P": 0.08, "1080P": 0.16 },
    numericSeconds(5),
    cardRereadAsOf
  ),

  // Card read 2026-10-29: $0.05/$0.06/$0.13/$0.16 per second at
  // 480P/768P/2K/4K. OpenAPI defaults duration to 5 and resolution to 2K.
  // GET /v1/models/pricing reports seconds at $0.05, the 480P floor.
  "minimax/h3/text-to-video": perSecondTiered(
    "minimax/h3/text-to-video",
    [resolutionTier("2K")],
    { "480P": 0.05, "768P": 0.06, "2K": 0.13, "4K": 0.16 },
    numericSeconds(5),
    videoCardAsOf
  ),
  // llms.txt, 2026-10-29: $0.0625/s at 480P, $0.075/s at 768P,
  // $0.1625/s at 2K (the default), $0.20/s at 4K. Duration defaults to 5.
  "minimax/h3/text-to-video/lora": perSecondTiered(
    "minimax/h3/text-to-video/lora",
    [resolutionTier("2K")],
    { "480P": 0.0625, "768P": 0.075, "2K": 0.1625, "4K": 0.2 },
    numericSeconds(5),
    videoCardAsOf
  ),
  // llms.txt, 2026-10-29: same per-second rates as text-to-video/lora.
  "minimax/h3/image-to-video/lora": perSecondTiered(
    "minimax/h3/image-to-video/lora",
    [resolutionTier("2K")],
    { "480P": 0.0625, "768P": 0.075, "2K": 0.1625, "4K": 0.2 },
    numericSeconds(5),
    videoCardAsOf
  ),
  // llms.txt, 2026-10-30: same per-second rates as text-to-video/lora.
  "minimax/h3/reference-to-video/lora": perSecondTiered(
    "minimax/h3/reference-to-video/lora",
    [resolutionTier("2K")],
    { "480P": 0.0625, "768P": 0.075, "2K": 0.1625, "4K": 0.2 },
    numericSeconds(5),
    videoCardAsOf
  ),
  "minimax/h3/image-to-video": perSecondTiered(
    "minimax/h3/image-to-video",
    [resolutionTier("2K")],
    { "480P": 0.05, "768P": 0.06, "2K": 0.13, "4K": 0.16 },
    numericSeconds(5),
    videoCardAsOf
  ),
  // Same second rates. The first five reference images are free and each
  // further image is $0.08. An omitted image list is zero images.
  "minimax/h3/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: numericSeconds(5),
    select: [resolutionTier("2K")],
    rates: { "480P": 0.05, "768P": 0.06, "2K": 0.13, "4K": 0.16 },
    extra: (p) => {
      const images = p.reference_image_urls;
      if (images === undefined) return 0;
      if (!Array.isArray(images)) return undefined;
      return Math.max(0, images.length - 5) * 0.08;
    },
    source: source("minimax/h3/reference-to-video", videoCardAsOf),
  },
  // Card, 2026-11-04: max(100, number_of_steps) step units at $0.005 per step,
  // and requests under 100 steps are floored to $0.50. number_of_steps defaults
  // to 2000 ($10). The steps=1 recording billed 100 steps ($0.50 on the usage
  // API). CostUnit has no steps member; each billed step is a generation.
  "minimax/h3/t2v/trainer": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => Math.max(100, asNumber(p.number_of_steps) ?? 2000),
    select: [],
    rates: { "": 0.005 },
    source: source("minimax/h3/t2v/trainer", learningPass1AsOf),
  },
  // Card and pricing API, 2026-10-29: $0.01 per step. number_of_steps
  // is 1–15000 and defaults to 2000 ($20). The steps=1 recording billed
  // 100 steps ($1.00 on the usage API). Fal trainers floor at 100 units.
  // CostUnit has no steps member; each billed step is a generation.
  "minimax/h3/i2v/trainer": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => Math.max(100, asNumber(p.number_of_steps) ?? 2000),
    select: [],
    rates: { "": 0.01 },
    source: source("minimax/h3/i2v/trainer", videoCardAsOf),
  },
  // Card and pricing API, 2026-10-29: $0.01 per step. number_of_steps
  // is 1–15000 and defaults to 2000 ($20). The steps=1 recording billed
  // 100 steps ($1.00 on the usage API). Fal trainers floor at 100 units.
  // CostUnit has no steps member; each billed step is a generation.
  "minimax/h3/flf2v/trainer": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => Math.max(100, asNumber(p.number_of_steps) ?? 2000),
    select: [],
    rates: { "": 0.01 },
    source: source("minimax/h3/flf2v/trainer", videoCardAsOf),
  },
  // Card and pricing API, 2026-10-29: $0.015 per step. number_of_steps
  // is 1–15000 and defaults to 2000 ($30). The steps=1 recording billed
  // 100 steps ($1.50 on the usage API). Fal trainers floor at 100
  // units. CostUnit has no steps member; each billed step is a generation.
  "minimax/h3/ref2va/trainer": {
    kind: "perUnit",
    unit: "generations",
    units: (p) => Math.max(100, asNumber(p.number_of_steps) ?? 2000),
    select: [],
    rates: { "": 0.015 },
    source: source("minimax/h3/ref2va/trainer", videoCardAsOf),
  },

  "bria/fibo-edit-1.5/product-holding": perImage(
    "bria/fibo-edit-1.5/product-holding",
    0.04,
    "2026-10-05"
  ),

  "bria/fibo-edit-1.5/virtual-try-on": perImage(
    "bria/fibo-edit-1.5/virtual-try-on",
    0.04,
    "2026-10-05"
  ),

  "google/lyria-3.5": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.1 },
    source: source("google/lyria-3.5", "2026-10-05"),
  },

  // Google Lyria 4 bills a flat $0.10 per generated track, "regardless of
  // duration or file format" (card and pricing API read on 2026-12-30, unit
  // "audios"). One request returns one track. The recorded call billed
  // x-fal-billable-units 1, $0.10, moving the wallet from 7.316307409 to
  // 7.216307409 USD.
  "google/lyria-4": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.1 },
    source: source("google/lyria-4", "2026-12-30"),
  },

  // Google Lyria 3 Pro bills a flat $0.08 per generated audio (card and
  // pricing API read on 2026-12-11 and 2026-12-12, unit "audios"). The
  // recorded call ({ prompt: "Calm solo piano instrumental" }) billed
  // x-fal-billable-units 1, $0.08, moving the wallet from 7.624876937 to
  // 7.544876937 USD.
  "fal-ai/lyria3/pro": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.08 },
    source: source("fal-ai/lyria3/pro", "2026-12-11"),
  },

  // MiniMax Music 2.5+ bills a flat $0.15 per generated audio (card and
  // pricing API read on 2026-12-11 and 2026-12-13, unit "audios"). The
  // recorded call ({ prompt: "Calm solo piano instrumental",
  // is_instrumental: true }) returned a 152.35 s vocal-free solo piano MP3
  // and billed x-fal-billable-units 1, $0.15, moving the wallet from
  // 6.344876937 to 6.194876937 USD.
  "fal-ai/minimax-music/v2.5": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.15 },
    source: source("fal-ai/minimax-music/v2.5", "2026-12-11"),
  },

  "meshy/v7.1/multi-image-to-3d": meshyV71(
    "meshy/v7.1/multi-image-to-3d",
    "2026-10-05"
  ),

  "meshy/v7.1/image-to-3d": meshyV71("meshy/v7.1/image-to-3d", "2026-10-05"),

  "meshy/v7.1/text-to-3d": meshyV71("meshy/v7.1/text-to-3d", "2026-10-05"),

  "recraft/v4.1/flash/text-to-image": perImage(
    "recraft/v4.1/flash/text-to-image",
    0.007,
    "2026-10-05"
  ),

  "tripo3d/p2/image-to-3d": tripoP2("tripo3d/p2/image-to-3d", "2026-10-05"),

  "tripo3d/p2/text-to-3d": tripoP2("tripo3d/p2/text-to-3d", "2026-10-05"),

  "bytedance/seedream/v5.5/edit": seedreamV55Edit(),

  "bytedance/seedream/v5.5/layerize": seedreamV55Layerize(),

  "bytedance/seedream/v5.5/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: seedreamV55Outputs,
    warn: (p) =>
      seedreamV55Outputs(p) === undefined
        ? ["Seedream 5.5 requires num_images to be an integer from 1 to 6"]
        : [],
    select: [
      { name: "image_size", required: true, pick: seedreamV55TextToImageTier },
    ],
    rates: { "1K": 0.03, "2K": 0.0525, "4K": 0.1185 },
    source: source("bytedance/seedream/v5.5/text-to-image", "2026-12-04"),
  },

  "bytedance/seedream/v5/flash/text-to-image": perImage(
    "bytedance/seedream/v5/flash/text-to-image",
    0.027,
    "2026-10-05"
  ),

  "bytedance/seedream/v5/flash/edit": perImage(
    "bytedance/seedream/v5/flash/edit",
    0.027,
    "2026-10-05"
  ),

  "bytedance/seedream/v5/flash/layerize": perOutputImage(
    "bytedance/seedream/v5/flash/layerize",
    0.027,
    "2026-10-05"
  ),

  "google/gemini-3.8-flash-lite-tts": perSpokenCharacter(
    "google/gemini-3.8-flash-lite-tts",
    3e-5,
    "2026-10-05"
  ),

  "google/gemini-3.8-flash-tts": perSpokenCharacter(
    "google/gemini-3.8-flash-tts",
    4.5e-5,
    "2026-10-05"
  ),

  "elevenlabs/tts/eleven-v4": perCharacter(
    "elevenlabs/tts/eleven-v4",
    8e-5,
    "2026-10-05"
  ),

  "elevenlabs/tts/eleven-v4-turbo": perCharacter(
    "elevenlabs/tts/eleven-v4-turbo",
    4e-5,
    "2026-10-05"
  ),

  "ideogram/v4.5": {
    kind: "perUnit",
    unit: "images",
    units: imageCount,
    select: [{ name: "quality", pick: (p) => asString(p.quality) ?? "medium" }],
    rates: { low: 0.03, medium: 0.06, high: 0.1 },
    source: source("ideogram/v4.5", "2026-11-27"),
  },

  "ideogram/v4.5/edit": {
    kind: "perUnit",
    unit: "images",
    units: imageCount,
    select: [{ name: "quality", pick: (p) => asString(p.quality) ?? "medium" }],
    rates: { very_low: 0.008, low: 0.03, medium: 0.06, high: 0.22 },
    source: source("ideogram/v4.5/edit", "2026-11-27"),
  },

  // Audio — Seed Speech bills $0.03 per 1,000 input characters. Store the
  // page rate once as $0.00003/character; the request's literal text length is
  // an exact, payload-derivable unit count.
  "fal-ai/bytedance/seed-speech/tts/v2": perCharacter(
    "fal-ai/bytedance/seed-speech/tts/v2",
    0.03 / 1_000,
    audioAsOf
  ),

  // Audio — Scribe V2 bills input audio at $0.008/minute, with a 30% surcharge
  // whenever keyterms are used. The URL payload contains no media duration, so
  // this follows the cross-provider ruling: callers provide the known input
  // length through costHints.durationSeconds and omission fails closed.
  "fal-ai/elevenlabs/speech-to-text/scribe-v2": perSecondTiered(
    "fal-ai/elevenlabs/speech-to-text/scribe-v2",
    [
      {
        name: "keyterms",
        pick: (p) =>
          Array.isArray(p.keyterms) && p.keyterms.length > 0
            ? "keyterms"
            : "base",
      },
    ],
    { base: 0.008 / 60, keyterms: (0.008 * 1.3) / 60 },
    hintedSeconds,
    audioAsOf
  ),

  // Audio — MAI-Transcribe-2 bills $0.10 per hour of input audio ($0.10 / 3600
  // USD/s), billed per second (card read 2026-12-23; pricing API reports
  // unit_price 1, unit "units"). The request carries the audio only as a URL,
  // so callers pass the known input length via costHints.durationSeconds and
  // omission fails closed. The recorded 5.95 s dialog.mp3 call billed
  // x-fal-billable-units 0.0002 ($0.0002, matching 5.95 * 0.10 / 3600 =
  // $0.0001653 rounded to $0.0001; wallet 1.627373609 -> 1.627173609 USD).
  "microsoft/mai-transcribe-2/speech-to-text": perSecond(
    "microsoft/mai-transcribe-2/speech-to-text",
    0.1 / 3600,
    hintedSeconds,
    "2026-12-23"
  ),

  // Audio — MAI-Transcribe-2-Streaming Realtime (WS
  // microsoft.maiTranscribe2Streaming.realtime) bills $0.00015 per second of
  // session time (model card and GET /v1/models/pricing read 2026-12-24:
  // unit_price 0.00015, unit "seconds"). Callers pass expected session length
  // via costHints.durationSeconds; omission fails closed. The recorded 5.95 s
  // dialog-16k-mono.wav session ran 6.68 s active and billed quantity 7 s
  // ($0.00105 USD; wallet 1.429168209 -> 1.428118209 USD).
  "microsoft/mai-transcribe-2-streaming/realtime": perSecond(
    "microsoft/mai-transcribe-2-streaming/realtime",
    0.00015,
    hintedSeconds,
    "2026-12-24"
  ),

  // Image — Flux (area-priced). Each card says images are billed by rounding
  // up to the nearest megapixel.
  "fal-ai/flux/dev": perMegapixel(
    "fal-ai/flux/dev",
    0.025,
    megapixelAsOf,
    "landscape_4_3"
  ),
  "fal-ai/flux/schnell": perMegapixel(
    "fal-ai/flux/schnell",
    0.003,
    megapixelAsOf,
    "landscape_4_3"
  ),

  // Image — Qwen Image (area-priced, rounded up per image like Flux). The
  // recorded square_hd call billed x-fal-billable-units 1, and the usage API
  // agrees: 1 megapixel at $0.02.
  "fal-ai/qwen-image": perMegapixel(
    "fal-ai/qwen-image",
    0.02,
    megapixelAsOf,
    "landscape_4_3"
  ),

  // Image — Google Virtual Try-On (flat per generated try-on image). fal's
  // pricing API reports one unit_price of USD 0.075 per image with no tier
  // and no selector, and `num_images` (1-4, default 1) is the request's exact
  // image count, so the estimate is payload-derivable.
  // Source: GET https://api.fal.ai/v1/models/pricing?endpoint_id=google/virtual-try-on
  "google/virtual-try-on": perImage(
    "google/virtual-try-on",
    0.075,
    virtualTryOnAsOf
  ),

  // Image — Nano Banana (flat per image; edit is priced as generation)
  // Card and pricing API, 2026-11-04: $0.0398 per image, 1 unit on the recordings.
  "fal-ai/nano-banana": perImage(
    "fal-ai/nano-banana",
    0.0398,
    learningPass1AsOf
  ),
  "fal-ai/nano-banana/edit": perImage(
    "fal-ai/nano-banana/edit",
    0.0398,
    learningPass1AsOf
  ),

  // Image — Nano Banana 2: 1K base, 0.5K ×0.75, 2K ×1.5, 4K ×2
  "fal-ai/nano-banana-2": perImageByResolution(
    "fal-ai/nano-banana-2",
    NANO_BANANA_2_RATES
  ),

  // Image — Nano Banana Pro: flat until 4K, which bills at double
  "fal-ai/nano-banana-pro": perImageByResolution(
    "fal-ai/nano-banana-pro",
    NANO_BANANA_PRO_RATES
  ),

  // Image — Seedream 5 Lite (flat per returned image at any supported size;
  // sequential generation is priced at its max_images cap, see above)
  "fal-ai/bytedance/seedream/v5/lite/text-to-image": seedreamV5Lite(
    "fal-ai/bytedance/seedream/v5/lite/text-to-image"
  ),
  "fal-ai/bytedance/seedream/v5/lite/edit": seedreamV5Lite(
    "fal-ai/bytedance/seedream/v5/lite/edit",
    sweepAsOf
  ),

  // Image — Nano Banana 2 / Pro edit (priced as their generation
  // counterparts, the nano-banana/edit precedent; the page's optional
  // web-search surcharge is prompt-dependent and excluded)
  "fal-ai/nano-banana-2/edit": perImageByResolution(
    "fal-ai/nano-banana-2/edit",
    NANO_BANANA_2_RATES,
    sweepAsOf
  ),
  "fal-ai/nano-banana-pro/edit": perImageByResolution(
    "fal-ai/nano-banana-pro/edit",
    NANO_BANANA_PRO_RATES,
    sweepAsOf
  ),

  // Image — Wan 2.7 (flat per image; the pro tier bills higher). The
  // text-to-image variants count images from `max_images` — their schema
  // has no `num_images`.
  "fal-ai/wan/v2.7/text-to-image": perImage(
    "fal-ai/wan/v2.7/text-to-image",
    0.03,
    sweepAsOf,
    maxImageCount
  ),
  "fal-ai/wan/v2.7/edit": perImage("fal-ai/wan/v2.7/edit", 0.03, sweepAsOf),
  "fal-ai/wan/v2.7/pro/text-to-image": perImage(
    "fal-ai/wan/v2.7/pro/text-to-image",
    0.075,
    sweepAsOf,
    maxImageCount
  ),
  "fal-ai/wan/v2.7/pro/edit": perImage(
    "fal-ai/wan/v2.7/pro/edit",
    0.075,
    sweepAsOf
  ),

  // Image — Grok Imagine v1 (flat per image; the 1k|2k resolution field is not
  // price-tiered). Both operations bill the same flat rate.
  //
  // The edit rate used to carry a folded $0.002 image-input component
  // ($0.02 output + $0.002 input = $0.022 per image), which was only exact for
  // a one-input/one-output call and over-quoted every other shape. A pull of
  // GET https://api.fal.ai/v1/models/pricing on 2026-08-25 reports one flat
  // unit_price of $0.02 per image for BOTH `xai/grok-imagine-image` and
  // `xai/grok-imagine-image/edit` — fal no longer publishes a separate input
  // component, so there is nothing to derive from `image_urls.length` and the
  // folded rate is simply stale. Corrected to the published rate rather than
  // split into an `extra` hook (ac-i25ewx).
  "xai/grok-imagine-image": perImage(
    "xai/grok-imagine-image",
    0.02,
    grokImagineV1AsOf
  ),
  "xai/grok-imagine-image/edit": perImage(
    "xai/grok-imagine-image/edit",
    0.02,
    grokImagineV1AsOf
  ),

  // Image — Hunyuan Image 3 instruct edit (area-priced, whole megapixels
  // only). image_size defaults to "auto" upstream, which has no fixed
  // dimensions — so an omitted field is as underivable as an explicit "auto"
  // and takes the warning path. The recorded "auto" call returned 1038x1010
  // and billed 1 megapixel.
  "fal-ai/hunyuan-image/v3/instruct/edit": perWholeMegapixel(
    "fal-ai/hunyuan-image/v3/instruct/edit",
    0.09,
    megapixelAsOf
  ),

  // Image — Qwen Image Edit (area-priced, whole megapixels only). Its fal.ai
  // page publishes no fixed image_size default, so omission warns rather than
  // assuming the generation endpoint's landscape_4_3 default. The recorded
  // call returned 1376x768, which is more than one megapixel, yet billed 1:
  // returned dimensions alone do not establish its rounding rule.
  "fal-ai/qwen-image-edit": perWholeMegapixel(
    "fal-ai/qwen-image-edit",
    0.03,
    megapixelAsOf
  ),

  // Video — FLUX 3 (Black Forest Labs), resolution-tiered per output second
  // Requested continuation seconds only; source duration is not billed.
  "minimax/h3-max-turbo/extend-video": perSecondTiered(
    "minimax/h3-max-turbo/extend-video",
    [resolutionTier("768P")],
    { "480P": 0.025, "768P": 0.04, "1080P": 0.08, "2K": 0.16 },
    (p) => (p.duration === undefined ? 5 : asNumber(p.duration)),
    "2026-10-05"
  ),
  // One input image adds $0.01 per request, independently of output duration.
  "xai/grok-imagine-video/v1.5/lite/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p) => (p.duration === undefined ? 6 : asNumber(p.duration)),
    select: [resolutionTier("720p")],
    rates: { "480p": 0.02, "720p": 0.03, "1080p": 0.14 },
    extra: () => 0.01,
    source: source(
      "xai/grok-imagine-video/v1.5/lite/image-to-video",
      "2026-10-05"
    ),
  },
  "xai/grok-imagine-video/v1.5/lite/text-to-video": perSecondTiered(
    "xai/grok-imagine-video/v1.5/lite/text-to-video",
    [resolutionTier("720p")],
    { "480p": 0.02, "720p": 0.03, "1080p": 0.14 },
    (p) => (p.duration === undefined ? 6 : asNumber(p.duration)),
    "2026-10-05"
  ),
  // Output duration is not in the request; require costHints.durationSeconds.
  // Reference images are included without an additional charge.
  "minimax/h3-max/recast": perSecondTiered(
    "minimax/h3-max/recast",
    [resolutionTier("1080P")],
    { "768P": 0.3, "1080P": 0.45 },
    hintedSeconds,
    "2026-10-05"
  ),
  "blackforestlabs/flux-3/extend-video": perSecondTiered(
    "blackforestlabs/flux-3/extend-video",
    [resolutionTier("720p")],
    FLUX_3_EXTEND_RATES,
    flux3Seconds,
    flux3AsOf
  ),
  // Card read 2026-10-29 adds $0.32/s at 1440p (2K) and $0.47/s at 2160p
  // (4K). 720p and 1080p are unchanged. GET /v1/models/pricing reports
  // seconds at $0.085, half the 720p card, the same units-vs-seconds split
  // FLUX 3 Max documents. Siblings stay on FLUX_3_RATES.
  // Full-quality enhancement: $0.29/output second at 1080p. The cache
  // carries duration; estimation requires costHints.durationSeconds.
  "blackforestlabs/flux-3/draft-enhance": perSecond(
    "blackforestlabs/flux-3/draft-enhance",
    0.29,
    hintedSeconds,
    "2026-10-30"
  ),
  // Draft card: $0.06/output second at 720p. Auto needs a duration hint.
  "blackforestlabs/flux-3/text-to-video/draft": perSecond(
    "blackforestlabs/flux-3/text-to-video/draft",
    0.06,
    flux3Seconds,
    "2026-10-30"
  ),
  // Draft card: $0.06/output second at 720p. Auto needs a duration hint.
  "blackforestlabs/flux-3/image-to-video/draft": perSecond(
    "blackforestlabs/flux-3/image-to-video/draft",
    0.06,
    flux3Seconds,
    "2026-10-30"
  ),
  // Extend draft card: $0.12/output second. Auto needs a duration hint.
  "blackforestlabs/flux-3/extend-video/draft": perSecond(
    "blackforestlabs/flux-3/extend-video/draft",
    0.12,
    flux3Seconds,
    "2026-10-30"
  ),
  // Draft card: $0.06/output second at 720p. Duration defaults to five seconds.
  "blackforestlabs/flux-3/first-last-frame-to-video/draft": perSecond(
    "blackforestlabs/flux-3/first-last-frame-to-video/draft",
    0.06,
    numericSeconds(5),
    "2026-10-30"
  ),
  // Draft card: $0.06/output second at 720p. Duration defaults to five seconds.
  "blackforestlabs/flux-3/keyframes-to-video/draft": perSecond(
    "blackforestlabs/flux-3/keyframes-to-video/draft",
    0.06,
    numericSeconds(5),
    "2026-10-30"
  ),
  "blackforestlabs/flux-3/text-to-video": perSecondTiered(
    "blackforestlabs/flux-3/text-to-video",
    [resolutionTier("720p")],
    FLUX_3_VIDEO_RATES,
    flux3Seconds,
    videoCardAsOf
  ),
  "blackforestlabs/flux-3/image-to-video": perSecondTiered(
    "blackforestlabs/flux-3/image-to-video",
    [resolutionTier("720p")],
    FLUX_3_VIDEO_RATES,
    flux3Seconds,
    videoCardAsOf
  ),
  "blackforestlabs/flux-3/first-last-frame-to-video": perSecondTiered(
    "blackforestlabs/flux-3/first-last-frame-to-video",
    [resolutionTier("720p")],
    FLUX_3_RATES,
    numericSeconds(5),
    flux3AsOf
  ),
  "blackforestlabs/flux-3/keyframes-to-video": perSecondTiered(
    "blackforestlabs/flux-3/keyframes-to-video",
    [resolutionTier("720p")],
    FLUX_3_RATES,
    numericSeconds(5),
    flux3AsOf
  ),
  // OpenAPI defaults omitted duration to 5 seconds and resolution to 720p.
  "blackforestlabs/flux-3-max/text-to-video": perSecondTiered(
    "blackforestlabs/flux-3-max/text-to-video",
    [resolutionTier("720p")],
    FLUX_3_MAX_RATES,
    numericSeconds(5),
    flux3MaxAsOf
  ),
  "blackforestlabs/flux-3-max/image-to-video": perSecondTiered(
    "blackforestlabs/flux-3-max/image-to-video",
    [resolutionTier("720p")],
    FLUX_3_MAX_RATES,
    numericSeconds(5),
    flux3MaxAsOf
  ),
  "blackforestlabs/flux-3-max/keyframes-to-video": perSecondTiered(
    "blackforestlabs/flux-3-max/keyframes-to-video",
    [resolutionTier("720p")],
    FLUX_3_MAX_RATES,
    numericSeconds(5),
    flux3MaxAsOf
  ),
  // Duration defaults to "auto", the model's choice, so an omitted or "auto"
  // duration needs costHints.durationSeconds.
  "blackforestlabs/flux-3.1/text-to-video": perSecondTiered(
    "blackforestlabs/flux-3.1/text-to-video",
    [resolutionTier("720p")],
    FLUX_3P1_VIDEO_RATES,
    flux3Seconds,
    "2026-12-16"
  ),
  // The image-to-video card, read 2026-12-16, publishes the same rates and
  // the same "auto" duration default; the opening image does not change the
  // price. The recorded 720p, 5 s call from one image billed
  // x-fal-billable-units 5 at the promo $0.06, $0.30.
  "blackforestlabs/flux-3.1/image-to-video": perSecondTiered(
    "blackforestlabs/flux-3.1/image-to-video",
    [resolutionTier("720p")],
    FLUX_3P1_VIDEO_RATES,
    flux3Seconds,
    "2026-12-16"
  ),
  // Reference-to-video bills the output seconds only, at its own rates; the
  // reference lists do not change the price. The same "auto" duration
  // default needs costHints.durationSeconds.
  "blackforestlabs/flux-3.1/reference-to-video": perSecondTiered(
    "blackforestlabs/flux-3.1/reference-to-video",
    [resolutionTier("720p")],
    FLUX_3P1_REFERENCE_VIDEO_RATES,
    flux3Seconds,
    "2026-12-16"
  ),
  // Fast text-to-video takes the Quality input and the same "auto" duration
  // default, which needs costHints.durationSeconds, at its own lower rates.
  "blackforestlabs/flux-3.1/fast/text-to-video": perSecondTiered(
    "blackforestlabs/flux-3.1/fast/text-to-video",
    [resolutionTier("720p")],
    FLUX_3P1_FAST_VIDEO_RATES,
    flux3Seconds,
    "2026-12-16"
  ),
  // The fast image-to-video card, read 2026-12-16, publishes the same list
  // rates ($0.10/$0.20/$0.26/$0.39 per output second), the same "auto"
  // duration default and the same promo windows (50% off until 2026-12-23
  // 08:00 UTC, then 25% off until 2027-01-06 08:00 UTC); the opening image
  // does not change the price. The recorded 720p, 5 s call from one image
  // billed x-fal-billable-units 5 at the promo $0.05, $0.25.
  "blackforestlabs/flux-3.1/fast/image-to-video": perSecondTiered(
    "blackforestlabs/flux-3.1/fast/image-to-video",
    [resolutionTier("720p")],
    FLUX_3P1_FAST_VIDEO_RATES,
    flux3Seconds,
    "2026-12-16"
  ),
  // Fast reference-to-video bills the output seconds only, at its own rates;
  // the reference lists do not change the price. The same "auto" duration
  // default needs costHints.durationSeconds.
  "blackforestlabs/flux-3.1/fast/reference-to-video": perSecondTiered(
    "blackforestlabs/flux-3.1/fast/reference-to-video",
    [resolutionTier("720p")],
    FLUX_3P1_FAST_REFERENCE_VIDEO_RATES,
    flux3Seconds,
    "2026-12-16"
  ),

  // Video — Seedance 2.0, 2.0 Fast and 2.5 bill output tokens (seedanceTokens
  // above). Each rate is the card's USD per 1000 tokens, divided by 1000.
  // 2.0: $0.014 at 480p, 720p and 1080p, and $0.008 at 4k.
  "bytedance/seedance-2.0/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/text-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: {
      "480p": 0.014 / 1000,
      "720p": 0.014 / 1000,
      "1080p": 0.014 / 1000,
      "4k": 0.008 / 1000,
    },
  }),
  "bytedance/seedance-2.0/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/image-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: {
      "480p": 0.014 / 1000,
      "720p": 0.014 / 1000,
      "1080p": 0.014 / 1000,
      "4k": 0.008 / 1000,
    },
  }),
  // 2.0 Fast: $0.0112 at 480p and 720p, its only resolutions.
  "bytedance/seedance-2.0/fast/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/fast/text-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.0112 / 1000, "720p": 0.0112 / 1000 },
  }),
  "bytedance/seedance-2.0/fast/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/fast/image-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.0112 / 1000, "720p": 0.0112 / 1000 },
  }),
  // 2.0 Mini: $0.007 at 480p and 720p, its only resolutions (card and
  // publicEndpointBilling "1000 tokens" at 0.007, read 2026-11-11).
  "bytedance/seedance-2.0/mini/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/mini/image-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.007 / 1000, "720p": 0.007 / 1000 },
    asOf: "2026-11-11",
  }),
  "bytedance/seedance-2.0/mini/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/mini/text-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.007 / 1000, "720p": 0.007 / 1000 },
    asOf: "2026-11-11",
  }),
  // 2.0 US: $0.014 at 480p and 720p, per the current pricing API and the
  // US rate reconciliation below. The schema also offers 1080p and 4k,
  // but the card publishes no rate for them, so they fail closed.
  "bytedance/seedance-2.0/us/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/us/text-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.014 / 1000, "720p": 0.014 / 1000 },
    asOf: "2026-11-07",
  }),
  "bytedance/seedance-2.0/us/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/us/image-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.014 / 1000, "720p": 0.014 / 1000 },
    asOf: "2026-11-07",
  }),
  "bytedance/seedance-2.0/us/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/us/reference-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.014 / 1000, "720p": 0.014 / 1000 },
    asOf: "2026-11-07",
    operation: "reference",
    videoOnlyDivisor: 1000,
  }),
  // 2.0 Mini reference-to-video: $0.007 at 480p and 720p (card read
  // 2026-11-11). The recorded call with one reference image billed 38.8
  // thousand tokens, exactly 640 x 640 x 97 / 1024, as image-to-video does.
  // The card's video-reference rate ($0.0042 on input plus output tokens) is
  // unrecorded, so a request with video or audio references fails closed.
  "bytedance/seedance-2.0/mini/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.0/mini/reference-to-video",
    sizes: SEEDANCE_2P0_SIZES,
    maxSeconds: 15,
    rates: { "480p": 0.007 / 1000, "720p": 0.007 / 1000 },
    asOf: "2026-11-11",
    operation: "reference",
    imageOnly: true,
  }),
  // 2.5: $0.0214 at 480p and 720p, and $0.0234116 at 1080p. fal bills 1080p
  // as 1.094 x the formula tokens at the base $0.0214, which the card rounds
  // to "roughly $0.0234". The first billed 1080p call, a 1:1 4 s draft
  // completion (1440x1440, 97 frames: 196,425 formula tokens), billed
  // 214.88895 units = 196.425 x 1.094, $4.59862353 (ac-i5zo6h).
  "bytedance/seedance-2.5/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/text-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: SEEDANCE_2P5_RATES,
    draftFlag: true,
    asOf: resolutionRatesAsOf,
  }),
  "bytedance/seedance-2.5/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/image-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: SEEDANCE_2P5_RATES,
    operation: "adaptiveImage",
    draftFlag: true,
    asOf: resolutionRatesAsOf,
  }),
  "bytedance/seedance-2.5/flash/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/flash/reference-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: { "480p": 0.014 / 1000, "720p": 0.014 / 1000 },
    operation: "reference",
    taskField: true,
    videoMultiplier: 0.614,
    asOf: "2026-11-25",
  }),
  // Flash text-to-video: $0.014 per 1,000 tokens at 480p and 720p (pricing
  // API and the model card, read 2026-11-30). The card's "roughly $0.1345/s
  // at 480p" and "$0.3024/s at 720p" are that token formula rounded. No
  // 1080p or 4k rate is published, and audio does not change the rate.
  "bytedance/seedance-2.5/flash/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/flash/text-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: { "480p": 0.014 / 1000, "720p": 0.014 / 1000 },
    asOf: "2026-11-30",
  }),
  "bytedance/seedance-2.5/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/reference-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: { ...SEEDANCE_2P5_RATES, "4k|video": SEEDANCE_4K_VIDEO_TOKEN_RATE },
    operation: "reference",
    taskField: true,
    draftFlag: true,
    asOf: resolutionRatesAsOf,
  }),
  // US rates reconciled on 2026-11-07 (ac-89cvvz). One 480p 4 s US
  // text-to-video request billed 38.8 units at $0.0214 per 1000 tokens,
  // $0.83032 total. Receipt: docs/receipts/fal-seedance-us-2026-11-07.json.
  // The current pricing API also lists 2.0 US at $0.014. Per the approved
  // reconciliation, both US families now use the standard base rates.
  // No US 1080p call was measured: it retains the standard 1.094 token
  // multiplier (effective $0.0234116), as does US draft completion.
  // The US draft flag renders a 480p preview.
  "bytedance/seedance-2.5/us/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/us/text-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: SEEDANCE_2P5_RATES,
    draftFlag: true,
    asOf: resolutionRatesAsOf,
  }),
  "bytedance/seedance-2.5/us/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/us/image-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: SEEDANCE_2P5_RATES,
    operation: "adaptiveImage",
    draftFlag: true,
    asOf: resolutionRatesAsOf,
  }),
  "bytedance/seedance-2.5/us/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.5/us/reference-to-video",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: { ...SEEDANCE_2P5_RATES, "4k|video": SEEDANCE_4K_VIDEO_TOKEN_RATE },
    operation: "reference",
    taskField: true,
    draftFlag: true,
    asOf: resolutionRatesAsOf,
  }),
  // A completed 2.5 draft defaults to 1080p, at the billed $0.0234116 (above).
  // It keeps the draft's duration, aspect ratio and inputs, which arrive as
  // costHints (durationSeconds, aspectRatio and, for a draft with video
  // inputs, inputDurationSeconds).
  "bytedance/seedance-2.5/draft/complete": seedance({
    endpointId: "bytedance/seedance-2.5/draft/complete",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: {
      "1080p": SEEDANCE_2P5_RATES["1080p"],
      "4k": SEEDANCE_4K_TOKEN_RATE,
      "4k|video": SEEDANCE_4K_VIDEO_TOKEN_RATE,
    },
    operation: "complete",
    asOf: resolutionRatesAsOf,
  }),
  // A completed 2.5 US draft uses the standard 1080p rate. The November
  // US base-rate receipt resolves the former 20% premium; the completion
  // itself and its 1.094 multiplier have not been measured on the US route.
  "bytedance/seedance-2.5/us/draft/complete": seedance({
    endpointId: "bytedance/seedance-2.5/us/draft/complete",
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
    rates: {
      "1080p": SEEDANCE_2P5_RATES["1080p"],
      "4k": SEEDANCE_4K_TOKEN_RATE,
      "4k|video": SEEDANCE_4K_VIDEO_TOKEN_RATE,
    },
    operation: "complete",
    asOf: resolutionRatesAsOf,
  }),

  // 2.6 image-to-video: aspect_ratio is the const "auto", so the output
  // follows the input image and the size table is never read. The recorded
  // 4 s 720p call on cat1.jpg (768x1024) returned 834x1112 at 97 frames and
  // billed 87.85 units = 834 x 1112 x 97 / 1024 / 1000, $2.05569.
  "bytedance/seedance-2.6/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.6/image-to-video",
    sizes: {},
    maxSeconds: 30,
    rates: SEEDANCE_2P6_RATES,
    operation: "adaptiveImage",
    asOf: "2026-12-23",
  }),
  // 2.6 reference-to-video prices video input at its own rates on input plus
  // output tokens. An edit or extension keeps the source's size, so it needs
  // declared token counts. The recorded 4 s 720p 16:9 call on one image
  // billed 87.3 units = 1280 x 720 x 97 / 1024 / 1000, $2.04282; no call with
  // video input is recorded.
  "bytedance/seedance-2.6/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.6/reference-to-video",
    sizes: SEEDANCE_2P6_SIZES,
    maxSeconds: 30,
    rates: {
      ...SEEDANCE_2P6_RATES,
      "720p|video": 0.014 / 1000,
      "1080p|video": 0.0154 / 1000,
      "4k|video": 0.0064 / 1000,
    },
    operation: "reference",
    taskField: true,
    asOf: "2026-12-23",
  }),
  // The recorded 4 s 720p 16:9 call also billed 87.3 units, $2.04282.
  "bytedance/seedance-2.6/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.6/text-to-video",
    sizes: SEEDANCE_2P6_SIZES,
    maxSeconds: 30,
    rates: SEEDANCE_2P6_RATES,
    asOf: "2026-12-23",
  }),
  // 2.6 Flash image-to-video follows the input image, like 2.6. The recorded
  // 4 s 720p call on cat1.jpg billed the same 87.85 units, $0.82579.
  "bytedance/seedance-2.6/flash/image-to-video": seedance({
    endpointId: "bytedance/seedance-2.6/flash/image-to-video",
    sizes: {},
    maxSeconds: 30,
    rates: SEEDANCE_2P6_FLASH_RATES,
    operation: "adaptiveImage",
    asOf: "2026-12-23",
  }),
  // The card prints "without video input" after both rate pairs. The second,
  // $0.0056 and $0.0050, is the video-input pair: ByteDance lists 2.6 Flash at
  // $4.70 and $4.20 per million tokens, and $2.80 and $2.50 with video input,
  // and fal charges twice ByteDance's list price on every 2.6 rate. The
  // recorded 4 s 720p 16:9 call on one image billed 87.3 units, $0.82062; no
  // call with video input is recorded.
  "bytedance/seedance-2.6/flash/reference-to-video": seedance({
    endpointId: "bytedance/seedance-2.6/flash/reference-to-video",
    sizes: SEEDANCE_2P6_SIZES,
    maxSeconds: 30,
    rates: {
      ...SEEDANCE_2P6_FLASH_RATES,
      "720p|video": 0.0056 / 1000,
      "1080p|video": 0.005 / 1000,
    },
    operation: "reference",
    taskField: true,
    asOf: "2026-12-23",
  }),
  // The recorded 4 s 720p 16:9 call billed 87.3 units, $0.82062.
  "bytedance/seedance-2.6/flash/text-to-video": seedance({
    endpointId: "bytedance/seedance-2.6/flash/text-to-video",
    sizes: SEEDANCE_2P6_SIZES,
    maxSeconds: 30,
    rates: SEEDANCE_2P6_FLASH_RATES,
    asOf: "2026-12-23",
  }),

  // Model-card list rates. All three cards advertise 50% off until
  // 2027-01-14 00:00 UTC. Audio and input frames have no surcharge. GET
  // /v1/models/pricing reported $0.025 per second for Prime and Prime US on
  // 2026-12-14, which matches no card tier. Prime US lists Prime's rates.
  "alibaba/happy-wan/image-to-video": perSecondTiered(
    "alibaba/happy-wan/image-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    happyWanSeconds,
    "2026-12-15"
  ),
  // HappyWan Prime image-to-video, card read 2026-12-16: $0.068/$0.14/$0.28/
  // $0.51/$0.59 per second at 480p/720p/1080p/4K/4K HDR (default 1080p; HDR
  // requires 4k). Input images and audio have no surcharge. 50% off offer
  // until 2027-01-14 00:00 UTC.
  "alibaba/happy-wan/prime/image-to-video": perSecondTiered(
    "alibaba/happy-wan/prime/image-to-video",
    [resolutionTier("1080p"), happyWanPrimeHdrTier],
    HAPPY_WAN_PRIME_OUTPUT_RATES,
    happyWanSeconds,
    "2026-12-16"
  ),
  "alibaba/happy-wan/us/prime/image-to-video": perSecondTiered(
    "alibaba/happy-wan/us/prime/image-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    happyWanSeconds,
    "2026-12-15"
  ),
  // HappyWan text-to-video, card read 2026-12-15: the image-to-video list
  // rates and the same 50% offer until 2027-01-14 00:00 UTC. Audio is
  // included.
  "alibaba/happy-wan/text-to-video": perSecondTiered(
    "alibaba/happy-wan/text-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    happyWanSeconds,
    "2026-12-15"
  ),
  // HappyWan Prime text-to-video, card read 2026-12-16: $0.068/$0.14/$0.28/
  // $0.51/$0.59 per second at 480p/720p/1080p/4K/4K HDR (default 1080p; HDR
  // requires 4k) and the same 50% offer until 2027-01-14 00:00 UTC. Audio is
  // included. The recorded 2 s 4k call (hdr omitted) returned 2.041667 s at
  // 3840x2160 and billed x-fal-billable-units 20.4 at $0.025 = $0.51, half of
  // the $1.02 list price under the offer.
  "alibaba/happy-wan/prime/text-to-video": perSecondTiered(
    "alibaba/happy-wan/prime/text-to-video",
    [resolutionTier("1080p"), happyWanPrimeHdrTier],
    HAPPY_WAN_PRIME_OUTPUT_RATES,
    happyWanSeconds,
    "2026-12-16"
  ),
  // HappyWan Prime US text-to-video, card read 2026-12-15: the Prime
  // text-to-video list rates and the same 50% offer until 2027-01-14
  // 00:00 UTC. Audio is included.
  "alibaba/happy-wan/us/prime/text-to-video": perSecondTiered(
    "alibaba/happy-wan/us/prime/text-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    happyWanSeconds,
    "2026-12-15"
  ),
  // HappyWan edit-video, card read 2026-12-15: $0.05/$0.10/$0.20 per second
  // at 480p/720p/1080p (default 1080p) for the output, the source and any
  // extra reference video. Reference images and audio are free. The card
  // offers 50% off until 2027-01-14 00:00 UTC, and GET /v1/models/pricing
  // reported that discounted $0.025 per second on 2026-12-14. The recorded
  // 480p edit of the 3.000 s cat clip returned 2.875 s (69 frames) and billed
  // x-fal-billable-units 5.875, 3 s in plus 2.875 s out at $0.025 under the
  // offer. Twice the source is $0.00625 above that bill at list.
  "alibaba/happy-wan/edit-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanEditSeconds,
    warn: happyWanEditWarn(
      "alibaba/happy-wan/edit-video",
      "bills twice",
      "the output rate"
    ),
    select: [resolutionTier("1080p")],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: source("alibaba/happy-wan/edit-video", "2026-12-15"),
  },
  // HappyWan Prime edit-video, card read 2026-12-16: output
  // $0.068/$0.14/$0.28/$0.51/$0.59 per second at 480p/720p/1080p/4K/4K HDR
  // (default 1080p; HDR requires 4k), and input video at
  // $0.0408/$0.084/$0.168/$0.31 per second at the output resolution ($0.31 at
  // both 4K and 4K HDR). The output follows the source, so the source length
  // in costHints.durationSeconds bills at both rates. The card's input rate
  // covers every input video, so extra reference videos bill at it too.
  // Reference images and audio are free. The card offers 50% off until
  // 2027-01-14 00:00 UTC. The recorded 480p edit of the 3.000 s cat clip
  // returned 2.875 s and billed x-fal-billable-units 6.358: 2.875 s out at
  // 1.36 units a second plus 3 s in at 0.816, in $0.025 units under the offer,
  // $0.15895. Pricing the output at the source's length is $0.0085 above that
  // bill at list.
  "alibaba/happy-wan/prime/edit-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanPrimeEditOutputSeconds,
    extra: happyWanPrimeEditInputUsd(HAPPY_WAN_PRIME_INPUT_RATES),
    warn: happyWanEditWarn(
      "alibaba/happy-wan/prime/edit-video",
      "bills at the input and the output rate",
      "the input rate"
    ),
    select: [resolutionTier("1080p"), happyWanPrimeHdrTier],
    rates: HAPPY_WAN_PRIME_OUTPUT_RATES,
    source: source("alibaba/happy-wan/prime/edit-video", "2026-12-16"),
  },
  // HappyWan Prime US edit-video, card read 2026-12-15: the same list rates as
  // Prime edit-video, output $0.068/$0.14/$0.28 and input video
  // $0.0408/$0.084/$0.168 per second at 480p/720p/1080p (default 1080p), with
  // inference in the US region. Its card dates the 50% offer's end to
  // 2026-12-14 00:00 UTC, yet the 2026-12-15 recording still billed half of
  // list: the 480p edit of the 3.000 s cat clip returned 2.875 s and billed
  // x-fal-billable-units 6.358 (2.875 s out at 1.36 plus 3 s in at 0.816) in
  // $0.025 units, $0.15895, the same as Prime.
  "alibaba/happy-wan/us/prime/edit-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanPrimeEditOutputSeconds,
    extra: happyWanPrimeEditInputUsd(HAPPY_WAN_PRIME_US_INPUT_RATES),
    warn: happyWanEditWarn(
      "alibaba/happy-wan/us/prime/edit-video",
      "bills at the input and the output rate",
      "the input rate"
    ),
    select: [resolutionTier("1080p")],
    rates: { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    source: source("alibaba/happy-wan/us/prime/edit-video", "2026-12-15"),
  },
  // HappyWan reference-to-video, card read 2026-12-16: $0.05/$0.10/$0.20 per
  // second at 480p/720p/1080p (default 1080p) for the output and for every
  // reference video second. Reference images and audio are free. The card
  // offers 50% off until 2027-01-14 00:00 UTC, and GET /v1/models/pricing
  // reported that discounted $0.025 per second on 2026-12-16. The recorded
  // 2 s 480p call with one reference image returned 2.041667 s and billed
  // x-fal-billable-units 2.0, $0.05, half of list under the offer.
  "alibaba/happy-wan/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanReferenceSeconds,
    warn: happyWanReferenceWarn("alibaba/happy-wan/reference-to-video"),
    select: [resolutionTier("1080p")],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: source("alibaba/happy-wan/reference-to-video", "2026-12-16"),
  },
  // HappyWan Prime reference-to-video, card read 2026-12-16: output
  // $0.068/$0.14/$0.28/$0.51/$0.59 per second at 480p/720p/1080p/4K/4K HDR
  // (default 1080p; HDR requires 4k), and every reference video second at
  // $0.0408/$0.084/$0.168/$0.31 for the output resolution ($0.31 at both 4K
  // and 4K HDR). Reference images and audio are free. The card offers 50% off
  // until 2027-01-14 00:00 UTC, and GET /v1/models/pricing reported that
  // discounted $0.025 per second on 2026-12-16. The recorded 2 s 480p call
  // with one reference image returned 2.041667 s and billed
  // x-fal-billable-units 2.72, $0.068, half of list under the offer.
  "alibaba/happy-wan/prime/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanPrimeReferenceOutputSeconds,
    extra: happyWanPrimeReferenceInputUsd(HAPPY_WAN_PRIME_INPUT_RATES),
    warn: happyWanReferenceWarn(
      "alibaba/happy-wan/prime/reference-to-video",
      "the input rate"
    ),
    select: [resolutionTier("1080p"), happyWanPrimeHdrTier],
    rates: HAPPY_WAN_PRIME_OUTPUT_RATES,
    source: source("alibaba/happy-wan/prime/reference-to-video", "2026-12-16"),
  },
  // HappyWan Prime US reference-to-video, card read 2026-12-16: the same list
  // rates as Prime reference-to-video, output $0.068/$0.14/$0.28 per second at
  // 480p/720p/1080p (default 1080p) and every reference video second at
  // $0.0408/$0.084/$0.168 for the output resolution, with inference in the US
  // region. Reference images and audio are free. The card offers 50% off
  // until 2027-01-14 00:00 UTC, and GET /v1/models/pricing reported that
  // discounted $0.025 per second on 2026-12-16. The recorded 2 s 480p call
  // with one reference image returned 2.041667 s and billed
  // x-fal-billable-units 2.72, $0.068, half of list under the offer.
  "alibaba/happy-wan/us/prime/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanPrimeReferenceOutputSeconds,
    extra: happyWanPrimeReferenceInputUsd(HAPPY_WAN_PRIME_US_INPUT_RATES),
    warn: happyWanReferenceWarn(
      "alibaba/happy-wan/us/prime/reference-to-video",
      "the input rate"
    ),
    select: [resolutionTier("1080p")],
    rates: { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    source: source(
      "alibaba/happy-wan/us/prime/reference-to-video",
      "2026-12-16"
    ),
  },
  // HappyWan extend-video, card read 2026-12-16: $0.05/$0.10/$0.20 per second
  // at 480p/720p/1080p (default 1080p) for the new segment, the source video
  // and any extra reference video. Reference images and audio are free. The
  // card offers 50% off until 2027-01-14 00:00 UTC, and GET /v1/models/pricing
  // reported that discounted $0.025 per second on 2026-12-16. The recorded
  // 480p, 2 s extension of the 3.000 s cat clip returned a 2.041667 s segment
  // and billed x-fal-billable-units 5.0, 2 s out plus 3 s in at $0.025 under
  // the offer, $0.125, half of list.
  "alibaba/happy-wan/extend-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanExtendSeconds,
    warn: happyWanExtendWarn("alibaba/happy-wan/extend-video"),
    select: [resolutionTier("1080p")],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: source("alibaba/happy-wan/extend-video", "2026-12-16"),
  },
  // HappyWan Prime extend-video, card read 2026-12-16: the new segment at
  // $0.068/$0.14/$0.28/$0.51/$0.59 per second at 480p/720p/1080p/4K/4K HDR
  // (default 1080p; HDR requires 4k), and the source plus any extra reference
  // video at the input rates of $0.0408/$0.084/$0.168/$0.31 for the output
  // resolution ($0.31 at both 4K and 4K HDR), as for Prime edit-video. The
  // card's examples: extending a 10 s source by 5 s costs $5.65 at 4K or $6.05
  // at 4K HDR. The card offers 50% off until 2027-01-14 00:00 UTC. The
  // recorded 480p, 2 s extension of the 3.000 s cat clip returned a 2.041667 s
  // segment and billed x-fal-billable-units 5.168: 2 s out at 1.36 units a
  // second plus 3 s in at 0.816, in $0.025 units under the offer, $0.1292,
  // half of list.
  "alibaba/happy-wan/prime/extend-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanPrimeExtendOutputSeconds,
    extra: happyWanPrimeExtendInputUsd(HAPPY_WAN_PRIME_INPUT_RATES),
    warn: happyWanExtendWarn(
      "alibaba/happy-wan/prime/extend-video",
      "the input rate"
    ),
    select: [resolutionTier("1080p"), happyWanPrimeHdrTier],
    rates: HAPPY_WAN_PRIME_OUTPUT_RATES,
    source: source("alibaba/happy-wan/prime/extend-video", "2026-12-16"),
  },
  // HappyWan Prime US extend-video, card read 2026-12-16: the same list rates
  // and offer as Prime extend-video, with inference in the US region. The new
  // segment at $0.068/$0.14/$0.28 per second at 480p/720p/1080p (default
  // 1080p), and the source plus any extra reference video at the input rates
  // of $0.0408/$0.084/$0.168 for the output resolution. The card's example,
  // a 10 s source extended by 5 s at 1080p, costs $3.08. The card offers 50%
  // off until 2027-01-14 00:00 UTC. The recorded 480p, 2 s extension of the
  // 3.000 s cat clip returned a 2.041667 s segment and billed
  // x-fal-billable-units 5.168, the same as Prime: 2 s out at 1.36 units a
  // second plus 3 s in at 0.816, in $0.025 units under the offer, $0.1292.
  "alibaba/happy-wan/us/prime/extend-video": {
    kind: "perUnit",
    unit: "seconds",
    units: happyWanPrimeExtendOutputSeconds,
    extra: happyWanPrimeExtendInputUsd(HAPPY_WAN_PRIME_US_INPUT_RATES),
    warn: happyWanExtendWarn(
      "alibaba/happy-wan/us/prime/extend-video",
      "the input rate"
    ),
    select: [resolutionTier("1080p")],
    rates: { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    source: source("alibaba/happy-wan/us/prime/extend-video", "2026-12-16"),
  },

  // Wan 3.0 and Wan 3.0 Prime, cards read 2026-10-29. Base is
  // $0.05/$0.10/$0.20 and Prime is $0.068/$0.14/$0.28 at 480p/720p/1080p.
  // OpenAPI defaults resolution to 1080p and duration to 5. `duration: null`
  // is smart duration, which numericSeconds fails closed. GET
  // /v1/models/pricing still reports seconds at $0.05 for every operation,
  // which is the base 480p floor and matches no Prime tier.
  "alibaba/wan-3.0/text-to-video": perSecondTiered(
    "alibaba/wan-3.0/text-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    numericSeconds(5),
    videoCardAsOf
  ),
  "alibaba/wan-3.0/image-to-video": perSecondTiered(
    "alibaba/wan-3.0/image-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    numericSeconds(5),
    videoCardAsOf
  ),
  "alibaba/wan-3.0/reference-to-video": perSecondTiered(
    "alibaba/wan-3.0/reference-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    numericSeconds(5),
    videoCardAsOf
  ),
  "alibaba/wan-3.0-prime/text-to-video": perSecondTiered(
    "alibaba/wan-3.0-prime/text-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    numericSeconds(5),
    videoCardAsOf
  ),
  "alibaba/wan-3.0-prime/image-to-video": perSecondTiered(
    "alibaba/wan-3.0-prime/image-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    numericSeconds(5),
    videoCardAsOf
  ),
  "alibaba/wan-3.0-prime/reference-to-video": perSecondTiered(
    "alibaba/wan-3.0-prime/reference-to-video",
    [resolutionTier("1080p")],
    { "480p": 0.068, "720p": 0.14, "1080p": 0.28 },
    numericSeconds(5),
    videoCardAsOf
  ),

  // Video — Wan 2.7: t2v/i2v/edit tier on resolution (schema default 1080p).
  // Edit's card (read 2026-10-29) is $0.10 at 720p and $0.15 at 1080p;
  // duration 0 still means "match the source". Reference-to-video stays a
  // flat $0.10/s (its card states no resolution tier) and also meters input
  // video seconds, which are not in the payload.
  "fal-ai/wan/v2.7/text-to-video": perSecondTiered(
    "fal-ai/wan/v2.7/text-to-video",
    [resolutionTier("1080p")],
    WAN_2P7_VIDEO_RATES,
    numericSeconds(5)
  ),
  "fal-ai/wan/v2.7/image-to-video": perSecondTiered(
    "fal-ai/wan/v2.7/image-to-video",
    [resolutionTier("1080p")],
    WAN_2P7_VIDEO_RATES,
    numericSeconds(5)
  ),
  "fal-ai/wan/v2.7/reference-to-video": perSecond(
    "fal-ai/wan/v2.7/reference-to-video",
    0.1,
    numericSeconds(5)
  ),
  "fal-ai/wan/v2.7/edit-video": perSecondTiered(
    "fal-ai/wan/v2.7/edit-video",
    [resolutionTier("1080p")],
    WAN_2P7_VIDEO_RATES,
    wanEditSeconds,
    videoCardAsOf
  ),

  // Video — Kling v3, audio-tiered. The page's third tier — audio with
  // voice control ($0.196/s pro, $0.154/s standard) — has no request field
  // to select on and is not represented.
  "fal-ai/kling-video/v3/pro/text-to-video": perSecondTiered(
    "fal-ai/kling-video/v3/pro/text-to-video",
    [generateAudio],
    KLING_V3_PRO_RATES,
    klingSeconds
  ),
  "fal-ai/kling-video/v3/pro/image-to-video": perSecondTiered(
    "fal-ai/kling-video/v3/pro/image-to-video",
    [generateAudio],
    KLING_V3_PRO_RATES,
    klingSeconds
  ),
  "fal-ai/kling-video/v3/standard/text-to-video": perSecondTiered(
    "fal-ai/kling-video/v3/standard/text-to-video",
    [generateAudio],
    KLING_V3_STANDARD_RATES,
    klingSeconds
  ),
  "fal-ai/kling-video/v3/standard/image-to-video": perSecondTiered(
    "fal-ai/kling-video/v3/standard/image-to-video",
    [generateAudio],
    KLING_V3_STANDARD_RATES,
    klingSeconds
  ),

  // Video — Kling o3 4K (flat; audio on or off bills the same)
  "fal-ai/kling-video/o3/4k/text-to-video": perSecond(
    "fal-ai/kling-video/o3/4k/text-to-video",
    0.42,
    klingSeconds
  ),
  "fal-ai/kling-video/o3/4k/image-to-video": perSecond(
    "fal-ai/kling-video/o3/4k/image-to-video",
    0.42,
    klingSeconds
  ),
  "fal-ai/kling-video/o3/4k/reference-to-video": perSecond(
    "fal-ai/kling-video/o3/4k/reference-to-video",
    0.42,
    klingSeconds
  ),

  // Video — Veo 3.1, resolution × audio tiered: 720p/1080p bill alike,
  // 4k escalates; audio-on (the default) doubles the sub-4k rate.
  "fal-ai/veo3.1": perSecondTiered(
    "fal-ai/veo3.1",
    [resolutionTier("720p"), generateAudio],
    VEO_3P1_RATES,
    veoSeconds
  ),
  "fal-ai/veo3.1/image-to-video": perSecondTiered(
    "fal-ai/veo3.1/image-to-video",
    [resolutionTier("720p"), generateAudio],
    VEO_3P1_RATES,
    veoSeconds
  ),

  // Video — Grok Imagine, resolution-tiered on output seconds. The flat
  // $0.002 image-input surcharge (i2v/r2v) is excluded: it is two orders of
  // magnitude below a second of output. extend-video: see GROK_EXTEND_RATES.
  "xai/grok-imagine-video/image-to-video": perSecondTiered(
    "xai/grok-imagine-video/image-to-video",
    [resolutionTier("720p")],
    { "480p": 0.05, "720p": 0.07 },
    numericSeconds(6)
  ),
  "xai/grok-imagine-video/reference-to-video": perSecondTiered(
    "xai/grok-imagine-video/reference-to-video",
    [resolutionTier("480p")],
    { "480p": 0.05, "720p": 0.07 },
    numericSeconds(8)
  ),
  "xai/grok-imagine-video/extend-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) =>
      grokExtendHinted(hints) ? numericSeconds(6)(p) : undefined,
    select: [
      {
        name: "resolution",
        pick: (_p, hints) => asString(hints?.inputResolution),
      },
    ],
    rates: GROK_EXTEND_RATES,
    extra: (_p, hints) => {
      const input = hintInputSeconds(hints);
      return input === undefined
        ? undefined
        : input * GROK_EXTEND_USD_PER_INPUT_SECOND;
    },
    warn: (_p, hints) =>
      grokExtendHinted(hints)
        ? []
        : [
            "fal 'xai/grok-imagine-video/extend-video': the request carries neither the source video's length nor its resolution, and both bill; declare costHints.inputDurationSeconds and costHints.inputResolution (480p or 720p; a larger source renders at 720p)",
          ],
    source: source("xai/grok-imagine-video/extend-video", learningPass1AsOf),
  },
  // Video edit — fal bills the source input at $0.01/s and the output at
  // $0.05/s (480p) or $0.07/s (720p). Output duration matches the source, so
  // the two components sum to $0.06/s and $0.08/s over the caller's known
  // duration hint. `auto` has no published deterministic tier and fails
  // closed, as does an omitted hint.
  "xai/grok-imagine-video/edit-video": perSecondTiered(
    "xai/grok-imagine-video/edit-video",
    [resolutionTier("auto")],
    { "480p": 0.06, "720p": 0.08 },
    hintedSeconds,
    grokEditAsOf
  ),
};
