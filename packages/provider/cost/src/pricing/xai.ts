import type { CostHints } from "../types";
import type { ModelPricing, PerUnitPricing } from "./types";
import { asNumber, asString, coerceSeconds, hintSeconds } from "./helpers";

const source = {
  url: "https://docs.x.ai/developers/pricing.md",
  asOf: "2026-11-04",
};

const textModel = (
  input: number,
  cacheRead: number,
  output: number
): ModelPricing => ({
  kind: "tokens",
  rate: { input, cacheRead, output },
  longContext: {
    // xAI reprices the whole request at >= 200,000 prompt tokens.
    aboveInputTokens: 199_999,
    rate: { input: input * 2, cacheRead: cacheRead * 2, output: output * 2 },
  },
  source,
});

const downloadGiB = (
  _payload: Record<string, unknown>,
  hints?: CostHints
): number | undefined => {
  const bytes = asNumber(hints?.downloadBytes);
  return bytes !== undefined && bytes > 0 ? bytes / 2 ** 30 : undefined;
};

const grok47 = textModel(2.0, 0.5, 6.0);
const grok46 = textModel(2.0, 0.5, 6.0);
const grok45 = textModel(2.0, 0.3, 6.0);
const grok43 = textModel(1.25, 0.2, 2.5);
const grok420Reasoning = textModel(1.25, 0.2, 2.5);
const grok420NonReasoning = textModel(1.25, 0.2, 2.5);
const grokBuild01 = textModel(1.0, 0.2, 2.0);
const grok420MultiAgent = textModel(1.25, 0.2, 2.5);

// Media rates come from the Imagine Pricing table on
// docs.x.ai/developers/pricing (docs.x.ai/developers/models repeats it), which
// publishes video as USD/sec and images as USD/image. In-repo tests cannot
// verify these against upstream — refresh them from the same page and bump
// `asOf` when they change. The rest come from xAI bills: every Imagine
// response carries usage.cost_in_usd_ticks (1 USD = 1e10 ticks), and
// tests/integration/xai-imagine-billing.test.ts pins its recorded bills to
// these estimates.
const mediaSource = {
  url: "https://docs.x.ai/developers/pricing",
  asOf: "2026-10-31",
};

// Video generation bills per second of output. `duration` is a real top-level
// wire field on the generation/extension payloads, so it wins; v1/videos/edits
// has no duration in its schema (the edit inherits the source video's length),
// so callers must declare that length as costHints.durationSeconds — the same
// cost-only channel kie's veo3 entry uses.
const videoSeconds = (
  p: Record<string, unknown>,
  hints?: CostHints
): number | undefined => coerceSeconds(p.duration) ?? hintSeconds(hints);

// An input image bills once per request: the recorded image edits show n,
// quality, output resolution and input size leave that charge unchanged. The
// provider sends the *_file_id fields as file references in `image` and in
// the list field, so they count alike. As on the wire, `image` wins over
// `image_file_id` and the list over its file-id twin.
const inputImageCount =
  (list: string, fileIdList: string) =>
  (p: Record<string, unknown>): number | undefined => {
    const single =
      p.image !== undefined || p.image_file_id !== undefined ? 1 : 0;
    const many = p[list] ?? p[fileIdList];
    if (many === undefined) return single;
    return Array.isArray(many) ? single + many.length : undefined;
  };

const inputImageCharge =
  (perImage: number, list: string, fileIdList: string) =>
  (p: Record<string, unknown>): number | undefined => {
    const count = inputImageCount(list, fileIdList)(p);
    return count === undefined ? undefined : count * perImage;
  };

// A video request also bills each frame it pins as an input image: the first
// frame (`image`), the last frame (`last_frame` or `last_frame_file_id`) and
// each keyframe, beside each reference image. Preset voices add nothing.
// The reference-image charge is measured (PR 565); xAI's cookbook bills match
// the same rate on pinned frames. A 10 s 720p grok-imagine-video-1.5 clip
// with a first frame, 2 keyframes and a last frame cost 1.44 = 10 x 0.14 +
// 4 x 0.01 (docs.x.ai/cookbook/examples/photo-to-time-lapse.md), and 10 s
// from two references and two voices cost 1.42 = 10 x 0.14 + 2 x 0.01
// (docs.x.ai/cookbook/examples/photo-to-talking-character.md).
const videoInputImageCount = (
  p: Record<string, unknown>
): number | undefined => {
  const firstFrameAndReferences = inputImageCount(
    "reference_images",
    "reference_image_file_ids"
  )(p);
  const keyframes =
    p.keyframes === undefined
      ? 0
      : Array.isArray(p.keyframes)
        ? p.keyframes.length
        : undefined;
  if (firstFrameAndReferences === undefined || keyframes === undefined)
    return undefined;
  const lastFrame =
    p.last_frame !== undefined || p.last_frame_file_id !== undefined ? 1 : 0;
  return firstFrameAndReferences + lastFrame + keyframes;
};

// The per-second rate depends on the output resolution, and the page's single
// figure is the 480p rate. Recorded 1 s clips billed 0.07 at 720p on
// grok-imagine-video, 0.14 and 0.25 at 720p and 1080p on 1.5, and 0.03 and
// 0.14 on 1.5-lite. A generation renders at `resolution`, 480p when omitted.
// A request with a source video (an edit or extension) keeps that video's
// resolution, at most 720p, which the payload does not carry, so it prices
// at 480p and warns that the estimate is a floor. A resolution the model has
// no rate for (1080p on grok-imagine-video) fails closed.
const videoResolution = (p: Record<string, unknown>): string | undefined =>
  p.resolution === undefined ? "480p" : asString(p.resolution);

const keepsSourceResolution = (p: Record<string, unknown>): boolean =>
  p.video !== undefined || p.video_file_id !== undefined;

// Each input image bills on top, once per request (see inputImageCharge and
// videoInputImageCount): 0.002 on grok-imagine-video and 0.01 on the 1.5
// models, for each pinned frame and each reference image. A 1 s clip cannot
// tell a per-request charge from a per-second one; fal's cards, which matched
// xAI on every cell checked, bill it per image.
const perSecondVideo = (
  model: string,
  rates: { "480p": number; "720p": number; "1080p"?: number },
  perInputImage: number
): ModelPricing => ({
  kind: "perUnit",
  unit: "seconds",
  units: videoSeconds,
  select: [
    {
      name: "resolution",
      pick: (p) => (keepsSourceResolution(p) ? "480p" : videoResolution(p)),
      required: true,
    },
  ],
  rates,
  extra: (p) => {
    const images = videoInputImageCount(p);
    return images === undefined ? undefined : images * perInputImage;
  },
  // Without units the estimate fails, and evaluatePerUnit would report this
  // warning in place of its costHints.durationSeconds advice.
  warn: (p, hints) =>
    videoSeconds(p, hints) !== undefined && keepsSourceResolution(p)
      ? [
          `xai '${model}': the output keeps the source video's resolution, and a source above 480p bills above the published 480p rate of ${rates["480p"]} USD/s, so this estimate is a floor`,
        ]
      : [],
  source: mediaSource,
});

// Image generation bills per generated image. `n` is the batch size on both
// v1/images/generations and v1/images/edits, and defaults to 1.
const imageCount = (p: Record<string, unknown>): number => asNumber(p.n) ?? 1;

const perGenerationImage = (
  perUnit: number,
  perInputImage: number
): ModelPricing => ({
  kind: "perUnit",
  unit: "generations",
  units: imageCount,
  select: [],
  rates: { "": perUnit },
  extra: inputImageCharge(perInputImage, "images", "image_file_ids"),
  source: mediaSource,
});

// grok-imagine-image-2.0 bills each image at the quality it serves and at its
// resolution. GET https://api.x.ai/v1/image-generation-models lists the grid
// as `pricing` (read 2026-10-31); the pricing page shows only low at 1k.
// `auto`, the default, serves low for a generation and medium for an edit
// (docs.x.ai/developers/model-capabilities/images/generation#quality), and
// 1k is the default resolution; the recorded bills match. The models
// reference calls medium the default, but a generation that omitted quality
// billed the low rate. "high" has no listed price, so it fails closed.
const isImageEdit = (p: Record<string, unknown>): boolean =>
  [p.image, p.images, p.image_file_id, p.image_file_ids].some(
    (source) => source !== undefined
  );

const imageResolution: PerUnitPricing["select"][number] = {
  name: "resolution",
  pick: (p) => (p.resolution === undefined ? "1k" : asString(p.resolution)),
  required: true,
};

const grokImagineImage2LowRates = {
  "low|1k": 0.04,
  "low|1.5k": 0.05,
  "low|2k": 0.06,
};

const grokImagineImage2: PerUnitPricing = {
  kind: "perUnit",
  unit: "generations",
  units: imageCount,
  select: [
    {
      name: "quality",
      pick: (p) =>
        p.quality === undefined || p.quality === "auto"
          ? isImageEdit(p)
            ? "medium"
            : "low"
          : asString(p.quality),
      required: true,
    },
    imageResolution,
  ],
  rates: {
    ...grokImagineImage2LowRates,
    "medium|1k": 0.06,
    "medium|1.5k": 0.07,
    "medium|2k": 0.08,
  },
  extra: inputImageCharge(0.01, "images", "image_file_ids"),
  source: {
    url: "https://docs.x.ai/developers/rest-api-reference/inference/models",
    asOf: "2026-10-31",
  },
};

// xAI retired grok-imagine-image-quality on 2026-11-02
// (docs.x.ai/developers/migration/imagine-image-quality-nov-2). The slug
// still resolves: grok-imagine-image-2.0 serves it with quality `low`, and
// it bills at the 2.0 low rate. So it prices as 2.0 pinned to low, at the
// request's resolution and with the 2.0 input-image charge on an edit. No
// redirected call is recorded.
const grokImagineImageQuality: PerUnitPricing = {
  ...grokImagineImage2,
  select: [
    { name: "quality", pick: () => "low", required: true },
    imageResolution,
  ],
  rates: grokImagineImage2LowRates,
  source: {
    url: "https://docs.x.ai/developers/migration/imagine-image-quality-nov-2",
    asOf: "2026-11-02",
  },
};

export const xai: Record<string, ModelPricing> = {
  "grok-4.20-0309-non-reasoning": grok420NonReasoning,
  "grok-4.20-non-reasoning": grok420NonReasoning,
  "grok-4.20-non-reasoning-latest": grok420NonReasoning,
  "grok-4.20-beta-non-reasoning": grok420NonReasoning,
  "grok-4.20-beta-latest-non-reasoning": grok420NonReasoning,
  "grok-4.20-experimental-beta-0304-non-reasoning": grok420NonReasoning,
  "grok-4.20-experimental-beta-non-reasoning-latest": grok420NonReasoning,
  "grok-4.20-beta-0309-non-reasoning": grok420NonReasoning,
  "grok-4.20-non-reasoning-gv2": grok420NonReasoning,
  "grok-4.20-0309-reasoning": grok420Reasoning,
  "grok-4.20-reasoning-latest": grok420Reasoning,
  "grok-4.20": grok420Reasoning,
  "grok-4.20-reasoning": grok420Reasoning,
  "grok-4.20-0309": grok420Reasoning,
  "grok-4.20-beta-0309-reasoning": grok420Reasoning,
  "grok-4.20-beta": grok420Reasoning,
  "grok-4.20-beta-0309": grok420Reasoning,
  "grok-4.20-beta-latest": grok420Reasoning,
  "grok-4.20-beta-latest-reasoning": grok420Reasoning,
  "grok-4.20-beta-reasoning": grok420Reasoning,
  "grok-4.20-experimental-beta-0304-reasoning": grok420Reasoning,
  "grok-4.20-experimental-beta-0304": grok420Reasoning,
  "grok-4.20-experimental-beta-reasoning-latest": grok420Reasoning,
  "grok-4.20-experimental-beta-latest": grok420Reasoning,
  "grok-4.20-reasoning-gv2": grok420Reasoning,
  "grok-4.20-multi-agent-0309": grok420MultiAgent,
  "grok-4.20-multi-agent": grok420MultiAgent,
  "grok-4.20-multi-agent-latest": grok420MultiAgent,
  "grok-4.20-multi-agent-beta-latest": grok420MultiAgent,
  "grok-4.20-multi-agent-experimental-beta-0304": grok420MultiAgent,
  "grok-4.20-multi-agent-experimental-beta-latest": grok420MultiAgent,
  "grok-4.20-multi-agent-beta-0309": grok420MultiAgent,
  "grok-4.3": grok43,
  "grok-4.3-latest": grok43,
  "grok-4.5": grok45,
  "grok-4.5-latest": grok45,
  "grok-build-latest": grok45,
  "grok-4.6": grok46,
  "grok-4.7": grok47,
  "grok-build-0.1": grokBuild01,
  "grok-code-fast-1": grokBuild01,
  "grok-code-fast": grokBuild01,
  "grok-code-fast-1-0825": grokBuild01,
  // Retired on 2026-05-15: these still resolve, and xAI bills them as grok-4.3.
  // https://docs.x.ai/developers/migration/may-15-retirement.md
  "grok-4": grok43,
  "grok-3": grok43,
  "grok-4-fast": grok43,
  "grok-4-1-fast": grok43,
  "text-to-speech": {
    kind: "perUnit",
    unit: "characters",
    units: (p) => asString(p.text)?.length,
    select: [],
    rates: { "": 15 / 1_000_000 },
    source,
  },
  "speech-to-text": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.1 / 3600 },
    source,
  },
  // Streaming Speech to Text (https://docs.x.ai/developers/pricing.md,
  // read 2026-12-11): $0.20 / hr (0.20 / 3600 USD/s). Redaction (`redact`)
  // adds $0.05 / hr (0.05 / 3600 USD/s) on top of transcription
  // (https://docs.x.ai/developers/model-capabilities/audio/speech-to-text.md).
  "speech-to-text-streaming": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.2 / 3600 },
    extra: (p, hints) => {
      const hasRedact = Array.isArray(p.redact)
        ? p.redact.length > 0
        : typeof p.redact === "string" && p.redact.length > 0;
      if (!hasRedact) return 0;
      const seconds = hintSeconds(hints);
      return seconds === undefined ? undefined : (seconds * 0.05) / 3600;
    },
    source: {
      url: "https://docs.x.ai/developers/pricing.md",
      asOf: "2026-12-11",
    },
  },
  // Speech-to-speech Realtime voice (https://docs.x.ai/developers/pricing.md,
  // read 2026-12-11): $0.08 / min ($4.80 / hr) connected audio plus $0.004 per
  // text input. Connected duration comes from costHints.durationSeconds; text
  // inputs bill on top outside the per-second rate, so the estimate warns that
  // it is a floor.
  "grok-voice-3.0": {
    kind: "perUnit",
    unit: "seconds",
    units: (_p, hints) => hintSeconds(hints),
    select: [],
    rates: { "": 0.08 / 60 },
    warn: (_p, hints) =>
      hintSeconds(hints) !== undefined
        ? [
            "xai 'grok-voice-3.0': prices connected audio at 0.08 USD/min (0.0013333333 USD/s); text inputs bill 0.004 USD each on top, so this estimate is a floor",
          ]
        : [],
    source: {
      url: "https://docs.x.ai/developers/pricing.md",
      asOf: "2026-12-11",
    },
  },
  "collections-search": {
    kind: "perUnit",
    unit: "requests",
    units: () => 1,
    select: [],
    rates: { "": 2.5 / 1000 },
    source,
  },
  "file-download": {
    kind: "perUnit",
    unit: "gib-downloaded",
    units: downloadGiB,
    select: [],
    rates: { "": 0.2 },
    source,
    warn: (p, hints) =>
      downloadGiB(p, hints) === undefined
        ? ["xai: pass costHints.downloadBytes as a positive finite byte count"]
        : [],
  },

  // Grok Imagine video — USD per second of output, by resolution, plus each
  // input image.
  "grok-imagine-video": perSecondVideo(
    "grok-imagine-video",
    { "480p": 0.05, "720p": 0.07 },
    0.002
  ),
  "grok-imagine-video-1.5": perSecondVideo(
    "grok-imagine-video-1.5",
    { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    0.01
  ),
  // The provider exports the preview id (XAI_GROK_IMAGINE_VIDEO_1_5_PREVIEW in
  // packages/provider/xai/src/zod.ts); docs list only the released "1.5" id.
  // Same rate, registered so preview payloads price instead of missing.
  "grok-imagine-video-1.5-preview": perSecondVideo(
    "grok-imagine-video-1.5-preview",
    { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    0.01
  ),
  "grok-imagine-video-1.5-lite": perSecondVideo(
    "grok-imagine-video-1.5-lite",
    { "480p": 0.02, "720p": 0.03, "1080p": 0.14 },
    0.01
  ),

  // Grok Imagine image — USD per generated image. `units` follows `n`, so a
  // batch request scales linearly. A recorded edit of two inputs billed
  // 0.024: 0.02 for the image and 0.002 for each input.
  "grok-imagine-image": perGenerationImage(0.02, 0.002),
  "grok-imagine-image-quality": grokImagineImageQuality,
  "grok-imagine-image-2.0": grokImagineImage2,
};
