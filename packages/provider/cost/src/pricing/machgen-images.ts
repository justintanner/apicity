import type { CostHints } from "../types";
import type { ModelPricing, PerUnitPricing } from "./types";
import {
  asNumber,
  asObject,
  gptImageDimensions,
  gptImageOutputTokens,
} from "./helpers";

// Gross USD before Generation Credit. Exact public pricebook rows are saved
// in tests/fixtures/machgen-evidence/machgen-image-pricebook-2026-10-30.json.
const source = {
  url: "https://api.machgen.ai/api/v0/billing/pricebook/public",
  asOf: "2026-10-30",
};

function imageOutputCount(
  payload: Record<string, unknown>,
  maxOutputs: number
): number | string {
  if (payload.n === undefined) return 1;
  if (
    typeof payload.n !== "number" ||
    !Number.isInteger(payload.n) ||
    payload.n < 1 ||
    payload.n > 10
  ) {
    return "n must be an integer from 1 to 10";
  }
  if (payload.n > maxOutputs) {
    return "The selected model and format do not support this image count";
  }
  return payload.n;
}

function imagePricing(
  rates: Record<string, number>,
  heightOnly = false,
  quality = false,
  maxOutputs = 1
): PerUnitPricing {
  return {
    kind: "perUnit",
    unit: "images",
    units: (p) => {
      if (p.task_type !== "T2I" && p.task_type !== "I2I") return undefined;
      const count = imageOutputCount(p, maxOutputs);
      return typeof count === "number" ? count : undefined;
    },
    select: [
      {
        name: "size",
        required: true,
        pick: (p) => {
          const c = asObject(p.image_config) ?? {};
          const height = asNumber(c.height);
          if (!height || height <= 0) return undefined;
          if (heightOnly) return String(height);
          // Require explicit dimensions for the fixed-size partner models;
          // do not guess rounding or snap an unsupported size to a cheap row.
          const width = asNumber(c.width);
          return width && width > 0 ? `${width}x${height}` : undefined;
        },
      },
      ...(quality
        ? [
            {
              name: "quality",
              required: true,
              pick: (p: Record<string, unknown>) =>
                typeof p.optimization_level === "string"
                  ? p.optimization_level
                  : "STANDARD",
            },
          ]
        : []),
    ],
    rates,
    warn: (p) => {
      const count = imageOutputCount(p, maxOutputs);
      return typeof count === "string" ? [count] : [];
    },
    source,
  };
}

// Both 2.6 models use 30 micro-USD per token, discounted by 30% through
// 2027-03-01T16:00Z. An edit source is billed as a 1024x1024 max image.
const tokenRate = 21 / 1e6;
const referenceTokens = 7024;
const qualityFactors = new Map<string, readonly [number, number]>([
  ["low", [16, 42]],
  ["medium", [24, 33]],
  ["high", [48, 10]],
  ["xhigh", [64, 10]],
  ["max", [96, 10]],
]);

function gptImage2p6Output(payload: Record<string, unknown>): number | string {
  const count = imageOutputCount(payload, 10);
  if (typeof count === "string") return count;
  const config = asObject(payload.image_config);
  const output = asObject(payload.image_output);
  if (count > 1 && output?.output_format === "svg")
    return "The selected model and format do not support this image count";
  if (count > 1 && output?.layers !== undefined)
    return "Layer extraction requires n=1";
  if (count > 1 && output?.max_images !== undefined)
    return "Use either n or image_output.max_images";
  const size = gptImageDimensions(config?.width, config?.height);
  if (!size || config?.size_mode === "auto")
    return "image_config requires explicit supported width and height";
  const factors =
    typeof output?.quality === "string" && qualityFactors.get(output.quality);
  if (!factors)
    return "image_output.quality must be low, medium, high, xhigh or max";
  if (output?.output_format === "gif")
    return "GIF pricing depends on the delivered frame count";
  if (output?.partial_images !== undefined && output.partial_images !== 0)
    return "partial_images pricing depends on the delivered preview count";
  if (payload.continuation_task_id !== undefined)
    return "continuation_task_id carries an unknown reference charge";
  if (
    payload.src_task_ids !== undefined &&
    !(Array.isArray(payload.src_task_ids) && payload.src_task_ids.length === 0)
  )
    return "src_task_ids carry an unknown reference charge";
  const sources = payload.src_image_urls ?? [];
  if (!Array.isArray(sources)) return "src_image_urls must be an array";
  if (payload.task_type === "I2I") {
    if (!sources.length) return "I2I requires a source in src_image_urls";
  } else if (payload.task_type === "T2I") {
    if (sources.length) return "T2I cannot price src_image_urls";
  } else {
    return "task_type must be T2I or I2I";
  }
  const [patches, tenths] = factors;
  const base = gptImageOutputTokens(patches, size.width, size.height);
  return Math.floor((base * tenths + 5) / 10) * count;
}

const gptImage2p6: PerUnitPricing = {
  kind: "perUnit",
  unit: "tokens",
  units: (payload) => {
    const value = gptImage2p6Output(payload);
    return typeof value === "number" ? value : undefined;
  },
  select: [],
  rates: { "": tokenRate },
  extra: (payload) => {
    const count = imageOutputCount(payload, 10);
    if (typeof count !== "number") return undefined;
    return Array.isArray(payload.src_image_urls)
      ? payload.src_image_urls.length * referenceTokens * tokenRate * count
      : 0;
  },
  warn: (payload) => {
    const value = gptImage2p6Output(payload);
    return typeof value === "string" ? [value] : [];
  },
  source: { ...source, asOf: "2026-11-18" },
};

// Docs re-read 2026-11-20: $0.008 per input image, and $0.020 per output
// through 2,601,123 pixels or $0.035 through 4,624,220. The public pricebook
// the same day has one PER_IMAGE row at 20000 micros and no input surcharge.
// https://www.machgen.ai/docs/rest_api/models/seedream-5-5
const SEEDREAM_MIN_PIXELS = 921_600;
const SEEDREAM_TIER_PIXELS = 2_601_123;
const SEEDREAM_MAX_PIXELS = 4_624_220;
const SEEDREAM_SQUARES = new Set([1024, 1536, 2048]);

function seedreamPixels(
  config: Record<string, unknown> | undefined
): number | string {
  const height = asNumber(config?.height);
  if (!height || height <= 0) return "image_config.height is required";
  const width = asNumber(config?.width);
  const resolved =
    width && width > 0 ? width : SEEDREAM_SQUARES.has(height) ? height : 0;
  if (!resolved)
    return "image_config needs width, or a square preset height of 1024, 1536 or 2048";
  const pixels = resolved * height;
  if (pixels < SEEDREAM_MIN_PIXELS || pixels > SEEDREAM_MAX_PIXELS)
    return "image size is outside Seedream 5.5's published pixel range";
  return pixels;
}

function seedreamProblem(payload: Record<string, unknown>): string | undefined {
  const count = imageOutputCount(payload, 1);
  if (typeof count === "string") return count;
  if (payload.task_type !== "T2I" && payload.task_type !== "I2I")
    return "task_type must be T2I or I2I";
  const config = asObject(payload.image_config);
  if (!config || config.size_mode === "auto")
    return "automatic image size has no upfront cost estimate";
  const tasks = payload.src_task_ids;
  if (Array.isArray(tasks) && tasks.length > 0)
    return "src_task_ids carry an unknown input-image charge";
  const sources = payload.src_image_urls ?? [];
  if (!Array.isArray(sources)) return "src_image_urls must be an array";
  if (payload.task_type === "I2I" && sources.length === 0)
    return "I2I requires a source in src_image_urls";
  const output = asObject(payload.image_output);
  if (output?.layers !== undefined) {
    const layers = asObject(output.layers);
    const maxImages = layers ? asNumber(layers.max_images) : undefined;
    if (maxImages === undefined || maxImages < 1)
      return "layers pricing needs image_output.layers.max_images";
  }
  const pixels = seedreamPixels(config);
  return typeof pixels === "string" ? pixels : undefined;
}

function seedreamOutputs(payload: Record<string, unknown>): number {
  const layers = asObject(asObject(payload.image_output)?.layers);
  return layers ? (asNumber(layers.max_images) ?? 1) : 1;
}

const seedreamImage: PerUnitPricing = {
  kind: "perUnit",
  unit: "images",
  units: (payload) =>
    seedreamProblem(payload) ? undefined : seedreamOutputs(payload),
  select: [
    {
      name: "tier",
      required: true,
      pick: (payload) => {
        if (seedreamProblem(payload)) return undefined;
        const pixels = seedreamPixels(asObject(payload.image_config));
        if (typeof pixels !== "number") return undefined;
        return pixels <= SEEDREAM_TIER_PIXELS ? "low" : "high";
      },
    },
  ],
  rates: { low: 0.02, high: 0.035 },
  extra: (payload) => {
    if (seedreamProblem(payload)) return undefined;
    const sources = payload.src_image_urls;
    return (Array.isArray(sources) ? sources.length : 0) * 0.008;
  },
  warn: (payload) => {
    const problem = seedreamProblem(payload);
    return problem ? [problem] : [];
  },
  source: {
    url: "https://www.machgen.ai/docs/rest_api/models/seedream-5-5",
    asOf: "2026-11-20",
  },
};

// https://www.machgen.ai/pricing and /pricing.txt, read 2026-12-07:
// MAI-Image-2.7 bills by token usage across all sizes: $5/1M text input,
// $8/1M image input, and $34/1M image output. The public pricebook lists a
// 35,000-micro PER_IMAGE baseline used as the scaling denominator for token
// usage, not a flat per-image price. A recorded 1024x1024 I2I call billed
// 19 * 5 + 768 * 8 + 1017 * 34 = 40,817 micros ($0.040817), and a recorded
// 1024x1024 T2I call billed 19 * 5 + 1024 * 34 = 34,911 micros ($0.034911).
// MAI-Image-2.7-Flash bills the same way at $1.75/1M text input, $2.50/1M
// image input, and $10/1M image output (pricebook baseline 10,000 micros).
// A recorded 1024x1024 I2I call billed 19 * 1.75 + 768 * 2.5 + 1017 * 10 =
// 12,123.25 -> 12,123 micros ($0.012123), and a recorded 1024x1024 T2I call
// billed 19 * 1.75 + 1024 * 10 = 10,273.25 -> 10,273 micros ($0.010273).
interface MaiImageUsdPerMillion {
  textInput: number;
  imageInput: number;
  imageOutput: number;
}

function tokenCount(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
    ? value
    : undefined;
}

interface MaiImageTokens {
  text: number;
  imageIn: number;
  imageOut: number;
}

const usd = (value: number) =>
  `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

function maiImageTokens(
  model: string,
  usdPerMillion: MaiImageUsdPerMillion,
  payload: Record<string, unknown>,
  hints?: CostHints
): MaiImageTokens | string {
  const count = imageOutputCount(payload, 1);
  if (typeof count === "string") return count;
  if (payload.task_type !== "T2I" && payload.task_type !== "I2I")
    return "task_type must be T2I or I2I";
  if (
    hints?.inputTokens === undefined ||
    hints.imageInputTokens === undefined ||
    hints.imageOutputTokens === undefined
  ) {
    return (
      `${model} bills text input at ${usd(usdPerMillion.textInput)}, image ` +
      `input at ${usd(usdPerMillion.imageInput)} and image output at ` +
      `${usd(usdPerMillion.imageOutput)} per 1M tokens. Pass ` +
      "costHints.inputTokens, costHints.imageInputTokens and " +
      "costHints.imageOutputTokens from the response usage. No estimate is " +
      "quoted without them."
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
        `${model} publishes no text-output rate. costHints.outputTokens ` +
        "must equal costHints.imageOutputTokens."
      );
    }
  }
  return { text: input - imageIn, imageIn, imageOut };
}

function maiImagePricing(
  model: string,
  usdPerMillion: MaiImageUsdPerMillion
): PerUnitPricing {
  const textInput = usdPerMillion.textInput / 1e6;
  const imageInput = usdPerMillion.imageInput / 1e6;
  const imageOutput = usdPerMillion.imageOutput / 1e6;
  const tokens = (payload: Record<string, unknown>, hints?: CostHints) =>
    maiImageTokens(model, usdPerMillion, payload, hints);
  return {
    kind: "perUnit",
    unit: "tokens",
    units: (payload, hints) => {
      const counted = tokens(payload, hints);
      return typeof counted === "string" ? undefined : counted.imageOut;
    },
    select: [{ name: "component", pick: () => "image_output" }],
    rates: {
      text_input: textInput,
      image_input: imageInput,
      image_output: imageOutput,
    },
    extra: (payload, hints) => {
      const counted = tokens(payload, hints);
      if (typeof counted === "string") return undefined;
      return counted.text * textInput + counted.imageIn * imageInput;
    },
    warn: (payload, hints) => {
      const counted = tokens(payload, hints);
      return typeof counted === "string" ? [counted] : [];
    },
    source: { url: "https://www.machgen.ai/pricing", asOf: "2026-12-07" },
  };
}

const maiImage2p7 = maiImagePricing("MAI-Image-2.7", {
  textInput: 5,
  imageInput: 8,
  imageOutput: 34,
});
const maiImage2p7Flash = maiImagePricing("MAI-Image-2.7-Flash", {
  textInput: 1.75,
  imageInput: 2.5,
  imageOutput: 10,
});

// Muse Image 2.0: one PER_IMAGE row in the public pricebook, 5,000 micros with
// no size or task axis. The docs say the rate "covers 1K and 2K and includes
// reference images".
// https://www.machgen.ai/docs/rest_api/models/muse-2
const museImage2: PerUnitPricing = {
  kind: "perUnit",
  unit: "images",
  units: (p) => {
    if (p.task_type !== "T2I" && p.task_type !== "I2I") return undefined;
    // The model has no automatic sizing, so MachGen refuses that request.
    if (asObject(p.image_config)?.size_mode === "auto") return undefined;
    const count = imageOutputCount(p, 1);
    return typeof count === "number" ? count : undefined;
  },
  select: [],
  rates: { "": 0.005 },
  warn: (p) => {
    const count = imageOutputCount(p, 1);
    return typeof count === "string" ? [count] : [];
  },
  source: { ...source, asOf: "2026-12-23" },
};

export const machgenImages: Record<string, ModelPricing> = {
  "GPT-Image-2": imagePricing(
    {
      "3840x2160|EXPRESS": 0.007062,
      "3840x1648|EXPRESS": 0.004187,
      "2160x3840|EXPRESS": 0.007062,
      "2048x2048|EXPRESS": 0.007062,
      "2048x1536|EXPRESS": 0.004442,
      "2048x1360|EXPRESS": 0.003772,
      "2048x1152|EXPRESS": 0.002832,
      "2048x880|EXPRESS": 0.001939,
      "1920x1088|EXPRESS": 0.00266,
      "1920x816|EXPRESS": 0.001766,
      "1536x2048|EXPRESS": 0.004442,
      "1360x2048|EXPRESS": 0.003772,
      "1280x1280|EXPRESS": 0.004119,
      "1280x960|EXPRESS": 0.00278,
      "1280x848|EXPRESS": 0.002422,
      "1280x720|EXPRESS": 0.001914,
      "1280x544|EXPRESS": 0.001385,
      "1152x2048|EXPRESS": 0.002832,
      "1088x1920|EXPRESS": 0.00266,
      "960x1280|EXPRESS": 0.00278,
      "848x1280|EXPRESS": 0.002422,
      "720x1280|EXPRESS": 0.001914,
      "3840x2160|STANDARD": 0.236,
      "3840x1648|STANDARD": 0.145,
      "2160x3840|STANDARD": 0.236,
      "2048x2048|STANDARD": 0.252,
      "2048x1536|STANDARD": 0.158,
      "2048x1360|STANDARD": 0.13,
      "2048x1152|STANDARD": 0.1,
      "2048x880|STANDARD": 0.066,
      "1920x1088|STANDARD": 0.094,
      "1920x816|STANDARD": 0.062,
      "1536x2048|STANDARD": 0.158,
      "1360x2048|STANDARD": 0.13,
      "1280x1280|STANDARD": 0.148,
      "1280x960|STANDARD": 0.099,
      "1280x848|STANDARD": 0.084,
      "1280x720|STANDARD": 0.068,
      "1280x544|STANDARD": 0.048,
      "1152x2048|STANDARD": 0.1,
      "1088x1920|STANDARD": 0.094,
      "960x1280|STANDARD": 0.099,
      "848x1280|STANDARD": 0.084,
      "720x1280|STANDARD": 0.068,
    },
    false,
    true,
    10
  ),
  "GPT-Image-2.5-Sunburst": imagePricing(
    {
      "3840x2160": 0.33,
      "3840x1648": 0.203,
      "2160x3840": 0.33,
      "2048x2048": 0.353,
      "2048x1536": 0.22,
      "2048x1360": 0.182,
      "2048x1152": 0.14,
      "2048x880": 0.093,
      "1920x1088": 0.131,
      "1920x816": 0.087,
      "1536x2048": 0.22,
      "1360x2048": 0.182,
      "1280x1280": 0.208,
      "1280x960": 0.138,
      "1280x848": 0.118,
      "1280x720": 0.094,
      "1280x544": 0.066,
      "1152x2048": 0.14,
      "1088x1920": 0.131,
      "960x1280": 0.138,
      "848x1280": 0.118,
      "720x1280": 0.094,
    },
    false,
    false,
    10
  ),
  "GPT-Image-2.5-Flare": imagePricing(
    {
      "3840x2160": 0.33,
      "3840x1648": 0.203,
      "2160x3840": 0.33,
      "2048x2048": 0.353,
      "2048x1536": 0.22,
      "2048x1360": 0.182,
      "2048x1152": 0.14,
      "2048x880": 0.093,
      "1920x1088": 0.131,
      "1920x816": 0.087,
      "1536x2048": 0.22,
      "1360x2048": 0.182,
      "1280x1280": 0.208,
      "1280x960": 0.138,
      "1280x848": 0.118,
      "1280x720": 0.094,
      "1280x544": 0.066,
      "1152x2048": 0.14,
      "1088x1920": 0.131,
      "960x1280": 0.138,
      "848x1280": 0.118,
      "720x1280": 0.094,
    },
    false,
    false,
    10
  ),
  "GPT-Image-2.6-Sunburst": gptImage2p6,
  "GPT-Image-2.6-Flare": gptImage2p6,
  "Nano-Banana-2": imagePricing(
    {
      "4096": 0.089,
      "2048": 0.048,
      "1024": 0.04,
    },
    true,
    false
  ),
  "Nano-Banana-2.1": imagePricing(
    {
      "4096": 0.089,
      "2048": 0.048,
      "1024": 0.04,
    },
    true,
    false
  ),
  "Seedream-5.5": seedreamImage,
  "MAI-Image-2.7": maiImage2p7,
  "MAI-Image-2.7-Flash": maiImage2p7Flash,
  "Muse-Image-2.0": museImage2,
};
