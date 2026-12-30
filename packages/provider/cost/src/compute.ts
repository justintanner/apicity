import {
  alibabaAllowedModalities,
  alibabaMediaEntry,
  alibabaScope,
  alibabaTokenEntry,
  scopedPayloadProblem,
} from "./deployment";
import { anthropicCacheTtl } from "./anthropic-cache";
import { openaiCacheProblem } from "./openai-cache";
import {
  FIREWORKS_EMBEDDING_RATES,
  FIREWORKS_MODEL_SIZES,
  fireworksEntry,
  fireworksPricingProblem,
} from "./pricing/fireworks";
import { BACH_MODEL_BY_LOWER } from "./pricing/bach";
import { S3_EXCLUSIONS } from "./pricing/s3";
import { GOOGLE_MULTI_REGION_MODELS } from "./pricing/google";
import { PRICING, PRICING_AS_OF, type PricedProviderId } from "./pricing/index";
import {
  FAL_DYNAMIC_PRICING_ENDPOINTS,
  falDynamicBilledUnit,
  falH3MaxSecondsFloor,
} from "./pricing/fal";
import { ELEVENLABS_LIST_NOTE } from "./pricing/elevenlabs";
import { asObject, asString } from "./pricing/helpers";

import type {
  CostEstimate,
  CostHints,
  CostModalityBreakdown,
  CostSource,
  EstimateRequest,
} from "./types";
import type {
  ModalityRate,
  PerUnitPricing,
  TokenPricing,
} from "./pricing/types";

import { extractAnthropic } from "./extract/anthropic";
import { extractChat } from "./extract/chat";
import { extractOpenAi } from "./extract/openai";
import { extractXai } from "./extract/xai";

const heuristicTokens = (text: string): number => Math.ceil(text.length / 4);

function failed(source: CostSource, warnings: string[]): CostEstimate {
  return {
    usd: 0,
    currency: "USD",
    source,
    breakdown: {},
    rateAsOf: PRICING_AS_OF,
    warnings,
  };
}

function applyTokenRate(
  provider: PricedProviderId,
  model: string,
  inputTokens: number,
  maxOutputTokens: number | undefined
): CostEstimate {
  const entry = PRICING[provider][model];
  const warnings: string[] = [];
  const outputTokens = maxOutputTokens ?? 0;
  if (maxOutputTokens === undefined) {
    warnings.push(
      "maxOutputTokens not provided; output cost not included in estimate"
    );
  }
  const source: CostSource = "tokens-heuristic+table";
  if (!entry || entry.kind !== "tokens") {
    // A per-unit entry reaching the token path means this provider's case in
    // computeEstimate has no per-unit route yet -- name that, rather than
    // blaming the caller for an argument that would not help.
    warnings.push(
      entry
        ? `${provider} '${model}' is per-unit billed but '${provider}' has no per-unit route in computeEstimate`
        : `model '${model}' not found in pricing table for provider '${provider}'`
    );
    return {
      usd: 0,
      currency: "USD",
      source,
      breakdown: { inputTokens, outputTokens, unit: "tokens" },
      rateAsOf: PRICING_AS_OF,
      warnings,
    };
  }
  const { rate } = entry;
  const usd =
    (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
  return {
    usd,
    currency: "USD",
    source,
    breakdown: {
      inputTokens,
      outputTokens,
      unit: "tokens",
      inputUsdPerMillion: rate.input,
      outputUsdPerMillion: rate.output,
    },
    rateAsOf: entry.source.asOf,
    warnings,
  };
}

// How evaluatePerUnit derives its pricing-table key. `keyedBy: "endpoint"`
// is for providers whose tables are keyed by endpoint id (kie, elevenlabs,
// fal, googleflow — e.g. Suno rows like "suno/generate"): the caller's
// endpoint takes precedence, falling back to payload.model / payload.model_id.
// `keyedBy: "model"` is for providers whose per-unit rows are keyed by model
// name (xai, alibaba): only payload.model / payload.model_id is consulted, so
// a caller-supplied endpoint can never be mistaken for a table key.
type PerUnitKey =
  | { keyedBy: "endpoint"; endpoint: string | undefined }
  | { keyedBy: "model" };

// Generic dispatcher for per-unit providers. Resolves the pricing key per the
// explicit `key` discriminator (see PerUnitKey), looks up the entry, runs
// `units(payload, hints)` and the ordered selectors, and returns the matching
// rate. All payload-shape knowledge lives in the model entry's closures.
//
// `hints` is the caller's cost-only channel. It travels beside `payload` for
// its whole lifetime and is never merged into it, so the bytes canonicalHash /
// mintOtp sign stay exactly what the caller will POST upstream.
function evaluatePerUnit(
  provider: PricedProviderId,
  payload: Record<string, unknown>,
  key: PerUnitKey,
  hints?: CostHints,
  // The row to price with instead of the table's own (an Alibaba media id in
  // another deployment scope).
  scopedEntry?: PerUnitPricing
): CostEstimate {
  const fromPayload = asString(payload.model) ?? asString(payload.model_id);
  const pricingKey =
    key.keyedBy === "endpoint" ? (key.endpoint ?? fromPayload) : fromPayload;
  if (!pricingKey) {
    return failed("per-unit-table", [
      key.keyedBy === "endpoint"
        ? `${provider}: endpoint or payload.model is required`
        : `${provider}: payload.model is required`,
    ]);
  }
  const entry = scopedEntry ?? PRICING[provider][pricingKey];
  if (!entry) {
    return failed("per-unit-table", [
      `model '${pricingKey}' not found in pricing table for provider '${provider}'`,
    ]);
  }
  if (entry.kind !== "perUnit") {
    return failed("per-unit-table", [
      `${provider} '${pricingKey}' is token-billed, not per-unit`,
    ]);
  }
  const units = entry.units(payload, hints);
  if (units === undefined) {
    // Only a seconds-billed entry can be bounded by a duration hint. Naming
    // the channel to a characters / images / megapixels / generations caller
    // is dead advice, so gate on the entry's own unit — table data, not a
    // provider name.
    const hintAdvice =
      entry.unit === "seconds"
        ? "; for endpoints whose schema has no duration, pass costHints.durationSeconds"
        : "";
    const customWarnings = entry.warn?.(payload, hints) ?? [];
    return failed(
      "per-unit-table",
      customWarnings.length > 0
        ? customWarnings
        : [
            `${provider} '${pricingKey}': could not derive units from payload (check duration / text)${hintAdvice}`,
          ]
    );
  }

  const selections = entry.select.map((selector) => ({
    selector,
    value: selector.pick(payload, hints),
  }));
  const missingRequired = selections
    .filter(({ selector, value }) => selector.required && value === undefined)
    .map(({ selector }) => selector.name);
  if (missingRequired.length > 0) {
    return failed("per-unit-table", [
      `${provider} '${pricingKey}': missing required selector(s): ${missingRequired.join(
        ", "
      )}`,
    ]);
  }

  const variantKey = selections
    .map(({ value }) => value)
    .filter((v): v is string => Boolean(v))
    .join("|");
  const perUnit = entry.rates[variantKey];
  if (perUnit === undefined) {
    const selectorNames = entry.select.map((s) => s.name).join(", ");
    return failed("per-unit-table", [
      `${provider} '${pricingKey}': no rate for variant '${variantKey}' (selectors: ${selectorNames})`,
    ]);
  }
  const extraUsd = entry.extra?.(payload, hints);
  if (
    entry.extra &&
    (extraUsd === undefined || !Number.isFinite(extraUsd) || extraUsd < 0)
  ) {
    const customWarnings = entry.warn?.(payload, hints) ?? [];
    return failed(
      "per-unit-table",
      customWarnings.length > 0
        ? customWarnings
        : [
            `${provider} '${pricingKey}': could not derive exact additional charge from payload`,
          ]
    );
  }
  const resolvedExtraUsd = extraUsd ?? 0;
  return {
    usd: units * perUnit + resolvedExtraUsd,
    currency: "USD",
    source: "per-unit-table",
    breakdown: {
      units,
      unit: entry.unit,
      perUnitUsd: perUnit,
      ...(resolvedExtraUsd > 0 ? { extraUsd: resolvedExtraUsd } : {}),
    },
    rateAsOf: entry.source.asOf,
    // Cost-only warnings from the entry's optional `warn` hook (e.g. googleflow
    // unknown-plan-tier fallback). Inert for every entry that omits `warn`.
    warnings: entry.warn?.(payload, hints) ?? [],
  };
}

// Token-billed entry whose counts the caller declares rather than the payload
// carrying them (KIE's Gemini TTS models, and KIE chat models priced per
// token). Distinct from `applyTokenRate` in two ways that matter: nothing is
// inferred from text, and BOTH counts are required — an absent output count
// fails closed instead of being treated as zero, because output is the
// expensive side and a silent zero would under-quote it.
//
// A rate that publishes cacheRead or cacheWrite also requires that count.
// inputTokens stays the total; the cache counts are disjoint subsets, and the
// uncached remainder is inputTokens minus both. A model with no cache rate
// rejects positive cached usage rather than billing it at an uncached rate.
function evaluateDeclaredTokens(
  provider: PricedProviderId,
  pricingKey: string,
  entry: TokenPricing,
  hints?: CostHints
): CostEstimate {
  const inputTokens = hints?.inputTokens;
  const outputTokens = hints?.outputTokens;
  const { rate } = entry;
  const wantsCacheRead = rate.cacheRead !== undefined;
  const wantsCacheWrite = rate.cacheWrite !== undefined;
  const cacheReadTokens = hints?.cacheReadInputTokens;
  const cacheWriteTokens = hints?.cacheWriteInputTokens;
  const missing: string[] = [];
  const invalid: string[] = [];
  // Same bound as declared OpenAI usage: a present count that is not a
  // non-negative safe integer is not a billable quantity (ac-wunvff).
  const consider = (value: unknown, required: boolean, name: string): void => {
    if (value === undefined) {
      if (required) missing.push(name);
      return;
    }
    if (!isTokenCount(value)) invalid.push(name);
  };
  consider(inputTokens, true, "costHints.inputTokens");
  consider(outputTokens, true, "costHints.outputTokens");
  consider(cacheReadTokens, wantsCacheRead, "costHints.cacheReadInputTokens");
  consider(
    cacheWriteTokens,
    wantsCacheWrite,
    "costHints.cacheWriteInputTokens"
  );
  const closed = (warnings: string[]): CostEstimate => ({
    usd: 0,
    currency: "USD",
    source: "declared-tokens+table",
    breakdown: { unit: "tokens" },
    rateAsOf: entry.source.asOf,
    warnings,
  });
  if (missing.length > 0 || invalid.length > 0) {
    const warnings: string[] = [];
    if (missing.length > 0) {
      warnings.push(
        `${provider} '${pricingKey}' is billed per token and the request carries ` +
          `no token count; pass ${missing.join(" and ")}. Characters are not ` +
          "tokens and no published conversion exists, so no estimate is quoted."
      );
    }
    if (invalid.length > 0) {
      warnings.push(`${invalid.join(" and ")} must be a non-negative integer`);
    }
    return closed(warnings);
  }
  if (
    (!wantsCacheRead && (cacheReadTokens ?? 0) > 0) ||
    (!wantsCacheWrite && (cacheWriteTokens ?? 0) > 0)
  ) {
    return closed([
      `${provider} '${pricingKey}' publishes no rate for the declared cached tokens; no estimate is quoted`,
    ]);
  }
  const cacheRead = wantsCacheRead ? (cacheReadTokens as number) : 0;
  const cacheWrite = wantsCacheWrite ? (cacheWriteTokens as number) : 0;
  if (cacheRead + cacheWrite > (inputTokens as number)) {
    return closed([
      `${provider} '${pricingKey}': costHints.cacheReadInputTokens + ` +
        `costHints.cacheWriteInputTokens (${cacheRead + cacheWrite}) exceed ` +
        `costHints.inputTokens (${inputTokens as number})`,
    ]);
  }
  const uncached = (inputTokens as number) - cacheRead - cacheWrite;
  return {
    usd:
      (uncached * rate.input +
        cacheRead * (rate.cacheRead ?? 0) +
        cacheWrite * (rate.cacheWrite ?? 0) +
        (outputTokens as number) * rate.output) /
      1_000_000,
    currency: "USD",
    source: "declared-tokens+table",
    breakdown: {
      inputTokens: inputTokens as number,
      outputTokens: outputTokens as number,
      unit: "tokens",
      inputUsdPerMillion: rate.input,
      outputUsdPerMillion: rate.output,
      ...(wantsCacheRead
        ? {
            cacheReadInputTokens: cacheRead,
            cacheReadUsdPerMillion: rate.cacheRead,
          }
        : {}),
      ...(wantsCacheWrite
        ? {
            cacheWriteInputTokens: cacheWrite,
            cacheWriteUsdPerMillion: rate.cacheWrite,
          }
        : {}),
    },
    rateAsOf: entry.source.asOf,
    warnings: [],
  };
}

// The CostHints token counts. Declaring any of them on the openai route
// switches it from the chars/4 heuristic to evaluateDeclaredUsage.
const DECLARED_USAGE_FIELDS = [
  "inputTokens",
  "outputTokens",
  "cacheReadInputTokens",
  "cacheWriteInputTokens",
  "audioInputTokens",
  "imageInputTokens",
  "videoInputTokens",
  "cacheReadAudioInputTokens",
  "cacheReadImageInputTokens",
  "cacheReadVideoInputTokens",
  "audioOutputTokens",
  "imageOutputTokens",
  "videoOutputTokens",
] as const;

type DeclaredUsageField = (typeof DECLARED_USAGE_FIELDS)[number];

// Service tiers billed at the bundled Standard rates. OpenAI's response
// reports Standard processing as "default"; a request's "auto" (or no
// service_tier at all) runs on the project's default tier, Standard unless
// the project is configured otherwise -- which costHints.serviceTier, read
// from the response, overrides.
const STANDARD_SERVICE_TIERS: ReadonlySet<string> = new Set([
  "default",
  "auto",
]);

function hasDeclaredUsage(hints?: CostHints): boolean {
  return DECLARED_USAGE_FIELDS.some((field) => hints?.[field] !== undefined);
}

// Cache writes, a long-context tier and per-modality rates all depend on
// billed counts that a chars/4 estimate cannot see, so such an entry has no
// heuristic path.
function requiresDeclaredUsage(entry: TokenPricing): boolean {
  return (
    entry.rate.cacheWrite !== undefined ||
    entry.longContext !== undefined ||
    entry.modalityRates !== undefined
  );
}

// The audio, image and video counts partition the totals; text is what remains
// of inputTokens, cacheReadInputTokens and outputTokens (ac-ow167y). Returns
// the first violated bound, or undefined.
function modalityPartitionProblem(c: {
  input: number;
  cacheRead: number;
  output: number;
  audioIn: number;
  imageIn: number;
  videoIn: number;
  audioCached: number;
  imageCached: number;
  videoCached: number;
  audioOut: number;
  imageOut: number;
  videoOut: number;
}): string | undefined {
  if (c.audioIn + c.imageIn + c.videoIn > c.input) {
    return (
      "costHints.audioInputTokens + costHints.imageInputTokens + costHints.videoInputTokens " +
      `(${c.audioIn + c.imageIn + c.videoIn}) exceed costHints.inputTokens (${c.input})`
    );
  }
  if (c.audioCached > c.audioIn) {
    return (
      `costHints.cacheReadAudioInputTokens (${c.audioCached}) exceeds ` +
      `costHints.audioInputTokens (${c.audioIn})`
    );
  }
  if (c.imageCached > c.imageIn) {
    return (
      `costHints.cacheReadImageInputTokens (${c.imageCached}) exceeds ` +
      `costHints.imageInputTokens (${c.imageIn})`
    );
  }
  if (c.videoCached > c.videoIn) {
    return (
      `costHints.cacheReadVideoInputTokens (${c.videoCached}) exceeds ` +
      `costHints.videoInputTokens (${c.videoIn})`
    );
  }
  if (c.audioCached + c.imageCached + c.videoCached > c.cacheRead) {
    return (
      "costHints.cacheReadAudioInputTokens + " +
      "costHints.cacheReadImageInputTokens + " +
      `costHints.cacheReadVideoInputTokens (${c.audioCached + c.imageCached + c.videoCached}) ` +
      `exceed costHints.cacheReadInputTokens (${c.cacheRead})`
    );
  }
  const textCached =
    c.cacheRead - c.audioCached - c.imageCached - c.videoCached;
  const textIn = c.input - c.audioIn - c.imageIn - c.videoIn;
  if (textCached > textIn) {
    return (
      `the cached text tokens (${textCached}) exceed the text input tokens ` +
      `(${textIn})`
    );
  }
  if (c.audioOut > c.output)
    return `costHints.audioOutputTokens (${c.audioOut}) exceeds costHints.outputTokens (${c.output})`;
  if (c.audioOut + c.imageOut + c.videoOut > c.output) {
    return (
      `costHints.audioOutputTokens + costHints.imageOutputTokens + costHints.videoOutputTokens (${c.audioOut + c.imageOut + c.videoOut}) exceeds ` +
      `costHints.outputTokens (${c.output})`
    );
  }
  return undefined;
}

// A rate sets at most one write field; see TokenRate.
function writeRateOf(rate: TokenPricing["rate"]): number | undefined {
  return rate.cacheWrite ?? rate.cacheWrite5m;
}

function isTokenCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function openaiPricingProblem(
  payload: Record<string, unknown>,
  hints?: CostHints
): string | undefined {
  const tier = hints?.serviceTier ?? payload.service_tier;
  if (
    tier !== undefined &&
    tier !== null &&
    tier !== "default" &&
    tier !== "auto"
  ) {
    return `openai: service tier ${JSON.stringify(tier)} is not bundled; only Standard processing is priced`;
  }
  if (payload.speed !== undefined && payload.speed !== "standard")
    return "openai: non-Standard speed is not bundled";
  if (
    hints?.regionalProcessing !== undefined &&
    hints.regionalProcessing !== false
  )
    return "openai: regional processing (data residency) and FedRAMP uplift is not bundled";
  return openaiCacheProblem(payload);
}

function xaiPricingProblem(
  model: string,
  payload: Record<string, unknown>,
  hints?: CostHints
): string | undefined {
  const tier = hints?.serviceTier ?? payload.service_tier;
  if (
    tier !== undefined &&
    (typeof tier !== "string" ||
      !["default", "auto", "priority"].includes(tier))
  ) {
    return "xai: costHints.serviceTier / service_tier is not bundled (including batch); no estimate is quoted";
  }
  const regional = hints?.regionalProcessing;
  if (
    regional !== undefined &&
    regional !== false &&
    (regional !== true || !["grok-4.6", "grok-4.7"].includes(model))
  ) {
    return "xai: costHints.regionalProcessing supports only US processing on grok-4.6 and grok-4.7; no estimate is quoted";
  }
  return undefined;
}

function xaiMultiplier(
  payload: Record<string, unknown>,
  hints?: CostHints
): number {
  return (
    ((hints?.serviceTier ?? payload.service_tier) === "priority" ? 2 : 1) *
    (hints?.regionalProcessing === true ? 1.1 : 1)
  );
}

function xaiWarnings(payload: Record<string, unknown>): string[] {
  return Array.isArray(payload.tools) && payload.tools.length > 0
    ? ["xai: server-side tool fees are not included in this token estimate"]
    : [];
}

function openaiWarnings(payload: Record<string, unknown>): string[] {
  return Array.isArray(payload.tools) && payload.tools.length > 0
    ? [
        "openai: tool call fees (web/file search and containers) are not included in this token estimate",
      ]
    : [];
}

// Prices caller-declared token usage, typically a response's reported
// `usage` (ac-0y875w). `inputTokens` is the TOTAL input and the two cache
// counts are disjoint subsets of it, so the uncached remainder is
// inputTokens - cacheReadInputTokens - cacheWriteInputTokens and no token is
// billed twice. The long-context tier is selected on that total. Every gap --
// a missing or invalid count, subsets larger than the total, a count with no
// bundled rate, a tier other than Standard, regional processing -- fails
// closed with no rate in the breakdown, so classifyEstimate reads it as
// unknown instead of quoting Standard rates for a bill OpenAI computes
// differently.
//
// computeEstimate reaches this on the openai and xai routes. extractActual
// calls it directly for xai, anthropic, alibaba, fireworks and kimicoding to
// price a response's reported usage, which is also why it reads either write
// field: Anthropic's rows publish cacheWrite5m.
export function evaluateDeclaredUsage(
  provider: PricedProviderId,
  model: string,
  payload: Record<string, unknown>,
  hints?: CostHints,
  selectedEntry?: TokenPricing
): CostEstimate {
  const source: CostSource = "declared-tokens+table";
  const problem =
    provider === "openai"
      ? openaiPricingProblem(payload, hints)
      : provider === "xai"
        ? xaiPricingProblem(model, payload, hints)
        : provider === "fireworks"
          ? fireworksPricingProblem(model, payload, hints)
          : undefined;
  if (problem) return failed(source, [problem]);
  const entry =
    selectedEntry ??
    (provider === "fireworks"
      ? fireworksEntry(model, payload, hints)
      : PRICING[provider][model]);
  if (!entry) {
    return failed(source, [
      `model '${model}' not found in pricing table for provider '${provider}'`,
    ]);
  }
  if (entry.kind !== "tokens") {
    return failed(source, [
      `${provider} '${model}' is per-unit billed, not token-billed`,
    ]);
  }
  const rateAsOf = entry.source.asOf;
  const unknown = (warning: string): CostEstimate => ({
    usd: 0,
    currency: "USD",
    source,
    breakdown: { unit: "tokens" },
    rateAsOf,
    warnings: [warning],
  });

  const ttl = provider === "anthropic" ? anthropicCacheTtl(payload) : "5m";
  if (ttl === "invalid")
    return unknown("anthropic: cache_control.ttl must be 5m or 1h");
  const required: DeclaredUsageField[] = ["inputTokens", "outputTokens"];
  if (entry.rate.cacheRead !== undefined) required.push("cacheReadInputTokens");
  if (writeRateOf(entry.rate) !== undefined) {
    required.push("cacheWriteInputTokens");
  }
  const audioRate = entry.modalityRates?.audio;
  const imageRate = entry.modalityRates?.image;
  const videoRate = entry.modalityRates?.video;
  if (audioRate) {
    required.push("audioInputTokens");
    if (audioRate.cacheRead !== undefined) {
      required.push("cacheReadAudioInputTokens");
    }
    if (audioRate.output !== undefined) required.push("audioOutputTokens");
  }
  if (imageRate) {
    required.push("imageInputTokens");
    if (imageRate.output !== undefined) required.push("imageOutputTokens");
    if (imageRate.cacheRead !== undefined) {
      required.push("cacheReadImageInputTokens");
    }
  }
  if (videoRate) {
    required.push("videoInputTokens");
    if (videoRate.output !== undefined) required.push("videoOutputTokens");
    if (videoRate.cacheRead !== undefined) {
      required.push("cacheReadVideoInputTokens");
    }
  }
  const named = (fields: readonly DeclaredUsageField[]): string =>
    fields.map((field) => `costHints.${field}`).join(", ");
  if (!hasDeclaredUsage(hints)) {
    return unknown(
      `${provider} '${model}' bills cache writes, a long-context tier or ` +
        "per-modality rates that a chars/4 estimate cannot see; pass the " +
        "response's usage as " +
        `${named(required)}. No estimate is quoted.`
    );
  }
  const missing = required.filter((field) => hints?.[field] === undefined);
  const invalid = DECLARED_USAGE_FIELDS.filter(
    (field) => hints?.[field] !== undefined && !isTokenCount(hints?.[field])
  );
  if (missing.length > 0 || invalid.length > 0) {
    const problems: string[] = [];
    if (missing.length > 0) problems.push(`pass ${named(missing)}`);
    if (invalid.length > 0) {
      problems.push(`${named(invalid)} must be a non-negative integer`);
    }
    return unknown(
      `${provider} '${model}' is priced from declared token usage; ` +
        `${problems.join("; ")}. No estimate is quoted.`
    );
  }

  const oneHour =
    provider === "anthropic" && hints?.cacheWrite1hInputTokens !== undefined
      ? hints.cacheWrite1hInputTokens
      : 0;
  if (provider === "anthropic") {
    if (
      !isTokenCount(oneHour) ||
      oneHour > (hints?.cacheWriteInputTokens ?? 0)
    ) {
      return unknown(
        "anthropic: costHints.cacheWrite1hInputTokens must be a non-negative integer subset of costHints.cacheWriteInputTokens"
      );
    }
    if (
      ttl === "1h" &&
      (hints?.cacheWriteInputTokens ?? 0) > 0 &&
      hints?.cacheWrite1hInputTokens === undefined
    ) {
      return unknown(
        "anthropic: pass costHints.cacheWrite1hInputTokens for the declared 1h cache TTL"
      );
    }
    if (
      (payload.inference_geo !== undefined &&
        payload.inference_geo !== "global") ||
      (payload.speed !== undefined && payload.speed !== "standard")
    ) {
      return unknown(
        "anthropic: inference_geo or speed pricing is not bundled; no estimate is quoted"
      );
    }
  }
  const inputTokens = hints?.inputTokens ?? 0;
  const outputTokens = hints?.outputTokens ?? 0;
  const cacheRead = hints?.cacheReadInputTokens ?? 0;
  const cacheWrite = hints?.cacheWriteInputTokens ?? 0;
  if (cacheRead + cacheWrite > inputTokens) {
    return unknown(
      `${provider} '${model}': costHints.cacheReadInputTokens + ` +
        `costHints.cacheWriteInputTokens (${cacheRead + cacheWrite}) exceed ` +
        `costHints.inputTokens (${inputTokens}). inputTokens is the total ` +
        "input, cached and cache-write tokens included (usage.input_tokens " +
        "or usage.prompt_tokens). No estimate is quoted."
    );
  }

  const audioIn = hints?.audioInputTokens ?? 0;
  const imageIn = hints?.imageInputTokens ?? 0;
  const videoIn = hints?.videoInputTokens ?? 0;
  const audioCached = hints?.cacheReadAudioInputTokens ?? 0;
  const imageCached = hints?.cacheReadImageInputTokens ?? 0;
  const videoCached = hints?.cacheReadVideoInputTokens ?? 0;
  const audioOut = hints?.audioOutputTokens ?? 0;
  const imageOut = hints?.imageOutputTokens ?? 0;
  const videoOut = hints?.videoOutputTokens ?? 0;
  const modalityProblem = modalityPartitionProblem({
    input: inputTokens,
    cacheRead,
    output: outputTokens,
    audioIn,
    imageIn,
    videoIn,
    audioCached,
    imageCached,
    videoCached,
    audioOut,
    imageOut,
    videoOut,
  });
  if (modalityProblem) {
    return unknown(
      `${provider} '${model}': ${modalityProblem}. The audio, image and video ` +
        "counts are subsets of the totals and text is what remains. No " +
        "estimate is quoted."
    );
  }

  const tier = hints?.serviceTier ?? payload.service_tier;
  if (
    provider !== "xai" &&
    provider !== "fireworks" &&
    tier !== undefined &&
    tier !== null &&
    !(typeof tier === "string" && STANDARD_SERVICE_TIERS.has(tier))
  ) {
    return unknown(
      `${provider} '${model}': service tier ${JSON.stringify(tier)} is not ` +
        'bundled; only Standard processing (service_tier "default" or ' +
        '"auto") is priced. No estimate is quoted.'
    );
  }
  if (
    provider !== "xai" &&
    provider !== "fireworks" &&
    hints?.regionalProcessing !== undefined &&
    hints.regionalProcessing !== false
  ) {
    return unknown(
      `${provider} '${model}': regional processing (data residency) and ` +
        "FedRAMP endpoints bill an uplift that is not bundled. No estimate " +
        "is quoted."
    );
  }

  const long =
    entry.longContext !== undefined &&
    inputTokens > entry.longContext.aboveInputTokens;
  const baseRate =
    long && entry.longContext ? entry.longContext.rate : entry.rate;
  const multiplier = provider === "xai" ? xaiMultiplier(payload, hints) : 1;
  const rate = {
    ...baseRate,
    input: baseRate.input * multiplier,
    output: baseRate.output * multiplier,
    ...(baseRate.cacheRead !== undefined
      ? { cacheRead: baseRate.cacheRead * multiplier }
      : {}),
  };
  if (cacheRead > 0 && rate.cacheRead === undefined) {
    return unknown(
      `${provider} '${model}' has no bundled cached-input rate, so ` +
        "costHints.cacheReadInputTokens must be 0. No estimate is quoted."
    );
  }
  const writeRate = writeRateOf(rate);
  if (oneHour > 0 && rate.cacheWrite1h === undefined) {
    return unknown("anthropic: no bundled one-hour cache-write rate");
  }
  if (cacheWrite > 0 && writeRate === undefined) {
    return unknown(
      `${provider} '${model}' has no bundled cache-write rate, so ` +
        "costHints.cacheWriteInputTokens must be 0. No estimate is quoted."
    );
  }
  if ((audioIn > 0 || audioOut > 0) && !audioRate) {
    return unknown(
      `${provider} '${model}' has no bundled audio-token rate, so ` +
        "costHints.audioInputTokens and costHints.audioOutputTokens must be " +
        "0. No estimate is quoted."
    );
  }
  if ((imageIn > 0 || imageOut > 0) && !imageRate) {
    return unknown(
      `${provider} '${model}' has no bundled image-token rate, so ` +
        "costHints.imageInputTokens and costHints.imageOutputTokens must be 0. No estimate is quoted."
    );
  }
  if ((videoIn > 0 || videoOut > 0) && !videoRate) {
    return unknown(
      `${provider} '${model}' has no bundled video-token rate, so ` +
        "costHints.videoInputTokens and costHints.videoOutputTokens must be 0. No estimate is quoted."
    );
  }
  if (
    (audioCached > 0 && audioRate?.cacheRead === undefined) ||
    (imageCached > 0 && imageRate?.cacheRead === undefined) ||
    (videoCached > 0 && videoRate?.cacheRead === undefined) ||
    (audioOut > 0 && audioRate?.output === undefined) ||
    (imageOut > 0 && imageRate?.output === undefined) ||
    (videoOut > 0 && videoRate?.output === undefined)
  ) {
    return unknown(
      `${provider} '${model}' has no bundled rate for a declared modality ` +
        "count. No estimate is quoted."
    );
  }
  // Text is what remains of each total once audio, image and video are taken
  // out; without modality rates every count stays text.
  const textIn = inputTokens - audioIn - imageIn - videoIn;
  const textCached = cacheRead - audioCached - imageCached - videoCached;
  const textOut = outputTokens - audioOut - imageOut - videoOut;
  const uncached = textIn - textCached - cacheWrite;
  const usd =
    (uncached * rate.input +
      textCached * (rate.cacheRead ?? 0) +
      (cacheWrite - oneHour) * (writeRate ?? 0) +
      oneHour * (rate.cacheWrite1h ?? 0) +
      textOut * rate.output +
      (audioIn - audioCached) * (audioRate?.input ?? 0) +
      audioCached * (audioRate?.cacheRead ?? 0) +
      audioOut * (audioRate?.output ?? 0) +
      (imageIn - imageCached) * (imageRate?.input ?? 0) +
      imageCached * (imageRate?.cacheRead ?? 0) +
      imageOut * (imageRate?.output ?? 0) +
      (videoIn - videoCached) * (videoRate?.input ?? 0) +
      videoCached * (videoRate?.cacheRead ?? 0) +
      videoOut * (videoRate?.output ?? 0)) /
    1_000_000;
  const modality = (
    inputCount: number,
    cachedCount: number,
    modalityRate: ModalityRate,
    outputCount?: number
  ): CostModalityBreakdown => ({
    inputTokens: inputCount,
    cacheReadInputTokens: cachedCount,
    ...(modalityRate.output !== undefined
      ? { outputTokens: outputCount ?? 0 }
      : {}),
    inputUsdPerMillion: modalityRate.input,
    ...(modalityRate.cacheRead !== undefined
      ? { cacheReadUsdPerMillion: modalityRate.cacheRead }
      : {}),
    ...(modalityRate.output !== undefined
      ? { outputUsdPerMillion: modalityRate.output }
      : {}),
  });
  return {
    usd,
    currency: "USD",
    source,
    breakdown: {
      inputTokens,
      outputTokens,
      unit: "tokens",
      inputUsdPerMillion: rate.input,
      outputUsdPerMillion: rate.output,
      ...(rate.cacheRead !== undefined
        ? {
            cacheReadInputTokens: cacheRead,
            cacheReadUsdPerMillion: rate.cacheRead,
          }
        : {}),
      ...(writeRate !== undefined
        ? {
            cacheWriteInputTokens: cacheWrite,
            cacheWriteUsdPerMillion: writeRate,
          }
        : {}),
      ...(provider === "anthropic" && rate.cacheWrite1h !== undefined
        ? {
            cacheWrite1hInputTokens: oneHour,
            cacheWrite1h: {
              inputTokens: oneHour,
              usdPerMillion: rate.cacheWrite1h,
            },
          }
        : {}),
      ...(entry.longContext ? { contextTier: long ? "long" : "short" } : {}),
      ...(entry.modalityRates
        ? {
            modalities: {
              text: modality(textIn, textCached, rate, textOut),
              ...(audioRate
                ? { audio: modality(audioIn, audioCached, audioRate, audioOut) }
                : {}),
              ...(imageRate
                ? { image: modality(imageIn, imageCached, imageRate, imageOut) }
                : {}),
              ...(videoRate
                ? { video: modality(videoIn, videoCached, videoRate, videoOut) }
                : {}),
            },
          }
        : {}),
    },
    rateAsOf,
    warnings:
      provider === "openai"
        ? openaiWarnings(payload)
        : provider === "xai"
          ? xaiWarnings(payload)
          : (provider === "fireworks" ||
                provider === "anthropic" ||
                provider === "alibaba" ||
                provider === "google") &&
              Array.isArray(payload.tools) &&
              payload.tools.length > 0
            ? [
                `${provider}: tool charges are not included in this token estimate`,
              ]
            : [],
    ...(provider === "fireworks" && Object.hasOwn(FIREWORKS_MODEL_SIZES, model)
      ? {
          notes: [
            "Fireworks size-band rate from pinned model metadata; cached input has the same rate as other input and output.",
          ],
        }
      : {}),
  };
}

const FAL_DYNAMIC_ENDPOINT_SET: ReadonlySet<string> = new Set(
  FAL_DYNAMIC_PRICING_ENDPOINTS
);

/**
 * Whether a fal endpoint is deliberately unpriced rather than unknown.
 */
function isFalDynamicEndpoint(endpoint: string): boolean {
  return FAL_DYNAMIC_ENDPOINT_SET.has(endpoint);
}

function computeEstimateBase(req: EstimateRequest): CostEstimate {
  switch (req.provider) {
    // xAI bills the Grok Imagine video and image models per second / per
    // generated image and everything else per token. Route on the pricing
    // entry's own `kind`: the table already records which models are per-unit,
    // so a hand-maintained endpoint allowlist would be a second source of
    // truth that silently misprices whenever xAI ships a media endpoint and
    // nobody updates it. Unknown models still fall through to the token path
    // and its warning.
    case "xai": {
      // Only fixed operation keys override the wire model. Media stays model-keyed.
      const fixedKeys = [
        "text-to-speech",
        "speech-to-text",
        "speech-to-text-streaming",
        "collections-search",
        "file-download",
      ];
      if (req.endpoint && fixedKeys.includes(req.endpoint)) {
        const tier = req.costHints?.serviceTier ?? req.payload.service_tier;
        if (
          (tier !== undefined && tier !== "default" && tier !== "auto") ||
          (req.costHints?.regionalProcessing !== undefined &&
            req.costHints.regionalProcessing !== false)
        ) {
          return failed("per-unit-table", [
            "xai: costHints.serviceTier / service_tier and costHints.regionalProcessing uplifts are documented only for text models",
          ]);
        }
        return evaluatePerUnit(
          "xai",
          req.payload,
          { keyedBy: "endpoint", endpoint: req.endpoint },
          req.costHints
        );
      }
      const model = asString(req.payload.model);
      const entry = model ? PRICING.xai[model] : undefined;
      if (entry?.kind === "perUnit") {
        return evaluatePerUnit(
          "xai",
          req.payload,
          { keyedBy: "model" },
          req.costHints
        );
      }
      if (model) {
        const problem = xaiPricingProblem(model, req.payload, req.costHints);
        if (problem) return failed("declared-tokens+table", [problem]);
        if (
          hasDeclaredUsage(req.costHints) ||
          (entry?.kind === "tokens" && requiresDeclaredUsage(entry))
        ) {
          return evaluateDeclaredUsage(
            "xai",
            model,
            req.payload,
            req.costHints
          );
        }
      }
      const ext = extractXai(req.payload);
      if (!ext.ok) return failed("tokens-heuristic+table", ext.warnings);
      const estimate = applyTokenRate(
        "xai",
        ext.data.model,
        heuristicTokens(ext.data.text),
        ext.data.maxOutputTokens
      );
      const multiplier = xaiMultiplier(req.payload, req.costHints);
      return {
        ...estimate,
        usd: estimate.usd * multiplier,
        breakdown: {
          ...estimate.breakdown,
          ...(estimate.breakdown.inputUsdPerMillion !== undefined
            ? {
                inputUsdPerMillion:
                  estimate.breakdown.inputUsdPerMillion * multiplier,
              }
            : {}),
          ...(estimate.breakdown.outputUsdPerMillion !== undefined
            ? {
                outputUsdPerMillion:
                  estimate.breakdown.outputUsdPerMillion * multiplier,
              }
            : {}),
        },
        warnings: [...estimate.warnings, ...xaiWarnings(req.payload)],
      };
    }
    // OpenAI also prices declared usage (ac-0y875w): any CostHints token
    // count opts in, and an entry that bills cache writes or a long-context
    // tier (gpt-5.6-sol) requires it. Without either, the chars/4 path below
    // runs exactly as before.
    case "openai": {
      const problem = openaiPricingProblem(req.payload, req.costHints);
      if (problem) return failed("declared-tokens+table", [problem]);
      const model = asString(req.payload.model);
      const entry = model ? PRICING.openai[model] : undefined;
      // The GPT Image models price per image or per image output token, keyed
      // by model; route on the entry's own `kind`, as xai and alibaba do.
      if (entry?.kind === "perUnit") {
        return evaluatePerUnit(
          "openai",
          req.payload,
          { keyedBy: "model" },
          req.costHints
        );
      }
      if (
        model &&
        (hasDeclaredUsage(req.costHints) ||
          (entry?.kind === "tokens" && requiresDeclaredUsage(entry)))
      ) {
        return evaluateDeclaredUsage(
          "openai",
          model,
          req.payload,
          req.costHints
        );
      }
      const ext = extractOpenAi(req.payload);
      if (!ext.ok) return failed("tokens-heuristic+table", ext.warnings);
      return applyTokenRate(
        "openai",
        ext.data.model,
        heuristicTokens(ext.data.text),
        ext.data.maxOutputTokens
      );
    }
    case "anthropic": {
      const ext = extractAnthropic(req.payload);
      if (!ext.ok) return failed("tokens-heuristic+table", ext.warnings);
      if (req.costHints !== undefined) {
        return evaluateDeclaredUsage(
          "anthropic",
          ext.data.model,
          req.payload,
          req.costHints
        );
      }
      const inputTokens = heuristicTokens(ext.data.text);
      return applyTokenRate(
        req.provider,
        ext.data.model,
        inputTokens,
        ext.data.maxOutputTokens
      );
    }
    // Alibaba is the one provider that bills both ways: the Qwen chat models
    // are token-billed, while the Qwen Image / Wan 2.7 media models bill per
    // image or per second. Route on the pricing entry's own `kind` so an
    // unknown model still falls through to the token path and its warning.
    case "alibaba": {
      const nestedPayload = asObject(req.payload.payload);
      const model =
        asString(req.payload.model) ?? asString(nestedPayload?.model) ?? "";
      const scope = alibabaScope(req.baseURL, req.costHints, model);
      if (!scope.scope)
        return failed("declared-tokens+table", [
          scope.warning ?? "alibaba: missing deployment scope",
        ]);
      if (!model)
        return failed("declared-tokens+table", [
          "alibaba: payload.model is required",
        ]);
      if (scope.scope === "Token Plan")
        return {
          ...failed("per-unit-table", [
            "Alibaba Token Plan meters plan credits. See Usage in Model Studio for actual consumption. A per-call USD rate is unavailable.",
          ]),
          rateAsOf: null,
        };
      const entry = PRICING.alibaba[model];
      let result: CostEstimate;
      if (entry?.kind === "perUnit") {
        const selected = alibabaMediaEntry(model, scope.scope, entry);
        if (!selected.entry)
          return failed("per-unit-table", [
            selected.warning ?? "alibaba: no rate",
          ]);
        const perUnitPayload =
          asString(req.payload.model) !== undefined
            ? req.payload
            : (nestedPayload ?? req.payload);
        result = evaluatePerUnit(
          "alibaba",
          perUnitPayload,
          { keyedBy: "model" },
          req.costHints,
          selected.entry
        );
      } else {
        const problem = scopedPayloadProblem(
          "alibaba",
          req.payload,
          req.costHints,
          alibabaAllowedModalities(model)
        );
        if (problem) return failed("declared-tokens+table", [problem]);
        const selected = alibabaTokenEntry(
          model,
          scope.scope,
          req.payload,
          req.costHints
        );
        if (!selected.entry)
          return failed("declared-tokens+table", [
            selected.warning ?? "alibaba: no rate",
          ]);
        result = evaluateDeclaredUsage(
          "alibaba",
          model,
          req.payload,
          req.costHints,
          selected.entry
        );
      }
      return { ...result, notes: [...(result.notes ?? []), ...scope.notes] };
    }
    case "google": {
      const model = req.endpoint ?? asString(req.payload.model) ?? "";
      const googleEntry = PRICING.google[model];
      if (googleEntry?.kind === "perUnit") {
        return evaluatePerUnit(
          "google",
          req.payload,
          { keyedBy: "endpoint", endpoint: model },
          req.costHints
        );
      }
      if (req.baseURL !== undefined) {
        let url: URL;
        try {
          url = new URL(req.baseURL);
        } catch {
          return failed("declared-tokens+table", ["google: invalid baseURL"]);
        }
        const location = url.pathname.match(/\/locations\/([^/]+)/)?.[1];
        const isGlobal =
          url.hostname === "aiplatform.googleapis.com" &&
          (location === undefined || location === "global");
        const repMatch = url.hostname.match(
          /^aiplatform\.(us|eu)\.rep\.googleapis\.com$/
        );
        const repLocation = repMatch?.[1] as "us" | "eu" | undefined;
        const allowedMultiRegions = Object.hasOwn(
          GOOGLE_MULTI_REGION_MODELS,
          model
        )
          ? GOOGLE_MULTI_REGION_MODELS[model]
          : undefined;
        const isAllowedMultiRegion =
          repLocation !== undefined &&
          allowedMultiRegions?.includes(repLocation) === true &&
          (location === undefined || location === repLocation);
        if (!isGlobal && !isAllowedMultiRegion)
          return failed("declared-tokens+table", [
            "google: baseURL region is not bundled; only global express mode and listed multi-region models are priced",
          ]);
      }
      const modalityRates =
        googleEntry?.kind === "tokens" ? googleEntry.modalityRates : undefined;
      const allowedModalities = {
        image: modalityRates?.image !== undefined,
        audio: modalityRates?.audio !== undefined,
        video: modalityRates?.video !== undefined,
      };
      const problem = scopedPayloadProblem(
        "google",
        req.payload,
        req.costHints,
        allowedModalities
      );
      if (problem) return failed("declared-tokens+table", [problem]);
      const result = evaluateDeclaredUsage(
        "google",
        model,
        req.payload,
        req.costHints
      );
      return {
        ...result,
        notes: [
          ...(result.notes ?? []),
          allowedModalities.video &&
          googleEntry?.kind === "tokens" &&
          googleEntry.modalityRates?.audio?.output !== undefined
            ? `Google Live API Non-global text/audio/image/video rates, snapshot ${googleEntry.source.asOf}.`
            : allowedModalities.video
              ? "Google Standard global multimodal video/image/text rates, snapshot 2026-11-22."
              : allowedModalities.image
                ? "Google Standard global multimodal image/text rates, snapshot 2026-11-21."
                : allowedModalities.audio &&
                    googleEntry?.kind === "tokens" &&
                    googleEntry.modalityRates?.audio?.output !== undefined
                  ? `Google text-input/audio-output (TTS) rates, snapshot ${googleEntry.source.asOf}; promotional rates have a dated expiry in the bundled table.`
                  : allowedModalities.audio && googleEntry?.kind === "tokens"
                    ? `Google audio-input/text-output list rates, snapshot ${googleEntry.source.asOf}.`
                    : "Google Standard global text rates, snapshot 2026-11-04; introductory prices have dated expiry in the bundled table.",
        ],
      };
    }
    case "fireworks": {
      const model = asString(req.payload.model);
      if (!model)
        return failed("tokens-heuristic+table", [
          "fireworks: payload.model is required",
        ]);
      if (
        req.endpoint !== undefined &&
        !["chat", "embeddings", "rerank"].includes(req.endpoint)
      ) {
        return failed("per-unit-table", [
          `fireworks: no published price for endpoint '${req.endpoint}' and model '${model}'`,
        ]);
      }
      const inputOnly = Object.hasOwn(FIREWORKS_EMBEDDING_RATES, model);
      const reranker = model.endsWith("/qwen3-reranker-8b");
      if (
        (req.endpoint === "chat" && inputOnly) ||
        (req.endpoint === "embeddings" && !inputOnly) ||
        (req.endpoint === "rerank" && !reranker)
      ) {
        return failed("declared-tokens+table", [
          `fireworks: model '${model}' has no published rate for ${req.endpoint}; a model-specific price is required`,
        ]);
      }
      if (inputOnly) {
        if (
          req.costHints?.outputTokens !== undefined &&
          req.costHints.outputTokens !== 0
        ) {
          return failed("declared-tokens+table", [
            "fireworks: embedding/rerank outputTokens must be 0",
          ]);
        }
        if (hasDeclaredUsage(req.costHints)) {
          return evaluateDeclaredUsage("fireworks", model, req.payload, {
            ...req.costHints,
            outputTokens: 0,
          });
        }
        if (reranker)
          return failed("declared-tokens+table", [
            "fireworks: pass costHints.inputTokens for reranking; model-specific query/document template tokens cannot be counted from text alone",
          ]);
        const input = req.payload.input;
        let tokens: number | undefined;
        if (typeof input === "string" && input.length > 0)
          tokens = heuristicTokens(input);
        else if (
          Array.isArray(input) &&
          input.length > 0 &&
          input.every((x) => typeof x === "string" && x.length > 0)
        )
          tokens = input.reduce(
            (sum, value) => sum + heuristicTokens(value),
            0
          );
        else if (
          Array.isArray(input) &&
          input.length > 0 &&
          input.every(
            (x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0
          )
        )
          tokens = input.length;
        else if (
          Array.isArray(input) &&
          input.length > 0 &&
          input.every(
            (x) =>
              Array.isArray(x) &&
              x.length > 0 &&
              x.every(
                (t) =>
                  typeof t === "number" && Number.isSafeInteger(t) && t >= 0
              )
          )
        )
          tokens = input.reduce((sum, value) => sum + value.length, 0);
        if (tokens === undefined)
          return failed("declared-tokens+table", [
            "fireworks: pass costHints.inputTokens or non-empty embedding input",
          ]);
        const result = evaluateDeclaredUsage("fireworks", model, req.payload, {
          ...req.costHints,
          inputTokens: tokens,
          outputTokens: 0,
        });
        result.source = "tokens-heuristic+table";
        return result;
      }
      if (hasDeclaredUsage(req.costHints))
        return evaluateDeclaredUsage(
          "fireworks",
          model,
          req.payload,
          req.costHints
        );
      const ext = extractChat("fireworks", req.payload);
      if (!ext.ok) return failed("tokens-heuristic+table", ext.warnings);
      const result = evaluateDeclaredUsage("fireworks", model, req.payload, {
        ...req.costHints,
        inputTokens: heuristicTokens(ext.data.text),
        outputTokens: ext.data.maxOutputTokens ?? 0,
        cacheReadInputTokens: 0,
      });
      result.source = "tokens-heuristic+table";
      if (ext.data.maxOutputTokens === undefined)
        result.warnings.push(
          "maxOutputTokens not provided; output cost not included in estimate"
        );
      return result;
    }
    case "kimicoding":
    case "zaicoding": {
      const ext = extractChat(req.provider, req.payload);
      if (!ext.ok) return failed("tokens-heuristic+table", ext.warnings);
      const model = ext.data.model;
      const entry = PRICING[req.provider][model];
      const notes = [
        `${req.provider}: list-price comparison only; the coding plan bills 0 per call, never use this as an actual charge`,
      ];
      if (
        !entry ||
        (req.provider === "kimicoding" &&
          ["kimi-k2", "kimi-k2.5"].includes(model))
      )
        return {
          ...failed("tokens-heuristic+table", [
            `${req.provider}: no documented current list key for model '${model}'`,
          ]),
          notes,
        };
      // Kimi's TTL split is not part of the Anthropic-only hint contract.
      if (
        req.provider === "kimicoding" &&
        anthropicCacheTtl(req.payload) !== "5m"
      )
        return {
          ...failed("declared-tokens+table", [
            "kimicoding: 1h cache TTL comparison is not bundled",
          ]),
          notes,
        };
      const result =
        req.costHints ||
        (entry.kind === "tokens" && entry.rate.cacheWrite !== undefined)
          ? evaluateDeclaredUsage(
              req.provider,
              model,
              req.payload,
              req.costHints
            )
          : applyTokenRate(
              req.provider,
              model,
              heuristicTokens(ext.data.text),
              ext.data.maxOutputTokens
            );
      return { ...result, notes };
    }
    case "quo":
      return evaluatePerUnit(
        "quo",
        req.payload,
        { keyedBy: "endpoint", endpoint: req.endpoint ?? "messages" },
        req.costHints
      );
    // KIE is per-unit for every media model. Gemini TTS and the chat models
    // that publish a token rate are billed per token. Route on the pricing
    // entry's own `kind`, the way xai and alibaba already do, so the table
    // stays the single source of truth for which models bill which way
    // (ac-6lg2s0).
    case "kie": {
      const pricingKey =
        req.endpoint ??
        asString(req.payload.model) ??
        asString(req.payload.model_id);
      const entry = pricingKey ? PRICING.kie[pricingKey] : undefined;
      if (entry?.kind === "tokens") {
        // Gemini TTS predates chat pricing and accepts input/output counts
        // only. Preserve its established handling of unrelated chat hints.
        if (
          pricingKey?.startsWith("google/gemini-") &&
          pricingKey.endsWith("-tts")
        ) {
          return evaluateDeclaredTokens("kie", pricingKey, entry, {
            inputTokens: req.costHints?.inputTokens,
            outputTokens: req.costHints?.outputTokens,
          });
        }
        const tier = req.costHints?.serviceTier ?? req.payload.service_tier;
        if (
          (tier !== undefined && tier !== "default" && tier !== "auto") ||
          (req.costHints?.regionalProcessing !== undefined &&
            req.costHints.regionalProcessing !== false)
        ) {
          return failed("declared-tokens+table", [
            "kie: only standard processing is priced; tier, batch or regional uplifts are not bundled",
          ]);
        }
        // GPT Image 2.6 bills text and image tokens at different rates, so,
        // like OpenAI's per-modality rows, it is priced only from declared
        // modality usage (the image counts are subsets of the totals).
        if (entry.modalityRates !== undefined) {
          const result = evaluateDeclaredUsage(
            "kie",
            pricingKey as string,
            req.payload,
            req.costHints,
            entry
          );
          const input = req.payload.input;
          if (
            typeof input === "object" &&
            input !== null &&
            (input as Record<string, unknown>).output_format === "svg"
          ) {
            result.warnings.push(
              "kie: SVG output also bills the svg.model author's input and output tokens, which this estimate does not include"
            );
          }
          return result;
        }
        const result = evaluateDeclaredTokens(
          "kie",
          pricingKey as string,
          entry,
          req.costHints
        );
        if (Array.isArray(req.payload.tools) && req.payload.tools.length > 0) {
          result.warnings.push(
            "kie: tool fees are not included in this token estimate"
          );
        }
        return result;
      }
      return evaluatePerUnit(
        "kie",
        req.payload,
        { keyedBy: "endpoint", endpoint: req.endpoint },
        req.costHints
      );
    }
    case "elevenlabs": {
      const endpoint = req.endpoint;
      if (endpoint === "auto-convert" && req.payload.auto_convert !== true) {
        return {
          usd: 0,
          currency: "USD",
          source: "free",
          breakdown: {},
          rateAsOf: "2026-11-04",
          warnings: [],
          zeroReason:
            "auto_convert is false or absent: the content is stored, not converted",
        };
      }
      if (
        endpoint === "music-stem-separation" ||
        endpoint === "production-order"
      ) {
        return failed("per-unit-table", [
          `ElevenLabs ${endpoint}: no published list rate; an order quote is required`,
        ]);
      }
      const model =
        asString(req.payload.model_id) ??
        asString(req.payload.model) ??
        asString(asObject(req.payload.session)?.model) ??
        (endpoint === "project-conversion"
          ? asString(req.costHints?.model)
          : undefined);
      const key =
        endpoint && Object.hasOwn(PRICING.elevenlabs, endpoint)
          ? endpoint
          : model;
      if (!key)
        return failed("per-unit-table", [
          endpoint === "project-conversion"
            ? "ElevenLabs conversion requires payload.model_id or costHints.model"
            : "ElevenLabs requires payload.model_id or payload.model",
        ]);
      const result = evaluatePerUnit(
        "elevenlabs",
        req.payload,
        { keyedBy: "endpoint", endpoint: key },
        req.costHints
      );
      if (
        result.warnings.length &&
        PRICING.elevenlabs[key]?.kind === "perUnit" &&
        PRICING.elevenlabs[key].unit === "characters"
      ) {
        result.warnings = result.warnings.map(
          (w) => w + "; provide inline text or costHints.characters"
        );
      }
      return result;
    }
    // A fal endpoint on the dynamic list is unpriced BY DESIGN, not unknown.
    // The generic "not found in pricing table" warning cannot tell those two
    // apart, so a caller had no way to know that a real number is one call
    // away. `@apicity/cost` stays dependency-free and pure-local — it does not
    // make the call — but it now names it (ac-nz65nc). Where the endpoint's
    // card and recorded bill were checked, the warning names its billed unit
    // and why the request cannot fix it (ac-j3d6ki.4).
    case "fal": {
      if (req.endpoint && isFalDynamicEndpoint(req.endpoint)) {
        // H3 Max cards that publish a per-second rate quote that part when
        // the payload, or a duration hint, fixes it. The token surcharge
        // stays a warning. Every other dynamic id, and a payload that omits
        // the length or the resolution, stays on the warning below.
        const floor = falH3MaxSecondsFloor(
          req.endpoint,
          req.payload,
          req.costHints
        );
        if (floor) return floor;
        const billed = falDynamicBilledUnit(req.endpoint);
        return {
          usd: 0,
          currency: "USD",
          source: "per-unit-table",
          breakdown: {},
          rateAsOf: PRICING_AS_OF,
          warnings: [
            (billed
              ? `fal '${req.endpoint}' bills ${billed.unit}. This estimator ` +
                "cannot derive that quantity from the request payload: " +
                `${billed.why}, so no local rate exists for it. `
              : `fal '${req.endpoint}' is billed on a unit this estimator cannot ` +
                "derive from the request payload (compute seconds, delivered " +
                "output metadata, or tokens with no published per-image " +
                "constant), so no local rate exists for it. ") +
              "fal reports the " +
              "billed units after the call (x-fal-billable-units); to price " +
              "them, pass them as unitQuantity to resolveFalDynamicEstimate, " +
              "which calls fal's own pricing API: " +
              "POST https://api.fal.ai/v1/models/pricing/estimate, exposed as " +
              "fal.v1.models.pricing.estimate, with FAL_ADMIN_API_KEY.",
          ],
        };
      }
      return evaluatePerUnit(
        "fal",
        req.payload,
        { keyedBy: "endpoint", endpoint: req.endpoint },
        req.costHints
      );
    }
    case "machgen":
      return evaluatePerUnit(
        "machgen",
        req.payload,
        { keyedBy: "model" },
        req.costHints
      );
    case "nunchux":
      return evaluatePerUnit(
        "nunchux",
        req.payload,
        req.endpoint?.startsWith("klingai/")
          ? { keyedBy: "endpoint", endpoint: req.endpoint }
          : { keyedBy: "model" },
        req.costHints
      );
    case "googleflow": {
      const result = evaluatePerUnit(
        "googleflow",
        req.payload,
        { keyedBy: "endpoint", endpoint: req.endpoint },
        req.costHints
      );
      if (
        req.endpoint === "videos/upscale" &&
        result.usd === 0 &&
        result.warnings.length === 0
      )
        result.zeroReason =
          "720p and 1080p upscaling are free for a video of up to 10 seconds";
      return result;
    }
    case "wavespeed":
      return evaluatePerUnit(
        "wavespeed",
        req.payload,
        { keyedBy: "endpoint", endpoint: req.endpoint },
        req.costHints
      );
    case "agnes":
      return evaluatePerUnit(
        "agnes",
        req.payload,
        { keyedBy: "model" },
        req.costHints
      );
    case "bach": {
      const rawModel =
        req.payload.model_name !== undefined
          ? asString(req.payload.model_name)
          : (asString(req.payload.model) ??
            asString(req.payload.model_id) ??
            req.endpoint ??
            "Bach-1.0-Pro");
      if (req.payload.model_name !== undefined && rawModel === undefined) {
        return failed("per-unit-table", [
          "bach: payload.model_name must be a string",
        ]);
      }
      const canonical =
        rawModel === undefined
          ? undefined
          : (BACH_MODEL_BY_LOWER[rawModel.toLowerCase()] ?? rawModel);
      return evaluatePerUnit(
        "bach",
        req.payload,
        { keyedBy: "endpoint", endpoint: canonical },
        req.costHints
      );
    }
    case "s3": {
      const storageClass =
        req.endpoint === "express-rename" ? "EXPRESS_ONEZONE" : "STANDARD";
      const warnings: string[] = [];
      if (
        req.payload.region !== undefined &&
        req.payload.region !== "us-east-1"
      ) {
        warnings.push("s3: region is not priced; only us-east-1 is bundled");
      }
      if (
        req.payload.storageClass !== undefined &&
        req.payload.storageClass !== storageClass
      ) {
        warnings.push(
          `s3: storageClass is not priced for this request; only ${storageClass} is bundled`
        );
      }
      const estimate = warnings.length
        ? failed("per-unit-table", warnings)
        : evaluatePerUnit(
            "s3",
            req.payload,
            { keyedBy: "endpoint", endpoint: req.endpoint },
            req.costHints
          );
      estimate.warnings.push(S3_EXCLUSIONS);
      estimate.notes = [
        `S3 request baseline: us-east-1, ${storageClass === "STANDARD" ? "S3 Standard" : "S3 Express One Zone"}; one request.`,
      ];
      return estimate;
    }
    case "x": {
      if (req.endpoint === "media-upload") {
        return failed("per-unit-table", [
          "x: console rate needed for media upload; no public price class is published",
        ]);
      }
      const estimate = evaluatePerUnit(
        "x",
        req.payload,
        { keyedBy: "endpoint", endpoint: req.endpoint },
        req.costHints
      );
      if (req.endpoint === "posts-read" || req.endpoint === "users-read") {
        estimate.notes = [
          "X read estimate is an upper bound before same-resource UTC-day deduplication (a soft guarantee); these routes do not qualify for Owned Reads.",
        ];
      } else if (req.endpoint === "post") {
        estimate.notes = [
          "URL detection is conservative; the summoned-post discount cannot be determined from the request and is not applied.",
        ];
      }
      return estimate;
    }
    case "free-media-upload":
      return {
        usd: 0,
        currency: "USD",
        source: "free",
        breakdown: {},
        rateAsOf: PRICING_AS_OF,
        warnings: [],
      };
    default: {
      // Exhaustiveness guard. Widening EstimateRequest without adding a case
      // above fails to compile *here*, naming the unhandled provider, rather
      // than as a TS2366 pointing at this function's return type.
      const unhandled: never = req;
      throw new Error(
        `computeEstimate: unhandled request ${JSON.stringify(unhandled)}`
      );
    }
  }
}

export function computeEstimate(req: EstimateRequest): CostEstimate {
  const estimate = computeEstimateBase(req);
  if (req.provider === "elevenlabs" && !estimate.zeroReason)
    return { ...estimate, notes: [ELEVENLABS_LIST_NOTE] };
  if (req.provider !== "openai") return estimate;
  const warnings = openaiWarnings(req.payload);
  return warnings.length
    ? {
        ...estimate,
        warnings: [...new Set([...estimate.warnings, ...warnings])],
      }
    : estimate;
}
