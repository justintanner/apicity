import { ALIBABA_CHAT, type AlibabaScope } from "./alibaba-chat";
import type { CostHints } from "../types";
import type {
  ModelPricing,
  PerUnitPricing,
  RateSource,
  TokenPricing,
} from "./types";
import {
  asNumber,
  asObject,
  asString,
  hintInputSeconds,
  hintSeconds,
} from "./helpers";

const source = {
  url: "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
};

// Media rates below are the **International**-region rows of the Model
// Studio pricing page, read on 2026-07-20, so they carry their own asOf
// stamp rather than inheriting the older global PRICING_AS_OF. The page also
// publishes a Chinese-mainland column at different figures (e.g. $0.086012/s
// for wan2.7-i2v against $0.10/s international) — do not mix the two.
const mediaSource = { ...source, asOf: "2026-07-20" };
const wan27ImageSource = { ...source, asOf: "2026-07-22" };
const wan27VideoSource = { ...source, asOf: "2026-11-05" };
const wan27I2vSource = { ...source, asOf: "2026-11-30" };
const wan30VideoSource = { ...source, asOf: "2026-11-21" };
const happyWanVideoSource = {
  url: "https://www.alibabacloud.com/help/en/model-studio/happywan",
  asOf: "2026-12-14",
};
const happyWanPrimeVideoSource = {
  url: "https://www.alibabacloud.com/help/en/model-studio/happywan-prime",
  asOf: "2026-12-16",
};
const happyWanPrimeUsVideoSource = {
  url: "https://www.alibabacloud.com/help/en/model-studio/happywan-prime-us",
  asOf: "2026-12-26",
};

// Each media row quotes one deployment scope. That is International, except
// for an id Model Studio deploys in another scope only.
const MEDIA_SCOPES: Readonly<Record<string, AlibabaScope>> = {
  "happywan-prime-us": "US",
};
export const alibabaMediaScope = (model: string): AlibabaScope =>
  MEDIA_SCOPES[model] ?? "International";

// Media ids whose rates are also bundled for a scope other than the one their
// row quotes. Only the rates differ; the unit and the selectors are the row's.
export const ALIBABA_SCOPED_MEDIA_RATES: Readonly<
  Record<
    string,
    Partial<Record<AlibabaScope, Readonly<Record<string, number>>>>
  >
> = {
  // China (Beijing) and Germany (Frankfurt) per second of input audio.
  "qwen-audio-4-asr": {
    "Chinese mainland": { "": 0.000028 },
    EU: { "": 0.00003 },
  },
  // China (Beijing) per second of input audio.
  "qwen-audio-4-asr-streaming": { "Chinese mainland": { "": 0.000035 } },
  // China (Beijing): $0.197866 per 10,000 input characters.
  "qwen-audio-4-tts": { "Chinese mainland": { "": 0.0000197866 } },
  // China (Beijing): $0.2 per 10,000 input characters (read 2026-12-31).
  "qwen-audio-3.1-tts-plus": { "Chinese mainland": { "": 0.00002 } },
};

// The seconds a Qwen-Audio-Live session bills: durationSeconds is the whole
// session (`usage.seconds`) and standbySeconds the part of it in standby
// (`usage.paused_seconds`, none when absent).
function liveSeconds(
  hints?: CostHints
): { active: number; standby: number } | undefined {
  const total = hintSeconds(hints);
  const standby = hints?.standbySeconds ?? 0;
  if (
    total === undefined ||
    typeof standby !== "number" ||
    !(standby >= 0 && standby <= total)
  )
    return undefined;
  return { active: total - standby, standby };
}

// Voice chat — Qwen-Audio-Live over the /api-ws/v1/live WebSocket of a
// workspace host, billed per session second at an active and a standby rate.
// Silence and a muted microphone stay active. session.closed states both
// counts in `usage.active_seconds` and `usage.paused_seconds`. In `responses`
// delegation the backend model's tokens bill beside this, at its own rates.
function qwenAudioLive(active: number, standby: number): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => liveSeconds(hints)?.active,
    select: [],
    rates: { "": active },
    extra: (_p, hints) => {
      const seconds = liveSeconds(hints);
      return seconds && seconds.standby * standby;
    },
    warn: (_p, hints) =>
      hintSeconds(hints) !== undefined && liveSeconds(hints) === undefined
        ? [
            "alibaba 'qwen-audio-4-live': costHints.standbySeconds is the part of costHints.durationSeconds spent in standby, a number from 0 to that length",
          ]
        : [],
    source: { ...source, asOf: "2027-01-01" },
  };
}

// Media ids whose other scopes differ in more than `rates`: each scope has a
// row of its own. China (Beijing): $0.000424 active, $0.000212 standby.
export const ALIBABA_SCOPED_MEDIA_ROWS: Readonly<
  Record<string, Partial<Record<AlibabaScope, PerUnitPricing>>>
> = {
  "qwen-audio-4-live": {
    "Chinese mainland": qwenAudioLive(0.000424, 0.000212),
  },
};

// Speech synthesis — Qwen-Audio-TTS Flash (`qwen-audio-3.1-tts-flash`) over
// /api/v1/services/audio/tts/SpeechSynthesizer bills separately on input and
// output tokens (`usage.input_tokens`, `usage.output_tokens`), unlike the
// character-billed sibling models (`qwen-audio-4-tts`,
// `qwen-audio-3.1-tts-plus`). Published USD
// per million tokens (read 2026-12-11): China (Beijing) $0.212 / $1.696;
// International (Singapore) and EU (Frankfurt) $0.23 / $1.87.
export const ALIBABA_SCOPED_TOKEN_RATES: Readonly<
  Record<string, Partial<Record<AlibabaScope, TokenPricing>>>
> = {
  "qwen-audio-3.1-tts-flash": {
    "Chinese mainland": {
      kind: "tokens",
      rate: { input: 0.212, output: 1.696 },
      source: { ...source, asOf: "2026-12-11" },
    },
    International: {
      kind: "tokens",
      rate: { input: 0.23, output: 1.87 },
      source: { ...source, asOf: "2026-12-11" },
    },
    EU: {
      kind: "tokens",
      rate: { input: 0.23, output: 1.87 },
      source: { ...source, asOf: "2026-12-11" },
    },
  },

  // Realtime voice chat — Qwen-Audio-Realtime 3.0 Plus over the
  // /api-ws/v1/realtime WebSocket bills text and audio tokens at different
  // rates (`rate` is the text rate). Each completed response.done states the
  // counts in `usage.input_tokens_details` / `usage.output_tokens_details`
  // (text_tokens, audio_tokens). Published USD per million tokens (read
  // 2026-12-11): China (Beijing) text $0.688 in / $5.501 out, audio $5.501 in
  // / $20.628 out; International (Singapore) text $0.8 / $6.4, audio $6.4 /
  // $24. No EU row is published for this model.
  "qwen-audio-3.0-realtime-plus": {
    "Chinese mainland": {
      kind: "tokens",
      rate: { input: 0.688, output: 5.501 },
      modalityRates: { audio: { input: 5.501, output: 20.628 } },
      source: { ...source, asOf: "2026-12-11" },
    },
    International: {
      kind: "tokens",
      rate: { input: 0.8, output: 6.4 },
      modalityRates: { audio: { input: 6.4, output: 24 } },
      source: { ...source, asOf: "2026-12-11" },
    },
  },

  // Speech recognition — Qwen-Audio-ASR-Message (`qwen-audio-3.1-asr-flash-
  // message`) over the /api-ws/v1/inference WebSocket bills input (audio) and
  // output (text) tokens, unlike the per-second Fun-ASR-Realtime sibling. The
  // final result-generated and task-finished state them in
  // `usage.input_tokens` / `usage.output_tokens` (5.95 s of 16 kHz speech: 75
  // in, 18 out). Published USD per million tokens (read 2026-12-18): China
  // (Beijing) $0.848 / $0.636; International (Singapore) and Japan (Tokyo)
  // $0.93 / $0.70. Singapore's 1M-token free quota is not modelled.
  "qwen-audio-3.1-asr-flash-message": {
    "Chinese mainland": {
      kind: "tokens",
      rate: { input: 0.848, output: 0.636 },
      source: { ...source, asOf: "2026-12-18" },
    },
    International: {
      kind: "tokens",
      rate: { input: 0.93, output: 0.7 },
      source: { ...source, asOf: "2026-12-18" },
    },
    Japan: {
      kind: "tokens",
      rate: { input: 0.93, output: 0.7 },
      source: { ...source, asOf: "2026-12-18" },
    },
  },
};

// Speech synthesis bills input characters under the pricing page's counting
// rule: a Chinese character (Han script, which also covers Japanese kanji and
// Korean hanja) counts as 2, any other character as 1, and SSML tags are not
// counted. A request with no text falls back to costHints.characters.
const HAN = /\p{Script=Han}/u;
const ttsCharacters = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const input = asObject(p.input);
  const text = asString(input?.text);
  if (text === undefined) {
    const declared = asNumber(hints?.characters);
    return declared !== undefined && declared > 0 ? declared : undefined;
  }
  // One linear pass; with enable_ssml, characters from "<" to the next ">"
  // belong to a tag and are skipped.
  const ssml = input?.enable_ssml === true;
  let count = 0;
  let inTag = false;
  for (const ch of text) {
    if (ssml) {
      if (inTag) {
        if (ch === ">") inTag = false;
        continue;
      }
      if (ch === "<") {
        inTag = true;
        continue;
      }
    }
    count += HAN.test(ch) ? 2 : 1;
  }
  return count > 0 ? count : undefined;
};

const wan30OutputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const duration = asObject(p.parameters)?.duration;
  if (duration === undefined) return 5;
  if (duration === -1) return hintSeconds(hints);
  const d = asNumber(duration);
  return d !== undefined && Number.isInteger(d) && d >= 2 && d <= 30
    ? d
    : undefined;
};

const wan30HasVideoRef = (p: Record<string, unknown>): boolean => {
  const media = asObject(p.input)?.media;
  return (
    Array.isArray(media) &&
    media.some((m) => asObject(m)?.type === "reference_video")
  );
};

const wan30Video = (
  model: string,
  rates: Record<string, number>
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: (p, hints) => {
    const output = wan30OutputSeconds(p, hints);
    if (output === undefined) return undefined;
    const media = asObject(p.input)?.media;
    if (media !== undefined && !Array.isArray(media)) return undefined;
    if (!wan30HasVideoRef(p)) return output;
    const input = hintInputSeconds(hints);
    if (input === undefined || input > 15) return undefined;
    const total = output + input;
    return total <= 30 ? total : undefined;
  },
  warn: (p, hints) => {
    const warnings: string[] = [];
    if (
      asObject(p.parameters)?.duration === -1 &&
      hintSeconds(hints) === undefined
    ) {
      warnings.push(
        `alibaba '${model}': duration -1 chooses length dynamically; pass costHints.durationSeconds`
      );
    }
    const media = asObject(p.input)?.media;
    const needsInput =
      (media !== undefined && !Array.isArray(media)) || wan30HasVideoRef(p);
    if (needsInput && hintInputSeconds(hints) === undefined) {
      warnings.push(
        `alibaba '${model}': reference_video clips bill their input seconds beside the output; pass their total seconds in costHints.inputDurationSeconds`
      );
    }
    return warnings;
  },
  select: [
    {
      name: "resolution",
      required: true,
      pick: (p) => asString(asObject(p.parameters)?.resolution) ?? "1080P",
    },
  ],
  rates,
  source: wan30VideoSource,
});

// HappyWan (`happywan`, `happywan-prime`, `happywan-prime-us`) bills output
// seconds, plus reference-video seconds when any are passed, at rates set by
// the output resolution and dynamic range. The variant key is the resolution,
// plus `|hdr` for an HDR request; `sdr` is the default and adds nothing, so a
// cell that is not published (HDR below 4K, 4K on `happywan`) fails closed.
// Omitted duration means -1 (the model picks a length in [2, 45]). `happywan`
// bills both sides at one rate, so the input seconds join the units. The two
// Prime ids bill input video at their own lower rates, so the input side is
// the exact `extra`. International (Singapore) is the bundled column, or US
// (Virginia) for `happywan-prime-us`. China (Beijing) and Global publish a
// lower column that is not quoted here, matching the other media rows.
const happyWanOutputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const duration = asObject(p.parameters)?.duration;
  if (duration === undefined || duration === -1) {
    const hinted = hintSeconds(hints);
    return hinted !== undefined && hinted <= 45 ? hinted : undefined;
  }
  const d = asNumber(duration);
  return d !== undefined && Number.isInteger(d) && d >= 2 && d <= 45
    ? d
    : undefined;
};

const happyWanHasVideoRef = (p: Record<string, unknown>): boolean => {
  const media = asObject(p.input)?.media;
  return (
    Array.isArray(media) &&
    media.some((m) => asObject(m)?.type === "reference_video")
  );
};

const happyWanResolution = (p: Record<string, unknown>): string =>
  asString(asObject(p.parameters)?.resolution) ?? "1080P";

const happyWanDynamicRange = (
  p: Record<string, unknown>
): string | undefined => {
  const range = asObject(p.parameters)?.dynamic_range;
  return range === undefined || range === "sdr" ? undefined : String(range);
};

const happyWanVariant = (p: Record<string, unknown>): string =>
  [happyWanResolution(p), happyWanDynamicRange(p)]
    .filter((v): v is string => v !== undefined)
    .join("|");

// Reference-video seconds billed beside the output: 0 without a
// reference_video, undefined (fail closed) for a malformed media list or for
// a declared length that is missing or above the published 45 s cap.
const happyWanInputSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const media = asObject(p.input)?.media;
  if (media !== undefined && !Array.isArray(media)) return undefined;
  if (!happyWanHasVideoRef(p)) return 0;
  const input = hintInputSeconds(hints);
  return input === undefined || input > 45 ? undefined : input;
};

const happyWanVideo = (
  model: string,
  rates: Record<string, number>,
  source: RateSource,
  inputRates?: Record<string, number>
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: (p, hints) => {
    const output = happyWanOutputSeconds(p, hints);
    if (output === undefined) return undefined;
    if (inputRates !== undefined) return output;
    const input = happyWanInputSeconds(p, hints);
    return input === undefined ? undefined : output + input;
  },
  ...(inputRates === undefined
    ? {}
    : {
        extra: (p: Record<string, unknown>, hints?: CostHints) => {
          const input = happyWanInputSeconds(p, hints);
          const rate = inputRates[happyWanVariant(p)];
          return input === undefined || rate === undefined
            ? undefined
            : input * rate;
        },
      }),
  warn: (p, hints) => {
    const warnings: string[] = [];
    const duration = asObject(p.parameters)?.duration;
    const hinted = hintSeconds(hints);
    if (duration === undefined || duration === -1) {
      if (hinted === undefined) {
        const chosen = duration === -1 ? "-1" : "defaults to -1 and";
        warnings.push(
          `alibaba '${model}': duration ${chosen} chooses length dynamically; pass costHints.durationSeconds`
        );
      } else if (hinted > 45) {
        warnings.push(
          `alibaba '${model}': costHints.durationSeconds ${hinted} is outside the published 2-45 s output range`
        );
      }
    }
    const media = asObject(p.input)?.media;
    const needsInput =
      happyWanHasVideoRef(p) || (media !== undefined && !Array.isArray(media));
    if (needsInput) {
      const input = hintInputSeconds(hints);
      if (input === undefined) {
        warnings.push(
          `alibaba '${model}': reference_video clips bill their input seconds beside the output; pass their total seconds in costHints.inputDurationSeconds`
        );
      } else if (input > 45) {
        warnings.push(
          `alibaba '${model}': a ${input} s reference video exceeds the published 45 s input cap`
        );
      }
    }
    return warnings;
  },
  select: [
    { name: "resolution", required: true, pick: happyWanResolution },
    { name: "dynamic_range", pick: happyWanDynamicRange },
  ],
  rates,
  source,
});

// DashScope image endpoints carry the batch count in `parameters.n`
// (1-12 for wan2.7-image*, 1-6 for the qwen-image* family). Absent means a
// single image. Alibaba bills per *successfully generated* image and does
// not vary the rate by resolution or aspect ratio, so there is no selector.
const imageCount = (p: Record<string, unknown>): number =>
  asNumber(asObject(p.parameters)?.n) ?? 1;

const flatImage = (
  perUnit: number,
  rateSource: typeof mediaSource = mediaSource
): ModelPricing => ({
  kind: "perUnit",
  unit: "images",
  units: imageCount,
  select: [],
  rates: { "": perUnit },
  source: rateSource,
});

// wan2.7 video bills per second by resolution: the International rows of the
// pricing page print $0.10 at 720P and $0.15 at 1080P for both models (read
// 2026-11-05), and both API references default `parameters.resolution` to 1080P.
const WAN_27_VIDEO_RATES: Record<string, number> = {
  "720P": 0.1,
  "1080P": 0.15,
};
const wan27Resolution: PerUnitPricing["select"][number] = {
  name: "resolution",
  pick: (p) => asString(asObject(p.parameters)?.resolution) ?? "1080P",
};

// `parameters.duration` is the requested output length in seconds, with an
// upstream default of 5.
const videoSeconds = (p: Record<string, unknown>): number => {
  const duration = asNumber(asObject(p.parameters)?.duration);
  return duration !== undefined && duration > 0 ? duration : 5;
};

const wan27I2v: PerUnitPricing = {
  kind: "perUnit",
  unit: "seconds",
  units: videoSeconds,
  select: [wan27Resolution],
  rates: WAN_27_VIDEO_RATES,
  source: wan27I2vSource,
};

// wan2.7-videoedit bills both videos: usage.duration, "used for billing", is
// input_video_duration + output_video_duration in the API reference, and the
// pricing page's rule for this table says the same. The output keeps its source's
// length, and `parameters.duration` only truncates it (omitted or 0 does not). The
// request carries no length for the source, so an edit prices only through
// costHints.inputDurationSeconds. alibaba_1329897167/wan-videoedit_1470878067 kept
// a 5.02 s source and reported 5.02 + 5.02 = 10.04.
const videoEditSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const input = hintInputSeconds(hints);
  if (input === undefined) return undefined;
  const duration = asNumber(asObject(p.parameters)?.duration);
  return (
    input +
    (duration !== undefined && duration > 0 ? Math.min(duration, input) : input)
  );
};

export const alibaba: Record<string, ModelPricing> = {
  // Historical catalog identity retained for consumers. The scoped selector
  // refuses this retired model because the current card has no rate.
  "qwen3.5-0.8b": {
    kind: "tokens",
    rate: { input: 0.01, output: 0.04 },
    source: { ...source, asOf: "2026-04-30" },
  },
  ...Object.fromEntries(
    Object.entries(ALIBABA_CHAT).map(([model, scopes]) => {
      const band = (scopes["Chinese mainland"] ??
        scopes.International ??
        Object.values(scopes)[0])![0];
      return [
        model,
        {
          kind: "tokens",
          rate: { input: band[2], output: band[3] },
          source: { ...source, asOf: "2026-11-04" },
        } satisfies ModelPricing,
      ];
    })
  ),

  // Image — Qwen Image 2.0 (text-to-image) and the Qwen Image Edit family.
  "qwen-image-2.0": flatImage(0.035),
  "qwen-image-2.0-pro": flatImage(0.075),
  "qwen-image-edit": flatImage(0.045),
  "qwen-image-edit-plus": flatImage(0.03),
  "qwen-image-edit-max": flatImage(0.075),

  // Image — Wan 2.7, International-region list rates.
  "wan2.7-image": flatImage(0.03, wan27ImageSource),
  "wan2.7-image-pro": flatImage(0.075, wan27ImageSource),

  // Video — Wan 2.7 image-to-video and instruction-based video editing.
  // Image-to-video bills 2-15 output seconds. Its dated snapshot
  // wan2.7-i2v-2026-04-25 lists the same International rates.
  "wan2.7-i2v": wan27I2v,
  "wan2.7-i2v-2026-04-25": wan27I2v,
  "wan2.7-videoedit": {
    kind: "perUnit",
    unit: "seconds",
    units: videoEditSeconds,
    select: [wan27Resolution],
    rates: WAN_27_VIDEO_RATES,
    warn: (_p, hints) =>
      hintInputSeconds(hints) === undefined
        ? [
            "alibaba 'wan2.7-videoedit': an edit bills its source's seconds beside its output's, and the request carries no length for the source; pass costHints.inputDurationSeconds",
          ]
        : [],
    source: wan27VideoSource,
  },

  // Video — Wan 3.0 All-in-One (`wan3.0-video`, `wan3.0-video-prime`),
  // International (Singapore) list rates per second. Both input reference
  // videos (when present) and output video are billed at the output
  // resolution rate.
  "wan3.0-video": wan30Video("wan3.0-video", {
    "480P": 0.05,
    "720P": 0.1,
    "1080P": 0.2,
  }),
  "wan3.0-video-prime": wan30Video("wan3.0-video-prime", {
    "480P": 0.068,
    "720P": 0.14,
    "1080P": 0.28,
  }),

  // Video — HappyWan (`happywan`), International (Singapore) list rates per
  // second. China (Beijing) and the Global regions publish a lower column
  // (0.041256 / 0.082513 / 0.165025) that this table does not quote.
  happywan: happyWanVideo(
    "happywan",
    { "480P": 0.05, "720P": 0.1, "1080P": 0.2 },
    happyWanVideoSource
  ),

  // Video — HappyWan Prime (`happywan-prime`, the fast version),
  // International (Singapore) list rates per second: output video at the
  // first table, reference-video input at the second, both by the output
  // resolution and dynamic range (4K alone offers HDR; its input rate equals
  // 4K SDR). China (Beijing) and the Global regions publish 0.0636 /
  // 0.127199 / 0.254399 / 0.466398 / 0.537065 output and 0.03816 / 0.076319
  // / 0.152639 / 0.279839 / 0.279839 input at 480P / 720P / 1080P / 4K / 4K
  // HDR, which this table does not quote.
  "happywan-prime": happyWanVideo(
    "happywan-prime",
    { "480P": 0.068, "720P": 0.14, "1080P": 0.28, "4K": 0.51, "4K|hdr": 0.59 },
    happyWanPrimeVideoSource,
    {
      "480P": 0.0408,
      "720P": 0.084,
      "1080P": 0.168,
      "4K": 0.31,
      "4K|hdr": 0.31,
    }
  ),

  // Video — HappyWan Prime US (`happywan-prime-us`), the US (Virginia)
  // deployment and the only scope that serves this id. Its list rates per
  // second equal the International `happywan-prime` ones today, but Model
  // Studio publishes them on their own page.
  "happywan-prime-us": happyWanVideo(
    "happywan-prime-us",
    { "480P": 0.068, "720P": 0.14, "1080P": 0.28, "4K": 0.51, "4K|hdr": 0.59 },
    happyWanPrimeUsVideoSource,
    {
      "480P": 0.0408,
      "720P": 0.084,
      "1080P": 0.168,
      "4K": 0.31,
      "4K|hdr": 0.31,
    }
  ),

  // Speech recognition — Fun-ASR-Realtime over the inference WebSocket,
  // International (Singapore) list rate per second of input audio; output is
  // not billed. The call states the billed seconds in `usage.duration`, and
  // the request carries no audio length, so the caller passes
  // costHints.durationSeconds. China (Beijing) lists $0.000047/s for this id
  // and for the snapshot fun-asr-realtime-2026-02-28, which has no
  // International row and so no entry here.
  "fun-asr-realtime": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.00009 },
    source: { ...source, asOf: "2026-12-11" },
  },

  // Speech recognition — Qwen-Audio-4-ASR over
  // /api/v1/services/aigc/multimodal-generation/generation, International
  // (Singapore) list rate per second of the whole input audio, silence
  // included. Context, hot words and output are free. The request does not
  // state the audio's length, so the caller passes costHints.durationSeconds;
  // the response states the billed whole seconds in `usage.duration` (6 for
  // 5.95 s). See ALIBABA_SCOPED_MEDIA_RATES for Beijing and Frankfurt.
  // Singapore's 36,000-second free quota is not modelled.
  "qwen-audio-4-asr": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.00003 },
    source: { ...source, asOf: "2026-12-31" },
  },

  // Qwen Audio 4 ASR Streaming bills through the last detected sentence,
  // rounded to the nearest second. Pass task-finished payload.usage.duration
  // once. Context and output tokens are free. The Singapore list rate
  // excludes free quota. See ALIBABA_SCOPED_MEDIA_RATES for Beijing.
  "qwen-audio-4-asr-streaming": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const seconds = hintSeconds(hints);
      return seconds === undefined ? undefined : Math.round(seconds);
    },
    select: [],
    rates: { "": 0.00005 },
    source: { ...source, asOf: "2026-12-30" },
  },

  // Speech synthesis — Qwen-Audio-4-TTS over
  // /api/v1/services/audio/tts/SpeechSynthesizer, International (Singapore)
  // list rate of $0.2 per 10,000 input characters; output audio is not billed
  // and the response states the billed count in `usage.characters`. China
  // (Beijing) lists $0.197866, bundled in ALIBABA_SCOPED_MEDIA_RATES.
  // Singapore's 10,000-character free quota is not modelled.
  "qwen-audio-4-tts": {
    kind: "perUnit",
    unit: "characters",
    units: ttsCharacters,
    select: [],
    rates: { "": 0.00002 },
    source: { ...source, asOf: "2026-12-30" },
  },

  // Speech synthesis — Qwen-Audio-TTS Plus over
  // /api/v1/services/audio/tts/SpeechSynthesizer, International (Singapore)
  // list rate of $0.3 per 10,000 input characters; output audio is not billed
  // and the response states the billed count in `usage.characters`. China
  // (Beijing) lists $0.2 per 10,000 characters, bundled in
  // ALIBABA_SCOPED_MEDIA_RATES.
  "qwen-audio-3.1-tts-plus": {
    kind: "perUnit",
    unit: "characters",
    units: ttsCharacters,
    select: [],
    rates: { "": 0.00003 },
    source: { ...source, asOf: "2026-12-11" },
  },

  // Speech synthesis — Qwen-Audio-TTS Flash over
  // /api/v1/services/audio/tts/SpeechSynthesizer, billed per million input and
  // output tokens (`usage.input_tokens`, `usage.output_tokens`). Top-level row
  // reflects the default Chinese mainland scope (same convention as
  // ALIBABA_CHAT above); computeEstimate and extractActual select the scoped
  // rate (Chinese mainland $0.212/$1.696; International and EU $0.23/$1.87).
  "qwen-audio-3.1-tts-flash":
    ALIBABA_SCOPED_TOKEN_RATES["qwen-audio-3.1-tts-flash"]["Chinese mainland"]!,

  // Realtime voice chat — Qwen-Audio-Realtime 3.0 Plus over the
  // /api-ws/v1/realtime WebSocket, billed per million text and audio tokens
  // in and out (response.done `usage`). Top-level row reflects the default
  // Chinese mainland scope; computeEstimate selects the scoped rate (Chinese
  // mainland text $0.688/$5.501, audio $5.501/$20.628; International text
  // $0.8/$6.4, audio $6.4/$24) and prices only declared modality usage.
  "qwen-audio-3.0-realtime-plus":
    ALIBABA_SCOPED_TOKEN_RATES["qwen-audio-3.0-realtime-plus"][
      "Chinese mainland"
    ]!,

  // Voice chat — Qwen-Audio-4-Live, International (Singapore) list rates per
  // session second: $0.000650 active, $0.000325 standby. See
  // ALIBABA_SCOPED_MEDIA_ROWS for Beijing. Singapore's 36,000-second free
  // quota is not modelled.
  "qwen-audio-4-live": qwenAudioLive(0.00065, 0.000325),

  // Speech recognition — Qwen-Audio-ASR-Message over the inference WebSocket,
  // billed per million input and output tokens (`usage.input_tokens`,
  // `usage.output_tokens` on task-finished). Top-level row reflects the
  // default Chinese mainland scope; computeEstimate selects the scoped rate
  // (Chinese mainland $0.848/$0.636; International and Japan $0.93/$0.70).
  "qwen-audio-3.1-asr-flash-message":
    ALIBABA_SCOPED_TOKEN_RATES["qwen-audio-3.1-asr-flash-message"][
      "Chinese mainland"
    ]!,

  // Video Edit — HappyHorse 1.0 (`happyhorse-1.0-video-edit`), International
  // (Singapore) list rates per second: $0.14 at 720P, $0.24 at 1080P (default).
  // Both input video seconds and output video seconds are billed at the output
  // resolution rate, and output duration equals input duration for clips <= 15s.
  // Clips > 15s are truncated to 15s output, and DashScope does not confirm
  // whether seconds past 15 bill as input, so >15s sources fail closed.
  "happyhorse-1.0-video-edit": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined || input > 15) return undefined;
      return 2 * input;
    },
    warn: (_p, hints) => {
      const input = hintInputSeconds(hints);
      if (input === undefined) {
        return [
          "alibaba 'happyhorse-1.0-video-edit': bills both source and output video seconds, and the request carries no length for the source; pass costHints.inputDurationSeconds",
        ];
      }
      if (input > 15) {
        return [
          `alibaba 'happyhorse-1.0-video-edit': a ${input} s source is truncated to its first 15 s, and DashScope does not confirm whether seconds past 15 bill as input`,
        ];
      }
      return [];
    },
    select: [
      {
        name: "resolution",
        required: true,
        pick: (p) => asString(asObject(p.parameters)?.resolution) ?? "1080P",
      },
    ],
    rates: { "720P": 0.14, "1080P": 0.24 },
    source: { ...source, asOf: "2026-11-21" },
  },
};
