import {
  SEEDANCE_2P0_SIZES,
  SEEDANCE_2P5_SIZES,
  SEEDANCE_2P6_SIZES,
  seedanceTokens,
  type SeedanceSizes,
} from "../seedance";
import type { CostHints } from "../types";
import { asObject, asString, hintInputSeconds } from "./helpers";
import type { ModelPricing, PerUnitPricing } from "./types";

function hasWanReferenceVideo(payload: Record<string, unknown>): boolean {
  const media = asObject(payload.input)?.media;
  return (
    Array.isArray(media) &&
    media.some((item) => asObject(item)?.type === "reference_video")
  );
}

function hasSeedanceReferenceVideo(p: Record<string, unknown>): boolean {
  return (
    Array.isArray(p.content) &&
    p.content.some((part) => asObject(part)?.type === "video_url")
  );
}

type SeedanceVersion = "2.0" | "2.5" | "2.5-flash" | "2.6" | "2.6-flash";

interface SeedanceTiers {
  name: string;
  /** The resolutions Nunchux prices, as a sentence part. */
  tiers: string;
  resolutions: readonly string[];
  sizes: SeedanceSizes;
  maxSeconds?: number;
}

const SEEDANCE_VERSIONS: Record<SeedanceVersion, SeedanceTiers> = {
  "2.0": {
    name: "Seedance 2.0",
    tiers: "480p, 720p and 1080p",
    resolutions: ["480p", "720p", "1080p"],
    sizes: SEEDANCE_2P0_SIZES,
  },
  "2.5": {
    name: "Seedance 2.5",
    tiers: "480p and 720p",
    resolutions: ["480p", "720p"],
    sizes: SEEDANCE_2P5_SIZES,
  },
  "2.5-flash": {
    name: "Seedance 2.5 Flash",
    tiers: "480p and 720p",
    resolutions: ["480p", "720p"],
    sizes: SEEDANCE_2P5_SIZES,
    maxSeconds: 30,
  },
  "2.6": {
    name: "Seedance 2.6",
    tiers: "720p, 1080p and 4k",
    resolutions: ["720p", "1080p", "4k"],
    sizes: SEEDANCE_2P6_SIZES,
    maxSeconds: 30,
  },
  "2.6-flash": {
    name: "Seedance 2.6 Flash",
    tiers: "720p and 1080p",
    resolutions: ["720p", "1080p"],
    sizes: SEEDANCE_2P6_SIZES,
    maxSeconds: 30,
  },
};

function nunchuxSeedanceTokens(
  version: SeedanceVersion,
  p: Record<string, unknown>,
  hints?: CostHints
): number | string {
  const seconds =
    p.duration === undefined ? hints?.durationSeconds : p.duration;
  if (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 4)
    return "Seedance requires the output duration in whole seconds (at least 4). Supply duration or costHints.durationSeconds.";
  const { name, tiers, resolutions, sizes, maxSeconds } =
    SEEDANCE_VERSIONS[version];
  if (maxSeconds !== undefined && seconds > maxSeconds)
    return `${name} accepts at most ${maxSeconds} output seconds.`;
  const resolution = p.resolution === undefined ? "720p" : p.resolution;
  if (typeof resolution !== "string" || !resolutions.includes(resolution))
    return `${name} prices ${tiers}.`;
  const inputSeconds = hasSeedanceReferenceVideo(p)
    ? hintInputSeconds(hints)
    : 0;
  if (inputSeconds === undefined)
    return "Seedance bills the input frames of reference videos. Pass their total length in costHints.inputDurationSeconds.";
  const hasFrame =
    Array.isArray(p.content) &&
    p.content.some((part) => {
      const item = asObject(part);
      return item?.type === "image_url" && item.role !== "reference_image";
    });
  // Text-only and reference-image receipts returned 16:9. A first frame sets the shape.
  const ratio = hasFrame ? hints?.aspectRatio : "16:9";
  // The 2.5 first-frame receipt reports an adaptive 281:374 shape. At 480p
  // the matching integer dimensions are 562 x 748: 97 frames yield
  // 39,820.77 tokens and the vendor billed 39,820 whole tokens.
  if (version !== "2.0" && resolution === "480p" && ratio === "281:374")
    return Math.floor(seedanceTokens([562, 748], seconds, inputSeconds));
  const shapes = sizes[resolution]!;
  if (ratio === undefined || !Object.hasOwn(shapes, ratio))
    return "Seedance follows the input frame. Pass its supported aspect ratio in costHints.aspectRatio.";
  return Math.round(seedanceTokens(shapes[ratio]!, seconds, inputSeconds));
}

function seedancePricing(
  version: SeedanceVersion,
  rates: PerUnitPricing["rates"],
  asOf = "2026-11-18"
): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "tokens",
    units: (p, hints) => {
      const result = nunchuxSeedanceTokens(version, p, hints);
      return typeof result === "number" ? result : undefined;
    },
    warn: (p, hints) => {
      const result = nunchuxSeedanceTokens(version, p, hints);
      return typeof result === "string" ? [result] : [];
    },
    select: [
      {
        name: "resolution tier",
        pick: (p) =>
          p.resolution === "1080p" || p.resolution === "4k"
            ? p.resolution
            : undefined,
      },
      {
        name: "video input",
        pick: (p) => (hasSeedanceReferenceVideo(p) ? "video_input" : "default"),
      },
    ],
    rates,
    source: { url: "https://nunchux.ai/pricing", asOf },
  };
}

// The Nunchux pricing feed lists the same token rates for GPT Image 2,
// 2.5 and 2.6 (price feed re-read 2026-12-03, credit_value_usd 1).
// gpt-image-2 does not offer high quality; that cap is a request rule,
// not a different rate. One credit equals one USD.
const GPT_IMAGE_TEXT_PER_TOKEN = 5 / 1e6;
const GPT_IMAGE_IMAGE_IN_PER_TOKEN = 8 / 1e6;
const GPT_IMAGE_IMAGE_OUT_PER_TOKEN = 30 / 1e6;

function tokenCount(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
    ? value
    : undefined;
}

interface GptImageTokens {
  text: number;
  imageIn: number;
  imageOut: number;
}

function gptImageTokens(hints?: CostHints): GptImageTokens | string {
  if (
    hints?.inputTokens === undefined ||
    hints.imageInputTokens === undefined ||
    hints.imageOutputTokens === undefined
  ) {
    return (
      "GPT Image bills text input at $5, image input at $8 and image output " +
      "at $30 per 1M tokens. Pass costHints.inputTokens, " +
      "costHints.imageInputTokens and costHints.imageOutputTokens from the " +
      "response usage. No estimate is quoted without them."
    );
  }
  const input = tokenCount(hints.inputTokens);
  const imageIn = tokenCount(hints.imageInputTokens);
  const imageOut = tokenCount(hints.imageOutputTokens);
  if (input === undefined || imageIn === undefined || imageOut === undefined) {
    return "costHints token counts must be non-negative integers";
  }
  if (imageIn > input) {
    return "costHints.imageInputTokens cannot exceed costHints.inputTokens";
  }
  if (hints.outputTokens !== undefined) {
    const output = tokenCount(hints.outputTokens);
    if (output === undefined) {
      return "costHints.outputTokens must be a non-negative integer";
    }
    if (imageOut > output) {
      return "costHints.imageOutputTokens cannot exceed costHints.outputTokens";
    }
    if (output !== imageOut) {
      return (
        "GPT Image publishes no text-output rate. costHints.outputTokens " +
        "must equal costHints.imageOutputTokens."
      );
    }
  }
  return { text: input - imageIn, imageIn, imageOut };
}

function gptImagePricing(): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "tokens",
    units: (_payload, hints) => {
      const tokens = gptImageTokens(hints);
      return typeof tokens === "string" ? undefined : tokens.imageOut;
    },
    select: [{ name: "component", pick: () => "image_output" }],
    rates: {
      text_input: GPT_IMAGE_TEXT_PER_TOKEN,
      image_input: GPT_IMAGE_IMAGE_IN_PER_TOKEN,
      image_output: GPT_IMAGE_IMAGE_OUT_PER_TOKEN,
    },
    extra: (_payload, hints) => {
      const tokens = gptImageTokens(hints);
      if (typeof tokens === "string") return undefined;
      return (
        tokens.text * GPT_IMAGE_TEXT_PER_TOKEN +
        tokens.imageIn * GPT_IMAGE_IMAGE_IN_PER_TOKEN
      );
    },
    warn: (_payload, hints) => {
      const tokens = gptImageTokens(hints);
      return typeof tokens === "string" ? [tokens] : [];
    },
    source: { url: "https://api.nunchux.com/pricing", asOf: "2026-12-04" },
  };
}

// Both /pricing and /v1/pricing (re-read 2026-11-30) list HappyHorse
// generation per output second by resolution, with no input billing: the
// HappyHorse page takes one first_frame for image-to-video and 1 to 9
// reference images for reference-to-video, and no clip or track. It defaults
// resolution to 1080P, the most expensive tier, and duration to 5 whole
// seconds, from 3 to 15.
function happyHorseVideo(rates: Record<string, number>): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (p) => {
      const duration = asObject(p.parameters)?.duration;
      const seconds = duration === undefined ? 5 : duration;
      return typeof seconds === "number" &&
        Number.isInteger(seconds) &&
        seconds >= 3 &&
        seconds <= 15
        ? seconds
        : undefined;
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => {
          const resolution = asObject(p.parameters)?.resolution;
          return resolution === undefined ? "1080P" : asString(resolution);
        },
      },
    ],
    rates,
    source: { url: "https://nunchux.ai/pricing", asOf: "2026-11-30" },
  };
}
// HappyHorse 1.1 sells 480P; 1.0 does not.
const HAPPYHORSE_1P1_RATES = { "480P": 0.07, "720P": 0.14, "1080P": 0.18 };
const HAPPYHORSE_1P0_RATES = { "720P": 0.14, "1080P": 0.24 };

function wanGenerationPricing(
  rates: PerUnitPricing["rates"],
  maxOutputSeconds: number,
  asOf: string,
  reference?: { cap: number; totalLimit?: number }
): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const duration = asObject(p.parameters)?.duration;
      const output = duration === undefined ? 5 : duration;
      if (
        typeof output !== "number" ||
        !Number.isInteger(output) ||
        output < 2 ||
        output > maxOutputSeconds
      )
        return undefined;
      if (!reference || !hasWanReferenceVideo(p)) return output;
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      const seconds = output + Math.min(input, reference.cap);
      return reference.totalLimit === undefined ||
        seconds <= reference.totalLimit
        ? seconds
        : undefined;
    },
    warn: (p, hints) =>
      reference &&
      hasWanReferenceVideo(p) &&
      hintInputSeconds(hints) === undefined
        ? [
            "Wan reference videos bill by length. Pass their total seconds in costHints.inputDurationSeconds.",
          ]
        : [],
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => {
          const resolution = asObject(p.parameters)?.resolution;
          return resolution === undefined ? "1080P" : asString(resolution);
        },
      },
    ],
    rates,
    source: { url: "https://nunchux.ai/pricing", asOf },
  };
}

const WAN_2P7_RATES = { "720P": 0.1, "1080P": 0.15 };
const wan27Output = wanGenerationPricing(WAN_2P7_RATES, 15, "2026-11-30");

function h3FastTier(p: Record<string, unknown>) {
  return p.tier === undefined ? "radical_speed" : asString(p.tier);
}

function h3FastEdge(p: Record<string, unknown>) {
  const size = asObject(p.extra)?.short_edge;
  if (size === undefined) return "768";
  return typeof size === "number" ? String(size) : undefined;
}

function h3FastRefCount(p: Record<string, unknown>, role: string) {
  return Array.isArray(p.refs)
    ? p.refs.filter((item) => asObject(item)?.role === role).length
    : 0;
}

function h3FastClipSeconds(p: Record<string, unknown>, hints?: CostHints) {
  const clips = h3FastRefCount(p, "reference_video");
  if (clips === 0) return 0;
  const seconds = hintInputSeconds(hints);
  return seconds !== undefined && seconds >= 2 * clips && seconds <= 15
    ? seconds
    : undefined;
}

const h3FastExtraImageRates: Record<string, number> = {
  "radical_value|480": 0.009,
  "radical_value|768": 0.012,
  "radical_speed|480": 0.011,
  "radical_speed|768": 0.015,
};

const h3FastPricing: PerUnitPricing = {
  kind: "perUnit",
  unit: "seconds",
  units: (p) => {
    const seconds = p.duration === undefined ? 5.1667 : p.duration;
    return typeof seconds === "number" && seconds >= 4 && seconds <= 15
      ? seconds
      : undefined;
  },
  select: [
    { name: "tier", required: true, pick: h3FastTier },
    { name: "short_edge", required: true, pick: h3FastEdge },
  ],
  rates: {
    "radical_value|480": 0.018,
    "radical_value|768": 0.024,
    "radical_speed|480": 0.022,
    "radical_speed|768": 0.03,
  },
  source: { url: "https://api.nunchux.com/pricing", asOf: "2026-12-01" },
};

function klingImage4Count(p: Record<string, unknown>, hints?: CostHints) {
  const settings = asObject(p.settings) ?? {};
  const { result_type = "single", n = 1, series_amount = 4 } = settings;
  if (result_type === "single") {
    if (settings.series_amount !== undefined) return undefined;
    return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 9
      ? n
      : undefined;
  }
  if (result_type !== "series" || settings.n !== undefined) return undefined;
  const count = series_amount === "auto" ? hints?.outputImages : series_amount;
  return typeof count === "number" &&
    Number.isInteger(count) &&
    count >= 2 &&
    count <= 10
    ? count
    : undefined;
}

function kling4HasInput(p: Record<string, unknown>, type: string) {
  return (
    Array.isArray(p.contents) &&
    p.contents.some((item) => asObject(item)?.type === type)
  );
}

const hasKling4VideoInput = (p: Record<string, unknown>) =>
  kling4HasInput(p, "feature_video") || kling4HasInput(p, "base_video");

const kling4OmniVideoInput = {
  name: "video input",
  pick: (p: Record<string, unknown>) =>
    hasKling4VideoInput(p) ? "video" : undefined,
};

function klingVideoPricing(
  maxDuration: number,
  defaultResolution: string,
  rates: Record<string, number>
): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (p) => {
      const duration = asObject(p.settings)?.duration;
      if (duration === undefined) return 10;
      return typeof duration === "number" &&
        Number.isInteger(duration) &&
        duration >= 3 &&
        duration <= maxDuration
        ? duration
        : undefined;
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => {
          const res = asObject(p.settings)?.resolution;
          return res === undefined ? defaultResolution : asString(res);
        },
      },
    ],
    rates,
    source: { url: "https://api.nunchux.com/pricing", asOf: "2026-12-01" },
  };
}
const kling4VideoPricing = klingVideoPricing(30, "1080p", {
  "720p": 0.157,
  "1080p": 0.2355,
});
const kling4FlashVideoPricing = klingVideoPricing(20, "720p", {
  "720p": 0.094,
});

function seedreamSizeBand(size: unknown): string | undefined {
  if (size === undefined || size === "2K") return "2K";
  if (size === "1K" || size === "1.5K") return size;
  if (typeof size !== "string") return undefined;
  const match = /^([1-9]\d*)x([1-9]\d*)$/.exec(size);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  const pixels = width * height;
  if (
    width > height * 16 ||
    height > width * 16 ||
    pixels < 921_600 ||
    pixels > 4_624_220
  )
    return undefined;
  return pixels <= 2_601_123 ? "1.5K" : "2K";
}

export const nunchux: Record<string, ModelPricing> = {
  // Both /pricing and /v1/pricing list 480P/720P/1080P at $0.05/$0.10/$0.20
  // per second, with at most 15 seconds of billable reference video.
  "wan3.0-video": wanGenerationPricing(
    { "480P": 0.05, "720P": 0.1, "1080P": 0.2 },
    30,
    "2026-11-18",
    { cap: 15, totalLimit: 30 }
  ),
  // Both feeds list wan3.0-video-prime at $0.068/$0.14/$0.28 per second for
  // 480P/720P/1080P with the same 15 billable reference seconds (re-read
  // 2026-11-30). Alibaba bills a Prime task it runs at the standard rate at
  // the standard price; Nunchux lists no such fallback, so this quotes Prime.
  "wan3.0-video-prime": wanGenerationPricing(
    { "480P": 0.068, "720P": 0.14, "1080P": 0.28 },
    30,
    "2026-11-30",
    { cap: 15, totalLimit: 30 }
  ),
  "wan2.7-t2v": wan27Output,
  "wan2.7-i2v": wan27Output,
  "wan2.7-r2v": wanGenerationPricing(WAN_2P7_RATES, 15, "2026-11-30", {
    cap: 5,
  }),
  // Both /pricing and /v1/pricing list wan2.7-videoedit at $0.10/$0.15 per
  // second for 720P/1080P (no 480P) with input_video_billed true and
  // max_billable_input_video_seconds 10: the source clip bills as well.
  "wan2.7-videoedit": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const source = hintInputSeconds(hints);
      if (source === undefined) return undefined;
      const duration = asObject(p.parameters)?.duration;
      if (
        duration !== undefined &&
        (typeof duration !== "number" ||
          !Number.isInteger(duration) ||
          duration < 2 ||
          duration > 10)
      )
        return undefined;
      const output = duration ?? source;
      return output + Math.min(source, output, 10);
    },
    warn: (_p, hints) =>
      hintInputSeconds(hints) === undefined
        ? [
            "Wan 2.7 edits bill the source clip's length. Pass it in costHints.inputDurationSeconds.",
          ]
        : [],
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => {
          const resolution = asObject(p.parameters)?.resolution;
          return resolution === undefined ? "1080P" : asString(resolution);
        },
      },
    ],
    rates: WAN_2P7_RATES,
    source: { url: "https://nunchux.ai/pricing", asOf: "2026-11-18" },
  },
  // Both feeds list happyhorse-1.0-video-edit at $0.14/$0.24 per second for
  // 720P/1080P with input_video_billed true and max_billable_input_video_seconds
  // 15. The HappyHorse page documents no edit, so 1080P, the family's default
  // and most expensive tier, stands in for a missing resolution.
  "happyhorse-1.0-video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const source = hintInputSeconds(hints);
      if (source === undefined) return undefined;
      const duration = asObject(p.parameters)?.duration;
      if (
        duration !== undefined &&
        (typeof duration !== "number" ||
          !Number.isInteger(duration) ||
          duration < 3 ||
          duration > 15)
      )
        return undefined;
      return (duration ?? source) + Math.min(source, 15);
    },
    warn: (_p, hints) =>
      hintInputSeconds(hints) === undefined
        ? [
            "HappyHorse edits bill the source clip's length. Pass it in costHints.inputDurationSeconds.",
          ]
        : [],
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => {
          const resolution = asObject(p.parameters)?.resolution;
          return resolution === undefined ? "1080P" : asString(resolution);
        },
      },
    ],
    rates: { "720P": 0.14, "1080P": 0.24 },
    source: { url: "https://nunchux.ai/pricing", asOf: "2026-11-18" },
  },
  "happyhorse-1.1-t2v": happyHorseVideo(HAPPYHORSE_1P1_RATES),
  "happyhorse-1.1-i2v": happyHorseVideo(HAPPYHORSE_1P1_RATES),
  "happyhorse-1.1-r2v": happyHorseVideo(HAPPYHORSE_1P1_RATES),
  "happyhorse-1.0-t2v": happyHorseVideo(HAPPYHORSE_1P0_RATES),
  "happyhorse-1.0-i2v": happyHorseVideo(HAPPYHORSE_1P0_RATES),
  "happyhorse-1.0-r2v": happyHorseVideo(HAPPYHORSE_1P0_RATES),
  // The feed's rates per million completion tokens, read 2026-12-23. The
  // Nunchux docs page did not list 2.6 that day, so the 30 s limit is
  // ByteDance's. A 4 s 720p clip of a 3:4 first frame billed 87,850 tokens.
  "dreamina-seedance-2-6-261215": seedancePricing(
    "2.6",
    {
      default: 11.7 / 1e6,
      video_input: 7 / 1e6,
      "1080p|default": 12.8 / 1e6,
      "1080p|video_input": 7.7 / 1e6,
      "4k|default": 5.2 / 1e6,
      "4k|video_input": 3.2 / 1e6,
    },
    "2026-12-23"
  ),
  // The feed prices 1080p below 720p, as ByteDance does. The same 4 s 720p
  // clip billed 87,850 tokens here too, $0.412895.
  "dreamina-seedance-2-6-flash-261215": seedancePricing(
    "2.6-flash",
    {
      default: 4.7 / 1e6,
      video_input: 2.8 / 1e6,
      "1080p|default": 4.2 / 1e6,
      "1080p|video_input": 2.5 / 1e6,
    },
    "2026-12-23"
  ),
  // Both feeds list 480p|720p/default at $10.70/M completion tokens and
  // 480p|720p/video_input at $6.40/M. Neither feed splits the rate by audio.
  // A silent 480p, 16:9, 4-second render reported 38,830 completion tokens.
  "dreamina-seedance-2-5-flash-261115": seedancePricing(
    "2.5-flash",
    {
      default: 7 / 1e6,
      video_input: 4.3 / 1e6,
    },
    "2026-12-01"
  ),
  "dreamina-seedance-2-5-260628": seedancePricing("2.5", {
    default: 10.7 / 1e6,
    video_input: 6.4 / 1e6,
  }),
  // Both public and account feeds quote $7.00/$4.30 per million tokens
  // at 480p and 720p, and $7.70/$4.70 at 1080p (default/reference video),
  // re-read 2026-11-30. A free empty-content probe that day showed Nunchux
  // forwards 1080p for this id ("supported: 480p, 720p, 1080p").
  "dreamina-seedance-2-0-260128": seedancePricing(
    "2.0",
    {
      default: 7 / 1e6,
      video_input: 4.3 / 1e6,
      "1080p|default": 7.7 / 1e6,
      "1080p|video_input": 4.7 / 1e6,
    },
    "2026-11-30"
  ),
  // Both feeds, re-read 2026-11-30, list 2.0 Fast and 2.0 Mini at 480p and
  // 720p only, per million completion tokens without and with a reference
  // video. Nunchux refuses 1080p for both (400 unpriced_request), so a 1080p
  // request finds no rate. Tokens follow ByteDance's 2.0-series size table,
  // as fal prices the same two models.
  "dreamina-seedance-2-0-fast-260128": seedancePricing(
    "2.0",
    { default: 5.6 / 1e6, video_input: 3.3 / 1e6 },
    "2026-11-30"
  ),
  "dreamina-seedance-2-0-mini-260615": seedancePricing(
    "2.0",
    { default: 3.5 / 1e6, video_input: 2.1 / 1e6 },
    "2026-11-30"
  ),
  // /pricing and /v1/pricing quote 0.03024 / 0.04536 / 0.1017 USD
  // after Google's standard 10% discount. The table stores list USD.
  "gemini-nano-banana-2.1": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "image_size",
        required: true,
        pick: (p) => {
          const size = asObject(p.response_format)?.image_size;
          return size === undefined ? "4K" : asString(size);
        },
      },
    ],
    rates: { "1K": 0.0336, "2K": 0.0504, "4K": 0.113 },
    source: { url: "https://nunchux.ai/pricing", asOf: "2026-11-18" },
  },
  // Served on /v2 only. The feed quotes Google's list price for each size,
  // with no 512 or 8K row; an omitted image_size bills at 4K.
  "gemini-nano-banana-3": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "image_size",
        required: true,
        pick: (p) => {
          const size = asObject(p.response_format)?.image_size;
          return size === undefined ? "4K" : asString(size);
        },
      },
    ],
    rates: { "1K": 0.0336, "2K": 0.0504, "4K": 0.113 },
    source: { url: "https://api.nunchux.com/pricing", asOf: "2026-12-09" },
  },
  "dola-seedream-5-5-261028": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      { name: "size", required: true, pick: (p) => seedreamSizeBand(p.size) },
    ],
    rates: { "1K": 0.02, "1.5K": 0.02, "2K": 0.035 },
    extra: ({ image }) => {
      if (image === undefined) return 0;
      if (typeof image === "string" && image.length > 0) return 0.008;
      if (
        !Array.isArray(image) ||
        image.length < 1 ||
        image.length > 10 ||
        !image.every((item) => typeof item === "string" && item.length > 0)
      )
        return undefined;
      return image.length * 0.008;
    },
    source: { url: "https://nunchux.ai/pricing", asOf: "2026-12-04" },
  },
  "klingai/image-generation/kling-image-4.0": {
    kind: "perUnit",
    unit: "images",
    units: klingImage4Count,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => asString(asObject(p.settings)?.resolution ?? "2k"),
      },
    ],
    rates: { "2k": 0.063, "4k": 0.094, "8k": 0.157 },
    extra: (p) => {
      if (!Array.isArray(p.contents)) return undefined;
      const refs = p.contents.filter((item) => {
        const type = asObject(item)?.type;
        return type === "refer_image" || type === "element";
      });
      return refs.length <= 10 ? refs.length * 0.003 : undefined;
    },
    warn: (p, hints) => {
      if (klingImage4Count(p, hints) !== undefined) return [];
      return asObject(p.settings)?.series_amount === "auto"
        ? ["Pass the returned series size (2–10) in costHints.outputImages."]
        : [
            "Use n (1–9) for single images or series_amount (2–10 or auto) for a series.",
          ];
    },
    source: { url: "https://api.nunchux.com/pricing", asOf: "2026-12-04" },
  },
  "klingai/image-to-video/kling-4.0": kling4VideoPricing,
  "klingai/image-to-video/kling-4.0-flash": kling4FlashVideoPricing,
  "klingai/omni-video/kling-4.0": {
    ...kling4VideoPricing,
    units: (p, hints) => {
      if (
        asObject(p.settings)?.duration !== undefined ||
        !kling4HasInput(p, "base_video")
      )
        return kling4VideoPricing.units(p, hints);
      // A reference clip's length must not be used as the length of the base edit.
      const duration =
        hints?.durationSeconds ??
        (kling4HasInput(p, "feature_video")
          ? undefined
          : hintInputSeconds(hints));
      return typeof duration === "number" && duration >= 3 && duration <= 30
        ? duration
        : undefined;
    },
    warn: (p, hints) =>
      kling4HasInput(p, "base_video") &&
      asObject(p.settings)?.duration === undefined &&
      hints?.durationSeconds === undefined &&
      (kling4HasInput(p, "feature_video") ||
        hintInputSeconds(hints) === undefined)
        ? [
            "An edit without settings.duration follows the base video. Supply its length in costHints.durationSeconds.",
          ]
        : [],
    select: [...kling4VideoPricing.select, kling4OmniVideoInput],
    rates: {
      ...kling4VideoPricing.rates,
      "720p|video": 0.0942,
      "1080p|video": 0.1413,
    },
  },
  "klingai/omni-video/kling-4.0-flash": {
    ...kling4FlashVideoPricing,
    units: (payload, hints) => {
      if (
        hasKling4VideoInput(payload) &&
        hints?.inputDurationSeconds !== undefined
      ) {
        const seconds = hintInputSeconds(hints);
        if (seconds === undefined || seconds < 3 || seconds > 20)
          return undefined;
      }
      return kling4FlashVideoPricing.units(payload, hints);
    },
    select: [...kling4FlashVideoPricing.select, kling4OmniVideoInput],
    rates: { ...kling4FlashVideoPricing.rates, "720p|video": 0.063 },
  },
  "klingai/text-to-video/kling-4.0": kling4VideoPricing,
  "klingai/text-to-video/kling-4.0-flash": kling4FlashVideoPricing,
  "nunchux-minimax-h3-fast-fl2va": h3FastPricing,
  "nunchux-minimax-h3-fast-ref2va": {
    ...h3FastPricing,
    units: (p, hints) => {
      const output = h3FastPricing.units(p);
      const input = h3FastClipSeconds(p, hints);
      return input === undefined || output === undefined
        ? undefined
        : input + output;
    },
    warn: (p, hints) =>
      h3FastClipSeconds(p, hints) === undefined
        ? [
            "Supply the combined reference clip length in costHints.inputDurationSeconds (2–15 seconds per clip, up to 15 seconds total). Nunchux bills 15 seconds for a clip whose duration it cannot read.",
          ]
        : [],
    extra: (p) => {
      const count = Math.max(0, h3FastRefCount(p, "reference_image") - 5);
      const rate = h3FastExtraImageRates[`${h3FastTier(p)}|${h3FastEdge(p)}`];
      return rate === undefined ? undefined : count * rate;
    },
  },
  // /pricing and /v1/pricing quote MiniMax-H3 at 0.072 / 0.117 per second
  // (768P / 2K), 5 input images free and 0.036 per extra image, after
  // MiniMax's standard 10% discount. The table stores list USD.
  "MiniMax-H3": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const duration = p.duration;
      if (
        typeof duration !== "number" ||
        !Number.isInteger(duration) ||
        duration < 4 ||
        duration > 15
      )
        return undefined;
      if (minimaxReferences(p, "video_url") === 0) return duration;
      const input = hintInputSeconds(hints);
      return input === undefined ? undefined : duration + input;
    },
    warn: (p, hints) =>
      minimaxReferences(p, "video_url") > 0 &&
      hintInputSeconds(hints) === undefined
        ? [
            "MiniMax reference videos bill per second at the output rate. Pass their total seconds in costHints.inputDurationSeconds.",
          ]
        : [],
    select: [
      // The docs state no default resolution, so a missing one fails closed.
      {
        name: "resolution",
        required: true,
        pick: (p) => asString(p.resolution),
      },
    ],
    rates: { "768P": 0.08, "2K": 0.13 },
    extra: (p) => Math.max(0, minimaxReferences(p, "image_url") - 5) * 0.04,
    source: { url: "https://nunchux.ai/pricing", asOf: "2026-11-18" },
  },
  "gpt-image-2.6-sunburst": gptImagePricing(),
  "gpt-image-2.6-flare": gptImagePricing(),
  "gpt-image-2.5-sunburst": gptImagePricing(),
  "gpt-image-2.5-flare": gptImagePricing(),
  "gpt-image-2": gptImagePricing(),
};

/** Reference media items of one container type in a MiniMax content array. */
function minimaxReferences(
  payload: Record<string, unknown>,
  type: "image_url" | "video_url"
): number {
  const content = payload.content;
  if (!Array.isArray(content)) return 0;
  return content.filter((item) => {
    const part = asObject(item);
    return part?.type === type && String(part.role).startsWith("reference_");
  }).length;
}
