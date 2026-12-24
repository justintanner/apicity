import type { ModelPricing, PerUnitPricing } from "./types";
import type { CostHints } from "../types";
import { asString, asNumber, asObject, hintSeconds } from "./helpers";

const source = { url: "https://elevenlabs.io/pricing/api", asOf: "2026-12-11" };
export const ELEVENLABS_LIST_NOTE =
  "ElevenLabs bills API usage at the list rate in USD; a plan's included credits may cost less";
const positive = (n: unknown): number | undefined => {
  const value = asNumber(n);
  return value !== undefined && value > 0 ? value : undefined;
};
function characters(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const text = asString(p.text);
  return text !== undefined
    ? positive(text.length)
    : positive(hints?.characters);
}
const flat = (perUnit: number): PerUnitPricing => ({
  kind: "perUnit",
  unit: "characters",
  units: characters,
  select: [],
  rates: { "": perUnit },
  source,
});
const seconds = (
  perUnit: number,
  units: (p: Record<string, unknown>, h?: CostHints) => number | undefined = (
    _p,
    h
  ) => hintSeconds(h)
): PerUnitPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units,
  select: [],
  rates: { "": perUnit },
  source,
});
// Batch Scribe (https://elevenlabs.io/pricing/api, read 2026-12-24): $0.20 per
// audio hour, plus $0.050 with keyterm prompting and $0.066 with transcript
// editing. The API reference states the same add-ons as 20% and 30% surcharges
// and sets the floors: more than 100 keyterms bill at least 20 s, and an edit
// bills at least 10 s of its own rate (a 5.95 s call with an edit metered
// 15.95 s, 2026-12-24). Role detection (a 10% surcharge in the
// reference, absent from the price page) is not included.
const batchScribe: PerUnitPricing = {
  ...seconds(0, (p, h) => {
    const duration = hintSeconds(h);
    if (duration === undefined) return undefined;
    return Array.isArray(p.keyterms) && p.keyterms.length > 100
      ? Math.max(duration, 20)
      : duration;
  }),
  select: [
    {
      name: "keyterms",
      pick: (p) =>
        Array.isArray(p.keyterms) && p.keyterms.length > 0
          ? "keyterms"
          : "base",
    },
  ],
  rates: { base: 0.2 / 3600, keyterms: 0.25 / 3600 },
  extra: (p, h) => {
    if (!asString(p.transcript_edit)) return 0;
    const duration = hintSeconds(h);
    return duration === undefined
      ? undefined
      : (Math.max(duration, 10) * 0.066) / 3600;
  },
  source: { ...source, asOf: "2026-12-24" },
};
const nonNegativeInt = (n: unknown): number | undefined =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : undefined;
// Eleven Realtime speech-to-speech (https://elevenlabs.io/pricing/api, read
// 2026-12-11): $0.08/min connected audio ($0.16/min burst above concurrency
// limit) plus LLM input/output tokens. Duration comes from
// costHints.durationSeconds; when costHints.inputTokens and
// costHints.outputTokens are both provided they are added via `extra`,
// otherwise the connected-audio charge is returned with a floor warning.
const realtimeVoice = (
  model: string,
  inputUsdPerMillion: number,
  outputUsdPerMillion: number
): PerUnitPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: (_p, h) => hintSeconds(h),
  select: [],
  rates: { "": 0.08 / 60 },
  extra: (_p, h) => {
    const rawIn = h?.inputTokens;
    const rawOut = h?.outputTokens;
    if (rawIn === undefined && rawOut === undefined) return 0;
    const inputTokens = nonNegativeInt(rawIn);
    const outputTokens = nonNegativeInt(rawOut);
    if (inputTokens === undefined || outputTokens === undefined)
      return undefined;
    return (
      (inputTokens * inputUsdPerMillion + outputTokens * outputUsdPerMillion) /
      1_000_000
    );
  },
  warn: (_p, h) => {
    if (hintSeconds(h) === undefined) return [];
    const rawIn = h?.inputTokens;
    const rawOut = h?.outputTokens;
    if (rawIn === undefined && rawOut === undefined) {
      return [
        `elevenlabs '${model}': prices connected audio at 0.08 USD/min (0.0013333333 USD/s); LLM tokens bill ${inputUsdPerMillion.toFixed(2)} USD/1M input and ${outputUsdPerMillion.toFixed(2)} USD/1M output on top (pass costHints.inputTokens and costHints.outputTokens to include them), so this estimate is a floor`,
      ];
    }
    if (
      nonNegativeInt(rawIn) === undefined ||
      nonNegativeInt(rawOut) === undefined
    ) {
      return [
        `elevenlabs '${model}': pass both costHints.inputTokens and costHints.outputTokens as non-negative integers`,
      ];
    }
    return [];
  },
  source,
});
export const elevenlabs: Record<string, ModelPricing> = {
  eleven_flash_v2_5: flat(0.00004),
  eleven_turbo_v2_5: flat(0.00004),
  eleven_multilingual_v2: flat(0.00008),
  // Historical alias retained for callers; the catalog calls it eleven_v3.
  eleven_multilingual_v3: flat(0.00008),
  eleven_v3: flat(0.00008),
  eleven_v4: flat(0.00008),
  eleven_v4_turbo: flat(0.00004),
  eleven_v3_conversational: flat(0.00004),
  eleven_flash_v2: flat(0.00004),
  eleven_turbo_v2: flat(0.00004),
  scribe_v3: batchScribe,
  scribe_v2: batchScribe,
  scribe_v2_medical: batchScribe,
  // Realtime Scribe over WS v1.speechToText.realtime bills the audio sent
  // (2 s of audio in a 7 s session showed minutes_used 0.0333, 2026-12-12).
  // Its keyterm and transcript editing add-ons are not included.
  scribe_v2_realtime: seconds(0.22 / 3600),
  scribe_v3_live: seconds(0.22 / 3600),
  eleven_realtime_v1_max: realtimeVoice("eleven_realtime_v1_max", 1.8, 9.0),
  eleven_realtime_v1_mini: realtimeVoice("eleven_realtime_v1_mini", 0.2, 6.0),
  music: seconds(0.15 / 60, (p, h) => {
    const ms = positive(p.music_length_ms);
    return ms === undefined ? hintSeconds(h) : ms / 1000;
  }),
  "video-to-music": seconds(0.15 / 60),
  "sound-generation": seconds(
    0.12 / 60,
    (p, h) => positive(p.duration_seconds) ?? hintSeconds(h)
  ),
  "voice-changer": seconds(0.12 / 60),
  "voice-isolator": seconds(0.12 / 60),
  // Docs: forced alignment bills at the batch speech-to-text rate.
  "forced-alignment": seconds(0.2 / 3600),
  dubbing: {
    ...seconds(0),
    select: [
      {
        name: "dubbing_model/watermark",
        required: true,
        pick: (p) => {
          const model = asString(p.dubbing_model) ?? "dubbing_v1";
          if (model === "dubbing_v2") return "v2";
          if (model !== "dubbing_v1") return undefined;
          return p.watermark === true ? "v1-watermark" : "v1";
        },
      },
    ],
    rates: { "v1-watermark": 0.33 / 60, v1: 0.5 / 60, v2: 2.2 / 60 },
  },
  dialogue: {
    ...flat(0.00008),
    units: (p) => {
      if (!Array.isArray(p.inputs) || p.inputs.length === 0) return undefined;
      const texts = p.inputs.map((v) => asString(asObject(v)?.text));
      return texts.every((t) => t !== undefined)
        ? positive(texts.reduce((n, t) => n + (t?.length ?? 0), 0))
        : undefined;
    },
  },
};
