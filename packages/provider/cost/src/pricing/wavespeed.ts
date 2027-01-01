import type { CostHints } from "../types";
import type { ModelPricing, PerUnitPricing } from "./types";
import {
  asNumber,
  asObject,
  asString,
  hintInputSeconds,
  hintSeconds,
} from "./helpers";

// WaveSpeed list prices, keyed by the WaveSpeed model id (the path after
// /api/v3/ in its submit URL). Each model page embeds its pricing record:
// base_price in micro-USD, a JSONata-style formula over the request, and the
// discount_rate a running promotion pays, in percent. The rows price the LIST
// amount, before any discount. While a promotion runs WaveSpeed bills less,
// and its billing record carries both figures (price = billed,
// order.origin_price = list). Read 2026-11-02, and checked against free
// quotes (POST /api/v3/model/price) the same day.
const source = (modelId: string, asOf = "2026-11-02") => ({
  url: `https://wavespeed.ai/models/${modelId}`,
  asOf,
});

// The requested duration, or the model's default when the request omits it.
// A duration that is present but not a number fails closed.
const requestedSeconds =
  (fallback: number) =>
  (p: Record<string, unknown>): number | undefined =>
    p.duration === undefined ? fallback : asNumber(p.duration);

// The requested duration, capped where the formula caps it.
const cappedSeconds =
  (fallback: number, max: number) =>
  (p: Record<string, unknown>): number | undefined => {
    const duration = requestedSeconds(fallback)(p);
    return duration === undefined ? undefined : Math.min(duration, max);
  };

// Whole seconds for a formula that rounds the duration up and clamps it to
// the model's range.
const clampedSeconds =
  (fallback: number, min: number, max: number) =>
  (p: Record<string, unknown>): number | undefined => {
    const duration = requestedSeconds(fallback)(p);
    if (duration === undefined) return undefined;
    return Math.min(Math.max(Math.ceil(duration), min), max);
  };

const hasItems = (p: Record<string, unknown>, key: string) =>
  Array.isArray(p[key]) && (p[key] as unknown[]).length > 0;

// Seedance bills reference videos by their measured length, clamped to 2 s
// and the model's total, on top of the output seconds. Only
// costHints.inputDurationSeconds can carry that length, so a request with
// reference videos and no hint fails closed. The formula's output fallback,
// $max([4, $ref]), never fires: WaveSpeed fills in the catalog's default
// duration, 5 s, before pricing (free quotes, 2026-11-06).
const seedanceUnits =
  (maxReference: number) =>
  (p: Record<string, unknown>, hints?: CostHints): number | undefined => {
    if (!hasItems(p, "reference_videos")) return requestedSeconds(5)(p);
    const input = hintInputSeconds(hints);
    if (input === undefined) return undefined;
    const reference = Math.min(
      Math.ceil(Math.min(Math.max(input, 2), maxReference)),
      maxReference
    );
    const output = requestedSeconds(5)(p);
    return output === undefined ? undefined : Math.max(2, reference) + output;
  };

const seedanceSelect: PerUnitPricing["select"] = [
  {
    name: "videoInput",
    pick: (p) => (hasItems(p, "reference_videos") ? "video" : "no-video"),
  },
  { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
];

// Seedance 2.6 with reference videos bills input plus output seconds. The
// input counts at least 2 s per clip and at least two thirds of the output,
// each rounded up, and at most 30 s in all (llms.txt and free quotes,
// 2026-12-23: a 3 s clip bills 4 s beside a 5 s output and 20 s beside 30 s).
// costHints.inputDurationSeconds carries the clips' combined length, so the
// 2 s minimum is exact for one clip or for clips of at least 2 s.
const seedance2p6ReferenceUnits = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const output = requestedSeconds(5)(p);
  if (!hasItems(p, "reference_videos") || output === undefined) return output;
  const input = hintInputSeconds(hints);
  if (input === undefined) return undefined;
  const clips = (p.reference_videos as unknown[]).length;
  const billed = Math.max(
    Math.ceil(input),
    2 * clips,
    Math.ceil((2 * output) / 3)
  );
  return Math.min(billed, 30) + output;
};

const seedance2p6ReferenceSelect: PerUnitPricing["select"] = [
  {
    name: "videoInput",
    pick: (p) => (hasItems(p, "reference_videos") ? "video" : "no-video"),
  },
  {
    name: "resolution",
    required: true,
    pick: (p) => (p.resolution === undefined ? "720p" : asString(p.resolution)),
  },
];

// Seedance 2.6 extend bills the source the way it bills one reference video:
// rounded up, at least two thirds of the new footage and at most 30 s, plus
// the new footage (llms.txt and free quotes, 2026-12-23).
const seedance2p6ExtendUnits = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined =>
  seedance2p6ReferenceUnits({ ...p, reference_videos: [p.video] }, hints);

// A video edit bills the input clip's seconds as well as the output's. Only
// costHints.inputDurationSeconds can carry the input's length, so an edit
// without it fails closed.
const editedVideoWarn =
  (modelId: string) =>
  (_p: Record<string, unknown>, hints?: CostHints): string[] =>
    hintInputSeconds(hints) === undefined
      ? [
          `wavespeed '${modelId}': the input video bills by its length; pass costHints.inputDurationSeconds`,
        ]
      : [];

// The input clip's whole seconds, capped where the formula caps them.
const sourceSeconds =
  (max: number) =>
  (hints?: CostHints): number | undefined => {
    const input = hintInputSeconds(hints);
    return input === undefined ? undefined : Math.min(Math.ceil(input), max);
  };

// FLUX 3 rounds the duration up and caps it at 20 s, and compares the
// resolution lowercased.
const flux3Units = (p: Record<string, unknown>): number | undefined => {
  const duration = requestedSeconds(5)(p);
  return duration === undefined ? undefined : Math.min(Math.ceil(duration), 20);
};

const flux3Select: PerUnitPricing["select"] = [
  {
    name: "resolution",
    pick: (p) => asString(p.resolution)?.toLowerCase() ?? "720p",
  },
];

// FLUX 3.1 Image on WaveSpeed: USD per image by mode and resolution, from
// free quotes (POST /api/v3/model/price, discount_rate 100) and the model
// card read 2026-12-06. Aspect ratio, output format and bounding boxes add
// nothing. Defaults are mode="quality" and resolution="1k".
const FLUX_3P1_IMAGE_RATES: Record<string, number> = {
  "quality|1k": 0.03,
  "quality|2k": 0.06,
  "quality|4k": 0.28,
  "fast|1k": 0.015,
  "fast|2k": 0.04,
  "fast|4k": 0.11,
};

const flux3p1ImageSelect: PerUnitPricing["select"] = [
  {
    name: "mode",
    required: true,
    pick: (p) => (p.mode === undefined ? "quality" : asString(p.mode)),
  },
  {
    name: "resolution",
    required: true,
    pick: (p) => (p.resolution === undefined ? "1k" : asString(p.resolution)),
  },
];

// FLUX 3.1 Video on WaveSpeed: USD per billed second by mode (quality default,
// or fast) and resolution (720p default, 1080p, 2k, 4k).
const flux3p1VideoSelect: PerUnitPricing["select"] = [
  {
    name: "mode",
    required: true,
    pick: (p) => (p.mode === undefined ? "quality" : asString(p.mode)),
  },
  {
    name: "resolution",
    required: true,
    pick: (p) => (p.resolution === undefined ? "720p" : asString(p.resolution)),
  },
];

// Reference videos bill by their length, which only
// costHints.inputDurationSeconds can carry. `key` names the request's list of
// reference videos.
const referenceVideosWarn =
  (modelId: string, key = "reference_videos") =>
  (p: Record<string, unknown>, hints?: CostHints): string[] =>
    hasItems(p, key) && hintInputSeconds(hints) === undefined
      ? [
          `wavespeed '${modelId}': ${key} bill by their length; pass costHints.inputDurationSeconds`,
        ]
      : [];

// MiniMax H3 reference-to-video bills the output seconds plus, when the
// request carries reference videos, their combined length held to
// `minimum`-15 s and rounded up. costHints.inputDurationSeconds carries that
// combined length, so the minimum applies to the sum (exact for one clip, or
// for clips of at least `minimum` seconds). The MiniMax-hosted routes hold
// each clip to 2 s; WaveSpeed's open-weights routes publish no minimum.
const minimaxH3ReferenceUnits =
  (
    output: (p: Record<string, unknown>) => number | undefined,
    minimum = 2
  ): PerUnitPricing["units"] =>
  (p, hints) => {
    const seconds = output(p);
    if (seconds === undefined || !hasItems(p, "reference_videos")) {
      return seconds;
    }
    const input = hintInputSeconds(hints);
    return input === undefined
      ? undefined
      : seconds + Math.ceil(Math.min(Math.max(input, minimum), 15));
  };

// MiniMax H3 reference-to-video: the first five reference images are free,
// each one after that adds `usd`.
const minimaxH3ExtraImages =
  (usd: number): PerUnitPricing["extra"] =>
  (p) => {
    if (p.reference_images === undefined) return 0;
    if (!Array.isArray(p.reference_images)) return undefined;
    return Math.max(0, p.reference_images.length - 5) * usd;
  };

// WaveSpeed's open-weights MiniMax H3 reference-to-video routes add 0.02 USD
// for each reference image and each reference audio clip.
const minimaxH3OpenWeightsReferenceExtra: PerUnitPricing["extra"] = (p) => {
  const images = p.reference_images ?? [];
  const audios = p.reference_audios ?? [];
  if (!Array.isArray(images) || !Array.isArray(audios)) return undefined;
  return 0.02 * (images.length + audios.length);
};

const wan3p0EditUnits: PerUnitPricing["units"] = (p, hints) => {
  const input = hintInputSeconds(hints);
  if (input === undefined) return undefined;
  const source = Math.min(15, Math.max(1, Math.ceil(input)));
  const output = requestedSeconds(Math.max(2, source))(p);
  return output === undefined ? undefined : source + Math.min(output, 15);
};

const wan3p0VideoPricing = {
  kind: "perUnit",
  unit: "seconds",
  units: clampedSeconds(5, 2, 30),
  select: [
    { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
  ],
  rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
} satisfies Omit<PerUnitPricing, "source">;

// Free quotes (POST /api/v3/model/price, discount_rate 90) read 2026-12-09
// across all five Wan 3.0 Prime routes cut list rates from
// 0.075/0.15/0.30 to 0.07/0.14/0.28 USD/s (5 s list 0.35/0.70/1.40 USD;
// catalog base_price 0.14, or 0.42 on reference-to-video).
const wan3p0PrimeVideoPricing = {
  ...wan3p0VideoPricing,
  rates: { "480p": 0.07, "720p": 0.14, "1080p": 0.28 },
} satisfies Omit<PerUnitPricing, "source">;

// Kling 4.0 text- and image-to-video bill the same list rate per output second.
const klingV4p0VideoPricing = {
  kind: "perUnit",
  unit: "seconds",
  units: requestedSeconds(5),
  select: [
    { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    {
      name: "dynamic_range",
      pick: (p) => asString(p.dynamic_range) ?? "sdr",
    },
  ],
  rates: {
    "720p|sdr": 0.157,
    "1080p|sdr": 0.235,
    "1080p|hdr": 0.282,
    "4k|sdr": 0.549,
    "4k|hdr": 0.627,
  },
} satisfies Omit<PerUnitPricing, "source">;

// GPT Image 2.6 on WaveSpeed, Sunburst and Flare alike: USD per image by
// quality and resolution, from free quotes (POST /api/v3/model/price) read
// 2026-11-16, list price.
const GPT_IMAGE_2P6_RATES: Record<string, number> = {
  "low|1k": 0.03,
  "low|2k": 0.06,
  "low|4k": 0.1,
  "medium|1k": 0.05,
  "medium|2k": 0.1,
  "medium|4k": 0.18,
  "high|1k": 0.06,
  "high|2k": 0.12,
  "high|4k": 0.21,
  "xhigh|1k": 0.11,
  "xhigh|2k": 0.21,
  "xhigh|4k": 0.38,
  "max|1k": 0.25,
  "max|2k": 0.47,
  "max|4k": 0.85,
};

const gptImage2p6Select: PerUnitPricing["select"] = [
  { name: "quality", pick: (p) => asString(p.quality) ?? "medium" },
  { name: "resolution", pick: (p) => asString(p.resolution) ?? "1k" },
];

// GPT Image 2.5 on WaveSpeed, Sunburst and Flare alike: USD per image by
// quality and resolution, from free quotes (POST /api/v3/model/price) read
// 2026-11-16, list price. The output format and aspect ratio add nothing.
const GPT_IMAGE_2P5_RATES: Record<string, number> = {
  "low|1k": 0.01,
  "low|2k": 0.02,
  "low|4k": 0.03,
  "medium|1k": 0.024,
  "medium|2k": 0.04,
  "medium|4k": 0.07,
  "high|1k": 0.09,
  "high|2k": 0.15,
  "high|4k": 0.27,
  "xhigh|1k": 0.16,
  "xhigh|2k": 0.27,
  "xhigh|4k": 0.48,
  "max|1k": 0.36,
  "max|2k": 0.6,
  "max|4k": 1,
};

// svg adds 0.02 USD to a GPT Image 2.6 text-to-image request.
const svgSurcharge = (p: Record<string, unknown>): number | undefined => {
  if (p.output_format === undefined) return 0;
  const format = asString(p.output_format);
  if (format === undefined) return undefined;
  return format === "svg" ? 0.02 : 0;
};

// A GPT Image 2.6 or 2.5 edit adds 0.015 USD per input image, and 0.015 USD
// once when a mask_image or a markup_image is sent (the 2.5 edit takes no
// markup_image).
const editSurcharge = (p: Record<string, unknown>): number | undefined => {
  if (!Array.isArray(p.images)) return undefined;
  const guided = p.mask_image !== undefined || p.markup_image !== undefined;
  return 0.015 * p.images.length + (guided ? 0.015 : 0);
};

// Nano Banana 2.1 and 3 on WaveSpeed: each enabled search (web, image) adds
// a flat fee, 0.014 USD on Nano Banana 2.1 and 0.015 USD on Nano Banana 3
// (from 2026-12-13; it was 0.014 before). A flag that is present but not a
// boolean fails closed.
const searchSurcharge =
  (usdPerSearch: number) =>
  (p: Record<string, unknown>): number | undefined => {
    const flags = [p.enable_web_search, p.enable_image_search];
    if (flags.some((flag) => flag !== undefined && typeof flag !== "boolean"))
      return undefined;
    return usdPerSearch * flags.filter((flag) => flag === true).length;
  };
const nanoBanana2p1Search = searchSurcharge(0.014);
const nanoBanana3Search = searchSurcharge(0.015);

const seedreamV5p5OutputRates = {
  "1k": 0.02,
  "1.5k": 0.02,
  "2k": 0.035,
  "3k": 0.079,
};

// WaveSpeed counts Unicode code points (runes) on `text` for both Eleven v4 and
// Eleven v4 Turbo, as confirmed by free POST /api/v3/model/price quotes on
// 2026-12-25: "😀" quoted 1 character ($0.00006 on Turbo, $0.00012 on v4) and
// 10,000 emoji quoted $0.60 / $1.20. WaveSpeed refused 10,001 code points
// for both ASCII and emoji.
const elevenV4Characters = (p: Record<string, unknown>): number | undefined => {
  const text = asString(p.text);
  if (text === undefined) return undefined;
  const count = Array.from(text).length;
  return count >= 1 && count <= 10_000 ? count : undefined;
};

// WaveSpeed counts Unicode code points (runes) on `text` (1–5,000) for HeyGen
// Voice ($0.035/1k chars) with a 1,000-character minimum per request ($0.035)
// and exact prorating above 1,000 characters, confirmed by free POST
// /api/v3/model/price quotes on 2026-12-12: 1–1,000 chars quoted $0.035, 1,001
// ASCII/CJK/emoji quoted $0.035035, 2,501 emoji quoted $0.087535, 5,000
// ASCII/emoji quoted $0.175, and empty or 5,001-character text refused. Empty,
// missing, non-string or >5,000-character text fails closed. heygen/voice/turbo
// shares the counter (same text bounds and minimum, $0.005/1k chars).
const heygenVoiceCharacters = (
  p: Record<string, unknown>
): number | undefined => {
  const text = asString(p.text);
  if (text === undefined) return undefined;
  const count = Array.from(text).length;
  return count >= 1 && count <= 5_000 ? Math.max(count, 1_000) : undefined;
};

// Gemini 3.8 Flash TTS on WaveSpeed bills every Unicode code point of `text`,
// `style_instructions` and each dialogue turn's `text` and
// `style_instructions`, at $0.05 per 1,000 characters with a 1,000-character
// ($0.05) minimum and exact prorating above it; voices, speakers and speaker
// IDs add nothing. Free POST /api/v3/model/price quotes on 2026-12-13 confirmed
// it (see the row). An empty `text` counts 0, as a dialogue leaves it empty.
// Fails closed on a non-string field, a field over its limit (text 8,000,
// style_instructions 2,000 code points, 100 turns), a turn without a
// speaker_id or text, and a request with nothing to speak (no text and no
// turn), which the quote still prices at the $0.05 minimum.
const gemini3p8FlashTtsCharacters = (
  p: Record<string, unknown>
): number | undefined => {
  const codePoints = (value: unknown, max: number): number | undefined => {
    if (value === undefined) return 0;
    const text = asString(value);
    if (text === undefined) return undefined;
    const count = Array.from(text).length;
    return count <= max ? count : undefined;
  };
  const text = codePoints(p.text, 8_000);
  const style = codePoints(p.style_instructions, 2_000);
  if (text === undefined || style === undefined) return undefined;
  let total = text + style;
  let turns = 0;
  if (p.turns !== undefined) {
    if (!Array.isArray(p.turns) || p.turns.length > 100) return undefined;
    for (const item of p.turns as unknown[]) {
      const turn = asObject(item);
      if (turn === undefined || !asString(turn.speaker_id)) return undefined;
      const words = codePoints(turn.text, 8_000);
      const tone = codePoints(turn.style_instructions, 2_000);
      if (!words || tone === undefined) return undefined;
      total += words + tone;
      turns += 1;
    }
  }
  if (text === 0 && turns === 0) return undefined;
  return Math.max(total, 1_000);
};

// ElevenLabs Music (v1) on WaveSpeed bills $0.01 per second ($0.00001/ms,
// prorated to the exact millisecond with no rounding) from `music_length_ms`
// (integer 5,000–300,000 ms, default 10,000 ms -> $0.10), confirmed by free
// POST /api/v3/model/price quotes on 2026-12-13 (5000 -> $0.05, 5001 ->
// $0.05001, 10000/omitted -> $0.10, 300000 -> $3.00; 4999, 3000, 0, -1,
// 300001, 5000.5, "5000" and null refused with HTTP 400). A non-integer or
// out-of-range value fails closed.
const elevenlabsMusicSeconds = (
  p: Record<string, unknown>
): number | undefined => {
  if (p.music_length_ms === undefined) return 10;
  const ms = asNumber(p.music_length_ms);
  return ms !== undefined &&
    Number.isInteger(ms) &&
    ms >= 5_000 &&
    ms <= 300_000
    ? ms / 1000
    : undefined;
};

// ElevenLabs Music v2 on WaveSpeed bills $0.75 per started minute: the
// requested `music_length_ms` (integer 3,000–600,000 ms, catalog default
// 30,000 ms) rounded up to the next whole minute, one minute at least,
// confirmed by free POST /api/v3/model/price quotes on 2026-12-13 (3000,
// 3500, 30000, 59999, 60000 and omitted -> $0.75; 60001, 61000 and 120000 ->
// $1.50; 120001 and 180000 -> $2.25; 300000 -> $3.75; 599999 and 600000 ->
// $7.50; 2999, 600001, 0, -1, 3000.5, "3000" and null refused with HTTP 400).
// A non-integer or out-of-range value fails closed.
const elevenlabsMusicV2Minutes = (
  p: Record<string, unknown>
): number | undefined => {
  if (p.music_length_ms === undefined) return 1;
  const ms = asNumber(p.music_length_ms);
  return ms !== undefined &&
    Number.isInteger(ms) &&
    ms >= 3_000 &&
    ms <= 600_000
    ? Math.ceil(ms / 60_000)
    : undefined;
};

// ElevenLabs Scribe v3 on WaveSpeed bills processed input audio duration with a
// 10 s minimum ($0.001667 base / $0.002 with keyterms) and a 60 min (3,600 s)
// cap. Because the request carries only an audio URL or base64 audio, callers
// pass costHints.durationSeconds; omission fails closed.
const elevenlabsScribeSeconds = (
  _p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const duration = hintSeconds(hints);
  if (duration === undefined) return undefined;
  return Math.min(Math.max(duration, 10), 3_600);
};

// Mureka V9 on WaveSpeed bills $0.07 per generated track (`number_of_songs`,
// integer 1–3, default 1), confirmed by free POST /api/v3/model/price quotes
// on 2026-12-12 (1 -> $0.07, 2 -> $0.14, 3 -> $0.21; 0, 4, -1, 1.5 and "2"
// refused with HTTP 400). A non-integer or out-of-range value fails closed.
const murekaV9Songs = (p: Record<string, unknown>): number | undefined => {
  if (p.number_of_songs === undefined) return 1;
  const count = asNumber(p.number_of_songs);
  return count !== undefined &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= 3
    ? count
    : undefined;
};

// HappyWan Prime list rates (USD per billed second) by resolution, read
// 2026-12-17; dynamic_range "hdr" (+0.08 USD/s at 4k, 0.59 list) added on
// text-to-video, image-to-video and reference-to-video on 2026-12-26. Up to
// 1080p input video bills at 0.6x the output rate (0.042/0.084/0.168), whereas
// 4k bills 0.51 USD/s SDR (0.59 USD/s HDR) output and 0.31 USD/s input video
// (0.31 / 0.51 ~= 0.6078; HDR raises the output rate only), so input video
// uses its own per-resolution map rather than a 0.6x multiplier.
const HAPPYWAN_PRIME_OUTPUT_RATES: Record<string, number> = {
  "480p": 0.07,
  "720p": 0.14,
  "1080p": 0.28,
  "4k": 0.51,
};

const HAPPYWAN_PRIME_HDR_OUTPUT_RATES: Record<string, number> = {
  "480p|sdr": 0.07,
  "720p|sdr": 0.14,
  "1080p|sdr": 0.28,
  "4k|sdr": 0.51,
  "4k|hdr": 0.59,
};

const HAPPYWAN_PRIME_INPUT_RATES: Readonly<Record<string, number>> = {
  "480p": 0.042,
  "720p": 0.084,
  "1080p": 0.168,
  "4k": 0.31,
};

const happywanPrimeResolution = (
  p: Record<string, unknown>
): string | undefined =>
  p.resolution === undefined ? "720p" : asString(p.resolution) || undefined;

const happywanPrimeDynamicRange = (
  p: Record<string, unknown>
): string | undefined =>
  p.dynamic_range === undefined
    ? "sdr"
    : asString(p.dynamic_range) || undefined;

const happywanPrimeResolutionSelect: PerUnitPricing["select"] = [
  { name: "resolution", pick: happywanPrimeResolution },
];

// hdr is only valid at 4k; omitting lower-resolution hdr keys from
// HAPPYWAN_PRIME_HDR_OUTPUT_RATES and marking both selectors required makes
// hdr below 4k and any unknown/non-string value fail closed.
const happywanPrimeHdrSelect: PerUnitPricing["select"] = [
  { name: "resolution", required: true, pick: happywanPrimeResolution },
  { name: "dynamic_range", required: true, pick: happywanPrimeDynamicRange },
];

const happywanHeldInputSeconds = (hints?: CostHints): number | undefined => {
  const input = hintInputSeconds(hints);
  return input === undefined
    ? undefined
    : Math.min(45, Math.max(2, Math.ceil(input)));
};

const happywanPrimeInputUsd = (
  p: Record<string, unknown>,
  seconds: number | undefined
): number | undefined => {
  const resolution = happywanPrimeResolution(p);
  return seconds === undefined ||
    resolution === undefined ||
    !Object.hasOwn(HAPPYWAN_PRIME_INPUT_RATES, resolution)
    ? undefined
    : seconds * HAPPYWAN_PRIME_INPUT_RATES[resolution];
};

export const wavespeed: Record<string, ModelPricing> = {
  // The model page and free quotes agree on one flat charge for a song,
  // with or without lyrics, from 30-second MP3 to 360-second FLAC.
  "ace-music/ace-music-v1": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.15 },
    source: source("ace-music/ace-music-v1", "2026-12-28"),
  },
  // base_price 100000 micros, discount_rate 95 on 2026-11-02. Formula:
  //   {"total_price": base_price * (resolution = "1080p" ? 2 :
  //   (resolution = "480p" ? 0.5 : 1)) * $min([$max([$ceil(duration), 2]),
  //   30])}
  // Re-read 2026-11-30. discount_rate is 90; it was 95 on 2026-11-02. The
  // page hides the formula behind formula_shape 7455abfba686eec1. base_price
  // is still 100000 and price_inputs are duration and resolution. Free
  // quotes of 2 s and 5 s, at each resolution and with resolution or
  // duration omitted, match these list cells: 5 s is 0.25, 0.50 and 1.00
  // USD at 480p, 720p and 1080p, and 30 s at 720p is 3.00. Payable is 90%
  // of list. The page publishes no end date, so the table keeps the list.
  "alibaba/wan-3.0/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: clampedSeconds(5, 2, 30),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: {
      ...source("alibaba/wan-3.0/text-to-video"),
      asOf: "2026-11-30",
    },
  },
  // base_price 45000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": $ceil(duration * (resolution = "480p" ? 25000 :
  //   base_price))}
  // The ceil rounds micro-USD, so whole seconds bill exactly.
  "heygen/video-1.0/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.025, "768p": 0.045 },
    source: source("heygen/video-1.0/text-to-video"),
  },

  // Five-second /model/price quotes on 2026-11-18: 0.125, 0.225, 0.6,
  // and 0.6 USD. Turbo and quality prompt enhancement leave the quote unchanged.
  "heygen/video-1.0/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.025, "768p": 0.045, "1080p": 0.12, "2k": 0.12 },
    source: {
      url: "https://wavespeed.ai/models/heygen/video-1.0/image-to-video",
      asOf: "2026-11-18",
    },
  },
  // base_price 100000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": base_price * $min([duration, 15]) *
  //   (resolution = "768p" ? 1 : 1.4)}
  "minimax/h3/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: cappedSeconds(5, 15),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "768p": 0.1, "2k": 0.14 },
    source: source("minimax/h3/text-to-video"),
  },
  // base_price 360000 micros, discount_rate 90 on 2026-11-02. Formula:
  //   {"total_price": ($scale := (resolution = "4k" ? 10 :
  //   resolution = "1080p" ? 5 : resolution = "720p" ? 2 : 1);
  //   $count(reference_videos) > 0 ? ($reference_duration :=
  //   $min([$ceil(get_duration(reference_videos, min=2, max=30,
  //   total=30)), 30]); 110000 * $scale * ($max([2, $reference_duration]) +
  //   (duration ? duration : $max([4, $reference_duration])))) :
  //   (base_price / 2) * $scale * duration)}
  // Re-read 2026-11-30. The page hides the formula behind formula_shape
  // b830d0dc9a0bd467. base_price is still 360000, discount_rate still 90,
  // price_inputs duration, reference_videos and resolution. output_format
  // is not one of them. Free quotes of a 4 s clip are 0.72, 1.44, 3.60 and
  // 7.20 USD list at 480p, 720p, 1080p and 4k, and a 4 s reference video at
  // 720p is 1.76, with output_format omitted, mp4 or mov. These cells are
  // that list. Payable is 90% while the promotion runs; the page publishes
  // no end date.
  "bytedance/seedance-2.5/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedanceUnits(30),
    select: seedanceSelect,
    rates: {
      "no-video|480p": 0.18,
      "no-video|720p": 0.36,
      "no-video|1080p": 0.9,
      "no-video|4k": 1.8,
      "video|480p": 0.11,
      "video|720p": 0.22,
      "video|1080p": 0.55,
      "video|4k": 1.1,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.5/text-to-video"),
    source: {
      ...source("bytedance/seedance-2.5/text-to-video"),
      asOf: "2026-11-30",
    },
  },
  // base_price 170000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": base_price * $min([$ceil($number(duration)), 20]) *
  //   ($lowercase($string(resolution)) = "1080p" ? 29 / 17 : 1)}
  // so 1080p bills 0.29 USD/s.
  "black-forest-labs/flux-3/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: flux3Units,
    select: flux3Select,
    rates: { "720p": 0.17, "1080p": 0.29 },
    source: source("black-forest-labs/flux-3/text-to-video"),
  },
  // base_price 240000 micros, discount_rate 90 on 2026-11-02. Formula:
  //   {"total_price": ($scale := (resolution = "4k" ? 10 :
  //   resolution = "1080p" ? 5 : resolution = "720p" ? 2 : 1);
  //   $count(reference_videos) > 0 ? ($ref :=
  //   $min([$ceil(get_duration(reference_videos, min=2, max=15,
  //   total=15)), 15]); 75000 * $scale * ($max([2, $ref]) +
  //   (duration ? duration : $max([4, $ref])))) :
  //   (base_price / 2) * $scale * duration)}
  "bytedance/seedance-2.0/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedanceUnits(15),
    select: seedanceSelect,
    rates: {
      "no-video|480p": 0.12,
      "no-video|720p": 0.24,
      "no-video|1080p": 0.6,
      "no-video|4k": 1.2,
      "video|480p": 0.075,
      "video|720p": 0.15,
      "video|1080p": 0.375,
      "video|4k": 0.75,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.0/text-to-video"),
    source: source("bytedance/seedance-2.0/text-to-video"),
  },
  // Free three-second list quotes on 2026-12-04: 0.105, 0.30, 0.45 and
  // 0.90 USD at 360p, 720p, 1080p and 4k respectively.
  "google/gemini-omni-1.1-flash/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(8),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.035, "720p": 0.1, "1080p": 0.15, "4k": 0.3 },
    source: source("google/gemini-omni-1.1-flash/text-to-video", "2026-12-05"),
  },
  // Free /model/price quotes, 2026-11-18: 3 seconds at each resolution
  // costs 0.069, 0.21, 0.315 or 0.63 USD. Defaults quote 0.56 USD.
  "google/gemini-omni-1.2-flash/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(8),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.023, "720p": 0.07, "1080p": 0.105, "4k": 0.21 },
    source: {
      url: "https://wavespeed.ai/models/google/gemini-omni-1.2-flash/text-to-video",
      asOf: "2026-11-18",
    },
  },
  // base_price 100000 micros, discount_rate 100 on 2026-11-02. The formula
  // is the text-to-video one; the input image adds nothing:
  //   {"total_price": base_price * $min([duration, 15]) *
  //   (resolution = "768p" ? 1 : 1.4)}
  "minimax/h3/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: cappedSeconds(5, 15),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "768p": 0.1, "2k": 0.14 },
    source: source("minimax/h3/image-to-video"),
  },
  // base_price 60000 micros, min_price 60000, discount_rate 100 on
  // 2026-12-17 (formula_shape 4bf315dbf181df1b, price input duration). Its
  // llms.txt bills the requested duration (4-15 s, default 5) at 768p only
  // for list 0.06 USD/s (5 s default = 0.30 USD; 4 s = 0.24 USD; 15 s =
  // 0.90 USD); aspect_ratio adds no separate charge. All 21 free quotes
  // across 4-15 s, omitted defaults and all six aspect ratios the same day
  // agree at discount_rate 100, and off-enum durations (3, 16, 4.5, "5") are
  // refused.
  "minimax/h3-highspeed/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "768p": 0.06 },
    source: source("minimax/h3-highspeed/text-to-video", "2026-12-17"),
  },
  // base_price 60000 micros, min_price 60000, discount_rate 100 on
  // 2026-12-17 (formula_shape 4bf315dbf181df1b, price input duration). Its
  // llms.txt bills the requested duration (4-15 s, default 5) at 768p only
  // for list 0.06 USD/s (5 s default = 0.30 USD; 4 s = 0.24 USD; 15 s =
  // 0.90 USD); first-frame and optional last-frame images add no separate
  // charge. All 15 free quotes across 4-15 s, omitted defaults and last_image
  // the same day agree at discount_rate 100, and off-enum durations (3, 16,
  // 4.5) are refused.
  "minimax/h3-highspeed/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "768p": 0.06 },
    source: source("minimax/h3-highspeed/image-to-video", "2026-12-17"),
  },
  // base_price 40000 micros, min_price 25000, discount_rate 100 on 2026-12-17
  // (formula_shape a91750340917d168, the image-to-video sibling's, price
  // inputs duration and resolution). Its llms.txt bills the requested
  // duration (4-15 s, default 5) at list 0.025 USD/s at 480p and 0.04 USD/s
  // at 768p (default 768p 5 s = 0.20 USD; 480p 4 s = 0.10 USD; 768p 15 s =
  // 0.60 USD); aspect_ratio adds no separate charge. All 34 free quotes
  // across 480p/768p, 4-15 s, omitted defaults and all six aspect ratios the
  // same day agree at discount_rate 100; off-enum resolutions (720p, 1080p)
  // and durations (3, 16, 4.5, "5") are refused.
  "minimax/h3-lite/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.025, "768p": 0.04 },
    source: source("minimax/h3-lite/text-to-video", "2026-12-17"),
  },
  // base_price 40000 micros, min_price 25000, discount_rate 100 on 2026-12-17
  // (formula_shape a91750340917d168, price inputs duration and resolution).
  // Its llms.txt bills the requested duration (4-15 s, default 5) at list
  // 0.025 USD/s at 480p and 0.04 USD/s at 768p (default 768p 5 s = 0.20 USD;
  // 480p 4 s = 0.10 USD; 768p 15 s = 0.60 USD); first-frame and optional
  // last-frame images add no separate charge. All 31 free quotes across
  // 480p/768p, 4-15 s, omitted defaults and last_image the same day agree at
  // discount_rate 100; off-enum resolutions and durations are refused.
  "minimax/h3-lite/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.025, "768p": 0.04 },
    source: source("minimax/h3-lite/image-to-video", "2026-12-17"),
  },
  // base_price 360000 micros, discount_rate 90 on 2026-11-02. Formula:
  //   {"total_price": base_price * (resolution = "4k" ? 5 :
  //   (resolution = "1080p" ? 2.5 : (resolution = "720p" ? 1 : 0.5))) *
  //   duration}
  // Re-read 2026-11-30. The page hides the formula behind formula_shape
  // 87c33679086eb786. base_price is still 360000, discount_rate still 90,
  // price_inputs duration and resolution. output_format is not one of them.
  // Free quotes of a 4 s clip are 0.72, 1.44, 3.60 and 7.20 USD list at
  // 480p, 720p, 1080p and 4k, with output_format omitted, mp4 or mov. These
  // cells are that list. Payable is 90%; the page publishes no end date.
  "bytedance/seedance-2.5/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.18, "720p": 0.36, "1080p": 0.9, "4k": 1.8 },
    source: {
      ...source("bytedance/seedance-2.5/image-to-video"),
      asOf: "2026-11-30",
    },
  },
  // The input image adds no charge to the per-second output price.
  "google/gemini-omni-1.1-flash/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(8),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.035, "720p": 0.1, "1080p": 0.15, "4k": 0.3 },
    source: source("google/gemini-omni-1.1-flash/image-to-video", "2026-12-05"),
  },
  // POST /api/v3/model/price (2026-12-31) prorates $0.035 per 1,000
  // characters of text alone. Han counts twice, every other code point
  // once. 10,000 Han or 20,000 emoji quote $0.70, one more is refused.
  "alibaba/qwen-audio-4/tts": {
    kind: "perUnit",
    unit: "characters",
    units: (p) => {
      const text = asString(p.text);
      if (!text) return undefined;
      let count = 0;
      for (const ch of text) {
        count += /\p{Script=Han}/u.test(ch) ? 2 : 1;
        if (count > 20_000) return undefined;
      }
      return count;
    },
    select: [],
    rates: { "": 0.000035 },
    source: source("alibaba/qwen-audio-4/tts", "2026-12-31"),
  },
  // base_price 12000 micros, min_price 20000, discount_rate 100 on 2026-12-30
  // (model page, formula_shape 979b81c789750048, price_inputs: images and
  // resolution). The page states each input image adds $0.008 including the
  // first, on top of $0.012 (1k, default) or $0.024 (2k). Free quotes
  // (POST /api/v3/model/pricing) read 2026-12-30 agree across 1, 2 and 10
  // images at 1k ($0.020, $0.028, $0.092) and 2k ($0.032, $0.040, $0.104);
  // aspect_ratio, background, consistent_edit, enable_prompt_expansion and
  // seed add nothing. One request returns one image.
  "alibaba/qwen-image-3.5/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.012, "2k": 0.024 },
    extra: (p) => {
      if (
        !Array.isArray(p.images) ||
        p.images.length < 1 ||
        p.images.length > 10
      ) {
        return undefined;
      }
      return 0.008 * p.images.length;
    },
    source: source("alibaba/qwen-image-3.5/edit", "2026-12-30"),
  },
  // base_price 12000 micros, min_price 12000, discount_rate 100 on 2026-12-31
  // (model page, formula_shape 83df26a423cf8ece, price_inputs: resolution).
  // Free quotes (POST /api/v3/model/pricing) read 2026-12-31 agree on
  // $0.012 (1k, default) and $0.024 (2k); aspect_ratio, background,
  // enable_prompt_expansion and seed add nothing. One request returns one
  // image.
  "alibaba/qwen-image-3.5/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.012, "2k": 0.024 },
    source: source("alibaba/qwen-image-3.5/text-to-image", "2026-12-31"),
  },
  // base_price 100000 micros, discount_rate 95 on 2026-11-02. The formula
  // is the text-to-video one; the input image adds nothing:
  //   {"total_price": base_price * (resolution = "1080p" ? 2 :
  //   (resolution = "480p" ? 0.5 : 1)) * $min([$max([$ceil(duration), 2]),
  //   30])}
  // Re-read 2026-11-30. discount_rate is 90; it was 95 on 2026-11-02. The
  // page shares text-to-video's formula_shape, 7455abfba686eec1, base_price
  // 100000 and price_inputs duration and resolution. Free quotes with the
  // recorded image match text-to-video's at every resolution and duration.
  // Payable is 90% of list. The page publishes no end date, so the table
  // keeps the list.
  "alibaba/wan-3.0/image-to-video": {
    ...wan3p0VideoPricing,
    source: {
      ...source("alibaba/wan-3.0/image-to-video"),
      asOf: "2026-11-30",
    },
  },
  "alibaba/wan-3.0/image-to-video-spicy": {
    ...wan3p0VideoPricing,
    source: {
      ...source("alibaba/wan-3.0/image-to-video-spicy"),
      asOf: "2026-12-01",
    },
  },
  "alibaba/wan-3.0-prime/image-to-video": {
    ...wan3p0PrimeVideoPricing,
    source: {
      ...source("alibaba/wan-3.0-prime/image-to-video"),
      asOf: "2026-12-09",
    },
  },
  "alibaba/wan-3.0-prime/image-to-video-spicy": {
    ...wan3p0PrimeVideoPricing,
    source: {
      ...source("alibaba/wan-3.0-prime/image-to-video-spicy"),
      asOf: "2026-12-09",
    },
  },
  "alibaba/wan-3.0-prime/reference-to-video": {
    ...wan3p0PrimeVideoPricing,
    units: (p, hints) => {
      const output = wan3p0PrimeVideoPricing.units(p);
      const videos = p.reference_videos;
      if (output === undefined || !Array.isArray(videos) || !videos.length)
        return output;
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      const reference = Math.min(15, Math.ceil(Math.max(videos.length, input)));
      const total = reference + output;
      return total <= 30 ? total : undefined;
    },
    warn: referenceVideosWarn("alibaba/wan-3.0-prime/reference-to-video"),
    source: {
      ...source("alibaba/wan-3.0-prime/reference-to-video"),
      asOf: "2026-12-09",
    },
  },
  "alibaba/wan-3.0-prime/text-to-video": {
    ...wan3p0PrimeVideoPricing,
    source: {
      ...source("alibaba/wan-3.0-prime/text-to-video"),
      asOf: "2026-12-09",
    },
  },
  // base_price 240000 micros, discount_rate 90 on 2026-11-02. Formula:
  //   {"total_price": base_price * (resolution = "4k" ? 5 :
  //   (resolution = "1080p" ? 2.5 : (resolution = "720p" ? 1 : 0.5))) *
  //   duration}
  "bytedance/seedance-2.0/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.12, "720p": 0.24, "1080p": 0.6, "4k": 1.2 },
    source: source("bytedance/seedance-2.0/image-to-video"),
  },
  // base_price 170000 micros, discount_rate 100 on 2026-11-02. The formula
  // is the text-to-video one; the input image adds nothing:
  //   {"total_price": base_price * $min([$ceil($number(duration)), 20]) *
  //   ($lowercase($string(resolution)) = "1080p" ? 29 / 17 : 1)}
  "black-forest-labs/flux-3/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: flux3Units,
    select: flux3Select,
    rates: { "720p": 0.17, "1080p": 0.29 },
    source: source("black-forest-labs/flux-3/image-to-video"),
  },
  // Catalog base_price 0.03 USD (discount_rate 100) on 2026-12-06. Free quotes
  // (POST /api/v3/model/price) and the model page confirm per-image rates by
  // mode (quality default, or fast) and resolution (1k default, 2k, 4k).
  // Aspect ratio, output_format and bounding_boxes add no surcharge.
  "black-forest-labs/flux-3.1-image/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: flux3p1ImageSelect,
    rates: FLUX_3P1_IMAGE_RATES,
    source: source(
      "black-forest-labs/flux-3.1-image/text-to-image",
      "2026-12-06"
    ),
  },
  // Catalog base_price 0.03 USD (discount_rate 100) on 2026-12-06. Free quotes
  // (POST /api/v3/model/price) and the model page confirm the same per-image
  // rates by mode (quality default, or fast) and resolution (1k default, 2k,
  // 4k). Input images (1-10), mask_image, bounding_boxes, aspect_ratio and
  // output_format add no surcharge.
  "black-forest-labs/flux-3.1-image/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: flux3p1ImageSelect,
    rates: FLUX_3P1_IMAGE_RATES,
    source: source("black-forest-labs/flux-3.1-image/edit", "2026-12-06"),
  },
  // base_price 140000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": (resolution = "480p" ? 80000 : resolution = "720p" ?
  //   base_price : 250000) * $min([duration, 15]) + 10000}
  // The 10000 micros are the input image, billed once per request.
  "x-ai/grok-imagine-video-v1.5/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: cappedSeconds(6, 15),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    extra: () => 0.01,
    source: source("x-ai/grok-imagine-video-v1.5/image-to-video"),
  },
  // base_price 140000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": (resolution = "1080p" ? 180000 : (resolution = "480p"
  //   ? 70000 : base_price)) * duration}
  "alibaba/happyhorse-1.1/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.07, "720p": 0.14, "1080p": 0.18 },
    source: source("alibaba/happyhorse-1.1/image-to-video"),
  },
  // base_price 100000 micros, min_price 50000, discount_rate 95 on
  // 2026-12-15. The page publishes no formula, only its price inputs
  // (duration, resolution). Free quotes the same day returned list
  // 0.05/0.10/0.20 USD per second at 480p/720p/1080p for every duration from
  // 2 to 45 s, and $0.50 for an empty body (720p, 5 s). Frames, aspect ratio
  // and audio do not change the price.
  "alibaba/happywan/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: source("alibaba/happywan/image-to-video", "2026-12-15"),
  },
  // base_price 100000 micros, min_price 50000, discount_rate 100 on
  // 2026-12-16 (no promotion; plain route runs 5% off). Shares formula_shape
  // 7455abfba686eec1 and price_inputs (duration, resolution). llms.txt and
  // 18 free quotes read 2026-12-16 return list 0.05/0.10/0.20 USD per second
  // at 480p/720p/1080p for 2-45 s, and $0.50 for defaults (720p, 5 s).
  // Prompt, last_image, aspect_ratio and generate_audio do not change price.
  "alibaba/happywan/image-to-video-spicy": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      {
        name: "resolution",
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: source("alibaba/happywan/image-to-video-spicy", "2026-12-16"),
  },
  // base_price 140000 micros, min_price 70000, discount_rate 95 on
  // 2026-12-15; 4k added 2026-12-17; dynamic_range added 2026-12-26
  // (formula_shape 287b9de8071fe824, price inputs duration, dynamic_range and
  // resolution). Free quotes and the 2026-12-26 page give list
  // 0.07/0.14/0.28/0.51 USD/s for SDR at 480p/720p/1080p/4k and 0.59 USD/s
  // (+0.08, 0.5605 at 95%) for 4K HDR (2 s = 1.18, 5 s = 2.95, 10 s = 5.90,
  // 45 s = 26.55 list), and $0.70 for an empty body (720p, sdr, 5 s). HDR
  // requires 4k (free quotes with hdr below 4k answer 200 at the SDR price,
  // but the docs require 4k, so below-4k hdr fails closed here). Frames,
  // aspect ratio and audio do not change the price.
  "alibaba/happywan-prime/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: happywanPrimeHdrSelect,
    rates: HAPPYWAN_PRIME_HDR_OUTPUT_RATES,
    source: source("alibaba/happywan-prime/image-to-video", "2026-12-26"),
  },
  // base_price 140000 micros, min_price 70000, discount_rate 100 on
  // 2026-12-16 (no promotion; plain route runs 5% off); 4k added 2026-12-17.
  // Shares formula_shape 7455abfba686eec1 and price_inputs (duration,
  // resolution). Free quotes return list 0.07/0.14/0.28/0.51 USD per second
  // at 480p/720p/1080p/4k for 2-45 s (2 s at 4k = 1.02 list and discounted),
  // and $0.70 for defaults (720p, 5 s). Prompt, last_image, aspect_ratio and
  // generate_audio do not change price.
  "alibaba/happywan-prime/image-to-video-spicy": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: happywanPrimeResolutionSelect,
    rates: HAPPYWAN_PRIME_OUTPUT_RATES,
    source: source("alibaba/happywan-prime/image-to-video-spicy", "2026-12-17"),
  },
  // base_price 100000 micros, min_price 100000, discount_rate 95 on
  // 2026-12-15. The page publishes no formula, only its price inputs
  // (resolution, video). Its llms.txt bills the input's length, rounded up
  // and held to 2-45 s, twice: once for the input and once for the output.
  // Free quotes the same day returned list 0.30/0.60/1.20 USD for the 3 s
  // cat clip at 480p/720p/1080p (0.60 at the 720p default), 0.40 and 1.60
  // for a 4 s clip at 480p and 1080p, and 0.90 for 8.04 s and 0.60 for
  // 5.06 s at 480p: 0.05/0.10/0.20 USD per billed second. Reference images,
  // reference audio and generate_audio do not change the price.
  "alibaba/happywan/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      return 2 * Math.min(45, Math.max(2, Math.ceil(input)));
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    warn: editedVideoWarn("alibaba/happywan/video-edit"),
    source: source("alibaba/happywan/video-edit", "2026-12-15"),
  },
  // base_price 140000 micros, min_price 112000, discount_rate 95 on
  // 2026-12-16; 4k added 2026-12-17. The page publishes no formula, only its
  // price inputs (resolution, video). The input's length, rounded up and held
  // to 2-45 s, bills once as output at 0.07/0.14/0.28/0.51 USD/s and once as
  // input at 0.042/0.084/0.168/0.31 USD/s (0.6x output up to 1080p; at 4k
  // input is 0.31 USD/s, not 0.6 x 0.51 = 0.306). Free quotes returned list
  // 0.336/0.672/1.344/2.46 USD for the 3 s cat clip at 480p/720p/1080p/4k
  // (0.672 at the 720p default; 2.46 = 3 x 0.51 + 3 x 0.31, discounted
  // 2.337 at 95%), 0.448 and 1.792 for a 4 s clip at 480p and 1080p, and
  // 1.008 (quoted 1.007999) for 8.04 s and 0.672 for 5.06 s at 480p; the
  // 2026-12-17 page lists 4K at 1.64/4.10/8.20/36.90 for 2/5/10/45 s.
  // Reference images, reference audio and generate_audio do not change price.
  "alibaba/happywan-prime/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => happywanHeldInputSeconds(hints),
    select: happywanPrimeResolutionSelect,
    rates: HAPPYWAN_PRIME_OUTPUT_RATES,
    extra: (p, hints) =>
      happywanPrimeInputUsd(p, happywanHeldInputSeconds(hints)),
    warn: editedVideoWarn("alibaba/happywan-prime/video-edit"),
    source: source("alibaba/happywan-prime/video-edit", "2026-12-17"),
  },
  // base_price 100000 micros, min_price 50000, discount_rate 95 on
  // 2026-12-16, the same page record as image-to-video (formula_shape
  // 7455abfba686eec1, price inputs duration and resolution). Its llms.txt
  // and free quotes the same day give list 0.05/0.10/0.20 USD per second at
  // 480p/720p/1080p for every duration from 2 to 45 s, and $0.50 for an
  // empty body (720p, 5 s). Aspect ratio and audio do not change the price.
  "alibaba/happywan/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    source: source("alibaba/happywan/text-to-video", "2026-12-16"),
  },
  // base_price 140000 micros, min_price 70000, discount_rate 95 on
  // 2026-12-16; 4k added 2026-12-17; dynamic_range added 2026-12-26, sharing
  // Prime image-to-video's page record shape (formula_shape 287b9de8071fe824,
  // price inputs duration, dynamic_range and resolution). Free quotes and the
  // 2026-12-26 page give list 0.07/0.14/0.28/0.51 USD/s for SDR at
  // 480p/720p/1080p/4k and 0.59 USD/s (+0.08, 0.5605 at 95%) for 4K HDR
  // (2 s = 1.18, 5 s = 2.95, 10 s = 5.90, 45 s = 26.55 list; 4K SDR 1/5/10/45
  // s = 0.51/2.55/5.10/22.95), and $0.70 for an empty body (720p, sdr, 5 s).
  // HDR requires 4k and fails closed below 4k. Aspect ratio and audio do not
  // change the price.
  "alibaba/happywan-prime/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: happywanPrimeHdrSelect,
    rates: HAPPYWAN_PRIME_HDR_OUTPUT_RATES,
    source: source("alibaba/happywan-prime/text-to-video", "2026-12-26"),
  },
  // base_price 100000 micros, min_price 50000, discount_rate 95 on
  // 2026-12-16 (formula_shape 725d120d903e06c6, price inputs duration,
  // reference_videos and resolution). Its llms.txt bills the output seconds
  // plus the reference videos' combined length, rounded up after summing and
  // capped at 45 s, at list 0.05/0.10/0.20 USD per second at
  // 480p/720p/1080p. 24 free quotes the same day agree: 8.04 s + 5.06 s of
  // reference video bill 14 s, and 48.24 s bill 45 s. Reference images,
  // reference audio, aspect ratio and audio do not change the price.
  "alibaba/happywan/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const output = requestedSeconds(5)(p);
      if (output === undefined || !hasItems(p, "reference_videos")) {
        return output;
      }
      const reference = sourceSeconds(45)(hints);
      return reference === undefined ? undefined : output + reference;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    warn: referenceVideosWarn("alibaba/happywan/reference-to-video"),
    source: source("alibaba/happywan/reference-to-video", "2026-12-16"),
  },
  // base_price 140000 micros, min_price 70000, discount_rate 95 on
  // 2026-12-16; 4k added 2026-12-17; dynamic_range added 2026-12-26
  // (formula_shape a0f96a2166a0b604, price inputs duration, dynamic_range,
  // reference_videos and resolution). Output seconds bill at list
  // 0.07/0.14/0.28/0.51 USD/s for SDR at 480p/720p/1080p/4k and 0.59 USD/s
  // (+0.08, 0.5605 at 95%) for 4K HDR; reference videos' combined length,
  // rounded up after summing and capped at 45 s, bills at
  // 0.042/0.084/0.168/0.31 USD/s (0.6x output up to 1080p; 0.31 USD/s at 4k,
  // unchanged by HDR). 2026-12-16/17/26 free quotes and model pages agree:
  // without video references 4K HDR quotes 1.18 (2 s) and 2.95 (5 s); with a
  // 9 s reference clip at 4K, SDR quotes 3.81 (2 s) and 5.34 (5 s) against
  // HDR 3.97 (2 s) and 5.74 (5 s); the 2026-12-26 page lists 5 s ref + 5 s
  // output at 4K HDR as 4.50 (5 x 0.59 + 5 x 0.31, 4.275 at 95%) vs 4.10
  // SDR; 8.04 s + 5.06 s ref at 480p bills 14 s input (0.728 USD with 2 s
  // output), 8.04 s alone quotes 0.517999 vs 0.518, and 48.24 s bills the
  // 45 s cap (2.03 USD with 2 s output at 480p). HDR requires 4k and fails
  // closed below 4k. Reference images, reference audio, aspect ratio and audio
  // do not change the price.
  "alibaba/happywan-prime/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const output = requestedSeconds(5)(p);
      if (output === undefined || !hasItems(p, "reference_videos")) {
        return output;
      }
      return sourceSeconds(45)(hints) === undefined ? undefined : output;
    },
    select: happywanPrimeHdrSelect,
    rates: HAPPYWAN_PRIME_HDR_OUTPUT_RATES,
    extra: (p, hints) =>
      hasItems(p, "reference_videos")
        ? happywanPrimeInputUsd(p, sourceSeconds(45)(hints))
        : 0,
    warn: referenceVideosWarn("alibaba/happywan-prime/reference-to-video"),
    source: source("alibaba/happywan-prime/reference-to-video", "2026-12-26"),
  },
  // base_price 100000 micros, min_price 100000, discount_rate 95 on
  // 2026-12-16 (formula_shape 7b95fd6fccfedeb3, price inputs direction,
  // duration, resolution and video). Its llms.txt bills the source's length,
  // rounded up and held to 2-45 s, plus the requested new seconds (default
  // 5); with direction "both" the source counts twice. List 0.05/0.10/0.20
  // USD per billed second at 480p/720p/1080p. Free quotes the same day
  // agree: the 3 s cat clip plus 2 new seconds bills 5 s (0.25 at 480p),
  // 8 s with both (0.40); 5.06 s plus 5 bills 11 s (0.55), 17 s with both
  // (0.85). The field docs cap source plus new content at 45 s, but the
  // quote priced 3 s + 45 s as 48 s (2.40). generate_audio does not change
  // the price.
  "alibaba/happywan/video-extend": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const added = requestedSeconds(5)(p);
      const input = hintInputSeconds(hints);
      if (added === undefined || input === undefined) return undefined;
      const held = Math.min(45, Math.max(2, Math.ceil(input)));
      return (asString(p.direction) === "both" ? 2 : 1) * held + added;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    warn: editedVideoWarn("alibaba/happywan/video-extend"),
    source: source("alibaba/happywan/video-extend", "2026-12-16"),
  },
  // base_price 140000 micros, min_price 112000, discount_rate 95 on
  // 2026-12-16; 4k added 2026-12-17 (formula_shape 6edae3aa7713f4c7, price
  // inputs direction, duration, resolution and video). Output seconds (the
  // requested new seconds, default 5, plus the source's held length when
  // direction is "both") bill at list 0.07/0.14/0.28/0.51 USD/s at
  // 480p/720p/1080p/4k, and the source's length (rounded up and held to
  // 2-45 s) bills at input rate 0.042/0.084/0.168/0.31 USD/s (0.6x output up
  // to 1080p; 0.31 USD/s at 4k, not 0.6 x 0.51 = 0.306). Free quotes agree:
  // the 3 s cat clip + 2 new seconds bills 0.266 at 480p (0.476 with both),
  // 1.064 at 1080p, and 1.95 at 4k (2 x 0.51 + 3 x 0.31, discounted 1.8525
  // at 95%); the 2026-12-17 page lists a 5 s source at 4K as 4.10 (+5 s
  // forward/backward), 6.65 (+10 s forward/backward or +5 s both) and 9.20
  // (+10 s both). 8.04 s + 2 at 480p quoted 0.517999 for 0.518, and 3 s +
  // 45 s quoted 3.276. generate_audio does not change the price.
  "alibaba/happywan-prime/video-extend": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const added = requestedSeconds(5)(p);
      const held = happywanHeldInputSeconds(hints);
      if (added === undefined || held === undefined) return undefined;
      return (asString(p.direction) === "both" ? held : 0) + added;
    },
    select: happywanPrimeResolutionSelect,
    rates: HAPPYWAN_PRIME_OUTPUT_RATES,
    extra: (p, hints) =>
      happywanPrimeInputUsd(p, happywanHeldInputSeconds(hints)),
    warn: editedVideoWarn("alibaba/happywan-prime/video-extend"),
    source: source("alibaba/happywan-prime/video-extend", "2026-12-17"),
  },
  // base_price 100000 micros, min_price 100000, discount_rate 95 on
  // 2026-12-16 (formula_shape f083894c145433a9, price inputs resolution and
  // video). Its llms.txt bills the reference video's duration, rounded up
  // to whole seconds and held to 2-45 s, at list 0.10/0.20/0.40 USD per
  // second at 480p/720p/1080p (default 720p). 14 free quotes the same day
  // agree: the 3 s cat clip quotes 0.30/0.60/1.20 USD (0.60 at default
  // 720p), the 4 s bars clip quotes 0.40/0.80/1.60 USD, 5.06 s quotes 0.60
  // at 480p (6 s), and 8.04 s quotes 0.90 at 480p and 1.80 at 720p (9 s).
  // Reference images, prompt and generate_audio do not change the price.
  "alibaba/happywan/motion-control": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      return Math.min(45, Math.max(2, Math.ceil(input)));
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.1, "720p": 0.2, "1080p": 0.4 },
    warn: editedVideoWarn("alibaba/happywan/motion-control"),
    source: source("alibaba/happywan/motion-control", "2026-12-16"),
  },
  // base_price 140000 micros, min_price 112000, discount_rate 95 on
  // 2026-12-16; 4k added 2026-12-17 (formula_shape e0f9293452f3c7f8, price
  // inputs resolution and video). Bills the reference video's duration,
  // rounded up to whole seconds and held to 2-45 s, at list
  // 0.112/0.224/0.448/0.82 USD per second at 480p/720p/1080p/4k (default
  // 720p): output rate + input rate (0.07+0.042, 0.14+0.084, 0.28+0.168, and
  // 0.51+0.31 = 0.82 at 4k, not 1.6 x 0.51 = 0.816). Free quotes agree: the
  // 3 s cat clip quotes 0.336/0.672/1.344/2.46 USD (0.672 at default 720p;
  // 2.46 at 4k, discounted 2.337 at 95%), the 4 s bars clip quotes
  // 0.448/0.896/1.792 USD, 5.06 s quotes 0.672 at 480p (6 s), and 8.04 s
  // quotes 1.007999 at 480p and 2.015999 at 720p for 1.008 and 2.016 (9 s);
  // the 2026-12-17 page lists 4K at 0.82/4.10/8.20/36.90 for 1/5/10/45 s.
  // Reference images, prompt and generate_audio do not change the price.
  "alibaba/happywan-prime/motion-control": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => happywanHeldInputSeconds(hints),
    select: happywanPrimeResolutionSelect,
    rates: { "480p": 0.112, "720p": 0.224, "1080p": 0.448, "4k": 0.82 },
    warn: editedVideoWarn("alibaba/happywan-prime/motion-control"),
    source: source("alibaba/happywan-prime/motion-control", "2026-12-17"),
  },
  // base_price 100000 micros, min_price 50000, discount_rate 95 on
  // 2026-12-16 (formula_shape 4c1d54df30bfc6b2, price inputs audio and
  // resolution). Its llms.txt bills the processed audio's duration, rounded
  // up to whole seconds and held to 2-45 s, at list 0.05/0.10/0.20 USD per
  // second at 480p/720p/1080p (default 720p). 27 free quotes the same day
  // agree: the 5.95 s dialogue clip quotes 0.30/0.60/1.20 USD (6 s; 0.60 at
  // default 720p), 12 s of music 0.60/1.20/2.40, a 0.5 s tone the 2 s
  // minimum 0.10/0.20/0.40, a 2.07 s clip 0.15 at 480p (3 s), and a 372.72 s
  // song the 45 s cap 2.25/4.50/9.00. The image and prompt do not change the
  // price. The request carries the audio only as a URL, so the caller
  // declares its length through costHints.durationSeconds, as for the fal
  // audio-to-video rows, and an omitted hint fails closed.
  "alibaba/happywan/talking-avatar": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const audio = hintSeconds(hints);
      if (audio === undefined) return undefined;
      return Math.min(45, Math.max(2, Math.ceil(audio)));
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    warn: (_p, hints) =>
      hintSeconds(hints) === undefined
        ? [
            "wavespeed 'alibaba/happywan/talking-avatar': the input audio bills by its length; pass costHints.durationSeconds",
          ]
        : [],
    source: source("alibaba/happywan/talking-avatar", "2026-12-16"),
  },
  // base_price 140000 micros, min_price 70000, discount_rate 95 on
  // 2026-12-16; 4k added 2026-12-17 (formula_shape 4c1d54df30bfc6b2, price
  // inputs audio and resolution). Bills the processed audio's duration,
  // rounded up to whole seconds and held to 2-45 s, at list
  // 0.07/0.14/0.28/0.51 USD per second at 480p/720p/1080p/4k (default 720p).
  // Free quotes agree: the 5.95 s dialogue clip quotes 0.42/0.84/1.68/3.06
  // USD (6 s; 0.84 at default 720p; 3.06 at 4k, discounted 2.907 at 95%),
  // 12 s of music 0.84/1.68/3.36, a 0.5 s tone the 2 s minimum
  // 0.14/0.28/0.56, a 2.07 s clip 0.21 at 480p (3 s), and a 372.72 s song
  // the 45 s cap 3.15/6.30/12.60; the 2026-12-17 page lists 4K at
  // 1.02/5.10/15.30/22.95 for 2/10/30/45 s. The image and prompt do not
  // change the price. The request carries the audio only as a URL, so the
  // caller declares its length through costHints.durationSeconds, and an
  // omitted hint fails closed.
  "alibaba/happywan-prime/talking-avatar": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const audio = hintSeconds(hints);
      if (audio === undefined) return undefined;
      return Math.min(45, Math.max(2, Math.ceil(audio)));
    },
    select: happywanPrimeResolutionSelect,
    rates: HAPPYWAN_PRIME_OUTPUT_RATES,
    warn: (_p, hints) =>
      hintSeconds(hints) === undefined
        ? [
            "wavespeed 'alibaba/happywan-prime/talking-avatar': the input audio bills by its length; pass costHints.durationSeconds",
          ]
        : [],
    source: source("alibaba/happywan-prime/talking-avatar", "2026-12-17"),
  },
  // base_price 100000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": ($source := $min([$ceil(get_duration(video, min=1,
  //   max=15, total=15)), 15]); $output := $min([duration ? duration :
  //   $max([2, $source]), 15]); base_price * (resolution = "1080p" ? 2 :
  //   (resolution = "480p" ? 0.5 : 1)) * ($source + $output))}
  // Re-read 2026-11-30. discount_rate is 90; it was 100 on 2026-11-02. The
  // page hides the formula behind formula_shape 76dfa28cf7114079. base_price
  // is still 100000 and price_inputs are duration, resolution and video.
  // Free quotes of the recorded 3 s clip are 0.25, 0.50 and 1.00 USD list
  // at 480p, 720p and 1080p with a 2 s output, and 0.30, 0.60 and 1.20 with
  // the output length omitted, which follows the input. Payable is 90% of
  // list. The page publishes no end date, so the table keeps the list.
  "alibaba/wan-3.0/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: wan3p0EditUnits,
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    warn: editedVideoWarn("alibaba/wan-3.0/video-edit"),
    source: {
      ...source("alibaba/wan-3.0/video-edit"),
      asOf: "2026-11-30",
    },
  },
  "alibaba/wan-3.0-prime/video-edit": {
    ...wan3p0PrimeVideoPricing,
    units: wan3p0EditUnits,
    warn: editedVideoWarn("alibaba/wan-3.0-prime/video-edit"),
    source: {
      ...source("alibaba/wan-3.0-prime/video-edit"),
      asOf: "2026-12-09",
    },
  },
  // base_price 100000 micros, min_price 50000, discount_rate 90 on
  // 2026-12-17 (formula_shape 7455abfba686eec1, price inputs duration and
  // resolution). Its llms.txt bills only the newly generated extension
  // duration (default 5 s, rounded up to whole seconds and limited to
  // 2-30 s) at list 0.05/0.10/0.20 USD/s at 480p/720p/1080p (default 720p);
  // the source video duration is not billed. 18 free quotes the same day
  // agree across 480p/720p/1080p, 2/5/10/30 s, last_image,
  // enable_prompt_expansion, generate_audio, seed, and 3/4/5.06/8.04 s
  // source clips. Payable is 90% of list with no published end date, so the
  // table keeps the list.
  "alibaba/wan-3.0/video-extend": {
    ...wan3p0VideoPricing,
    source: source("alibaba/wan-3.0/video-extend", "2026-12-17"),
  },
  // base_price 140000 micros, min_price 70000, discount_rate 90 on
  // 2026-12-17 (formula_shape 7455abfba686eec1, price inputs duration and
  // resolution). Its llms.txt bills only the newly generated extension
  // duration (default 5 s, rounded up to whole seconds and clamped to
  // 2-30 s) at list 0.07/0.14/0.28 USD/s at 480p/720p/1080p (default 720p);
  // the retained source video duration is not billed. 18 free quotes the
  // same day agree across 480p/720p/1080p, 2/5/10/30 s, last_image,
  // enable_prompt_expansion, generate_audio, seed, and 3/4/5.06/8.04 s
  // source clips. Payable is 90% of list with no published end date, so the
  // table keeps the list.
  "alibaba/wan-3.0-prime/video-extend": {
    ...wan3p0PrimeVideoPricing,
    source: source("alibaba/wan-3.0-prime/video-extend", "2026-12-17"),
  },
  // base_price 300000 micros, discount_rate 95 on 2026-11-02. Formula:
  //   {"total_price": (base_price / 3) * (resolution = "1080p" ? 2 :
  //   (resolution = "480p" ? 0.5 : 1)) * ($min([duration, 30]) +
  //   $ceil($min([get_duration(reference_videos, min=1, max=15,
  //   total=15), 15])))}
  // Reference images and audio add nothing; reference videos add their
  // length, clamped to 1-15 s and rounded up.
  // Re-read 2026-11-30. discount_rate is 90; it was 95 on 2026-11-02. The
  // page hides the formula behind formula_shape c1800b0f620b3888. base_price
  // is still 300000 and price_inputs are duration, reference_videos and
  // resolution. Free quotes match these list cells: a reference image with
  // 2 s is 0.10, 0.20 and 0.40 USD at 480p, 720p and 1080p, a 4 s reference
  // video with 5 s at 720p is 0.90, and a 3 s one with 2 s at 480p is 0.25.
  // Payable is 90% of list. The page publishes no end date, so the table
  // keeps the list.
  "alibaba/wan-3.0/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const output = cappedSeconds(5, 30)(p);
      if (output === undefined || !hasItems(p, "reference_videos")) {
        return output;
      }
      const input = hintInputSeconds(hints);
      return input === undefined
        ? undefined
        : output + Math.ceil(Math.min(Math.max(input, 1), 15));
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 },
    warn: referenceVideosWarn("alibaba/wan-3.0/reference-to-video"),
    source: {
      ...source("alibaba/wan-3.0/reference-to-video"),
      asOf: "2026-11-30",
    },
  },
  // base_price 220000 micros, discount_rate 90 on 2026-11-02. Formula:
  //   {"total_price": ($scale := (resolution = "4k" ? 5 : resolution =
  //   "1080p" ? 2.5 : resolution = "720p" ? 1 : 0.5); $source :=
  //   $min([$ceil(get_duration(video, min=4, max=30, total=30)), 30]);
  //   base_price * $scale * ($max([4, $source]) * 2))}
  // The edit bills the source and an equal-length output, the source padded
  // to 4 s and trimmed to 30 s.
  // Re-read 2026-11-30. The page lists base_price 440000, discount_rate 90,
  // formula_shape 07f88a472920da6b and price_inputs resolution and video,
  // and no longer shows the formula string. Free quotes of the recorded 3 s
  // clip (billed as 4 s of source and 4 s of output) are 0.88, 1.76, 4.40
  // and 8.80 USD list at 480p, 720p, 1080p and 4k, so these list cells stay.
  // output_format is not a price input. Payable is 90%; no end date is
  // published.
  "bytedance/seedance-2.5/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      return input === undefined
        ? undefined
        : 2 * Math.ceil(Math.min(Math.max(input, 4), 30));
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.11, "720p": 0.22, "1080p": 0.55, "4k": 1.1 },
    warn: editedVideoWarn("bytedance/seedance-2.5/video-edit"),
    source: {
      ...source("bytedance/seedance-2.5/video-edit"),
      asOf: "2026-11-30",
    },
  },
  // base_price 360000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": ($d := $exists(duration) ? duration : 5; $r :=
  //   $exists(resolution) ? resolution : "768p"; $rate := $r = "480p" ?
  //   85000 : $r = "768p" ? 120000 : 220000; $v :=
  //   $min([get_duration(reference_videos), 600]); $images := $max([0,
  //   $count(reference_images) - 2]); $ceil(($d + $v) * $rate + $images *
  //   50000))}
  // Reference videos bill their full length, up to 600 s in all, and each
  // reference image past the second adds 0.05 USD. The ceil rounds
  // micro-USD.
  "heygen/video-1.0/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const output = requestedSeconds(5)(p);
      if (output === undefined || !hasItems(p, "reference_videos")) {
        return output;
      }
      const input = hintInputSeconds(hints);
      return input === undefined ? undefined : output + Math.min(input, 600);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.085, "768p": 0.12, "1080p": 0.22, "2k": 0.22 },
    extra: (p) => {
      if (p.reference_images === undefined) return 0;
      if (!Array.isArray(p.reference_images)) return undefined;
      return Math.max(0, p.reference_images.length - 2) * 0.05;
    },
    warn: referenceVideosWarn("heygen/video-1.0/reference-to-video"),
    source: source("heygen/video-1.0/reference-to-video"),
  },
  // base_price 120000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": ($source := $min([$ceil(get_duration(video)), 10]);
  //   $output := $max([3, $source]); 20000 * $source + $output *
  //   (base_price * (resolution = "360p" ? 1 / 3 : resolution = "1080p" ?
  //   1.5 : resolution = "4k" ? 3 : 1)))}
  // The output, at least 3 s, bills at the resolution's rate; reading the
  // source, at most 10 s, adds 0.02 USD/s.
  "google/gemini-omni-1.1-flash/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = sourceSeconds(10)(hints);
      return input === undefined ? undefined : Math.max(3, input);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.04, "720p": 0.12, "1080p": 0.18, "4k": 0.36 },
    extra: (_p, hints) => {
      const input = sourceSeconds(10)(hints);
      return input === undefined ? undefined : 0.02 * input;
    },
    warn: editedVideoWarn("google/gemini-omni-1.1-flash/video-edit"),
    source: source("google/gemini-omni-1.1-flash/video-edit"),
  },
  // Model page and free /model/price quotes verified 2026-11-18.
  // 3 s source totals: 0.144/0.312/0.438/0.816 USD; discount_rate 100.
  // Input: ceil(seconds), capped at 10, at 0.02 USD/s. Output: same
  // duration with a 3 s minimum, at the selected resolution rate.
  "google/gemini-omni-1.2-flash/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = sourceSeconds(10)(hints);
      return input === undefined ? undefined : Math.max(3, input);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.028, "720p": 0.084, "1080p": 0.126, "4k": 0.252 },
    extra: (_p, hints) => {
      const input = sourceSeconds(10)(hints);
      return input === undefined ? undefined : 0.02 * input;
    },
    warn: editedVideoWarn("google/gemini-omni-1.2-flash/video-edit"),
    source: {
      url: "https://wavespeed.ai/models/google/gemini-omni-1.2-flash/video-edit",
      asOf: "2026-11-18",
    },
  },
  // base_price 100000 micros, discount_rate 100 on 2026-11-02. Formula:
  //   {"total_price": base_price * (resolution = "768p" ? 1 : 1.4) *
  //   ($min([duration, 15]) + $ceil($min([get_duration(reference_videos,
  //   min=2, max=15, total=15), 15]))) + ($count(reference_images) > 5 ?
  //   50000 * ($count(reference_images) - 5) : 0)}
  // Reference videos add their length, clamped to 2-15 s and rounded up;
  // each reference image past the fifth adds 0.05 USD.
  "minimax/h3/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: minimaxH3ReferenceUnits(cappedSeconds(5, 15)),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "768p": 0.1, "2k": 0.14 },
    extra: minimaxH3ExtraImages(0.05),
    warn: referenceVideosWarn("minimax/h3/reference-to-video"),
    source: source("minimax/h3/reference-to-video"),
  },
  // base_price 60000 micros, min_price 60000, discount_rate 100 on
  // 2026-12-17 (formula_shape c4780e2e9aaa55fb, price inputs duration,
  // reference_images and reference_videos). Its llms.txt bills the requested
  // duration (4-15 s, default 5) at 768p only plus the reference videos'
  // combined footage (2 s minimum per clip, 15 s combined maximum, rounded
  // up), both at list 0.06 USD/s, plus 0.03 USD for each reference image
  // after the fifth; reference audio and aspect_ratio add no charge (default
  // 5 s with up to five images = 0.30 USD; 4 s = 0.24 USD; 10 s with six
  // images and 10 s of reference video = 1.23 USD). All 40 free quotes the
  // same day agree at discount_rate 100 (3.0-24.12 s of reference video,
  // 1-9 images, audio); off-enum durations (3, 16, 4.5, "5") and a tenth
  // image or fourth video are refused.
  "minimax/h3-highspeed/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: minimaxH3ReferenceUnits(requestedSeconds(5)),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "768p": 0.06 },
    extra: minimaxH3ExtraImages(0.03),
    warn: referenceVideosWarn("minimax/h3-highspeed/reference-to-video"),
    source: source("minimax/h3-highspeed/reference-to-video", "2026-12-17"),
  },
  // base_price 40000 micros, min_price 25000, discount_rate 100 on
  // 2026-12-17 (formula_shape 018a59e408054cdc, price inputs duration,
  // reference_images, reference_videos and resolution). Its llms.txt bills
  // the requested duration (4-15 s, default 5) plus the reference videos'
  // combined footage (2 s minimum per clip, 15 s combined maximum, rounded
  // up), both at list 0.025 USD/s at 480p and 0.04 USD/s at 768p (default
  // 768p), plus 0.02 USD for each reference image after the fifth; reference
  // audio and aspect_ratio add no charge (default 768p 5 s with up to five
  // images = 0.20 USD; 480p 4 s = 0.10 USD; 768p 15 s = 0.60 USD). All 67
  // free quotes the same day agree at discount_rate 100 (480p/768p, 4-15 s,
  // 1-9 images, 3.0-24.12 s of reference video, audio, all six aspect
  // ratios); off-enum resolutions (1080p, 720p, 480P), durations (3, 16,
  // 4.5, "5") and a tenth image or fourth video are refused.
  "minimax/h3-lite/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: minimaxH3ReferenceUnits(requestedSeconds(5)),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.025, "768p": 0.04 },
    extra: minimaxH3ExtraImages(0.02),
    warn: referenceVideosWarn("minimax/h3-lite/reference-to-video"),
    source: source("minimax/h3-lite/reference-to-video", "2026-12-17"),
  },
  // WaveSpeed's open-weights MiniMax H3. base_price 100000 micros,
  // discount_rate 50 on 2026-11-02. Formula:
  //   {"total_price": ($src := $ceil($min([get_duration(video), 15]));
  //   base_price * ($min([(duration ? duration : $max([$src, 3])), 15]) +
  //   $src) * (resolution = "1080p" ? 2 : resolution = "768p" ? 1 :
  //   resolution = "540p" ? 0.75 : 0.5) + 20000 * $count(reference_images) +
  //   20000 * $count(reference_audios))}
  // The edit bills the source, at most 15 s, and the output, which follows
  // the source (at least 3 s) unless duration is set; each reference image
  // or audio clip adds 0.02 USD. Re-read 2026-11-30: the page now hides the
  // formula behind a formula_shape, with base_price 100000, discount_rate 50
  // and price_inputs duration, reference_audios, reference_images,
  // resolution and video. enable_prompt_expansion is not one of them: free
  // quotes of the recorded 480p edit with it true, false and omitted each
  // returned 0.30 USD list.
  "wavespeed-ai/minimax-h3/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const input = sourceSeconds(15)(hints);
      if (input === undefined) return undefined;
      const output = requestedSeconds(Math.max(input, 3))(p);
      return output === undefined ? undefined : Math.min(output, 15) + input;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.05, "540p": 0.075, "768p": 0.1, "1080p": 0.2 },
    extra: (p) => {
      const images = p.reference_images ?? [];
      const audios = p.reference_audios ?? [];
      if (!Array.isArray(images) || !Array.isArray(audios)) return undefined;
      return 0.02 * (images.length + audios.length);
    },
    warn: editedVideoWarn("wavespeed-ai/minimax-h3/video-edit"),
    source: {
      ...source("wavespeed-ai/minimax-h3/video-edit"),
      asOf: "2026-11-30",
    },
  },
  // base_price 100000 micros, min_price 50000, discount_rate 50 on 2026-12-17
  // (formula_shape ac7f16e0e99b8326, price inputs duration and resolution).
  // Its llms.txt bills the requested duration (3-15 s, default 5) at list
  // 0.05/0.075/0.10/0.20 USD/s for 480p/540p/768p/1080p (default 768p 5 s =
  // 0.50 USD; 480p 3 s = 0.15 USD; 1080p 15 s = 3.00 USD); last_image,
  // enable_prompt_expansion and seed add no separate charge. All 46 free
  // quotes the same day agree across 480p/540p/768p/1080p, 3-15 s, omitted
  // defaults and optionals (payable is 50% of list with no published end
  // date, so the table keeps the list); off-enum resolutions and durations
  // are refused.
  "wavespeed-ai/minimax-h3-singularity/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.05, "540p": 0.075, "768p": 0.1, "1080p": 0.2 },
    source: source(
      "wavespeed-ai/minimax-h3-singularity/image-to-video",
      "2026-12-17"
    ),
  },
  // base_price 300000 micros, min_price 50000, discount_rate 50 on
  // 2026-12-17 (formula_shape 73613d68d23ba0ed, price inputs duration,
  // reference_audios, reference_images, reference_videos and resolution). Its
  // llms.txt bills the requested duration (3-15 s, default 5) plus the
  // reference videos' combined footage (15 s maximum, rounded up), both at
  // list 0.05/0.075/0.10/0.20 USD/s for 480p/540p/768p/1080p (default 768p),
  // plus 0.02 USD for each reference image and each reference audio clip;
  // aspect_ratio, enable_prompt_expansion and seed add no charge (480p 3 s
  // with one image = 0.17 USD; default 768p 5 s with one image = 0.52 USD;
  // 768p 10 s with two images and a 5.06 s reference video = 1.64 USD). All
  // 112 free quotes the same day agree (payable is 50% of list with no
  // published end date, so the table keeps the list); off-enum resolutions
  // and durations and a tenth image, fourth video or fourth audio clip are
  // refused.
  "wavespeed-ai/minimax-h3-singularity/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: minimaxH3ReferenceUnits(requestedSeconds(5), 0),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.05, "540p": 0.075, "768p": 0.1, "1080p": 0.2 },
    extra: minimaxH3OpenWeightsReferenceExtra,
    warn: referenceVideosWarn(
      "wavespeed-ai/minimax-h3-singularity/reference-to-video"
    ),
    source: source(
      "wavespeed-ai/minimax-h3-singularity/reference-to-video",
      "2026-12-17"
    ),
  },
  // base_price 80000 micros, min_price 40000, discount_rate 50 on 2026-12-17
  // (formula_shape ac7f16e0e99b8326, price inputs duration and resolution;
  // the same shape as the Singularity route above at 0.8x its rates). Its
  // llms.txt bills the requested duration (3-15 s, default 5) at list
  // 0.04/0.06/0.08/0.16 USD/s for 480p/540p/768p/1080p (default 768p 5 s =
  // 0.40 USD; 480p 3 s = 0.12 USD; 1080p 15 s = 2.40 USD); last_image,
  // enable_prompt_expansion and seed add no separate charge. All 46 free
  // quotes the same day agree across 480p/540p/768p/1080p, 3-15 s, omitted
  // defaults and optionals (payable is 50% of list with no published end
  // date, so the table keeps the list); off-enum resolutions and durations
  // are refused.
  "wavespeed-ai/minimax-h3/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.04, "540p": 0.06, "768p": 0.08, "1080p": 0.16 },
    source: source("wavespeed-ai/minimax-h3/image-to-video", "2026-12-17"),
  },
  // base_price 80000 micros, min_price 40000, discount_rate 50 on 2026-12-17
  // (formula_shape ac7f16e0e99b8326, price inputs duration and resolution;
  // the same shape and list rates as the image-to-video sibling above). Its
  // llms.txt bills the requested duration (3-15 s, default 5) at list
  // 0.04/0.06/0.08/0.16 USD/s for 480p/540p/768p/1080p (default 768p 5 s =
  // 0.40 USD; 480p 3 s = 0.12 USD; 1080p 15 s = 2.40 USD); aspect_ratio,
  // enable_prompt_expansion and seed add no separate charge. All 52 free
  // quotes the same day agree across 480p/540p/768p/1080p, 3-15 s, omitted
  // defaults, all seven aspect ratios and optionals (payable is 50% of list
  // with no published end date, so the table keeps the list); off-enum
  // resolutions and durations are refused.
  "wavespeed-ai/minimax-h3/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.04, "540p": 0.06, "768p": 0.08, "1080p": 0.16 },
    source: source("wavespeed-ai/minimax-h3/text-to-video", "2026-12-17"),
  },
  // base_price 300000 micros, min_price 50000, discount_rate 50 on
  // 2026-12-17 (formula_shape 73613d68d23ba0ed, price inputs duration,
  // reference_audios, reference_images, reference_videos and resolution; the
  // same shape and list rates as the Singularity reference-to-video sibling
  // above). Its llms.txt bills the requested duration (3-15 s, default 5)
  // plus the reference videos' combined footage (15 s maximum, rounded up),
  // both at list 0.05/0.075/0.10/0.20 USD/s for 480p/540p/768p/1080p
  // (default 768p), plus 0.02 USD for each reference image and each
  // reference audio clip; aspect_ratio, enable_prompt_expansion and seed add
  // no charge (480p 3 s with one image = 0.17 USD; default 768p 5 s with one
  // image = 0.52 USD; 480p 10 s with two images and a 5 s reference video =
  // 0.79 USD). All 112 free quotes the same day agree (payable is 50% of
  // list with no published end date, so the table keeps the list); off-enum
  // resolutions and durations and a tenth image, fourth video or fourth
  // audio clip are refused.
  "wavespeed-ai/minimax-h3/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: minimaxH3ReferenceUnits(requestedSeconds(5), 0),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: { "480p": 0.05, "540p": 0.075, "768p": 0.1, "1080p": 0.2 },
    extra: minimaxH3OpenWeightsReferenceExtra,
    warn: referenceVideosWarn("wavespeed-ai/minimax-h3/reference-to-video"),
    source: source("wavespeed-ai/minimax-h3/reference-to-video", "2026-12-17"),
  },
  // base_price 360000 micros, discount_rate 100 on 2026-11-02. The formula
  // is the text-to-video one; reference images and audio add nothing:
  //   {"total_price": ($scale := (resolution = "4k" ? 10 :
  //   resolution = "1080p" ? 5 : resolution = "720p" ? 2 : 1);
  //   $count(reference_videos) > 0 ? ($reference_duration :=
  //   $min([$ceil(get_duration(reference_videos, min=2, max=30,
  //   total=30)), 30]); 110000 * $scale * ($max([2, $reference_duration]) +
  //   (duration ? duration : $max([4, $reference_duration])))) :
  //   (base_price / 2) * $scale * duration)}
  // Re-read 2026-11-30. discount_rate is 90; it was 100 on 2026-11-02. The
  // list cells are unchanged: a 4 s clip with no reference video quotes
  // 0.72, 1.44, 3.60 and 7.20 USD list at 480p, 720p, 1080p and 4k, and a
  // 4 s reference video at 720p quotes 1.76. The page's base_price is still
  // 360000, formula_shape b830d0dc9a0bd467, price_inputs duration,
  // reference_videos and resolution. output_format is not one of them.
  // Payable is 90% of list. The page publishes no end date, so the table
  // keeps the list and does not install the promotion.
  "bytedance/seedance-2.5/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedanceUnits(30),
    select: seedanceSelect,
    rates: {
      "no-video|480p": 0.18,
      "no-video|720p": 0.36,
      "no-video|1080p": 0.9,
      "no-video|4k": 1.8,
      "video|480p": 0.11,
      "video|720p": 0.22,
      "video|1080p": 0.55,
      "video|4k": 1.1,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.5/reference-to-video"),
    source: {
      ...source("bytedance/seedance-2.5/reference-to-video"),
      asOf: "2026-11-30",
    },
  },
  // base_price 280000 micros, discount_rate 100 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": (resolution = "1080p" ? 480000 : base_price) *
  //   $min([$max([$ceil(get_duration(video)), 3]), 60])}
  // The edit bills only the source clip's seconds, rounded up, at least 3 and
  // at most 60. Reference images add nothing.
  "alibaba/happyhorse-1.0/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = sourceSeconds(60)(hints);
      return input === undefined ? undefined : Math.max(input, 3);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "720p": 0.28, "1080p": 0.48 },
    warn: editedVideoWarn("alibaba/happyhorse-1.0/video-edit"),
    source: source("alibaba/happyhorse-1.0/video-edit"),
  },
  // base_price 150000 micros, discount_rate 90 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": ($scale := (resolution = "4k" ? 5 : resolution = "1080p" ?
  //   2.5 : resolution = "720p" ? 1 : 0.5); $source :=
  //   $min([$ceil(get_duration(video, min=2, max=15, total=15)), 15]);
  //   base_price * $scale * ($max([2, $source]) + (duration ? duration :
  //   $max([4, $source]))))}
  // The edit bills the source, read between 2 and 15 s and rounded up, and the
  // output, which follows the source (at least 4 s) unless duration is set.
  "bytedance/seedance-2.0/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      const read = Math.ceil(Math.min(Math.max(input, 2), 15));
      const output = requestedSeconds(Math.max(read, 4))(p);
      return output === undefined ? undefined : read + output;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.075, "720p": 0.15, "1080p": 0.375, "4k": 0.75 },
    warn: editedVideoWarn("bytedance/seedance-2.0/video-edit"),
    source: source("bytedance/seedance-2.0/video-edit"),
  },
  // base_price 240000 micros, discount_rate 100 on 2026-11-02 and 90 on
  // 2026-11-06. WaveSpeed publishes the same formula as
  // bytedance/seedance-2.0/text-to-video.
  "bytedance/seedance-2.0/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedanceUnits(15),
    select: seedanceSelect,
    rates: {
      "no-video|480p": 0.12,
      "no-video|720p": 0.24,
      "no-video|1080p": 0.6,
      "no-video|4k": 1.2,
      "video|480p": 0.075,
      "video|720p": 0.15,
      "video|1080p": 0.375,
      "video|4k": 0.75,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.0/reference-to-video"),
    source: source("bytedance/seedance-2.0/reference-to-video"),
  },
  // base_price 200000 micros, discount_rate 100 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": base_price * ((duration = 0) ?
  //   $min([$max([$ceil(get_duration(video)), 2]), 10]) :
  //   $min([$max([duration, 2]), 10])) * ((resolution = "1080p") ? 1.5 : 1)}
  // The edit bills the output alone. WaveSpeed fills in the catalog's default
  // duration, 0, so an omitted duration follows the source, and only then does
  // the estimate need the source's length.
  "alibaba/wan-2.7/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const duration = requestedSeconds(0)(p);
      if (duration === undefined) return undefined;
      if (duration !== 0) return Math.min(Math.max(duration, 2), 10);
      const input = sourceSeconds(10)(hints);
      return input === undefined ? undefined : Math.max(input, 2);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "720p": 0.2, "1080p": 0.3 },
    warn: (p, hints) =>
      requestedSeconds(0)(p) === 0
        ? editedVideoWarn("alibaba/wan-2.7/video-edit")(p, hints)
        : [],
    source: source("alibaba/wan-2.7/video-edit"),
  },
  // Reference images and videos add no charge to the output price.
  "google/gemini-omni-1.1-flash/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(8),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.035, "720p": 0.1, "1080p": 0.15, "4k": 0.3 },
    source: source(
      "google/gemini-omni-1.1-flash/reference-to-video",
      "2026-12-05"
    ),
  },
  // base_price 70000 micros, discount_rate 100 on 2026-11-18. The model page
  // carries no formula, only its price inputs (duration, resolution). Free
  // quotes (POST /api/v3/model/price) read 2026-11-18, list price: the 1.2
  // text-to-video rates, 0.023, 0.07, 0.105 and 0.21 USD/s at 360p, 720p,
  // 1080p and 4k, linear in the duration (3, 5, 8 and 15 s quoted). Reference
  // images, reference videos and aspect_ratio add nothing; 8 s at 720p by
  // default quotes 0.56 USD.
  "google/gemini-omni-1.2-flash/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(8),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "360p": 0.023, "720p": 0.07, "1080p": 0.105, "4k": 0.21 },
    source: {
      url: "https://wavespeed.ai/models/google/gemini-omni-1.2-flash/reference-to-video",
      asOf: "2026-11-18",
    },
  },
  // base_price 370000 micros, discount_rate 100 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": $max([2, $min([$ceil(get_duration(video)), 30])]) *
  //   base_price}
  // The edit bills only the source clip's seconds, rounded up, at least 2 and
  // at most 30. Keyframes add nothing.
  "runwayml/aleph-2": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = sourceSeconds(30)(hints);
      return input === undefined ? undefined : Math.max(input, 2);
    },
    select: [],
    rates: { "": 0.37 },
    warn: editedVideoWarn("runwayml/aleph-2"),
    source: source("runwayml/aleph-2"),
  },
  // base_price 140000 micros, discount_rate 100 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": (resolution = "480p" ? 80000 : base_price) *
  //   $min([duration, 15]) + 10000 * $max([1, $count(reference_images)])}
  // Each reference image adds 0.01 USD, at least one per request.
  "x-ai/grok-imagine-video-v1.5/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: cappedSeconds(6, 15),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.08, "720p": 0.14 },
    extra: (p) => {
      const images = p.reference_images ?? [];
      if (!Array.isArray(images)) return undefined;
      return 0.01 * Math.max(1, images.length);
    },
    source: source("x-ai/grok-imagine-video-v1.5/reference-to-video"),
  },
  // base_price 168000 micros, discount_rate 100 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": $max([3, $min([$ceil(get_duration(video)), 15])]) *
  //   base_price}
  // The edit bills only the source clip's seconds, rounded up, at least 3 and
  // at most 15; the output follows the source. Sound, reference images and
  // elements add nothing.
  "kwaivgi/kling-video-o3-pro/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = sourceSeconds(15)(hints);
      return input === undefined ? undefined : Math.max(input, 3);
    },
    select: [],
    rates: { "": 0.168 },
    warn: editedVideoWarn("kwaivgi/kling-video-o3-pro/video-edit"),
    source: source("kwaivgi/kling-video-o3-pro/video-edit"),
  },
  // base_price 140000 micros, discount_rate 100 on 2026-11-02 and 2026-11-06.
  // Formula:
  //   {"total_price": (resolution = "1080p" ? 180000 : (resolution = "480p"
  //   ? 70000 : base_price)) * duration}
  // Reference images add nothing.
  "alibaba/happyhorse-1.1/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.07, "720p": 0.14, "1080p": 0.18 },
    source: source("alibaba/happyhorse-1.1/reference-to-video"),
  },
  // base_price 50000 micros, discount_rate 90 on 2026-11-16. The model page
  // carries no formula for this model, only its price inputs (output_format,
  // quality, resolution), so the rates are the list prices of free quotes
  // (POST /api/v3/model/price) read 2026-11-16: every quality at every
  // resolution. svg adds 0.02 USD (quoted at medium 1k and at max 4k); jpeg,
  // webp and gif price as png, whatever the gif frame count. aspect_ratio and
  // complexity add nothing. One request returns one image.
  "openai/gpt-image-2.6-sunburst/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P6_RATES,
    extra: svgSurcharge,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.6-sunburst/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // base_price 65000 micros, discount_rate 90 on 2026-11-16. No formula on the
  // model page (price inputs: images, markup_image, mask_image, quality,
  // resolution). Free quotes (POST /api/v3/model/price) read 2026-11-16 give
  // the text-to-image rate for the quality and resolution, plus 0.015 USD per
  // input image (1, 2, 3, 4 and 16 images quoted), plus 0.015 USD once when a
  // mask_image or a markup_image is sent (both together still add it once).
  // Output format, aspect_ratio and complexity add nothing.
  "openai/gpt-image-2.6-sunburst/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P6_RATES,
    extra: editSurcharge,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.6-sunburst/edit",
      asOf: "2026-11-16",
    },
  },
  // base_price 50000 micros, discount_rate 90 on 2026-11-16. No formula on the
  // model page. Free quotes read 2026-11-16 match the Sunburst model at every
  // quality and resolution, and svg adds the same 0.02 USD.
  "openai/gpt-image-2.6-flare/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P6_RATES,
    extra: svgSurcharge,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.6-flare/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // base_price 65000 micros, discount_rate 90 on 2026-11-16. No formula on the
  // model page. Free quotes read 2026-11-16 match the Sunburst edit at every
  // quality and resolution, for 2 and 4 input images, and for a mask, a
  // markup image, and both.
  "openai/gpt-image-2.6-flare/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P6_RATES,
    extra: editSurcharge,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.6-flare/edit",
      asOf: "2026-11-16",
    },
  },
  // base_price 40000 micros, discount_rate 90 on 2026-11-16. No formula on the
  // model page (price inputs: enable_image_search, enable_web_search,
  // resolution). Free quotes (POST /api/v3/model/price) read 2026-11-16, list
  // price: 0.04, 0.06 and 0.135 USD at 1k, 2k and 4k, plus 0.014 USD for each
  // enabled search (both at 1k: 0.068; both at 4k: 0.163). Format and aspect
  // ratio add nothing. One request returns one image.
  "google/nano-banana-2.1/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1k" },
    ],
    rates: { "1k": 0.04, "2k": 0.06, "4k": 0.135 },
    extra: nanoBanana2p1Search,
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-2.1/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // base_price 40000 micros, discount_rate 90 on 2026-11-16. No formula on the
  // model page (price inputs: enable_image_search, enable_web_search, images,
  // resolution). Free quotes (POST /api/v3/model/price) read 2026-11-16, list
  // price: the text-to-image rate for the resolution and searches, plus
  // 0.002 USD per input image (1, 2 and 14 images quoted: 0.042, 0.044 and
  // 0.068 at 1k; 2 images at 4k with both searches: 0.167).
  "google/nano-banana-2.1/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1k" },
    ],
    rates: { "1k": 0.04, "2k": 0.06, "4k": 0.135 },
    extra: (p) => {
      const search = nanoBanana2p1Search(p);
      if (search === undefined || !Array.isArray(p.images)) return undefined;
      return search + 0.002 * p.images.length;
    },
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-2.1/edit",
      asOf: "2026-11-16",
    },
  },
  // base_price 40000 micros, min_price 40000, discount_rate 90 on 2026-12-13,
  // when WaveSpeed cut the list price from 0.05/0.07/0.14/0.40 USD and raised
  // the search fee from 0.014 USD. The page hides the formula behind
  // formula_shape 739d823fd12d2da8 (price inputs: enable_image_search,
  // enable_web_search, resolution). Free quotes (POST /api/v3/model/price) and
  // llms.txt read 2026-12-13, list price: 0.04, 0.06, 0.12 and 0.35 USD at 1k,
  // 2k, 4k and 8k (1k default), plus 0.015 USD for each enabled search (both
  // at 1k: 0.07; both at 8k: 0.38). Background, output_format and
  // aspect_ratio add nothing. One request returns one image.
  "google/nano-banana-3/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.04, "2k": 0.06, "4k": 0.12, "8k": 0.35 },
    extra: nanoBanana3Search,
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-3/text-to-image",
      asOf: "2026-12-13",
    },
  },
  // base_price 40000 micros, min_price 42000, discount_rate 90 on 2026-12-13,
  // when WaveSpeed cut the list price from 0.05/0.07/0.14/0.40 USD plus
  // 0.005 USD per input image and raised the search fee from 0.014 USD. The
  // page hides the formula behind formula_shape 8f6bee7dd73ddc8c; its
  // price_inputs are images, mask_image, resolution, enable_web_search and
  // enable_image_search. Free quotes (POST /api/v3/model/price) and llms.txt
  // read 2026-12-13, list price: the text-to-image cells (0.04, 0.06, 0.12 and
  // 0.35 USD at 1k, 2k, 4k and 8k; 1k default) plus 0.002 USD per input image
  // (a non-empty mask_image counts as one more input image; empty string ""
  // adds nothing) and 0.015 USD for each enabled search (one image at 1k:
  // 0.042; one image + mask at 1k: 0.044; 14 images at 8k: 0.378; 13 images +
  // mask at 8k with both searches: 0.408). Background, output_format and
  // aspect_ratio add nothing. One request returns one image.
  "google/nano-banana-3/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.04, "2k": 0.06, "4k": 0.12, "8k": 0.35 },
    extra: (p) => {
      const search = nanoBanana3Search(p);
      if (search === undefined || !Array.isArray(p.images)) return undefined;
      if (p.mask_image !== undefined && typeof p.mask_image !== "string")
        return undefined;
      const maskCount =
        typeof p.mask_image === "string" && p.mask_image.length > 0 ? 1 : 0;
      return search + 0.002 * (p.images.length + maskCount);
    },
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-3/edit",
      asOf: "2026-12-13",
    },
  },
  // base_price 120000 micros, min_price 120000, discount_rate 90 on
  // 2026-12-13, when WaveSpeed cut the list price from 0.16 USD. The page
  // hides the formula behind formula_shape c438d13b1645e782 with no
  // price_inputs, and its llms.txt prices one SVG at 0.12 USD list (0.108
  // payable). Free quotes (POST /api/v3/model/price) read 2026-12-13 returned
  // 0.12 list for a bare prompt, for 0, 1, 2 and 14 reference images and for
  // each of the 14 aspect ratios. One request returns one SVG.
  "google/nano-banana-3/text-to-vector": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [],
    rates: { "": 0.12 },
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-3/text-to-vector",
      asOf: "2026-12-13",
    },
  },
  // base_price 40000 micros, min_price 120000, discount_rate 90 on 2026-12-13,
  // when WaveSpeed cut the per-layer list price from 0.05/0.07/0.14 USD. The
  // page hides the formula behind formula_shape cf4f13c88d44e6a0 with
  // price_inputs num_layers and resolution, and its llms.txt prices each
  // requested layer at 0.04 (1k), 0.06 (2k) or 0.12 (4k) USD list. Free quotes
  // (POST /api/v3/model/price) read 2026-12-13 matched at 3 to 6 layers at
  // every resolution (the default 4 layers at 1k: 0.16; 6 at 4k: 0.72). An
  // omitted num_layers is 4 and an omitted resolution 1k; the image and prompt
  // add nothing.
  "google/nano-banana-3/layer-decomposition": {
    kind: "perUnit",
    unit: "images",
    units: (p) => {
      const count = p.num_layers === undefined ? 4 : asNumber(p.num_layers);
      return count !== undefined &&
        Number.isInteger(count) &&
        count >= 3 &&
        count <= 6
        ? count
        : undefined;
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.04, "2k": 0.06, "4k": 0.12 },
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-3/layer-decomposition",
      asOf: "2026-12-13",
    },
  },
  // base_price 50000 micros, min_price 50000, discount_rate 90 on 2026-12-13,
  // when WaveSpeed cut the list price from 0.06/0.14/0.40 USD. The page hides
  // the formula behind formula_shape 6ba184f74bc3e162 with one price input,
  // resolution, and its llms.txt prices one upscaled image at 0.05 (2k), 0.12
  // (4k) or 0.35 (8k) USD list. Free quotes (POST /api/v3/model/price) read
  // 2026-12-13 matched at every resolution and at the default (2k: 0.05);
  // output_format png or jpeg adds nothing, and the quote refused 1k, 16k and
  // 4K. One request returns one image.
  "google/nano-banana-3/upscale": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "2k" : asString(p.resolution),
      },
    ],
    rates: { "2k": 0.05, "4k": 0.12, "8k": 0.35 },
    source: {
      url: "https://wavespeed.ai/models/google/nano-banana-3/upscale",
      asOf: "2026-12-13",
    },
  },
  // base_price 24000 micros, discount_rate 100 on 2026-11-16. The model page
  // carries no formula, only its price inputs (quality, resolution), so the
  // rates are the list prices of free quotes read 2026-11-16 at every quality
  // and resolution, with the GPT Image 2.6 defaults (medium, 1k). Output
  // format, aspect ratio and background add nothing (background re-checked
  // against free price quotes on 2026-12-03). One request returns one image.
  "openai/gpt-image-2.5-sunburst/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P5_RATES,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.5-sunburst/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // base_price 24000 micros, discount_rate 100 on 2026-11-16. No formula on the
  // model page. Free quotes read 2026-11-16 match the Sunburst model at every
  // quality and resolution. background adds nothing (free price quotes,
  // 2026-12-03).
  "openai/gpt-image-2.5-flare/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P5_RATES,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.5-flare/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // base_price 39000 micros, discount_rate 100 on 2026-11-20. No formula on the
  // model page (price inputs: images, mask_image, quality, resolution). Free
  // quotes (POST /api/v3/model/price) read 2026-11-20, list price: the
  // text-to-image rate for the quality and resolution (all 15 cells quoted
  // with one input), plus 0.015 USD per input image (1, 2, 4 and 16 quoted),
  // plus 0.015 USD once when a mask_image is sent. The defaults are medium
  // and 1k (0.039 with one input). Output format, aspect_ratio and background
  // add nothing (background re-checked against free price quotes on
  // 2026-12-03). One request returns one image.
  "openai/gpt-image-2.5-sunburst/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P5_RATES,
    extra: editSurcharge,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.5-sunburst/edit",
      asOf: "2026-11-20",
    },
  },
  // base_price 39000 micros, discount_rate 100 on 2026-11-20. No formula on the
  // model page. Free quotes read 2026-11-20 match the Sunburst edit at every
  // quality and resolution, for 1, 2, 4 and 16 input images, with a mask,
  // and with jpeg, webp and a 21:9 aspect ratio. background adds nothing
  // (free price quotes, 2026-12-03).
  "openai/gpt-image-2.5-flare/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: GPT_IMAGE_2P5_RATES,
    extra: editSurcharge,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2.5-flare/edit",
      asOf: "2026-11-20",
    },
  },
  // base_price 35000 micros, discount_rate 100 on 2026-11-18. The model page
  // carries no formula, only its price inputs (duration, mode, resolution),
  // so the rates are the list prices of free quotes (POST /api/v3/model/price)
  // read 2026-11-18: USD per second by mode and resolution, linear in the
  // duration (5, 6, 7, 9, 10, 12 and 15 s quoted). The last frame, the prompt
  // upsampler and the seed add nothing. The quote takes only whole seconds
  // from 5 to 15.
  "pruna-ai/p-video-2-pro/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "mode", pick: (p) => asString(p.mode) ?? "speed" },
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "768p" },
    ],
    rates: {
      "speed|480p": 0.02,
      "speed|768p": 0.035,
      "quality|480p": 0.04,
      "quality|768p": 0.075,
      "cost|480p": 0.01,
      "cost|768p": 0.025,
    },
    source: {
      url: "https://wavespeed.ai/models/pruna-ai/p-video-2-pro/image-to-video",
      asOf: "2026-11-18",
    },
  },
  "kwaivgi/kling-v4.0/image-to-video": {
    ...klingV4p0VideoPricing,
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0/image-to-video",
      asOf: "2026-11-30",
    },
  },
  "kwaivgi/kling-v4.0/video-extend": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "720p": 0.157, "1080p": 0.235, "4k": 0.549 },
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0/video-extend",
      asOf: "2026-12-01",
    },
  },
  "kwaivgi/kling-v4.0/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const input = sourceSeconds(30)(hints);
      if (input === undefined) return undefined;
      const source = Math.max(3, input);
      const output = requestedSeconds(source)(p);
      return output === undefined
        ? undefined
        : output + Math.max(output, source);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "720p": 0.094, "1080p": 0.141, "4k": 0.329 },
    warn: editedVideoWarn("kwaivgi/kling-v4.0/video-edit"),
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0/video-edit",
      asOf: "2026-12-01",
    },
  },
  "kwaivgi/kling-v4.0/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const output = requestedSeconds(5)(p);
      if (output === undefined || !hasItems(p, "videos")) return output;
      const input = sourceSeconds(30)(hints);
      return input === undefined ? undefined : output + Math.max(output, input);
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
      {
        name: "references",
        pick: (p) => (hasItems(p, "videos") ? "video" : undefined),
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
    extra: (p) => {
      if (p.dynamic_range === undefined || p.dynamic_range === "sdr") return 0;
      const output = requestedSeconds(5)(p);
      if (output === undefined || p.dynamic_range !== "hdr") return undefined;
      if (p.resolution === "1080p") return output * 0.047;
      if (p.resolution === "4k") return output * 0.078;
      return undefined;
    },
    warn: (p, hints) =>
      hasItems(p, "videos") && hintInputSeconds(hints) === undefined
        ? [
            "WaveSpeed bills the total reference video length. Pass costHints.inputDurationSeconds for all reference videos combined.",
          ]
        : [],
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0/reference-to-video",
      asOf: "2026-11-30",
    },
  },
  "kwaivgi/kling-v4.0/text-to-video": {
    ...klingV4p0VideoPricing,
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0/text-to-video",
      asOf: "2026-11-30",
    },
  },
  "kwaivgi/kling-v4.0-flash/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.094 },
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/image-to-video",
      asOf: "2026-11-30",
    },
  },
  "kwaivgi/kling-v4.0-flash/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => sourceSeconds(20)(hints),
    select: [],
    rates: { "": 0.126 },
    warn: editedVideoWarn("kwaivgi/kling-v4.0-flash/video-edit"),
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/video-edit",
      asOf: "2026-11-30",
    },
  },
  "kwaivgi/kling-v4.0-flash/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      {
        name: "references",
        pick: (p) => (hasItems(p, "videos") ? "with-video" : "no-video"),
      },
    ],
    rates: { "no-video": 0.094, "with-video": 0.126 },
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/reference-to-video",
      asOf: "2026-11-30",
    },
  },
  "kwaivgi/kling-v4.0-flash/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.094 },
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/text-to-video",
      asOf: "2026-11-30",
    },
  },
  // WaveSpeed bills the selected output duration. Free quotes on 2026-11-30
  // returned $0.32 for 4 s, $0.40 by default and $2.40 for 30 s.
  "sand-ai/magi-2/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.08 },
    source: {
      url: "https://wavespeed.ai/models/sand-ai/magi-2/image-to-video",
      asOf: "2026-11-30",
    },
  },
  "sand-ai/magi-2/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.08 },
    source: {
      url: "https://wavespeed.ai/models/sand-ai/magi-2/text-to-video",
      asOf: "2026-11-30",
    },
  },
  // Image, video and audio references add no charge to the output seconds.
  "sand-ai/magi-2/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.08 },
    source: {
      url: "https://wavespeed.ai/models/sand-ai/magi-2/reference-to-video",
      asOf: "2026-11-30",
    },
  },
  // base_price 60000 micros, discount_rate 95 on 2026-11-16. No formula on the
  // model page, only its price inputs (quality, resolution), so the rates are
  // the list prices of free quotes read 2026-11-16 at every quality and
  // resolution. The output format and aspect ratio add nothing. One request
  // returns one image.
  "openai/gpt-image-2/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: {
      "low|1k": 0.01,
      "low|2k": 0.02,
      "low|4k": 0.03,
      "medium|1k": 0.06,
      "medium|2k": 0.1,
      "medium|4k": 0.18,
      "high|1k": 0.22,
      "high|2k": 0.4,
      "high|4k": 0.72,
    },
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // The list rates include one source image. Each further source adds $0.012.
  "openai/gpt-image-2/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: gptImage2p6Select,
    rates: {
      "low|1k": 0.02,
      "low|2k": 0.03,
      "low|4k": 0.04,
      "medium|1k": 0.07,
      "medium|2k": 0.11,
      "medium|4k": 0.19,
      "high|1k": 0.23,
      "high|2k": 0.41,
      "high|4k": 0.73,
    },
    extra: (p) =>
      Array.isArray(p.images) && p.images.length >= 1 && p.images.length <= 16
        ? 0.012 * (p.images.length - 1)
        : undefined,
    source: {
      url: "https://wavespeed.ai/models/openai/gpt-image-2/edit",
      asOf: "2026-12-05",
    },
  },
  // base_price 80000 micros, discount_rate 100 on 2026-11-16. No formula on the
  // model page, only its price inputs (quality, resolution), so the rates are
  // the list prices of free quotes read 2026-11-16. The default (medium, 2k) is
  // the most expensive request; aspect ratio adds nothing. One request returns
  // one image.
  "x-ai/grok-imagine-image-v2.0/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      { name: "quality", pick: (p) => asString(p.quality) ?? "medium" },
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "2k" },
    ],
    rates: {
      "low|1k": 0.04,
      "low|2k": 0.06,
      "medium|1k": 0.06,
      "medium|2k": 0.08,
    },
    source: {
      url: "https://wavespeed.ai/models/x-ai/grok-imagine-image-v2.0/text-to-image",
      asOf: "2026-11-16",
    },
  },
  // Text generation bills one output. The temporary discount is applied by WaveSpeed.
  "bytedance/seedream-v5.5": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: seedreamV5p5OutputRates,
    source: source("bytedance/seedream-v5.5", "2026-12-05"),
  },
  // POST /api/v3/model/price quotes the output tier plus $0.008 per input
  // image. On 2026-12-03, 3k with one or two inputs listed at $0.087 and
  // $0.095 respectively. aspect_ratio, output_format and background add nothing.
  "bytedance/seedream-v5.5/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1k" },
    ],
    rates: seedreamV5p5OutputRates,
    extra: (p) =>
      Array.isArray(p.images) ? 0.008 * p.images.length : undefined,
    source: {
      url: "https://wavespeed.ai/models/bytedance/seedream-v5.5/edit",
      asOf: "2026-12-03",
    },
  },
  // The provider charges the requested output limit, even when it returns fewer layers.
  "bytedance/seedream-v5.5/layer-decomposition": {
    kind: "perUnit",
    unit: "images",
    units: (p) => {
      const count = p.max_images === undefined ? 30 : asNumber(p.max_images);
      return count !== undefined &&
        Number.isInteger(count) &&
        count >= 2 &&
        count <= 100
        ? count
        : undefined;
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.02, "1.5k": 0.02, "2k": 0.035 },
    extra: (p) =>
      typeof p.image === "string" && p.image.length > 0 ? 0.008 : undefined,
    source: source("bytedance/seedream-v5.5/layer-decomposition", "2026-12-05"),
  },
  // Catalog base_price 0.063 USD on 2026-11-20 (the 2026-11-19 page record's
  // 63000 micros). No formula, only price inputs (images, num_images,
  // resolution). Free quotes (POST /api/v3/model/price) read 2026-11-20, list
  // price, discount_rate 100: 0.063 / 0.094 / 0.157 USD per output image at
  // 2k / 4k / 8k, plus 0.003 USD per input image. One 8k output with one
  // input quotes 0.16; one 8k output with ten inputs quotes 0.187. An omitted
  // resolution is 2k and an omitted num_images is 1. aspect_ratio and
  // output_format add nothing. An estimate without an `images` list fails
  // closed.
  "kwaivgi/kling-image-v4.0/edit": {
    kind: "perUnit",
    unit: "images",
    units: (p) => {
      if (p.num_images === undefined) return 1;
      const count = asNumber(p.num_images);
      if (
        count === undefined ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 9
      ) {
        return undefined;
      }
      return count;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "2k" },
    ],
    rates: { "2k": 0.063, "4k": 0.094, "8k": 0.157 },
    extra: (p) =>
      Array.isArray(p.images) ? 0.003 * p.images.length : undefined,
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/edit",
      asOf: "2026-11-20",
    },
  },
  // The resolution rate applies to every output. References are billed once per set.
  "kwaivgi/kling-image-v4.0/image-set": {
    kind: "perUnit",
    unit: "images",
    units: (p) => {
      const count = p.num_images === undefined ? 4 : asNumber(p.num_images);
      return count !== undefined &&
        Number.isInteger(count) &&
        count >= 2 &&
        count <= 10
        ? count
        : undefined;
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "2k" : asString(p.resolution),
      },
    ],
    rates: { "2k": 0.063, "4k": 0.094, "8k": 0.157 },
    extra: (p) => {
      if (p.images === undefined) return 0;
      return Array.isArray(p.images) && p.images.length <= 10
        ? 0.003 * p.images.length
        : undefined;
    },
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/image-set",
      asOf: "2026-12-05",
    },
  },
  // One vertical page, plus $0.003 per reference. Only ecommerce bills by length.
  "kwaivgi/kling-image-v4.0/long-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "page_type",
        required: true,
        pick: (p) => asString(p.page_type),
      },
      {
        name: "length",
        required: true,
        pick: (p) =>
          p.page_type === "webpage"
            ? "any"
            : p.length === undefined
              ? "medium"
              : asString(p.length),
      },
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: {
      "ecommerce|short|1k": 0.235,
      "ecommerce|short|2k": 0.282,
      "ecommerce|medium|1k": 0.47,
      "ecommerce|medium|2k": 0.549,
      "ecommerce|long|1k": 0.784,
      "ecommerce|long|2k": 0.862,
      "webpage|any|1k": 0.549,
      "webpage|any|2k": 0.596,
    },
    extra: (p) => {
      const images = p.images === undefined ? [] : p.images;
      if (
        !Array.isArray(images) ||
        images.length > 3 ||
        (p.page_type === "ecommerce" && images.length === 0)
      )
        return undefined;
      return 0.003 * images.length;
    },
    source: source("kwaivgi/kling-image-v4.0/long-image", "2026-12-05"),
  },
  // Catalog base_price 0.063 USD on 2026-11-20. No formula. Free quotes
  // (POST /api/v3/model/price) read 2026-11-20, list price, discount_rate
  // 100: 0.063 / 0.094 / 0.157 USD per image at 2k / 4k / 8k. Two images at
  // 2k quote 0.126. An omitted resolution is 2k and an omitted num_images
  // is 1. aspect_ratio and output_format add nothing.
  "kwaivgi/kling-image-v4.0/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: (p) => {
      if (p.num_images === undefined) return 1;
      const count = asNumber(p.num_images);
      if (
        count === undefined ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 9
      ) {
        return undefined;
      }
      return count;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "2k" },
    ],
    rates: { "2k": 0.063, "4k": 0.094, "8k": 0.157 },
    source: {
      url: "https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/text-to-image",
      asOf: "2026-11-20",
    },
  },
  // base_price 350000 micros, discount_rate 100 on 2026-11-18. The model page
  // carries no formula, only its price inputs (duration, mode, resolution),
  // so the rates are the list prices of free quotes (POST /api/v3/model/price)
  // read 2026-11-18: USD per second by mode and resolution, linear in the
  // duration (3, 4, 5, 6, 10 and 15 s quoted). Sound and aspect_ratio add
  // nothing. The quote takes only whole seconds from 3 to 15.
  "skywork-ai/skyreels-v4/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "mode", pick: (p) => asString(p.mode) ?? "std" },
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1080p" },
    ],
    rates: {
      "std|480p": 0.11,
      "std|720p": 0.14,
      "std|1080p": 0.35,
      "fast|480p": 0.08,
      "fast|720p": 0.11,
      "fast|1080p": 0.275,
    },
    source: {
      url: "https://wavespeed.ai/models/skywork-ai/skyreels-v4/text-to-video",
      asOf: "2026-11-18",
    },
  },
  // base_price 350000 micros, discount_rate 100 on 2026-11-20. As for the
  // text-to-video twin, the model page carries no formula, so the rates are
  // the list prices of free quotes (POST /api/v3/model/price) read
  // 2026-11-20: USD per second by mode and resolution, linear in the
  // duration (3, 4, 5, 6 and 15 s quoted). Sound, last_image and the middle
  // images add nothing.
  "skywork-ai/skyreels-v4/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "mode", pick: (p) => asString(p.mode) ?? "std" },
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1080p" },
    ],
    rates: {
      "std|480p": 0.11,
      "std|720p": 0.14,
      "std|1080p": 0.35,
      "fast|480p": 0.08,
      "fast|720p": 0.11,
      "fast|1080p": 0.275,
    },
    source: {
      url: "https://wavespeed.ai/models/skywork-ai/skyreels-v4/image-to-video",
      asOf: "2026-11-20",
    },
  },
  // The reference-video tier bills output seconds at a higher rate.
  "skywork-ai/skyreels-v4/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "mode", pick: (p) => asString(p.mode) ?? "std" },
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "1080p" },
      {
        name: "videoInput",
        pick: (p) => (hasItems(p, "ref_videos") ? "video" : "no-video"),
      },
    ],
    rates: {
      "std|480p|no-video": 0.11,
      "std|720p|no-video": 0.14,
      "std|1080p|no-video": 0.35,
      "fast|480p|no-video": 0.08,
      "fast|720p|no-video": 0.11,
      "fast|1080p|no-video": 0.275,
      "std|480p|video": 0.18,
      "std|720p|video": 0.25,
      "std|1080p|video": 0.625,
      "fast|480p|video": 0.15,
      "fast|720p|video": 0.2,
      "fast|1080p|video": 0.5,
    },
    source: {
      url: "https://wavespeed.ai/models/skywork-ai/skyreels-v4/reference-to-video",
      asOf: "2026-11-25",
    },
  },
  // Catalog base_price 0.035 USD on 2026-11-25 (model page: 35000 micros,
  // discount_rate 100). No formula on the model page, only price inputs
  // (images). Free quotes (POST /api/v3/model/price) read 2026-11-25, list
  // price: 0.035 USD base per output image plus 0.0082 USD per input image
  // (1..5 images quoted: 0.0432, 0.0514, 0.0596, 0.0678 and 0.076 USD). One
  // request returns one image. An estimate without 1-5 input images fails
  // closed.
  "microsoft/mai-image-2.7/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [],
    rates: { "": 0.035 },
    extra: (p) =>
      Array.isArray(p.images) && p.images.length >= 1 && p.images.length <= 5
        ? 0.0082 * p.images.length
        : undefined,
    source: {
      url: "https://wavespeed.ai/models/microsoft/mai-image-2.7/edit",
      asOf: "2026-11-25",
    },
  },
  // WaveSpeed's free price quotes on 2026-11-25 matched the model page for
  // both tiers. Each request produces one image, at any supported aspect ratio.
  "microsoft/mai-image-2.7/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.07, "2k": 0.14 },
    source: {
      url: "https://wavespeed.ai/models/microsoft/mai-image-2.7/text-to-image",
      asOf: "2026-11-25",
    },
  },
  // Catalog base_price 0.0103 USD on 2026-11-25 (discount_rate 100). The
  // model page has no formula. Free quotes (POST /api/v3/model/price) read
  // 2026-11-25, list price: 0.0103 USD base per output image plus 0.0026 USD
  // per input image (1..5 images quoted: 0.0129, 0.0155, 0.0181, 0.0207 and
  // 0.0233 USD). One request returns one image. An estimate without 1-5 input
  // images fails closed.
  "microsoft/mai-image-2.7-flash/edit": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [],
    rates: { "": 0.0103 },
    extra: (p) =>
      Array.isArray(p.images) && p.images.length >= 1 && p.images.length <= 5
        ? 0.0026 * p.images.length
        : undefined,
    source: {
      url: "https://wavespeed.ai/models/microsoft/mai-image-2.7-flash/edit",
      asOf: "2026-11-25",
    },
  },
  // Flash bills one output at the requested width tier, in every aspect ratio.
  "microsoft/mai-image-2.7-flash/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "1k" : asString(p.resolution),
      },
    ],
    rates: { "1k": 0.025, "2k": 0.041 },
    source: source("microsoft/mai-image-2.7-flash/text-to-image", "2026-12-05"),
  },
  // Model page and llms.txt read 2026-11-25, confirmed by free quotes
  // (POST /api/v3/model/price, discount_rate 90). List USD per second:
  // 480p 0.12, 720p 0.24, 1080p 0.60, 4k 1.20. Audio and output_format
  // do not change the price. An omitted duration is 5 s and an omitted
  // resolution is 720p (1.20 USD). 1080p and 4k are upscaled from 720p.
  "bytedance/seedance-2.5-flash/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.12, "720p": 0.24, "1080p": 0.6, "4k": 1.2 },
    source: {
      url: "https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video",
      asOf: "2026-11-25",
    },
  },
  // base_price 240000 micros, min_price 120000, discount_rate 90 on
  // 2026-12-17 (formula_shape a91750340917d168, price_inputs duration and
  // resolution). Model page, llms.txt and 19 free quotes the same day
  // (POST /api/v3/model/price) return list 0.12/0.24 USD per second at
  // 480p/720p for 4-30 s, and $1.20 for catalog defaults (720p, 5 s).
  // Payable is 90% of list with no published end date, so the table keeps
  // the list rates. Prompt, last_image, generate_audio and seed do not
  // change the price; 1080p, 4k and out-of-range/non-integer durations are
  // refused.
  "bytedance/seedance-2.5-flash/image-to-video-spicy": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      {
        name: "resolution",
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "480p": 0.12, "720p": 0.24 },
    source: source(
      "bytedance/seedance-2.5-flash/image-to-video-spicy",
      "2026-12-17"
    ),
  },
  // base_price 140000 micros, min_price 140000, discount_rate 90 on
  // 2026-12-17 (formula_shape 5c63a729a79a6cbc, price_inputs duration and
  // resolution). Model page, llms.txt and 31 free quotes the same day
  // (POST /api/v3/model/price) return list 0.14/0.16 USD per second at
  // 720p/1080p for 4-30 s, and $0.70 for catalog defaults (720p, 5 s).
  // Payable is 90% of list with no published end date, so the table keeps
  // the list rates. Prompt, last_image and generate_audio do not change the
  // price; 480p, 4k and out-of-range/non-integer durations are refused.
  "bytedance/seedance-2.5-flash/image-to-video-turbo": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      {
        name: "resolution",
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.14, "1080p": 0.16 },
    source: source(
      "bytedance/seedance-2.5-flash/image-to-video-turbo",
      "2026-12-17"
    ),
  },
  // base_price 300000 micros, min_price 150000, discount_rate 90 on
  // 2026-12-17 (formula_shape 71161fc871ed10ad, price_inputs resolution and
  // video). Its llms.txt bills the reference video's duration, rounded up
  // to whole seconds and held to 4-30 s, at list 0.15/0.30/0.75 USD per
  // second at 480p/720p/1080p (default 720p; 1080p is generated at 720p and
  // upscaled). 17 free quotes the same day (POST /api/v3/model/price) agree:
  // the 3 s cat clip hits the 4 s minimum at 0.60/1.20/3.00 USD (1.20 at
  // default 720p), the 4 s bars clip quotes 0.60/1.20/3.00 USD, 5.06 s
  // quotes 0.90/1.80 at 480p/720p (6 s), and 8.04 s quotes 1.35/2.70/6.75
  // (9 s). Payable is 90% of list with no published end date, so the table
  // keeps list rates. Reference images, prompt and generate_audio do not
  // change the price; off-enum resolutions are refused.
  "bytedance/seedance-2.5-flash/motion-control": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      return Math.min(30, Math.max(4, Math.ceil(input)));
    },
    select: [
      {
        name: "resolution",
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "480p": 0.15, "720p": 0.3, "1080p": 0.75 },
    warn: editedVideoWarn("bytedance/seedance-2.5-flash/motion-control"),
    source: source("bytedance/seedance-2.5-flash/motion-control", "2026-12-17"),
  },
  // Live catalog and model page read 2026-11-25: base_price 240000 micros,
  // discount_rate 90, no published formula string. Free quotes the same day
  // (POST /api/v3/model/price) give list USD per second. Without reference
  // videos the output bills at 480p 0.12, 720p 0.24, 1080p 0.60, 4k 1.20.
  // With reference videos the reference seconds plus the output seconds bill
  // at 0.075, 0.15, 0.375, 0.75; each clip counts at least 2 s, and the clips
  // and their total cap at 30 s, rounded up. Reference images, reference
  // audio, generate_audio and output_format do not change the price. An
  // omitted duration is 5 s and an omitted resolution is 720p.
  "bytedance/seedance-2.5-flash/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedanceUnits(30),
    select: seedanceSelect,
    rates: {
      "no-video|480p": 0.12,
      "no-video|720p": 0.24,
      "no-video|1080p": 0.6,
      "no-video|4k": 1.2,
      "video|480p": 0.075,
      "video|720p": 0.15,
      "video|1080p": 0.375,
      "video|4k": 0.75,
    },
    warn: referenceVideosWarn(
      "bytedance/seedance-2.5-flash/reference-to-video"
    ),
    source: {
      url: "https://wavespeed.ai/models/bytedance/seedance-2.5-flash/reference-to-video",
      asOf: "2026-11-25",
    },
  },
  // base_price 120000 micros ($0.12 per 1,000 characters, up from $0.08),
  // discount_rate 100 on 2026-12-21 (scan catalog) and 2026-12-25 (model page).
  // The page hides the formula behind the same formula_shape as Eleven v4 Turbo
  // (4aadf7631e4bee2f) with one price input, text, and llms.txt prices $0.12 per
  // 1,000 input characters, prorated by text length. Free quotes (POST
  // /api/v3/model/price) on 2026-12-25 matched at 1, 2 (CJK), 1 (emoji code
  // point), 6 ("Hello." = $0.00072), 10, 14 (with audio tag), 100, 1,000,
  // 5,000, 5,001 ($0.60012, no rounding up), 7,501 and 10,000 characters
  // ($1.20, ASCII and emoji); voice_id, stability and similarity add nothing;
  // empty, missing and 10,001-character text refused.
  "elevenlabs/eleven-v4": {
    kind: "perUnit",
    unit: "characters",
    units: elevenV4Characters,
    select: [],
    rates: { "": 0.00012 },
    source: source("elevenlabs/eleven-v4", "2026-12-21"),
  },
  // base_price 60000 micros ($0.06 per 1,000 characters, up from $0.04),
  // discount_rate 100 on 2026-12-21 (scan catalog) and 2026-12-25 (model page).
  // The page hides the formula behind formula_shape 4aadf7631e4bee2f with one
  // price input, text, and llms.txt prices $0.06 per 1,000 input characters,
  // prorated by text length. Free quotes (POST /api/v3/model/price) on
  // 2026-12-25 matched at 1, 2 (CJK), 1 (emoji code point), 6 ("Hello." =
  // $0.00036), 10, 14 (with audio tag), 100, 1,000, 5,000, 5,001 ($0.30006, no
  // rounding up), 7,501 and 10,000 characters ($0.60, ASCII and emoji);
  // voice_id, stability and similarity add nothing; empty, missing and
  // 10,001-character text refused.
  "elevenlabs/eleven-v4-turbo": {
    kind: "perUnit",
    unit: "characters",
    units: elevenV4Characters,
    select: [],
    rates: { "": 0.00006 },
    source: source("elevenlabs/eleven-v4-turbo", "2026-12-21"),
  },
  // base_price 100000 micros ($0.10 default 10 s), min_price 50000 micros
  // ($0.05 at 5 s), discount_rate 100 on 2026-12-11 (survey catalog) and
  // 2026-12-13 (model page). The page hides the formula behind formula_shape
  // c293dbf67703639e with variable_price true and one price input,
  // music_length_ms (5,000–300,000 ms, default 10,000 ms), and llms.txt bills
  // $0.01/s prorated to the exact millisecond with no rounding ($0.05 for 5 s,
  // $0.10 for 10 s, $0.30 for 30 s, $0.60 for 60 s, $1.20 for 120 s, $3.00 for
  // 300 s). Free quotes (POST /api/v3/model/price) read 2026-12-13 matched at
  // omitted ($0.10), 5000 ($0.05), 5001 ($0.05001), 5500 ($0.055), 7500
  // ($0.075), 10000 ($0.10), 12345 ($0.12345), 30000 ($0.30), 60000 ($0.60),
  // 120000 ($1.20), and 300000 ($3.00); force_instrumental, all six
  // output_format values, and prompt length add nothing; out-of-range,
  // non-integer, string, and null music_length_ms refused with HTTP 400.
  "elevenlabs/music": {
    kind: "perUnit",
    unit: "seconds",
    units: elevenlabsMusicSeconds,
    select: [],
    rates: { "": 0.01 },
    source: source("elevenlabs/music", "2026-12-11"),
  },
  // base_price 750000 micros ($0.75), min_price 750000 micros, discount_rate
  // 100 on 2026-12-11 (survey catalog) and 2026-12-13 (model page). The page
  // hides the formula behind formula_shape 6fcf2ecf85e42cee with
  // variable_price true, price_unit "run" and one price input,
  // music_length_ms (required, 3,000–600,000 ms, catalog default 30,000 ms),
  // and llms.txt bills $0.75 per started minute, the requested length rounded
  // up to the next whole minute with a one-minute minimum ($0.75 for 3 s, 30 s
  // or 60 s, $1.50 for 61 s or 120 s, $3.75 for 300 s, $7.50 for 600 s). Free
  // quotes (POST /api/v3/model/price) read 2026-12-13 matched every one of
  // those cases (unit "generations" counts started minutes, as fal's
  // elevenlabs/music/v2 row does); force_instrumental, output_format and prompt
  // length add nothing. The recorded 3,000 ms call billed $0.75.
  "elevenlabs/music-v2": {
    kind: "perUnit",
    unit: "generations",
    units: elevenlabsMusicV2Minutes,
    select: [],
    rates: { "": 0.75 },
    source: source("elevenlabs/music-v2", "2026-12-11"),
  },
  // base_price 10000 micros ($0.01/minute), min_price 167 micros (10 s floor),
  // discount_rate 100 on 2026-12-25. The model page hides the formula behind
  // formula_shape f42c019614d76d95 with price_inputs ["audio", "keyterms"],
  // and llms.txt documents $0.01/min base ($0.012/min with 1+ keyterms, 1.2x
  // regardless of count), 10 s minimum ($0.001667 / $0.002), proportional
  // above 10 s, and 60 min cap ($0.60 / $0.72). Free quotes (POST
  // /api/v3/model/price) read 2026-12-25 matched dialog.mp3 (5.95 s ->
  // $0.001667 / $0.002), tone.mp3 ($0.001667 / $0.002), and music-sample.wav
  // (12.0 s -> $0.002 / $0.0024); diarize, tag_audio_events, language_code,
  // secondary_language_codes and numbers_format add nothing. Note: POST
  // /api/v3/model/pricing always returns a rounded unit_price of $0.002
  // regardless of duration or keyterms, while /api/v3/model/price returns the
  // exact input-sensitive price. The recorded 5.952 s dialog.mp3 call
  // (prediction 9a13bf9955454039a05ccb75139ef9b3) debited $0.001667 (wallet
  // 2.873207 -> 2.871540 USD).
  "elevenlabs/scribe-v3": {
    kind: "perUnit",
    unit: "seconds",
    units: elevenlabsScribeSeconds,
    select: [
      {
        name: "keyterms",
        pick: (p) => (hasItems(p, "keyterms") ? "keyterms" : "base"),
      },
    ],
    rates: {
      base: 0.01 / 60,
      keyterms: 0.012 / 60,
    },
    source: source("elevenlabs/scribe-v3", "2026-12-25"),
  },
  // base_price 35000 micros ($0.035 per 1,000 characters, $0.035 minimum per
  // request), discount_rate 100 on 2026-12-11 (survey catalog) and 2026-12-12
  // (model page). The page hides the formula behind formula_shape
  // 08eaa13d0b86b95e with one price input, text, and llms.txt documents $0.035
  // per 1,000 input characters with a 1,000-character ($0.035) minimum per
  // request and exact prorating above 1,000 characters (same rate for public
  // voice and reference_audio cloning). Free quotes (POST /api/v3/model/price)
  // on 2026-12-12 matched at 1, 6 ("Hello." = $0.035), 100, 999, 1,000
  // ($0.035), 1,001 ASCII/CJK/emoji ($0.035035), 1,002 ($0.03507), 1,500
  // ($0.0525 with or without reference_audio), 2,000 ($0.07), 2,501 emoji
  // ($0.087535), and 5,000 ASCII/emoji ($0.175); voice, reference_audio,
  // language and expressiveness_boost add nothing; empty and 5,001-character
  // text refused.
  "heygen/voice": {
    kind: "perUnit",
    unit: "characters",
    units: heygenVoiceCharacters,
    select: [],
    rates: { "": 0.000035 },
    source: source("heygen/voice", "2026-12-11"),
  },
  // base_price 225000 micros, min_price 225000, discount_rate 100 on
  // 2026-12-11 (survey catalog), 2026-12-12 and 2026-12-29 (model page). The
  // page record is fixed-price (variable_price false, price_unit "run", no
  // price_inputs), and llms.txt prices one BGM track at $0.225 with no
  // duration or output_format surcharge. Free quotes (POST /api/v3/model/price)
  // read 2026-12-29 returned $0.225 for the recorded prompt, a 1- and a
  // 1,024-character prompt, each output_format (mp3, wav, flac), and duration
  // 120 and 300 s. One request returns one track.
  "mureka-ai/mureka-v9.5/generate-bgm": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.225 },
    source: source("mureka-ai/mureka-v9.5/generate-bgm", "2026-12-29"),
  },
  // base_price 5000 micros ($0.005 per 1,000 characters, $0.005 minimum per
  // request), discount_rate 100 on 2026-12-11 (survey catalog) and 2026-12-12
  // (model page). The page hides the formula behind the same formula_shape as
  // heygen/voice (08eaa13d0b86b95e) with one price input, text, and llms.txt
  // documents $0.005 per 1,000 input characters with a 1,000-character
  // ($0.005) minimum per request and proportional billing above 1,000
  // characters (same rate for public voice and reference_audio cloning). The
  // request schema and text bounds match heygen/voice, so the row reuses its
  // character counter. Free quotes (POST /api/v3/model/price) on 2026-12-12
  // matched at 1, 6 ("Hello." = $0.005), 100, 999, 1,000 ($0.005), 1,001
  // ASCII/CJK/emoji ($0.005005), 1,002 ($0.00501), 1,500 ($0.0075 with or
  // without reference_audio), 2,000 ($0.01), 2,501 emoji ($0.012505), and
  // 5,000 ASCII/emoji ($0.025); voice, reference_audio, language and
  // expressiveness_boost add nothing; empty and 5,001-character text refused.
  "heygen/voice/turbo": {
    kind: "perUnit",
    unit: "characters",
    units: heygenVoiceCharacters,
    select: [],
    rates: { "": 0.000005 },
    source: source("heygen/voice/turbo", "2026-12-11"),
  },
  // base_price 225000 micros, min_price 225000, discount_rate 100 on
  // 2026-12-11 (survey catalog), 2026-12-12 and 2026-12-29 (model page). The
  // page record is fixed-price (variable_price false, price_unit "run", no
  // price_inputs), and llms.txt prices one song at $0.225 with no charges for
  // gender, duration, output_format, reference_id, vocal_id, or melody_id.
  // Free quotes (POST /api/v3/model/price) read 2026-12-29 returned $0.225 for
  // the recorded lyrics, 1- and 5,000-character lyrics, optional prompt (short
  // and 1,024-character), gender (female, male), each output_format (mp3,
  // wav, flac), reference/vocal/melody IDs, and duration 120 and 300 s. One
  // request returns one song.
  "mureka-ai/mureka-v9.5/generate-song": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.225 },
    source: source("mureka-ai/mureka-v9.5/generate-song", "2026-12-29"),
  },
  // base_price 750000 micros, min_price 750000, discount_rate 100 on
  // 2026-12-11 (survey catalog), 2026-12-12 and 2026-12-29 (model page). The
  // page record is fixed-price (variable_price false, price_unit "run", no
  // price_inputs), and llms.txt prices one song at $0.75 with no charges for
  // duration, output_format, styles, reference_id, or vocal_id. Free quotes
  // (POST /api/v3/model/price) read 2026-12-29 returned $0.75 for the recorded
  // prompt, an empty body, 1- and 2,000-character prompts, one, a styles-only
  // and all 13 styles, each output_format (mp3, wav, flac), reference/vocal
  // IDs, and duration 120 and 300 s. One request returns one song.
  "mureka-ai/mureka-v9.5/prompt-to-song": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.75 },
    source: source("mureka-ai/mureka-v9.5/prompt-to-song", "2026-12-29"),
  },
  // base_price 225000 micros, min_price 225000, discount_rate 100 on
  // 2026-12-29 (model page). The page record is fixed-price (variable_price
  // false, price_unit "run", no price_inputs), and llms.txt prices one BGM
  // track at $0.225 whatever the duration and output_format. Free quotes
  // (POST /api/v3/model/price) read 2026-12-29 returned $0.225 for the
  // recorded prompt, a 1- and a 1,024-character prompt, 120 and 300 seconds,
  // and each output_format. One request returns one track.
  "mureka-ai/mureka-v9.6/generate-bgm": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.225 },
    source: source("mureka-ai/mureka-v9.6/generate-bgm", "2026-12-29"),
  },
  // base_price 225000 micros, min_price 225000, discount_rate 100 on
  // 2026-12-29 (model page). The page record is fixed-price (variable_price
  // false, price_unit "run", no price_inputs), and llms.txt prices one song at
  // $0.225 with no charges for gender, duration, output_format, reference_id,
  // vocal_id, or melody_id. Free quotes (POST /api/v3/model/price) read
  // 2026-12-29 returned $0.225 for the recorded lyrics, 1- and
  // 5,000-character lyrics, a style prompt, 120 and 300 seconds, each gender
  // and output_format, and each file ID. One request returns one song.
  "mureka-ai/mureka-v9.6/generate-song": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.225 },
    source: source("mureka-ai/mureka-v9.6/generate-song", "2026-12-29"),
  },
  // base_price 70000 micros ($0.07 per track), min_price 70000, discount_rate
  // 100 on 2026-12-11 (survey catalog) and 2026-12-12 (model page). The page
  // hides the formula behind formula_shape 633e153b131f3501 with
  // variable_price true and one price input, number_of_songs (1–3, default 1),
  // and llms.txt prices 1/2/3 tracks at $0.07/$0.14/$0.21 with no charges for
  // output_format or instrumental_id. Free quotes (POST /api/v3/model/price)
  // read 2026-12-12 returned $0.07 for 1 track (omitted or 1, 1–1,024-char
  // prompt, each output_format, and instrumental_id), $0.14 for 2 tracks, and
  // $0.21 for 3 tracks; out-of-range or non-integer number_of_songs (0, 4,
  // -1, 1.5, "2") refused with HTTP 400.
  "mureka-ai/mureka-v9/generate-bgm": {
    kind: "perUnit",
    unit: "generations",
    units: murekaV9Songs,
    select: [],
    rates: { "": 0.07 },
    source: source("mureka-ai/mureka-v9/generate-bgm", "2026-12-11"),
  },
  // base_price 70000 micros ($0.07 per song), min_price 70000, discount_rate
  // 100 on 2026-12-11 (survey catalog) and 2026-12-12 (model page). The page
  // hides the formula behind formula_shape 633e153b131f3501 with
  // variable_price true and one price input, number_of_songs (1–3, default 1),
  // and llms.txt prices 1/2/3 songs at $0.07/$0.14/$0.21 with no charges for
  // prompt, output_format, reference_id, vocal_id, or melody_id. Free quotes
  // (POST /api/v3/model/price) read 2026-12-12 returned $0.07 for 1 song
  // (omitted or 1, 1–3,000-char lyrics, optional 1,024-char prompt, each
  // output_format, and reference/vocal/melody IDs), $0.14 for 2 songs, and
  // $0.21 for 3 songs; out-of-range or non-integer number_of_songs (0, 4,
  // -1, 1.5, "2") refused with HTTP 400.
  "mureka-ai/mureka-v9/generate-song": {
    kind: "perUnit",
    unit: "generations",
    units: murekaV9Songs,
    select: [],
    rates: { "": 0.07 },
    source: source("mureka-ai/mureka-v9/generate-song", "2026-12-11"),
  },
  // base_price 80000 micros, min_price 80000, discount_rate 100 on
  // 2026-12-11 (survey catalog) and 2026-12-12 (model page). The page record
  // is fixed-price (variable_price false, price_unit "run", no price_inputs),
  // and llms.txt bills every run at a flat $0.08 per clip; an optional
  // reference image does not change the price. Free quotes (POST
  // /api/v3/model/price) read 2026-12-12 returned $0.08 for the recorded
  // prompt, 1-, 5,000- and 20,000-character prompts, and a reference image,
  // and also for bodies the schema refuses (empty, image only, numeric
  // prompt) and unknown fields. One request returns one track.
  "google/lyria-3-pro/music": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.08 },
    source: source("google/lyria-3-pro/music", "2026-12-11"),
  },
  // base_price 100000 micros, min_price 100000, discount_rate 100 on
  // 2026-12-11 (survey catalog and quote) and 2026-12-12 (model page). The
  // page record is fixed-price (variable_price false, price_unit "run", no
  // price_inputs), and llms.txt bills $0.10 per generated song, "per
  // generation, not per second or token". Free quotes (POST
  // /api/v3/model/price) read 2026-12-12 returned $0.10 for the recorded
  // prompt, 1- and 5,000-character prompts, a reference image, and a prompt
  // with lyrics and a duration hint, and also for bodies the schema refuses
  // (a 5,001-character, empty or numeric prompt, an empty body, image only)
  // and unknown fields. One request returns one song.
  "google/lyria-3.5/music": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.1 },
    source: source("google/lyria-3.5/music", "2026-12-11"),
  },
  // base_price 125000 micros, min_price 125000, discount_rate 100 on
  // 2026-12-25 (model page). The page record is fixed-price (variable_price
  // false, price_unit "run", no price_inputs), and llms.txt bills "$0.125 per
  // generated song, whatever its length". Free quotes (POST
  // /api/v3/model/price) read 2026-12-25 returned $0.125 for the recorded
  // prompt, explicit mp3, wav, a reference clip (also with wav), 1- and
  // 20,000-character prompts, and a prompt with lyrics and a duration hint,
  // and also for bodies the schema refuses (output_format "ogg", a
  // 20,001-character, empty or numeric prompt, an empty body, audio only) and
  // unknown fields. One request returns one song.
  "google/lyria-4/music": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.125 },
    source: source("google/lyria-4/music", "2026-12-25"),
  },
  // base_price 50000 micros, min_price 50000, discount_rate 100 on 2026-12-11
  // (survey catalog and quote) and 2026-12-13 (model page). The page hides the
  // formula behind formula_shape c398a17052eb5514 with variable_price true and
  // price_inputs ["style_instructions", "text", "turns"], and llms.txt prices
  // billable characters at $0.05 for 100 or 1,000 and $0.25 for 5,000
  // (text plus style_instructions; for a dialogue, every turn's text and
  // style_instructions plus the global style_instructions). Free quotes (POST
  // /api/v3/model/price) read 2026-12-13 matched at 1, 6 ("Hello." = $0.05),
  // 1,000 ($0.05), 1,001 ($0.05005), 1,500 ASCII/CJK/emoji/spaces/newlines
  // ($0.075), 1,999, 2,000, 2,001, 5,000 ($0.25), 8,000 ($0.40), text 8,000
  // plus style 2,000 ($0.50), 3,000 code points of combining marks ($0.15),
  // style_instructions added to text or to a dialogue, and 100 dialogue turns
  // of 8,000 ($40.00); voice, speakers and speaker IDs add nothing; text over
  // 8,000, style_instructions over 2,000, 101 turns, an empty turn text and a
  // turn without speaker_id refused.
  "google/gemini-3.8-flash/text-to-speech": {
    kind: "perUnit",
    unit: "characters",
    units: gemini3p8FlashTtsCharacters,
    select: [],
    rates: { "": 0.00005 },
    source: source("google/gemini-3.8-flash/text-to-speech", "2026-12-11"),
  },
  // base_price 40000 micros, min_price 40000, discount_rate 100 on
  // 2026-12-16 (formula_shape 4667bdf8598d4225, price inputs duration and
  // resolution). Its llms.txt and 20 free quotes the same day give list
  // 0.04/0.08/0.16/0.30 USD per output second at 480p/720p/1080p/2k for
  // every duration from 3 to 60 s, and $0.40 for an empty body (720p, 5 s).
  // Aspect ratio, seed and generated audio do not change the price.
  "pixverse/pixverse-v7/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.04, "720p": 0.08, "1080p": 0.16, "2k": 0.3 },
    source: source("pixverse/pixverse-v7/text-to-video", "2026-12-16"),
  },
  // base_price 40000 micros, min_price 40000, discount_rate 100 on
  // 2026-12-16 (formula_shape 4667bdf8598d4225, price inputs duration and
  // resolution). Its llms.txt and 20 free quotes the same day give list
  // 0.04/0.08/0.16/0.30 USD per output second at 480p/720p/1080p/2k for
  // every duration from 3 to 60 s, and $0.40 for an empty body (720p, 5 s).
  // Image URL, seed and generated audio do not change the price.
  "pixverse/pixverse-v7/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.04, "720p": 0.08, "1080p": 0.16, "2k": 0.3 },
    source: source("pixverse/pixverse-v7/image-to-video", "2026-12-16"),
  },
  // base_price 40000 micros, min_price 40000, discount_rate 100 on
  // 2026-12-16 (formula_shape d26440c2f33c7db2, price inputs duration,
  // resolution and videos). Its llms.txt bills the output seconds plus the
  // reference videos' combined length, rounded up once and capped at 30 s, at
  // list 0.04/0.08/0.16/0.30 USD per second at 480p/720p/1080p/2k. 28 free
  // quotes the same day agree: 8.04 s + 5.06 s of reference video bill 14 s
  // (not 9 s + 6 s), and 32.16 s or 40.2 s bill the 30 s cap. Reference
  // images, reference audio, aspect ratio, seed and generated audio do not
  // change the price.
  "pixverse/pixverse-v7/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const output = requestedSeconds(5)(p);
      if (output === undefined || !hasItems(p, "videos")) return output;
      const reference = sourceSeconds(30)(hints);
      return reference === undefined ? undefined : output + reference;
    },
    select: [
      { name: "resolution", pick: (p) => asString(p.resolution) ?? "720p" },
    ],
    rates: { "480p": 0.04, "720p": 0.08, "1080p": 0.16, "2k": 0.3 },
    warn: referenceVideosWarn(
      "pixverse/pixverse-v7/reference-to-video",
      "videos"
    ),
    source: source("pixverse/pixverse-v7/reference-to-video", "2026-12-16"),
  },
  // base_price 130000 micros, min_price 110000, discount_rate 100 on
  // 2026-12-16 (formula_shape 1b13e37731d83a70, price inputs mode, resolution
  // and video). Its llms.txt bills the input video duration rounded up to whole
  // seconds, clamped to 5-20 s, at list 0.13/0.23/0.30/0.44 USD/s for quality
  // and 0.11/0.21/0.28/0.42 USD/s for fast across 720p/1080p/2k/4k (defaults:
  // quality, 720p). Twenty free quotes the same day agree: 3 s and 4 s clips
  // bill the 5 s minimum ($0.55/$0.65 at fast/quality 720p), 5.06 s bills 6 s
  // ($0.66/$0.78), and 8.04 s bills 9 s ($0.99 fast 720p, $2.07/$2.70/$3.96
  // quality 1080p/2k/4k). Reference images (up to 7) add no surcharge.
  "black-forest-labs/flux-3.1-video/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      return Math.min(20, Math.max(5, Math.ceil(input)));
    },
    select: flux3p1VideoSelect,
    rates: {
      "quality|720p": 0.13,
      "quality|1080p": 0.23,
      "quality|2k": 0.3,
      "quality|4k": 0.44,
      "fast|720p": 0.11,
      "fast|1080p": 0.21,
      "fast|2k": 0.28,
      "fast|4k": 0.42,
    },
    warn: editedVideoWarn("black-forest-labs/flux-3.1-video/video-edit"),
    source: source("black-forest-labs/flux-3.1-video/video-edit", "2026-12-16"),
  },
  // base_price 120000 micros, min_price 100000, discount_rate 100 on
  // 2026-12-16 (formula_shape 71c891630444a7f2, price inputs duration, mode
  // and resolution). Its llms.txt bills the requested duration (5-20 s,
  // default 5) at list 0.12/0.22/0.28/0.41 USD/s for quality and
  // 0.10/0.20/0.26/0.39 USD/s for fast across 720p/1080p/2k/4k (defaults:
  // quality, 720p). Seventeen free quotes the same day agree, including 7 s
  // ($1.82 fast 2k), 13 s ($2.86 quality 1080p) and 20 s ($4.00 fast 1080p,
  // $8.20 quality 4k); aspect ratio does not change the price.
  "black-forest-labs/flux-3.1-video/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: flux3p1VideoSelect,
    rates: {
      "quality|720p": 0.12,
      "quality|1080p": 0.22,
      "quality|2k": 0.28,
      "quality|4k": 0.41,
      "fast|720p": 0.1,
      "fast|1080p": 0.2,
      "fast|2k": 0.26,
      "fast|4k": 0.39,
    },
    source: source(
      "black-forest-labs/flux-3.1-video/text-to-video",
      "2026-12-16"
    ),
  },
  // base_price 120000 micros, min_price 100000, discount_rate 100 on
  // 2026-12-17 (formula_shape 71c891630444a7f2, price inputs duration, mode
  // and resolution). Its llms.txt bills the requested duration (5-20 s,
  // default 5) at list 0.12/0.22/0.28/0.41 USD/s for quality and
  // 0.10/0.20/0.26/0.39 USD/s for fast across 720p/1080p/2k/4k (defaults:
  // quality, 720p). Sixteen free quotes the same day agree, including 7 s
  // ($1.82 fast 2k), 13 s ($2.86 quality 1080p) and 20 s ($4.00 fast 1080p,
  // $8.20 quality 4k); input image dimensions do not change the price.
  "black-forest-labs/flux-3.1-video/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: flux3p1VideoSelect,
    rates: {
      "quality|720p": 0.12,
      "quality|1080p": 0.22,
      "quality|2k": 0.28,
      "quality|4k": 0.41,
      "fast|720p": 0.1,
      "fast|1080p": 0.2,
      "fast|2k": 0.26,
      "fast|4k": 0.39,
    },
    source: source(
      "black-forest-labs/flux-3.1-video/image-to-video",
      "2026-12-17"
    ),
  },
  // base_price 130000 micros, min_price 110000, discount_rate 100 on
  // 2026-12-17 (formula_shape 71c891630444a7f2, price inputs duration, mode
  // and resolution). Its llms.txt bills the requested duration (5-20 s,
  // default 5) at list 0.13/0.23/0.30/0.44 USD/s for quality and
  // 0.11/0.21/0.28/0.42 USD/s for fast across 720p/1080p/2k/4k (defaults:
  // quality, 720p), and says references add no separate charge. Twenty-one
  // free quotes the same day agree, including 7 s ($1.96 fast 2k), 13 s
  // ($2.99 quality 1080p) and 20 s ($4.20 fast 1080p, $8.80 quality 4k), and
  // a prompt-only body, three videos, two audios or eight images all quote
  // the same as one reference image.
  "black-forest-labs/flux-3.1-video/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: flux3p1VideoSelect,
    rates: {
      "quality|720p": 0.13,
      "quality|1080p": 0.23,
      "quality|2k": 0.3,
      "quality|4k": 0.44,
      "fast|720p": 0.11,
      "fast|1080p": 0.21,
      "fast|2k": 0.28,
      "fast|4k": 0.42,
    },
    source: source(
      "black-forest-labs/flux-3.1-video/reference-to-video",
      "2026-12-17"
    ),
  },
  // The model page and free /api/v3/model/pricing quotes agree on one
  // image at the same price for both resolutions and all three formats.
  "meta/muse-image-2/text-to-image": {
    kind: "perUnit",
    unit: "images",
    units: () => 1,
    select: [],
    rates: { "": 0.01 },
    source: source("meta/muse-image-2/text-to-image", "2026-12-25"),
  },
  // meta/muse-video-2/text-to-video: page base_price 80000 micros, min_price
  // 80000, discount_rate 100 on 2026-12-18 (formula_shape bcf7473129f9dfd5,
  // price input duration only). Its llms.txt table and 23 free quotes the same
  // day give list 0.08 USD per requested second for every duration from 4 to
  // 30 s, and $0.40 for an empty body (5 s). The aspect ratio does not change
  // the price, and WaveSpeed names no output resolution. The committed
  // 2026-12-17 4 s recording was billed at the old 0.09 USD/s rate ($0.36;
  // WaveSpeed states no charge in its responses).
  "meta/muse-video-2/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.08 },
    source: source("meta/muse-video-2/text-to-video", "2026-12-18"),
  },
  // meta/muse-video-2/reference-to-video: page base_price 80000 micros,
  // min_price 80000, discount_rate 100 on 2026-12-18 (formula_shape
  // bcf7473129f9dfd5, the text-to-video one; price input duration only). Its
  // llms.txt table and 29 free quotes the same day (20 valid, 9 unvalidated)
  // give list 0.08 USD per requested second for every duration from 4 to 30 s.
  // Reference images (1 or 20) and audio clips (1 or 5) add nothing, nor does
  // the aspect ratio, and an empty body quotes $0.40 (5 s). WaveSpeed names no
  // output resolution. The committed 2026-12-17 4 s recording was billed at
  // the old 0.09 USD/s rate ($0.36; WaveSpeed states no charge in its
  // responses).
  "meta/muse-video-2/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [],
    rates: { "": 0.08 },
    source: source("meta/muse-video-2/reference-to-video", "2026-12-18"),
  },
  // meta/muse-video-2/video-edit: page base_price 80000 micros, min_price
  // 160000, discount_rate 100 on 2026-12-18 (formula_shape 413467bcdea11ef4,
  // price input video only). Its llms.txt bills the source and the edit for
  // the source's length each, held to 4-30 s, at 0.08 USD per second, and
  // ignores a fraction of up to 0.1 s past a whole second (10.04 s counts as
  // 10, 10.20 s as 11). 24 free quotes the same day agreed: 0.64 for the 3.00
  // and 4.00 s clips, 0.80 for 5.06 s, 0.96 for 5.76 s, 1.28 for 8.04 s, 1.60
  // for 10.00 s and 4.80 for 30.44 s. Reference images (1 or 20) and audio
  // clips (1 or 5) add nothing. The committed 2026-12-17 3 s recording was
  // billed at the old 0.09 USD/s rate ($0.72; WaveSpeed states no charge in
  // its responses).
  "meta/muse-video-2/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) return undefined;
      const whole = Math.floor(input);
      const billed = input - whole > 0.1 + 1e-9 ? whole + 1 : whole;
      return 2 * Math.min(30, Math.max(4, billed));
    },
    select: [],
    rates: { "": 0.08 },
    warn: editedVideoWarn("meta/muse-video-2/video-edit"),
    source: source("meta/muse-video-2/video-edit", "2026-12-18"),
  },
  // Seedance 2.6 page record on 2026-12-23: base_price and min_price 380000
  // micros, discount_rate 90, formula_shape 7626b13dbc3be422, price inputs
  // duration and resolution. Its llms.txt and 18 free quotes the same day
  // agree on list 0.38 / 0.95 / 1.52 USD per second at 720p / 1080p / 4k for
  // 4-30 s; an omitted duration is 5 s and an omitted resolution 720p. The
  // last frame, audio and output_format add nothing. Payable is 90% of list
  // with no published end date, so the table keeps the list rates.
  "bytedance/seedance-2.6/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.38, "1080p": 0.95, "4k": 1.52 },
    source: source("bytedance/seedance-2.6/image-to-video", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price and min_price 380000 micros,
  // discount_rate 90, formula_shape 425cb05000933c6c, price inputs duration,
  // reference_videos and resolution. Its llms.txt and 34 free quotes the same
  // day agree on list 0.38 / 0.95 / 1.52 USD per output second at 720p / 1080p
  // / 4k without reference videos, and 0.23 / 0.575 / 0.92 per billed input
  // and output second with them (seedance2p6ReferenceUnits). Reference images
  // (1 or 30), reference audio, generate_audio, aspect_ratio and output_format
  // add nothing. Payable is 90% of list with no published end date, so the
  // table keeps the list rates.
  "bytedance/seedance-2.6/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedance2p6ReferenceUnits,
    select: seedance2p6ReferenceSelect,
    rates: {
      "no-video|720p": 0.38,
      "no-video|1080p": 0.95,
      "no-video|4k": 1.52,
      "video|720p": 0.23,
      "video|1080p": 0.575,
      "video|4k": 0.92,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.6/reference-to-video"),
    source: source("bytedance/seedance-2.6/reference-to-video", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 460000 micros, discount_rate 90,
  // formula_shape dce4651d1a1b9ef9, price inputs resolution, video. Its
  // llms.txt and 14 free quotes the same day agree on list 0.46 / 1.15 / 1.84
  // USD per source second at 720p / 1080p / 4k, the length rounded up and held
  // to 4-30 s. Reference images, reference audio, generate_audio and
  // output_format add nothing. Payable is 90% of list with no published end
  // date, so the table keeps the list rates.
  "bytedance/seedance-2.6/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      return input === undefined
        ? undefined
        : Math.min(30, Math.max(4, Math.ceil(input)));
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.46, "1080p": 1.15, "4k": 1.84 },
    warn: editedVideoWarn("bytedance/seedance-2.6/video-edit"),
    source: source("bytedance/seedance-2.6/video-edit", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 160000 micros, discount_rate 90,
  // formula_shape a91750340917d168, price inputs duration, resolution. Its
  // llms.txt and 14 free quotes the same day agree on list 0.16 / 0.32 USD per
  // second at 720p / 1080p for 4-30 s; an omitted duration is 5 s and an
  // omitted resolution 720p. The last frame, audio and output_format add
  // nothing. Payable is 90% of list with no published end date, so the table
  // keeps the list rates.
  "bytedance/seedance-2.6-flash/image-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: requestedSeconds(5),
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.16, "1080p": 0.32 },
    source: source("bytedance/seedance-2.6-flash/image-to-video", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 160000 micros, discount_rate 90,
  // formula_shape c580e8171e59ca1b, price inputs duration, reference_videos,
  // resolution. Its llms.txt and 29 free quotes the same day agree on list 0.16
  // / 0.32 USD per output second at 720p / 1080p without reference videos, and
  // 0.095 / 0.19 per billed input and output second with them
  // (seedance2p6ReferenceUnits). Reference images, reference audio,
  // generate_audio, aspect_ratio and output_format add nothing. Payable is 90%
  // of list with no published end date, so the table keeps the list rates.
  "bytedance/seedance-2.6-flash/reference-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedance2p6ReferenceUnits,
    select: seedance2p6ReferenceSelect,
    rates: {
      "no-video|720p": 0.16,
      "no-video|1080p": 0.32,
      "video|720p": 0.095,
      "video|1080p": 0.19,
    },
    warn: referenceVideosWarn(
      "bytedance/seedance-2.6-flash/reference-to-video"
    ),
    source: source(
      "bytedance/seedance-2.6-flash/reference-to-video",
      "2026-12-23"
    ),
  },
  // Page record on 2026-12-23: base_price 190000 micros, discount_rate 90,
  // formula_shape 693abee546239184, price inputs resolution, video. Its
  // llms.txt and 12 free quotes the same day agree on list 0.19 / 0.38 USD per
  // source second at 720p / 1080p, the length rounded up and held to 4-30 s.
  // Reference images, reference audio, generate_audio and output_format add
  // nothing. Payable is 90% of list with no published end date, so the table
  // keeps the list rates.
  "bytedance/seedance-2.6-flash/video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      return input === undefined
        ? undefined
        : Math.min(30, Math.max(4, Math.ceil(input)));
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.19, "1080p": 0.38 },
    warn: editedVideoWarn("bytedance/seedance-2.6-flash/video-edit"),
    source: source("bytedance/seedance-2.6-flash/video-edit", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 460000 micros, discount_rate 90,
  // formula_shape 71a4f7de0d194965, price inputs duration, resolution, video.
  // Its llms.txt and 18 free quotes the same day agree on list 0.23 / 0.575 /
  // 0.92 USD per billed source second and new second at 720p / 1080p / 4k
  // (seedance2p6ExtendUnits). generate_audio adds nothing. Payable is 90% of
  // list with no published end date, so the table keeps the list rates.
  "bytedance/seedance-2.6/video-extend": {
    kind: "perUnit",
    unit: "seconds",
    units: seedance2p6ExtendUnits,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.23, "1080p": 0.575, "4k": 0.92 },
    warn: editedVideoWarn("bytedance/seedance-2.6/video-extend"),
    source: source("bytedance/seedance-2.6/video-extend", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 190000 micros, discount_rate 90,
  // formula_shape c809973546209021, price inputs duration, resolution, video.
  // Its llms.txt and 15 free quotes the same day agree on list 0.095 / 0.19 USD
  // per billed source second and new second at 720p / 1080p
  // (seedance2p6ExtendUnits). generate_audio adds nothing. Payable is 90% of
  // list with no published end date, so the table keeps the list rates.
  "bytedance/seedance-2.6-flash/video-extend": {
    kind: "perUnit",
    unit: "seconds",
    units: seedance2p6ExtendUnits,
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) =>
          p.resolution === undefined ? "720p" : asString(p.resolution),
      },
    ],
    rates: { "720p": 0.095, "1080p": 0.19 },
    warn: editedVideoWarn("bytedance/seedance-2.6-flash/video-extend"),
    source: source("bytedance/seedance-2.6-flash/video-extend", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 380000 micros, discount_rate 90,
  // formula_shape 425cb05000933c6c, price inputs duration, reference_videos,
  // resolution. Its llms.txt and 34 free quotes the same day agree on list 0.38
  // / 0.95 / 1.52 USD per output second at 720p / 1080p / 4k without reference
  // videos, and 0.23 / 0.575 / 0.92 per billed input and output second with
  // them (seedance2p6ReferenceUnits). Reference images, reference audio,
  // generate_audio, aspect_ratio and output_format add nothing. Payable is 90%
  // of list with no published end date, so the table keeps the list rates.
  "bytedance/seedance-2.6/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedance2p6ReferenceUnits,
    select: seedance2p6ReferenceSelect,
    rates: {
      "no-video|720p": 0.38,
      "no-video|1080p": 0.95,
      "no-video|4k": 1.52,
      "video|720p": 0.23,
      "video|1080p": 0.575,
      "video|4k": 0.92,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.6/text-to-video"),
    source: source("bytedance/seedance-2.6/text-to-video", "2026-12-23"),
  },
  // Page record on 2026-12-23: base_price 160000 micros, discount_rate 90,
  // formula_shape c580e8171e59ca1b, price inputs duration, reference_videos,
  // resolution. Its llms.txt and 29 free quotes the same day agree on list 0.16
  // / 0.32 USD per output second at 720p / 1080p without reference videos, and
  // 0.095 / 0.19 per billed input and output second with them
  // (seedance2p6ReferenceUnits). Reference images, reference audio,
  // generate_audio, aspect_ratio and output_format add nothing. Payable is 90%
  // of list with no published end date, so the table keeps the list rates.
  "bytedance/seedance-2.6-flash/text-to-video": {
    kind: "perUnit",
    unit: "seconds",
    units: seedance2p6ReferenceUnits,
    select: seedance2p6ReferenceSelect,
    rates: {
      "no-video|720p": 0.16,
      "no-video|1080p": 0.32,
      "video|720p": 0.095,
      "video|1080p": 0.19,
    },
    warn: referenceVideosWarn("bytedance/seedance-2.6-flash/text-to-video"),
    source: source("bytedance/seedance-2.6-flash/text-to-video", "2026-12-23"),
  },
};
