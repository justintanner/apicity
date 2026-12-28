import { machgenImages } from "./machgen-images";
import type { CostHints } from "../types";
import type { ModelPricing, PerUnitPricing } from "./types";
import {
  asNumber,
  asObject,
  asString,
  hintSeconds,
  hintInputSeconds,
} from "./helpers";

// MachGen pricebook snapshot, 2026-10-25. Gross USD, before Generation Credit.
// tests/fixtures/machgen-evidence/machgen-pricing-2026-10-25.json maps each
// pricebook row to the request shapes priced here, and
// machgen-pricebook-2026-10-25.json holds the exact micro-USD rates. Each
// machgen replay test asserts its recorded billing receipt equals the estimate
// from that day. Seedance 2.5 and Seedance 2.0 were re-read on 2026-10-29
// from the public pricebook (the JSON the pricing page renders), and
// MiniMax-H3-Turbo on 2026-11-01 (machgen-turbo-pricebook-2026-11-01.json),
// when its first promotion ended; each carries its later source. The
// 2026-10-25 fixture stays the historical snapshot.
const source = { url: "https://www.machgen.ai/pricing", asOf: "2026-10-25" };
const pricebookSource = {
  url: "https://api.machgen.ai/api/v0/billing/pricebook/public",
  asOf: "2026-10-29",
};
const config = (p: Record<string, unknown>) => asObject(p.video_config) ?? {};
const has = (p: Record<string, unknown>, key: string) =>
  Array.isArray(p[key]) && (p[key] as unknown[]).length > 0;
// R2V bills the seconds read from each reference video on top of the output:
// what remains after reference_video_start_secs "is what is billed" (docs).
// Receipts confirm it on Seedance 2.5, 2.0 Fast and 2.0 Mini, MiniMax-H3 and
// H3-Turbo, and Wan 3.0, whose single rate covers both (ac-ks4no2).
// Gemini-Omni-1.2-Flash does not use that rate: a reference-video second is
// $0.008688 and a reference image is $0.001680, at every height (ac-3vbvbv).
const inputVideo = (p: Record<string, unknown>) =>
  has(p, "src_video_urls") && p.task_type === "R2V";

// Task types priced per model.
const ALL = ["T2V", "I2V", "R2V"];
const T2V_I2V = ["T2V", "I2V"];
const PRICED_TASKS: Record<string, readonly string[]> = {
  "MiniMax-H3": [...ALL, "UPSCALE", "SHARPEN", "RECAST"],
  "Seedance-2.5": ALL,
  "Seedance-2.0": ALL,
  "Alibaba-Wan-3.0": ALL,
  "HappyHorse-1.1": ALL,
  "Grok-Imagine-Video-1.5": ["I2V"],
  "Wan2.2-A14B": T2V_I2V,
  "LTX-2.3-Pro": T2V_I2V,
  "Vidu-Q3-Turbo": ALL,
  "Vidu-Q3-Pro": ALL,
  "MiniMax-H3-Turbo": ALL,
  "Seedance-2.0-Fast": ALL,
  "Seedance-2.0-Mini": ALL,
  "Kling-v3": T2V_I2V,
  "Kling-o3": ["T2V", "R2V"],
  "Vidu-Q3": ["R2V"],
  "Veo-3.1": ["T2V"],
  "Veo-3.1-Fast": ["T2V"],
  "Grok-Imagine-Video": ["T2V"],
  "Gemini-Omni-1.2-Flash": [...ALL, "UPSCALE"],
  "Seedance-2.5-Flash": ALL,
  "Kling-v4": ["I2V", "R2V"],
  "Seedance-2.6": ALL,
  "Kling-v4.5-preview": ["T2V", "I2V"],
  "Vidu-Q4-Preview": ["I2V", "R2V"],
  "Vidu-Q3-Pro-Fast": ["I2V"],
  "Pixverse-V6": ALL,
  "Pixverse-C1": ALL,
  "HappyHorse-1.0": ALL,
};
const pricedTask = (p: Record<string, unknown>) =>
  PRICED_TASKS[String(p.model)]?.includes(String(p.task_type)) === true;
// Models with separate audio-on and audio-off rates and no published default.
const AUDIO_PRICED = new Set([
  "Kling-v3",
  "Kling-o3",
  "Pixverse-V6",
  "Pixverse-C1",
]);
const videoCount = (p: Record<string, unknown>) =>
  Array.isArray(p.src_video_urls) ? p.src_video_urls.length : 0;
// An edit renders the primary reference clip's length: a 4 s source billed
// (4 + 4) x 0.06 USD on Seedance-2.5 480p on 2026-10-25 (ac-ks4no2 receipt).
// The 2026-10-29 pricebook bills that same shape at 0.061488 USD/s.
const editSeconds = (p: Record<string, unknown>, hints?: CostHints) =>
  hintSeconds(hints) ??
  (videoCount(p) === 1 ? hintInputSeconds(hints) : undefined);
const audioUnset = (p: Record<string, unknown>) =>
  AUDIO_PRICED.has(String(p.model)) && typeof config(p).audio !== "boolean";

function outputSeconds(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (p.reference_video_operation === "edit") return editSeconds(p, hints);
  const c = config(p);
  const duration = asNumber(c.duration_secs);
  if (duration === -1) return hintSeconds(hints);
  if (duration !== undefined) return duration >= 1 ? duration : undefined;
  const frames = asNumber(c.num_frames);
  if (
    p.model !== "MiniMax-H3" ||
    frames === undefined ||
    frames < 22 ||
    frames > 362
  )
    return undefined;
  // Supported counts are 17n+5. Exact ties snap down, as does billing /24.
  const snapped = 5 + 17 * Math.ceil((frames - 5) / 17 - 0.5);
  return Math.ceil(snapped / 24 - 0.5);
}

// An upscale renders its source's length. MiniMax-H3 bills it on input plus
// output seconds. Gemini-Omni-1.2-Flash bills the output only: "Standalone
// upscaling charges only for output" (MachGen REST docs, Gemini Omni video
// quotes, read 2026-11-30).
const UPSCALE_BILLED_PASSES: Record<string, number> = {
  "MiniMax-H3": 2,
  "Gemini-Omni-1.2-Flash": 1,
};
function upscaleSeconds(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const source = hintInputSeconds(hints);
  const passes = UPSCALE_BILLED_PASSES[String(p.model)];
  return source === undefined || passes === undefined
    ? undefined
    : passes * source;
}

// A recast renders its source's length, and duration_secs is that length
// rounded up (MachGen refuses any other value outside 1-30). Only the output
// is billed: the web app's price estimator adds no input-video seconds for
// RECAST, unlike an R2V edit.
function recastSeconds(p: Record<string, unknown>): number | undefined {
  const duration = asNumber(config(p).duration_secs);
  return duration !== undefined && Number.isInteger(duration) && duration >= 1
    ? duration
    : undefined;
}

// A sharpen bills its source's seconds once, at the source's height: MachGen
// quoted a 5 s 768p source at 330000 micros with height 480 or 768 and
// duration_secs 1 or 5, and a 1 s 480p source at 15000 (2026-10-31). The
// request names neither, so pass the source's length as
// costHints.inputDurationSeconds and its height as video_config.height.
function seconds(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (!pricedTask(p)) return undefined;
  if (p.task_type === "UPSCALE") return upscaleSeconds(p, hints);
  if (p.task_type === "SHARPEN") return hintInputSeconds(hints);
  if (p.task_type === "RECAST") return recastSeconds(p);
  if (has(p, "src_task_ids")) return undefined;
  if (p.model === "MiniMax-H3" && config(p).sharpen === true) return undefined;
  if (audioUnset(p)) return undefined;
  const out = outputSeconds(p, hints);
  if (out === undefined) return undefined;
  if (!inputVideo(p)) return out;
  const input = hintInputSeconds(hints);
  return input === undefined ? undefined : out + input;
}
function warn(p: Record<string, unknown>, hints?: CostHints): string[] {
  const tasks = PRICED_TASKS[String(p.model)];
  if (tasks && !pricedTask(p))
    return [
      `@apicity/cost prices MachGen ${String(p.model)} for ${tasks.join(", ")} only.`,
    ];
  if (p.task_type === "UPSCALE")
    return hintInputSeconds(hints) === undefined
      ? [
          "MachGen bills an upscale by its source's length; pass costHints.inputDurationSeconds.",
        ]
      : [];
  if (p.task_type === "SHARPEN")
    return hintInputSeconds(hints) === undefined
      ? [
          "MachGen bills a sharpen by its source's length; pass costHints.inputDurationSeconds.",
        ]
      : [];
  if (p.task_type === "RECAST")
    return recastSeconds(p) === undefined
      ? [
          "MachGen bills a recast by its source's length; set video_config.duration_secs to it, rounded up.",
        ]
      : [];
  if (has(p, "src_task_ids"))
    return [
      "MachGen src_task_ids hides the input type and billed seconds; an exact estimate is unavailable.",
    ];
  if (
    p.reference_video_operation === "edit" &&
    editSeconds(p, hints) === undefined
  )
    return [
      "MachGen renders an edit at its source's length; pass costHints.inputDurationSeconds for one reference video, or costHints.durationSeconds.",
    ];
  if (p.model === "MiniMax-H3" && config(p).sharpen === true)
    return [
      "MachGen publishes SHARPEN task rates (0.015 USD/s at 480p, 0.066 USD/s at 768p, none at 1440p) but not what video_config.sharpen adds to a generation; price a separate SHARPEN task instead.",
    ];
  if (audioUnset(p))
    return [
      `MachGen prices ${String(p.model)} with audio on and off at different rates; set video_config.audio.`,
    ];
  if (config(p).duration_secs === -1 && hintSeconds(hints) === undefined)
    return [
      "MachGen bills the generated length for duration_secs -1; pass costHints.durationSeconds.",
    ];
  if (inputVideo(p) && hintInputSeconds(hints) === undefined)
    return [
      "MachGen bills input plus output seconds; pass costHints.inputDurationSeconds.",
    ];
  return [];
}
// Models whose 480p draft can be rendered again as a 1080p final.
const DRAFT_MODELS = new Set(["Seedance-2.5", "Kling-v4.5-preview"]);
const height: PerUnitPricing["select"][number] = {
  name: "height",
  required: true,
  pick: (p) => {
    const drafts = DRAFT_MODELS.has(String(p.model));
    if (drafts && p.draft_source_task_id) return "1080";
    if (drafts && p.draft === true) return "480";
    const h = asNumber(config(p).height);
    return h === undefined ? undefined : String(h);
  },
};
const videoInput: PerUnitPricing["select"][number] = {
  name: "videoInput",
  required: true,
  pick: (p) => (has(p, "src_video_urls") ? "video" : "no-video"),
};
const audio: PerUnitPricing["select"][number] = {
  name: "audio",
  required: true,
  pick: (p) => {
    const on = config(p).audio;
    return on === true ? "audio" : on === false ? "no-audio" : undefined;
  },
};
const flat = (
  rates: Record<string, number>,
  select: PerUnitPricing["select"] = [height],
  rateSource: PerUnitPricing["source"] = source
): PerUnitPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: seconds,
  select,
  rates,
  warn,
  source: rateSource,
});
// Each band's rate bills the seconds inside it: Vidu Q3 Turbo 540p is
// 0.075 USD for 5 s and 0.165 for 10 s (5 x 0.015 + 5 x 0.018).
const graduated = (
  bands: Record<string, readonly (readonly [number, number])[]>
): PerUnitPricing => {
  const pick = (p: Record<string, unknown>) => bands[height.pick(p) ?? ""];
  return {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const s = seconds(p, hints);
      const first = pick(p)?.[0];
      return s === undefined || !first ? s : Math.min(s, first[0]);
    },
    select: [height],
    rates: Object.fromEntries(
      Object.entries(bands).map(([h, [[, rate]]]) => [h, rate!])
    ),
    extra: (p, hints) => {
      const s = seconds(p, hints);
      const band = pick(p);
      if (s === undefined || !band) return undefined;
      let usd = 0;
      let from = band[0]![0];
      for (const [to, rate] of band.slice(1)) {
        if (s > from) usd += (Math.min(s, to) - from) * rate;
        from = to;
      }
      return s > from ? undefined : usd;
    },
    warn,
    source,
  };
};

// An I2V request with an end frame bills the Image to Video rate, not the
// Frame to Frame one: 2 s at 480p billed 70000 micros (ac-fs70lj receipt).
const h3Mode = (p: Record<string, unknown>): string | undefined => {
  if (p.task_type === "UPSCALE") return "upscale";
  if (p.task_type === "SHARPEN") return "sharpen";
  if (p.task_type === "RECAST") return "recast";
  if (p.task_type === "R2V")
    return has(p, "src_video_urls") ? "r2v-video" : "r2v-f2f";
  if (p.task_type === "I2V" || p.task_type === "T2V") return "t2v-i2v";
  return undefined;
};
// Rates for 480, 768 and 1440: seconds 1-15, then the extra rate for seconds
// 16-30. 480p and 768p drop to about half after 15 s; 1440p keeps its 1-15 s
// rate (public pricebook rows added by 2026-12-10, re-read that day).
const h3Rates: Record<string, number> = {};
const h3ExtraRates: Record<string, number> = {};
for (const [mode, normal, adapter, extra, adapterExtra] of [
  [
    "t2v-i2v",
    [0.035, 0.04, 0.1],
    [0.044, 0.05, 0.125],
    [0.0175, 0.02, 0.1],
    [0.022, 0.025, 0.125],
  ],
  [
    "r2v-f2f",
    [0.05, 0.06, 0.12],
    [0.063, 0.075, 0.15],
    [0.025, 0.03, 0.12],
    [0.032, 0.038, 0.15],
  ],
  ["r2v-video", [0.05, 0.06, 0.12], [0.063, 0.075, 0.15], [], []],
] as const) {
  for (const [i, h] of [480, 768, 1440].entries()) {
    h3Rates[`${mode}|${h}`] = normal[i]!;
    h3Rates[`${mode}|adapter|${h}`] = adapter[i]!;
    if (extra[i] !== undefined) h3ExtraRates[`${mode}|${h}`] = extra[i]!;
    if (adapterExtra[i] !== undefined)
      h3ExtraRates[`${mode}|adapter|${h}`] = adapterExtra[i]!;
  }
}
// 2K regeneration of the model's own 768p outputs, on input plus output seconds.
h3Rates["upscale|1440"] = 0.05;
// SHARPEN, on the source's seconds; the pricebook has no 1440 row.
h3Rates["sharpen|480"] = 0.015;
h3Rates["sharpen|768"] = 0.066;
// RECAST, 768p only, one rate for 1-30 s (public pricebook, 2026-12-17).
h3Rates["recast|768"] = 0.15;
const h3Flat = (p: Record<string, unknown>) =>
  h3Mode(p) === "r2v-video" ||
  h3Mode(p) === "upscale" ||
  h3Mode(p) === "sharpen" ||
  h3Mode(p) === "recast";

// Gemini-Omni-1.2-Flash reference charges, list USD, verified with the free
// POST /api/v0/generate/quote on 2026-11-30. Quotes that day were the 50%
// promotion (it ends 2026-11-30T16:00Z); these figures are twice the quote.
// A reference image is $0.001680, flat, at every height and independent of
// duration. A reference-video second is $0.008688, including audio, at every
// height: one eighth of the 720p output rate, not of the requested height.
// An edit bills the source's length at the requested height, plus that video
// rate on the same length, and ignores duration_secs. An extend bills at most
// ten seconds of the source at that rate, and only the new seconds, at the
// source frame's short side snapped up to 360/720/1080/2160. The request's
// video_config.height is ignored, so the tier comes from costHints. An
// upscale stays output-only and takes no image or reference-video extra.
const GEMINI = "Gemini-Omni-1.2-Flash";
const GEMINI_TIERS = [360, 720, 1080, 2160] as const;
const GEMINI_IMAGE_USD = 1680 / 1e6;
const GEMINI_VIDEO_USD = 8688 / 1e6;
const GEMINI_EXTEND_INPUT_CAP = 10;
const GEMINI_REPLACED_WARNINGS = new Set([
  "MachGen bills input plus output seconds; pass costHints.inputDurationSeconds.",
  "MachGen renders an edit at its source's length; pass costHints.inputDurationSeconds for one reference video, or costHints.durationSeconds.",
]);

function geminiNamedTier(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const token = raw.trim().toLowerCase().replace(/p$/, "");
  if (token === "4k") return "2160";
  const n = Number(token);
  const tier = GEMINI_TIERS.find((t) => t === n);
  return tier === undefined ? undefined : String(tier);
}

// Pixels win over inputResolution. A short side above 2160 fails closed
// instead of falling through to a named tier.
function geminiExtendTier(hints?: CostHints): string | undefined {
  const width = hints?.inputWidth;
  const heightPx = hints?.inputHeight;
  if (
    typeof width === "number" &&
    width > 0 &&
    Number.isFinite(width) &&
    typeof heightPx === "number" &&
    heightPx > 0 &&
    Number.isFinite(heightPx)
  ) {
    const tier = GEMINI_TIERS.find((t) => Math.min(width, heightPx) <= t);
    return tier === undefined ? undefined : String(tier);
  }
  return geminiNamedTier(hints?.inputResolution);
}

function geminiVideoSeconds(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (!inputVideo(p)) return 0;
  if (p.reference_video_operation === "edit") return editSeconds(p, hints);
  const input = hintInputSeconds(hints);
  if (input === undefined) return undefined;
  return p.reference_video_operation === "extend"
    ? Math.min(input, GEMINI_EXTEND_INPUT_CAP)
    : input;
}

function geminiUnits(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (!pricedTask(p)) return undefined;
  if (p.task_type === "UPSCALE") return upscaleSeconds(p, hints);
  if (has(p, "src_task_ids")) return undefined;
  if (audioUnset(p)) return undefined;
  // Missing the extend tier must fail in units(). A required selector that
  // misses only says "missing required selector(s): height" and drops warn().
  if (
    p.reference_video_operation === "extend" &&
    (!inputVideo(p) || geminiExtendTier(hints) === undefined)
  )
    return undefined;
  return outputSeconds(p, hints);
}

function geminiExtra(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (!pricedTask(p) || p.task_type === "UPSCALE") return 0;
  const video = geminiVideoSeconds(p, hints);
  if (video === undefined) return undefined;
  const images = Array.isArray(p.src_image_urls) ? p.src_image_urls.length : 0;
  return images * GEMINI_IMAGE_USD + video * GEMINI_VIDEO_USD;
}

function geminiWarn(p: Record<string, unknown>, hints?: CostHints): string[] {
  if (String(p.model) !== GEMINI || p.task_type === "UPSCALE" || !pricedTask(p))
    return warn(p, hints);
  const messages: string[] = [];
  if (p.reference_video_operation === "extend") {
    if (!inputVideo(p)) {
      messages.push(
        "MachGen bills a Gemini Omni extend from its source video; pass src_video_urls."
      );
    } else if (geminiExtendTier(hints) === undefined) {
      messages.push(
        "MachGen bills a Gemini Omni extend at the source frame's short side, snapped up to 360, 720, 1080 or 2160, and ignores video_config.height; pass costHints.inputWidth and costHints.inputHeight, or costHints.inputResolution."
      );
    }
  }
  if (
    p.reference_video_operation === "edit" &&
    editSeconds(p, hints) === undefined
  ) {
    messages.push(
      "MachGen renders a Gemini Omni edit at its source's length and bills that length as reference video; pass costHints.inputDurationSeconds for one reference video, or costHints.durationSeconds."
    );
  } else if (inputVideo(p) && hintInputSeconds(hints) === undefined) {
    messages.push(
      "MachGen bills each Gemini Omni reference-video second at $0.008688; pass costHints.inputDurationSeconds."
    );
  }
  const rest = warn(p, hints).filter((m) => !GEMINI_REPLACED_WARNINGS.has(m));
  return [...messages, ...rest];
}

const geminiHeight: PerUnitPricing["select"][number] = {
  name: "height",
  required: true,
  pick: (p, hints) =>
    p.reference_video_operation === "extend"
      ? geminiExtendTier(hints)
      : height.pick(p),
};

// Kling-v4 R2V bills requested duration_secs even in edit mode
// (reference_video_operation_controls.edit.duration === "requested") and
// enforces a 2x minimum output-length floor when reference videos are
// supplied (inputVideoMinBilledOutputMultiple: 2 in the web app's contract):
// billed seconds = max(ceil(input) + output, 2 * output). element_ids can
// reference video characters whose type and duration are opaque here, so
// non-empty element_ids fails closed like src_task_ids.
function klingV4OutputSeconds(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  const duration = asNumber(config(p).duration_secs);
  if (duration === -1) return hintSeconds(hints);
  return duration !== undefined && duration >= 1 ? duration : undefined;
}

function klingV4Seconds(
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined {
  if (!pricedTask(p)) return undefined;
  if (has(p, "src_task_ids")) return undefined;
  if (has(config(p), "element_ids")) return undefined;
  const out = klingV4OutputSeconds(p, hints);
  if (out === undefined) return undefined;
  if (!inputVideo(p)) return out;
  const input = hintInputSeconds(hints);
  return input === undefined
    ? undefined
    : Math.max(Math.ceil(input) + out, 2 * out);
}

function klingV4Warn(p: Record<string, unknown>, hints?: CostHints): string[] {
  if (!pricedTask(p)) return warn(p, hints);
  if (has(p, "src_task_ids")) return warn(p, hints);
  if (has(config(p), "element_ids"))
    return [
      "MachGen Kling-v4 video_config.element_ids can include video characters whose type and duration change the rate and billed seconds; an exact estimate is unavailable.",
    ];
  if (config(p).duration_secs === -1 && hintSeconds(hints) === undefined)
    return [
      "MachGen bills the generated length for duration_secs -1; pass costHints.durationSeconds.",
    ];
  if (inputVideo(p) && hintInputSeconds(hints) === undefined)
    return [
      "MachGen bills Kling-v4 reference videos at max(ceil(input) + output, 2 * output) seconds; pass costHints.inputDurationSeconds.",
    ];
  return [];
}

// Speech bills per character of the spoken text: the T2S prompt, or the text
// of every T2D turn. MachGen counts code points (its 400s do), and its web
// app's price estimator counts the same text. An empty text is not priced.
function speechCharacters(p: Record<string, unknown>): number | undefined {
  const count = (text: unknown) => {
    const value = asString(text);
    return value === undefined ? undefined : [...value].length;
  };
  let total: number | undefined;
  if (p.task_type === "T2S") total = count(p.prompt);
  if (p.task_type === "T2D") {
    const turns = asObject(p.audio_config)?.turns;
    if (!Array.isArray(turns)) return undefined;
    total = 0;
    for (const turn of turns) {
      const n = count(asObject(turn)?.text);
      if (n === undefined) return undefined;
      total += n;
    }
  }
  return total !== undefined && total > 0 ? total : undefined;
}
function speechWarn(p: Record<string, unknown>): string[] {
  if (p.task_type !== "T2S" && p.task_type !== "T2D")
    return [
      `@apicity/cost prices MachGen ${String(p.model)} for T2S, T2D only.`,
    ];
  return speechCharacters(p) === undefined
    ? [
        "MachGen bills speech per character; set the T2S prompt or the text of every audio_config.turns entry.",
      ]
    : [];
}
// Public pricebook, read 2026-12-18 (PER_CHARACTER, task_type null, no
// discount, generation_credit_percent 0).
const speech = (usdPerCharacter: number): PerUnitPricing => ({
  kind: "perUnit",
  unit: "characters",
  units: speechCharacters,
  select: [],
  rates: { "": usdPerCharacter },
  warn: speechWarn,
  source: { ...pricebookSource, asOf: "2026-12-18" },
});

const utf8Encoder = new TextEncoder();
const utf8Bytes = (text: string) => utf8Encoder.encode(text).length;

// Fish Audio speech bills per UTF-8 byte of the text sent to Fish: the T2S
// prompt, or for T2D each turn prefixed with `<|speaker:N|>` (N per distinct
// voice_id in first-seen order) and joined by `\n`, matching MachGen's web
// price estimator. Empty text or missing turn voice_id/text fails closed.
function speechUtf8Bytes(p: Record<string, unknown>): number | undefined {
  if (p.task_type === "T2S") {
    const prompt = asString(p.prompt);
    if (prompt === undefined || prompt.length === 0) return undefined;
    return utf8Bytes(prompt);
  }
  if (p.task_type === "T2D") {
    const turns = asObject(p.audio_config)?.turns;
    if (!Array.isArray(turns) || turns.length === 0) return undefined;
    const speakers = new Map<string, number>();
    const lines: string[] = [];
    for (const turn of turns) {
      const obj = asObject(turn);
      const voiceId = asString(obj?.voice_id);
      const text = asString(obj?.text);
      if (!voiceId || !text) return undefined;
      let index = speakers.get(voiceId);
      if (index === undefined) {
        index = speakers.size;
        speakers.set(voiceId, index);
      }
      lines.push(`<|speaker:${index}|>${text}`);
    }
    return utf8Bytes(lines.join("\n"));
  }
  return undefined;
}
function speechBytesWarn(p: Record<string, unknown>): string[] {
  if (p.task_type !== "T2S" && p.task_type !== "T2D")
    return [
      `@apicity/cost prices MachGen ${String(p.model)} for T2S, T2D only.`,
    ];
  return speechUtf8Bytes(p) === undefined
    ? [
        "MachGen bills Fish Audio speech per UTF-8 byte; set the T2S prompt or the voice_id and text of every audio_config.turns entry.",
      ]
    : [];
}
// Public pricebook, read 2026-12-18 (PER_UTF8_BYTE, task_type null, no
// discount, generation_credit_percent 0).
const speechBytes = (usdPerByte: number): PerUnitPricing => ({
  kind: "perUnit",
  unit: "bytes",
  units: speechUtf8Bytes,
  select: [],
  rates: { "": usdPerByte },
  warn: speechBytesWarn,
  source: { ...pricebookSource, asOf: "2026-12-18" },
});

export const machgen: Record<string, ModelPricing> = {
  ...machgenImages,
  // 80 micros per character.
  "Eleven-v4": speech(0.00008),
  // 15 micros per UTF-8 byte.
  "Fish-S3-Pro": speechBytes(0.000015),
  // 50 micros per UTF-8 byte.
  "Fish-Drama-3": speechBytes(0.00005),
  "MiniMax-H3": {
    kind: "perUnit",
    unit: "seconds",
    units: (p, hints) => {
      const s = seconds(p, hints);
      return s === undefined ? undefined : h3Flat(p) ? s : Math.min(s, 15);
    },
    select: [
      { name: "mode", pick: h3Mode, required: true },
      { name: "adapter", pick: (p) => (p.adapter ? "adapter" : undefined) },
      height,
    ],
    rates: h3Rates,
    extra: (p, hints) => {
      const s = seconds(p, hints);
      if (s === undefined) return undefined;
      if (h3Flat(p) || s <= 15) return 0;
      const key = [h3Mode(p), p.adapter ? "adapter" : undefined, height.pick(p)]
        .filter(Boolean)
        .join("|");
      const rate = h3ExtraRates[key];
      return rate === undefined || s > 30 ? undefined : (s - 15) * rate;
    },
    warn,
    // Every H3 rate above matches the public pricebook re-read 2026-12-17,
    // which repeats each 2026-12-10 row and adds RECAST.
    source: { ...pricebookSource, asOf: "2026-12-17" },
  },
  // Public pricebook micros / 1e6, re-read 2026-11-25. 480/720/1080
  // match the 2026-10-29 rows (themselves above the 2026-10-25 page
  // rates 0.1/0.23/0.59 and 0.06/0.14/0.32). 2160p is 913680 / 563760
  // micros, gross, before the row's 15% Generation Credit, as the
  // older tiers are.
  "Seedance-2.5": flat(
    {
      "no-video|480": 0.1028,
      "no-video|720": 0.23112,
      "no-video|1080": 0.56862,
      "no-video|2160": 0.91368,
      "video|480": 0.061488,
      "video|720": 0.13824,
      "video|1080": 0.3402,
      "video|2160": 0.56376,
    },
    [videoInput, height],
    { ...pricebookSource, asOf: "2026-11-25" }
  ),
  // Public pricebook micros / 1e6, re-read 2026-10-29. The 2026-10-25
  // page rates were 0.07/0.15/0.37/0.78 and 0.04/0.085/0.23/0.465.
  "Seedance-2.0": flat(
    {
      "no-video|480": 0.070308,
      "no-video|720": 0.1512,
      "no-video|1080": 0.37422,
      "no-video|2160": 0.7776,
      "video|480": 0.043189,
      "video|720": 0.09288,
      "video|1080": 0.22842,
      "video|2160": 0.46656,
    },
    [videoInput, height],
    pricebookSource
  ),
  "Alibaba-Wan-3.0": flat({ "480": 0.049, "720": 0.096, "1080": 0.191 }),
  "HappyHorse-1.1": flat({ "720": 0.132, "1080": 0.17 }),
  "Grok-Imagine-Video-1.5": flat({ "480": 0.095, "720": 0.165, "1080": 0.295 }),
  // Public pricebook list rates, re-read 2026-11-30T04:11Z
  // (tests/fixtures/machgen-evidence/machgen-gemini-omni-pricebook-2026-11-30.json).
  // The task_type-null rows are 23172 / 69504 / 104256 / 208512 micros per
  // second at 360p / 720p / 1080p / 2160p, unchanged since 2026-11-19.
  // generation_credit_percent is 0. Reference images and reference video are
  // not that rate: geminiExtra adds $0.001680 per image and $0.008688 per
  // reference-video second (ac-3vbvbv). The UPSCALE rows are 34752 / 34752 /
  // 139008 at 720p / 1080p / 2160p, billed on output seconds only.
  // Every row carries a 50% promotion that ends at its discount_ends_at,
  // 2026-11-30T16:00Z: 11586 / 34752 / 52128 / 104256 and 17376 / 17376 /
  // 69504 until then. The table keeps the list rates. Estimates read no
  // clock, so a discounted row would become wrong at 16:00Z, before any
  // release could ship it. Re-read the pricebook if MachGen extends the
  // promotion.
  "Gemini-Omni-1.2-Flash": {
    ...flat(
      {
        "360": 0.023172,
        "720": 0.069504,
        "1080": 0.104256,
        "2160": 0.208512,
        "upscale|720": 0.034752,
        "upscale|1080": 0.034752,
        "upscale|2160": 0.139008,
      },
      [
        {
          name: "task",
          pick: (p) => (p.task_type === "UPSCALE" ? "upscale" : undefined),
        },
        geminiHeight,
      ],
      { ...pricebookSource, asOf: "2026-11-30" }
    ),
    units: geminiUnits,
    extra: geminiExtra,
    warn: geminiWarn,
  },
  // Public pricebook, read 2026-11-25: 67253 / 151200 micros per second at
  // 480p / 720p, and 41312 / 92880 with an input video, which adds its own
  // seconds. Those rows carry no discount and generation_credit_percent 0.
  "Seedance-2.5-Flash": flat(
    {
      "no-video|480": 0.067253,
      "no-video|720": 0.1512,
      "video|480": 0.041312,
      "video|720": 0.09288,
    },
    [videoInput, height],
    { ...pricebookSource, asOf: "2026-11-25" }
  ),
  // Public pricebook, read 2026-12-23: 252720 / 622080 / 1010880 micros per
  // second at 720p / 1080p / 2160p, and 151200 / 374220 / 622080 with an input
  // video, which adds its own seconds. Gross, before the rows' 15% Generation
  // Credit, with no promotion. A 720p 4 s I2V billed 1010880 micros gross.
  "Seedance-2.6": flat(
    {
      "no-video|720": 0.25272,
      "no-video|1080": 0.62208,
      "no-video|2160": 1.01088,
      "video|720": 0.1512,
      "video|1080": 0.37422,
      "video|2160": 0.62208,
    },
    [videoInput, height],
    { ...pricebookSource, asOf: "2026-12-23" }
  ),
  // Public pricebook, re-read 2026-12-28 (version 2): 66000 / 246000
  // micros per second at 480p / 1080p, with no audio or task-type axis and no
  // promotion. Gross, before the rows' 15% Generation Credit. A Smart length
  // bills the delivered seconds rounded up (MachGen's docs: a 5.04 s draft
  // bills 6 s); a fixed length bills as asked. The 2026-12-23 recordings
  // billed 49000 micros/s with no Generation Credit.
  "Kling-v4.5-preview": {
    ...flat({ "480": 0.066, "1080": 0.246 }, [height], {
      ...pricebookSource,
      asOf: "2026-12-28",
    }),
    units: (p, hints) => {
      const s = seconds(p, hints);
      return s === undefined ? undefined : Math.ceil(s);
    },
  },
  // Public pricebook, read 2026-12-17: 157000 / 235000 / 549000 micros per
  // second at 720p / 1080p / 2160p without input video, and 94000 / 141000 /
  // 329000 micros per second with an R2V input video (has_input_video: true),
  // gross before the rows' 15% Generation Credit, with no promotion. The rows
  // have no audio, task-type or dynamic-range axis, and the web app's
  // estimator prices HDR like SDR and enforces inputVideoMinBilledOutputMultiple:
  // 2 on R2V with reference video.
  "Kling-v4": {
    ...flat(
      {
        "no-video|720": 0.157,
        "no-video|1080": 0.235,
        "no-video|2160": 0.549,
        "video|720": 0.094,
        "video|1080": 0.141,
        "video|2160": 0.329,
      },
      [
        {
          name: "videoInput",
          required: true,
          pick: (p) => (inputVideo(p) ? "video" : "no-video"),
        },
        height,
      ],
      { ...pricebookSource, asOf: "2026-12-17" }
    ),
    units: klingV4Seconds,
    warn: klingV4Warn,
  },
  "Wan2.2-A14B": flat({ "480": 0.018, "720": 0.036 }),
  // The pricebook's 540p and 720p rows are not requestable: MachGen's API
  // takes LTX-2.3-Pro only at 1080p, 1440p and 2160p.
  "LTX-2.3-Pro": flat({ "1080": 0.03, "1440": 0.06, "2160": 0.1 }),
  "Vidu-Q3-Turbo": graduated({
    "540": [
      [5, 0.015],
      [10, 0.018],
      [16, 0.02],
    ],
    "720": [
      [5, 0.03],
      [10, 0.04],
      [16, 0.045],
    ],
  }),
  "Vidu-Q3-Pro": flat({ "540": 0.053, "720": 0.118, "1080": 0.142 }),
  // Promotional rate until 2027-01-01T07:59Z (the pricebook's
  // discount_ends_at). Re-read 2026-11-19: the public rows are
  // MiniMax-H3-MultiMax, list 0.02 USD/s, 25% off (0.015), credit 0,
  // uses_adapter null, 480 and 768 only, with and without input video.
  // MachGen billed 0.01 USD/s until 2026-11-01T06:59Z.
  "MiniMax-H3-Turbo": flat(
    {
      "no-video|480": 0.015,
      "no-video|768": 0.015,
      "video|480": 0.015,
      "video|768": 0.015,
    },
    [videoInput, height],
    { ...pricebookSource, asOf: "2026-11-19" }
  ),
  "Seedance-2.0-Fast": flat(
    {
      "no-video|480": 0.05,
      "no-video|720": 0.12,
      "video|480": 0.03,
      "video|720": 0.07,
    },
    [videoInput, height]
  ),
  "Seedance-2.0-Mini": flat(
    {
      "no-video|480": 0.033,
      "no-video|720": 0.08,
      "video|480": 0.02,
      "video|720": 0.045,
    },
    [videoInput, height]
  ),
  "Kling-v3": flat(
    {
      "audio|720": 0.119,
      "audio|1080": 0.159,
      "audio|2160": 0.396,
      "no-audio|720": 0.08,
      "no-audio|1080": 0.106,
      "no-audio|2160": 0.396,
    },
    [audio, height]
  ),
  "Vidu-Q4-Preview": flat({
    "540": 0.045,
    "720": 0.095,
    "1080": 0.12,
    "1440": 0.19,
    "2160": 0.39,
  }),
  "Vidu-Q3-Pro-Fast": flat({ "720": 0.118, "1080": 0.148 }),
  "Pixverse-V6": flat(
    {
      "audio|360": 0.033,
      "audio|540": 0.043,
      "audio|720": 0.057,
      "audio|1080": 0.109,
      "no-audio|360": 0.024,
      "no-audio|540": 0.033,
      "no-audio|720": 0.043,
      "no-audio|1080": 0.085,
    },
    [audio, height]
  ),
  "Pixverse-C1": flat(
    {
      "audio|360": 0.038,
      "audio|540": 0.048,
      "audio|720": 0.062,
      "audio|1080": 0.113,
      "no-audio|360": 0.029,
      "no-audio|540": 0.038,
      "no-audio|720": 0.048,
      "no-audio|1080": 0.09,
    },
    [audio, height]
  ),
  "HappyHorse-1.0": flat({ "720": 0.132, "1080": 0.264 }),
  "Kling-o3": flat(
    {
      "audio|720": 0.106,
      "audio|1080": 0.132,
      "audio|2160": 0.396,
      "no-audio|720": 0.08,
      "no-audio|1080": 0.106,
      "no-audio|2160": 0.396,
    },
    [audio, height]
  ),
  "Vidu-Q3": flat({ "540": 0.042, "720": 0.071, "1080": 0.089 }),
  // Veo 3.1 audio is always on (docs); the pricebook has one rate per height.
  "Veo-3.1": flat({ "720": 0.471, "1080": 0.471, "2160": 0.706 }),
  "Veo-3.1-Fast": flat({ "720": 0.118, "1080": 0.142, "2160": 0.353 }),
  "Grok-Imagine-Video": flat({ "480": 0.059, "720": 0.083 }),
};
