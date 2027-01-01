import type { RateSource } from "./pricing/types";

// "tokens-heuristic+table" — token counts estimated from text (chars/4).
// "declared-tokens+table" — token counts supplied by the caller through
//   CostHints. Used where an upstream publishes a per-token rate but the
//   request body carries no billable token count and no defensible conversion
//   exists (KIE's Gemini TTS models), and on the openai route whenever the
//   caller declares usage or the model bills cache writes or a long-context
//   tier (gpt-5.6-sol). Missing or invalid counts fail the estimate closed.
// "per-unit-table" — units derived from the payload (seconds, images, ...).
// "free" — no charge.
export type CostSource =
  | "tokens-heuristic+table"
  | "declared-tokens+table"
  | "per-unit-table"
  | "free";

export type CostUnit =
  | "segments"
  | "tokens"
  | "characters"
  | "bytes"
  | "seconds"
  | "images"
  | "songs"
  | "generations"
  | "megapixels"
  | "requests"
  | "resources"
  | "gib-downloaded";

// One token modality's share of a declared usage estimate (text, audio or
// image): its input tokens, cached subset included, its output tokens (absent
// for an input-only modality) and the rates that priced them.
export interface CostModalityBreakdown {
  inputTokens: number;
  cacheReadInputTokens: number;
  outputTokens?: number;
  inputUsdPerMillion: number;
  cacheReadUsdPerMillion?: number;
  outputUsdPerMillion?: number;
}

export interface CostBreakdown {
  inputTokens?: number;
  outputTokens?: number;
  units?: number;
  unit?: CostUnit;
  inputUsdPerMillion?: number;
  outputUsdPerMillion?: number;
  perUnitUsd?: number;
  extraUsd?: number;
  // Declared usage: the cached-input and cache-write subsets of `inputTokens`
  // with the per-million rates that priced them (present when the model
  // publishes that rate). OpenAI gpt-5.6-sol and KIE chat models that publish
  // a cache rate use these fields. `contextTier` is present when the model
  // publishes a long-context tier.
  cacheReadInputTokens?: number;
  cacheWriteInputTokens?: number;
  // Anthropic: one-hour writes, a subset of the total cacheWriteInputTokens.
  cacheWrite1hInputTokens?: number;
  cacheReadUsdPerMillion?: number;
  cacheWriteUsdPerMillion?: number;
  cacheWrite1h?: { inputTokens: number; usdPerMillion: number };
  contextTier?: "short" | "long";
  // Declared openai usage on a row with per-modality rates (gpt-realtime-2.1):
  // each modality's counts and rates. The top-level rate fields then carry
  // the text rates; these entries explain the whole price.
  modalities?: {
    text: CostModalityBreakdown;
    audio?: CostModalityBreakdown;
    image?: CostModalityBreakdown;
    video?: CostModalityBreakdown;
  };
}

export interface CostEstimate {
  // Informational only; warnings still signal incomplete estimates.
  notes?: string[];
  zeroReason?: string;
  usd: number;
  currency: "USD";
  source: CostSource;
  breakdown: CostBreakdown;
  rateAsOf: string | null;
  warnings: string[];
}

// Cost-only inputs that are NOT part of the upstream request body.
//
// Some upstream endpoints bill per second while their request schema carries
// no duration at all -- the output length follows a source or driving asset
// (kie's omnihuman-1-5, volcengine/video-to-video-lip-sync, ...). The caller
// knows that length; upstream infers it. `costHints` is how the caller tells
// the estimator, without contaminating the body it POSTs or the bytes
// canonicalHash/mintOtp sign.
//
// Additive by design: new hint fields are optional, so adding one is never a
// breaking change.
export interface CostHints {
  // Alibaba service deployment scope, as documented 2026-11-04.
  alibabaDeploymentScope?:
    | "International"
    | "Chinese mainland"
    | "Global"
    | "US"
    | "EU"
    | "Japan"
    | "Hong Kong";
  // Returned X resources. Positive safe integer; no default or inferred reads.
  // Cost-only: never part of the upstream payload or signed request bytes.
  resources?: number;
  // Download byte count; per-GiB routes divide by 2**30 (binary GiB).
  // Positive finite only; invalid counts as absent. Never inferred by network reads.
  downloadBytes?: number;
  // Billable text absent from ElevenLabs conversion payloads. Positive finite.
  characters?: number;
  // Only ElevenLabs project/chapter conversion routes read this hint.
  model?: string;
  // Billable output images for requests whose result count cannot be known
  // from the input, such as KIE Seedream 5 Flash layer decomposition. KIE
  // Seedream 5.5 layer decomposition and fal `bytedance/seedream/v5.5/layerize`
  // read it within their `max_images` cap (base image included) and, without
  // it, quote the cap as an upper bound with a warning. KIE Nano Banana 3
  // layer decomposition has no cap: without it the estimate assumes 6
  // images, the top of the 3-6 KIE says a request usually returns, and warns.
  // KIE Nano Banana 3 segment counts input.objects.length when present; on a
  // marked_image_url-only request without outputImages, it assumes 1 image and
  // warns.
  // Cost-only: never merged into the generation request.
  outputImages?: number;
  // The source image's width and height in pixels, for kie
  // `kie/image-upscale`. It bills one tier per task by its OUTPUT pixels,
  // the input width x height times upscale_factor squared, and its request
  // carries only the image's URL. Declare both, as positive integers. Without
  // them the estimate quotes the top (8K) tier, an upper bound, and warns. A
  // lone value, a value that is not a positive integer, or a size KIE rejects
  // (over 67,108,864 output pixels or 16,384 px per side) fails closed.
  // fal `bytedance/seedream/v5.5/layerize` reads both as the source image's
  // pixels only when `image_size` is omitted or `"auto"`: a product up to
  // 2,610,000 selects $0.03 per returned image and a larger product selects
  // $0.0405. Without both, it quotes $0.0405 as an upper bound and warns; a
  // lone value or a value that is not a positive integer fails closed.
  // MachGen `Gemini-Omni-1.2-Flash` extend prefers both, as positive
  // numbers: the source frame's short side snaps up to 360, 720, 1080 or
  // 2160, and they win over `inputResolution`. A short side above 2160
  // fails closed. The request's `video_config.height` is ignored.
  // Cost-only, like the rest of CostHints: never merged into payload, never
  // canonicalHash'd, never signed.
  inputWidth?: number;
  inputHeight?: number;
  durationSeconds?: number;
  // Declared total length, in seconds, of the request's video INPUTS, for the
  // kie entries that bill (input video duration + output video duration) x
  // unit price: the Wan 3.0, Seedance 2 / 2 Fast / 2 Mini / 2.5 and MiniMax
  // H3 reference-to-video entries, whose `reference_video_urls` clips are
  // URLs and carry no duration in the request, and happyhorse/video-edit,
  // whose required source `video_url` is billed beside the output and
  // defaults to the declared `durationSeconds` when this field is absent.
  // kie `kling-4.0/reference-to-video` reads it as the summed length of its
  // `video_urls` clips and video elements, billing output + max(output,
  // input) seconds.
  // The fal Seedance 2.0 US, 2.5 and 2.5 US reference-to-video entries read
  // it as the summed length of their `video_urls` clips, billed at the
  // output size, and fail closed below 4 s. For fal
  // `bytedance/seedance-2.5/draft/complete` and its US twin, whose requests
  // carry no media, a valid value means the draft had video inputs, and
  // prices the completion with them.
  // Ignored when the payload has no video input; a zero, negative, non-finite
  // or non-numeric value counts as absent, and a reference-video request with
  // no valid value fails closed with a warning that names this field.
  // Fal `xai/grok-imagine-video/extend-video` reads it as the length of its
  // required source `video_url`, billed beside the output, with
  // `inputResolution`. Alibaba `wan2.7-videoedit` reads it as the length of its
  // source video, billed beside the output that keeps that length. Google Flow
  // `v1.videos.upscale` reads it as the source video length (up to 15 s): 720p
  // and 1080p are free up to 10 s then 1 credit/s, 4K is 50 credits on Ultra
  // plans then 5 credits/s, above 15 s fails closed, and without a valid hint
  // the estimate quotes the 15 s upper bound and warns. OpenAI `gpt-live-1.2`
  // reads it as the seconds of the session the caller shared video, billed
  // at 0.02 USD/min beside `durationSeconds` at the active audio rate; absent
  // or 0 prices an audio-only session, and a value above `durationSeconds`
  // fails closed.
  // Cost-only, like the rest of CostHints: never merged into payload, never
  // canonicalHash'd, never signed.
  inputDurationSeconds?: number;
  // The part of durationSeconds a session spent in standby, for Alibaba
  // `qwen-audio-4-live`, which bills standby at its own lower rate:
  // `usage.paused_seconds` of session.closed, where durationSeconds is
  // `usage.seconds`. Absent means none. A negative value or one above
  // durationSeconds fails closed. Cost-only, like the rest of CostHints.
  standbySeconds?: number;
  // The source video's resolution, for fal
  // `xai/grok-imagine-video/extend-video`. The output keeps it, at most 720p,
  // and bills by it, and the request has no resolution field. A larger source
  // declares "720p". Any value but "480p" or "720p" counts as absent, and the
  // estimate fails closed with a warning that names this field. KIE
  // `google/gemini-omni-flash-1-2-extend` reads it the same way, with "360p"
  // or "720p", the two resolutions an extend source can have. MachGen
  // `Gemini-Omni-1.2-Flash` extend reads it as 360p, 720p, 1080p, 2160p or
  // 4k when `inputWidth` and `inputHeight` are absent. KIE
  // `grok-imagine/upscale` reads it as the source of the upscale, "480p" or
  // "720p", beside the target in `input.resolution`. Google Flow
  // `v1.videos.extend` reads it, as "360p" or "720p", when the request sets no
  // `resolution`: the extension keeps the source's, and without either the
  // estimate quotes 720p, the upper bound, and warns. The
  // (string & {}) member keeps autocomplete for the known values while still
  // accepting a runtime-sourced value. Cost-only, like the rest of CostHints:
  // never merged into payload, never canonicalHash'd, never signed.
  inputResolution?: "480p" | "720p" | (string & {});
  // The fixed aspect ratio of a fal Seedance 2.5 draft, for
  // `bytedance/seedance-2.5/draft/complete` and
  // `bytedance/seedance-2.5/us/draft/complete`. A completed draft keeps the
  // draft's duration (`durationSeconds`), aspect ratio and inputs, and its
  // request carries only the `draft_id`, so the output size is not in the
  // request. "auto" or any value outside the six fixed ratios counts as
  // absent, and the estimate fails closed with a warning that names this
  // field. The (string & {}) member keeps autocomplete for the known ratios
  // while still accepting a runtime-sourced value. Cost-only, like the rest
  // of CostHints: never merged into payload, never canonicalHash'd, never
  // signed.
  aspectRatio?:
    | "21:9"
    | "16:9"
    | "4:3"
    | "1:1"
    | "3:4"
    | "9:16"
    | (string & {});
  // Google Flow plan tier that sets the googleflow credit->USD basis: "plus"
  // (Google AI Plus, $0.025/credit), "pro" (Google AI Pro, $0.02), "ultra-99"
  // (Google AI Ultra $99, $0.01) or "ultra" (Google AI Ultra $199, $0.008).
  // Omitted => "pro", byte-for-byte the pre-selector output; it under-estimates
  // a Plus account by a fifth, so a Plus caller passes "plus". The (string & {})
  // member keeps autocomplete for the four known literals while still accepting
  // a runtime-sourced value: an unrecognized tier warns and falls back to
  // "plus", the highest credit value, rather than being a compile error.
  // Cost-only, like the rest of CostHints: never merged into payload, never
  // canonicalHash'd, never signed. A future Gemini list-rate USD source
  // (REQ-004) would land as a second additive field (e.g.
  // googleFlowRateSource) here, non-breaking.
  googleFlowPlan?: "plus" | "pro" | "ultra-99" | "ultra" | (string & {});
  // Billable token counts for models an upstream prices per token while the
  // request body carries neither count. KIE's `google/gemini-2-5-pro-tts` and
  // `google/gemini-3-1-flash-tts` publish exact rates ($0.70 per million input
  // tokens, $14 per million audio-output tokens) but the payload holds only
  // the text and the voice settings. Characters are not tokens and KIE
  // publishes no conversion, so an estimate that guessed one would be
  // invented; both fields are required together for those models and their
  // absence fails closed with a warning rather than quoting a number.
  //
  // On the openai route these are declared usage, typically a response's
  // reported `usage`. `inputTokens` is the TOTAL input, cached and cache-write
  // tokens included (Responses `usage.input_tokens`, Chat Completions
  // `usage.prompt_tokens`); `outputTokens` is the total output, reasoning
  // tokens included (`usage.output_tokens` / `usage.completion_tokens`;
  // never add `reasoning_tokens` on top). Declaring any count switches the
  // openai route from the chars/4 heuristic to declared usage, where every
  // count must be a non-negative integer.
  //
  // Cost-only, like the rest of CostHints: never merged into payload, never
  // canonicalHash'd, never signed.
  inputTokens?: number;
  outputTokens?: number;
  // The subsets of `inputTokens` billed at the cached-input and cache-write
  // rates: OpenAI's `input_tokens_details.cached_tokens` and
  // `input_tokens_details.cache_write_tokens` (Chat Completions:
  // `prompt_tokens_details.*`). They never overlap and never exceed
  // `inputTokens`; the uncached remainder is inputTokens minus both. Required
  // (0 when none) for a model that publishes the matching rate, because
  // GPT-5.6 writes the cache by default and bills writes at 1.25x input.
  // The write count names no retention window. Cost-only.
  cacheReadInputTokens?: number;
  cacheWriteInputTokens?: number;
  // Anthropic: one-hour writes, a subset of the total cacheWriteInputTokens.
  cacheWrite1hInputTokens?: number;
  // Per-modality subsets for a model that prices audio and image tokens apart
  // from text (gpt-realtime-2.1), from a Realtime `response.done` usage:
  // `input_token_details.audio_tokens` / `.image_tokens` (cached included),
  // `input_token_details.cached_tokens_details.audio_tokens` / `.image_tokens`
  // and `output_token_details.audio_tokens`. The totals stay inputTokens,
  // cacheReadInputTokens and outputTokens; text is what remains of each, so
  // no text count is passed. Required (0 when none) for such a model, never
  // estimated from characters, and a positive count on a model without that
  // modality's rate fails closed. Cost-only.
  audioInputTokens?: number;
  imageInputTokens?: number;
  cacheReadAudioInputTokens?: number;
  cacheReadImageInputTokens?: number;
  audioOutputTokens?: number;
  // Image output is a subset of outputTokens, like audio output.
  imageOutputTokens?: number;
  // Video input/output subsets (Google Gemini Omni 1.2 / 1.1 Flash).
  videoInputTokens?: number;
  cacheReadVideoInputTokens?: number;
  videoOutputTokens?: number;
  // The processing tier that billed the request, as the response's
  // `service_tier` reports it ("default" is Standard). It overrides the
  // request's `service_tier`, which can say "auto" or nothing and still run on
  // a project's Fast default. Declared openai usage prices Standard only:
  // absent, "default" or "auto" is Standard, and anything else ("priority",
  // "flex", "batch", ...) fails closed rather than quoting Standard rates.
  // xAI also reads this: default/auto are Standard, priority costs 2x;
  // undocumented tiers (including batch) fail closed. Cost-only.
  // Fireworks: documented Standard/priority rates; Fast/US use router model IDs.
  serviceTier?: string;
  // True when an openai request ran on a regional-processing (data
  // residency) or FedRAMP endpoint, which OpenAI bills at a 10% uplift for
  // eligible models released on or after 2026-03-05. The uplift is not
  // bundled, so declared openai usage fails closed when this is set; the
  // estimator cannot see the endpoint otherwise. Cost-only.
  // xAI: true means US processing (1.1x), documented for Grok 4.6/4.7 only.
  // Other models or non-boolean values fail closed. Cost-only.
  // Fireworks: true only with a documented US router or an inherently US model.
  regionalProcessing?: boolean;
}

// All provider routes are pure-table lookups. Token-billed providers
// approximate input tokens via chars/4 (no upstream tokenizer call).
//
// `endpoint` is an optional discriminator for per-unit providers whose
// pricing is keyed by endpoint rather than by `payload.model` (e.g. Suno,
// where the model field is the audio model version V3_5/.../V5_5 but
// pricing varies per endpoint). When set, it takes precedence over
// payload.model in the pricing lookup. Ignored for token-billed providers.
//
// For `fal` it is optional in the type but required in practice: fal payloads
// carry no model field at all, so the endpoint id ("fal-ai/nano-banana") is the
// only pricing key. Omitting it is not a compile error — it resolves to a zero
// estimate carrying the warning "fal: endpoint or payload.model is required".
// `wavespeed` is the same, keyed by the WaveSpeed model id
// ("alibaba/wan-3.0/text-to-video"), which its payloads never carry either.
export type EstimateRequest =
  | {
      provider:
        | "openai"
        | "anthropic"
        | "s3"
        | "x"
        | "xai"
        | "kimicoding"
        | "zaicoding"
        | "quo"
        | "fireworks"
        | "alibaba"
        | "kie"
        | "elevenlabs"
        | "fal"
        | "google"
        | "googleflow"
        | "machgen"
        | "nunchux"
        | "wavespeed"
        | "agnes"
        | "bach";
      payload: Record<string, unknown>;
      endpoint?: string;
      baseURL?: string;
      costHints?: CostHints;
    }
  | { provider: "free-media-upload" };

export interface CostProvider {
  estimate: (req: EstimateRequest) => CostEstimate;
}

// One HTTP exchange with a provider, as extractActual reads it. A plain data
// shape, so @apicity/cost needs no dependency on @apicity/har:
// entryToProviderExchange there returns this shape structurally.
export interface ProviderExchange {
  provider: string;
  dotPath?: string;
  method: string;
  url: string;
  status: number;
  // null when captured as a placeholder
  requestBody: Record<string, unknown> | null;
  // lower-cased names
  responseHeaders: Record<string, string>;
  // parsed JSON, or the array of SSE data frames
  responseBody: unknown;
  bodyTruncated?: boolean;
  // the response's body failed mid-read, so it holds what arrived
  responseCut?: boolean;
  /** Incomplete stream framing/final usage, or an unparseable JSON response. */
  streamIncomplete?: boolean;
}

export interface ActualUsage {
  // total, cached and cache-write included
  inputTokens?: number;
  // total, reasoning included
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheWriteInputTokens?: number;
  // Anthropic: one-hour writes, a subset of the total cacheWriteInputTokens.
  cacheWrite1hInputTokens?: number;
  reasoningTokens?: number;
  audioInputTokens?: number;
  imageInputTokens?: number;
  // Subsets of cacheReadInputTokens for a modality-priced model. OpenAI
  // Realtime reports them as cached_tokens_details.audio_tokens and
  // .image_tokens, under input_token_details or input_tokens_details. A
  // cached_tokens total of 0 is that split, so both are 0 when the details
  // object is absent. A positive total without the split stays unset.
  cacheReadAudioInputTokens?: number;
  cacheReadImageInputTokens?: number;
  audioOutputTokens?: number;
  imageOutputTokens?: number;
  videoInputTokens?: number;
  cacheReadVideoInputTokens?: number;
  videoOutputTokens?: number;
  characters?: number;
  seconds?: number;
  images?: number;
  // in the provider's own unit (fal header)
  billableUnits?: number;
  credits?: number;
}

// "stated": the provider gave the charge, or a fixed conversion of it.
// "derived": usage times a bundled rate. "usage-only": usage with no rate.
// "none": nothing to read.
export type ActualBasis = "stated" | "derived" | "usage-only" | "none";

export interface CostActual {
  notes?: string[];
  provider: string;
  dotPath: string | null;
  model: string | null;
  usage: ActualUsage;
  // Where each figure came from: "usage.cost_in_usd_ticks",
  // "header:x-fal-billable-units".
  evidence: string[];
  // what was paid: the provider's figure, or a fixed conversion
  statedUsd: number | null;
  // before credits or promotions, when the provider says so
  statedListUsd: number | null;
  // usage x the bundled rate
  derivedUsd: number | null;
  // statedUsd ?? derivedUsd
  usd: number | null;
  basis: ActualBasis;
  // false for a submit that reports no final usage
  settled: boolean;
  rateAsOf: string | null;
  warnings: string[];
  // A charge on top of the usage that no bundled rate prices, in words. A rate
  // solved from such a call would absorb the fee.
  uncoveredCharge?: string;
  // The service tier the response names; a non-standard one bills other rates.
  // Fireworks: documented Standard/priority rates; Fast/US use router model IDs.
  serviceTier?: string;
  // The per-unit rate this exchange's request selected, kept so mergeActuals
  // can price the units a later poll reports: the request is on the submit and
  // the usage on the poll.
  unitRate?: { usd: number; asOf: string | null };
  // MachGen task IDs returned by a multi-task submit (n > 1), so mergeActuals
  // sums one billing receipt per independent child task.
  taskIds?: string[];
  // MachGen task ID on a /tasks/{id} poll or /tasks/{id}/billing receipt.
  taskId?: string;
}

export interface CostComparison {
  estimateUsd: number | null;
  actualUsd: number | null;
  basis: ActualBasis;
  deltaUsd: number | null;
  ratio: number | null;
  verdict: "match" | "over" | "under" | "no-estimate" | "no-actual" | "free";
}

export type EndpointBillingKind =
  | "metered" // bills per unit
  | "free" // documented free call
  | "followup" // poll or result; billed on the submit it follows
  | "subscription" // flat plan, zero marginal USD
  | "accrual" // accrues while running, no per-call amount
  | "unpriced"; // metered with no rate yet; fail-closed default

export interface EndpointBilling {
  provider: string;
  method: string;
  dotPath: string;
  kind: EndpointBillingKind;
  unit?: string;
  // required for every kind but metered
  reason?: string;
  source?: RateSource;
}

// What compareCost reads of an estimate. A CostEstimate fits, and so does one read
// back from a capture's log._apicity.estimate, whose optional fields may be absent.
export interface QuotedEstimate {
  usd: number;
  source?: string;
  warnings?: string[];
  status?: string;
}

export interface EndpointEstimate extends CostEstimate {
  status: "priced" | "zero" | "unavailable";
  billing: EndpointBilling;
  zeroReason?: string;
  // forecast mode only
  range?: { low: number; high: number };
}
