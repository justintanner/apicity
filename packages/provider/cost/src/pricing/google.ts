import type { ModelPricing, PerUnitPricing, TokenPricing } from "./types";

const source = {
  url: "https://cloud.google.com/vertex-ai/generative-ai/pricing",
  asOf: "2026-11-04",
};
const veoSource = {
  url: "https://cloud.google.com/vertex-ai/generative-ai/pricing",
  asOf: "2026-12-09",
};

function veoParams(
  payload: Record<string, unknown>
): Record<string, unknown> | undefined {
  const params = payload.parameters;
  return params && typeof params === "object" && !Array.isArray(params)
    ? (params as Record<string, unknown>)
    : undefined;
}

function veoSeconds(payload: Record<string, unknown>): number | undefined {
  const params = veoParams(payload);
  const rawDuration = params?.durationSeconds ?? payload.durationSeconds;
  const duration = rawDuration === undefined ? 8 : Number(rawDuration);
  if (!Number.isFinite(duration) || duration <= 0) return undefined;
  const rawCount = params?.sampleCount ?? payload.sampleCount;
  const count = rawCount === undefined ? 1 : Number(rawCount);
  if (!Number.isFinite(count) || count <= 0) return undefined;
  return duration * count;
}

function veoPerSecond(
  rates: Record<string, number>,
  opts?: { hasAudioToggle?: boolean }
): PerUnitPricing {
  const hasAudioToggle = opts?.hasAudioToggle ?? true;
  return {
    kind: "perUnit",
    unit: "seconds",
    units: veoSeconds,
    select: [
      {
        name: "resolution",
        pick: (payload) => {
          const raw = veoParams(payload)?.resolution ?? payload.resolution;
          if (raw === undefined) return "720p";
          return typeof raw === "string" ? raw.toLowerCase() : undefined;
        },
      },
      ...(hasAudioToggle
        ? [
            {
              name: "generateAudio",
              pick: (payload: Record<string, unknown>) => {
                const raw =
                  veoParams(payload)?.generateAudio ?? payload.generateAudio;
                if (raw === undefined) return "audio";
                return raw === false ? "video" : "audio";
              },
            },
          ]
        : []),
    ],
    rates,
    source: veoSource,
  };
}
const tokens = (
  input: number,
  output: number,
  cacheRead?: number
): TokenPricing => ({
  kind: "tokens",
  rate: { input, output, ...(cacheRead === undefined ? {} : { cacheRead }) },
  source,
});
// Standard, global, text input/output. Other modalities fail closed in the route.
// Dated snapshot: Flash 3.6–3.8 introductory rates end 2026-12-31. No
// wall-clock-dependent estimates.
//
// Gemini 4, Standard PayGo, global, read 2026-12-13: $/1M input (text, image,
// video, audio), cache read, text output (response and reasoning). Argon and
// Carbon left their introductory $2 / $0.10 / $10 on 2026-11-30 and bill the
// Cyber Permissive rate, $4 / $0.20 / $20, from 2026-12-01. Hydrogen is
// $1.50 / $0.075 / $7.50; its $1.875 cache-write rate takes effect 2027-01-12
// and is not bundled (Hydrogen caches implicitly until then).
const gemini4 = (
  input: number,
  output: number,
  cacheRead: number
): TokenPricing => ({
  kind: "tokens",
  rate: { input, output, cacheRead },
  source: { url: source.url, asOf: "2026-12-13" },
});
export const google: Record<string, ModelPricing> = {
  // Standard PayGo, global: $3.00/1M input (text, image, video, audio),
  // $0.15/1M cache read, $15.00/1M text output (response and reasoning), at
  // every thinking level including XHIGH. Neon caches implicitly only; the
  // $3.75/1M cache-write rate takes effect 2027-01-12. Read 2026-12-13.
  "gemini-4-neon": {
    kind: "tokens",
    rate: { input: 3, output: 15, cacheRead: 0.15 },
    source: { url: source.url, asOf: "2026-12-13" },
  },
  "gemini-4-hydrogen": gemini4(1.5, 7.5, 0.075),
  "gemini-4-carbon": gemini4(4, 20, 0.2),
  "gemini-4-carbon-cyber-permissive": gemini4(4, 20, 0.2),
  "gemini-4-argon": gemini4(4, 20, 0.2),
  "gemini-4-argon-cyber-permissive": gemini4(4, 20, 0.2),
  "gemini-3.8-flash": tokens(0.75, 3.75, 0.075),
  "gemini-3.8-flash-cyber": tokens(1.5, 7.5, 0.15),
  "gemini-3.7-flash": tokens(0.75, 3.75, 0.075),
  "gemini-3.6-flash": tokens(0.75, 3.75, 0.075),
  "gemini-3.5-flash": tokens(1.5, 9, 0.15),
  "gemini-3.5-flash-lite": tokens(0.3, 2.5, 0.03),
  "gemini-3.1-flash-lite": tokens(0.25, 1.5, 0.025),
  "gemini-3.1-pro-preview": {
    ...tokens(2, 12, 0.2),
    longContext: {
      aboveInputTokens: 200000,
      rate: { input: 4, output: 18, cacheRead: 0.4 },
    },
  },
  "gemini-2.5-pro": {
    ...tokens(1.25, 10, 0.125),
    longContext: {
      aboveInputTokens: 200000,
      rate: { input: 2.5, output: 15, cacheRead: 0.25 },
    },
  },
  "gemini-2.5-flash": tokens(0.3, 2.5, 0.03),
  "gemini-2.5-flash-lite": tokens(0.1, 0.4, 0.01),
  "gemini-2.0-flash": tokens(0.15, 0.6),
  "gemini-2.0-flash-lite": tokens(0.075, 0.3),
  "gemini-omni-flash": tokens(1.5, 9),
  "gemini-omni-1.1-flash": tokens(1.5, 9),
  // Vertex Interactions API (global-only): $1.50/1M input (text, image, video,
  // audio), $9.00/1M text/reasoning output, and $12.00/1M (1.2) or $17.50/1M
  // (1.1 preview) video output (1,931 / 5,792 / 8,688 / 17,376 video tokens/s
  // at 360p / 720p / 1080p / 4k). Read 2026-11-22.
  "gemini-omni-1.2-flash": {
    kind: "tokens",
    rate: { input: 1.5, output: 9 },
    modalityRates: {
      image: { input: 1.5 },
      audio: { input: 1.5 },
      video: { input: 1.5, output: 12 },
    },
    source: {
      url: "https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing",
      asOf: "2026-11-22",
    },
  },
  "gemini-omni-1.1-flash-preview": {
    kind: "tokens",
    rate: { input: 1.5, output: 9 },
    modalityRates: {
      image: { input: 1.5 },
      audio: { input: 1.5 },
      video: { input: 1.5, output: 17.5 },
    },
    source: {
      url: "https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing",
      asOf: "2026-11-22",
    },
  },
  "gemini-nano-banana-2.1": {
    kind: "tokens",
    rate: { input: 1.5, output: 7.5, cacheRead: 0.15 },
    modalityRates: {
      image: { input: 1.5, cacheRead: 0.15, output: 30 },
    },
    source: {
      url: source.url,
      asOf: "2026-11-21",
    },
  },
  // Vertex AI Veo per-second video generation rates, read 2026-12-09.
  // Default durationSeconds is 8, resolution 720p, generateAudio true (Veo 3/3.1).
  "veo-3.1-generate-001": veoPerSecond({
    "720p|audio": 0.4,
    "1080p|audio": 0.4,
    "4k|audio": 0.6,
    "720p|video": 0.2,
    "1080p|video": 0.2,
    "4k|video": 0.4,
  }),
  "veo-3.1-fast-generate-001": veoPerSecond({
    "720p|audio": 0.1,
    "1080p|audio": 0.12,
    "4k|audio": 0.3,
    "720p|video": 0.08,
    "1080p|video": 0.1,
    "4k|video": 0.25,
  }),
  "veo-3.1-lite-generate-001": veoPerSecond({
    "720p|audio": 0.05,
    "1080p|audio": 0.08,
    "720p|video": 0.03,
    "1080p|video": 0.05,
  }),
  "veo-3.0-generate-001": veoPerSecond({
    "720p|audio": 0.4,
    "1080p|audio": 0.4,
    "720p|video": 0.2,
    "1080p|video": 0.2,
  }),
  "veo-3.0-fast-generate-001": veoPerSecond({
    "720p|audio": 0.1,
    "1080p|audio": 0.12,
    "720p|video": 0.08,
    "1080p|video": 0.1,
  }),
  "veo-2.0-generate-001": veoPerSecond(
    {
      "720p": 0.5,
    },
    { hasAudioToggle: false }
  ),
  // Gemini 3.8 Flash TTS on generateContent (responseModalities ["AUDIO"]):
  // $0.50/1M text input and $9.00/1M audio output tokens. These are
  // PROMOTIONAL rates that end 2026-12-31: from 2027-01-01 the page lists
  // $1.00 / $18.00 (the promotion is 50% credits back on net spend), and
  // this dated snapshot does not switch on the wall clock. The model takes
  // text only, so the audio input rate is never charged; it repeats the text
  // input rate because a modality rate needs one. Read 2026-12-11 and again
  // 2026-12-13.
  "gemini-3.8-flash-tts": {
    kind: "tokens",
    rate: { input: 0.5, output: 9 },
    modalityRates: {
      audio: { input: 0.5, output: 9 },
    },
    source: { url: source.url, asOf: "2026-12-11" },
  },
  // Gemini Transcribe 1 on Vertex regional generateContent (multi-regions
  // "us" and "eu"): $1.25/1M audio input and $7.50/1M text output tokens
  // (~25 audio tokens per second). The Vertex pricing pages checked on
  // 2026-12-13 have no row for this id (listing only Gemini 3.5 Transcribe);
  // the rate is the Gemini API list price. usageMetadata states the billed
  // token counts by modality.
  "gemini-transcribe-1": {
    kind: "tokens",
    rate: { input: 1.25, output: 7.5 },
    modalityRates: {
      audio: { input: 1.25 },
    },
    source: {
      url: "https://aistudio.google.com/docs/pricing",
      asOf: "2026-12-13",
    },
  },
  // Gemini Transcribe Live 1 over the Live API WebSocket (us, eu): $2.50/1M
  // audio input and $15.00/1M text output tokens (25 audio tokens per second;
  // effective blended $0.006375/audio-minute). Only final committed tokens are
  // billed; usageMetadata states the billed token counts by modality. The
  // Vertex pricing page now lists this row directly (same numbers as the
  // Gemini API list price). Read 2026-12-18.
  "gemini-transcribe-live-1": {
    kind: "tokens",
    rate: { input: 2.5, output: 15 },
    modalityRates: {
      audio: { input: 2.5 },
    },
    source: {
      url: source.url,
      asOf: "2026-12-18",
    },
  },
  // Gemini 3.5 Transcribe Live over the Live API WebSocket (global, us, eu):
  // $3.50/1M audio input and $21.00/1M text output tokens (25 audio tokens per
  // second; effective blended $0.008925/audio-minute). Only final committed
  // tokens are billed; usageMetadata states the billed token counts by
  // modality. Read 2026-12-18.
  "gemini-3.5-transcribe-live": {
    kind: "tokens",
    rate: { input: 3.5, output: 21 },
    modalityRates: {
      audio: { input: 3.5 },
    },
    source: {
      url: source.url,
      asOf: "2026-12-18",
    },
  },
  // Gemini 3.8 Live over the Live API WebSocket (Non-global only: us, eu,
  // us-central1, asia-south1): $0.75/1M text, $1.00/1M image or video and
  // $3.00/1M audio input; $4.50/1M text output (response and reasoning, so
  // usageMetadata.thoughtsTokenCount bills here), $12.00/1M audio output and
  // $1.00/1M avatar video output. Read 2026-12-11 and again 2026-12-13.
  "gemini-3.8-live": {
    kind: "tokens",
    rate: { input: 0.75, output: 4.5 },
    modalityRates: {
      audio: { input: 3, output: 12 },
      image: { input: 1 },
      video: { input: 1, output: 1 },
    },
    source: {
      url: "https://cloud.google.com/model-garden/pricing",
      asOf: "2026-12-11",
    },
  },
  // Vertex Interactions API (global-only, stateless store: false): full-song
  // music generation from text or image prompts, $0.08 per song whatever its
  // length. Read 2026-12-24.
  "lyria-3-pro-preview": {
    kind: "perUnit",
    unit: "generations",
    units: () => 1,
    select: [],
    rates: { "": 0.08 },
    source: {
      url: "https://cloud.google.com/vertex-ai/generative-ai/pricing",
      asOf: "2026-12-24",
    },
  },
  // Same token rates as Nano Banana 2.1; 1K/2K/4K/8K outputs consume
  // 1,120/1,680/3,780/11,340 image tokens. Read 2026-12-09.
  "gemini-nano-banana-3": {
    kind: "tokens",
    rate: { input: 1.5, output: 7.5, cacheRead: 0.15 },
    modalityRates: {
      image: { input: 1.5, cacheRead: 0.15, output: 30 },
    },
    source: {
      url: "https://cloud.google.com/model-garden/pricing",
      asOf: "2026-12-09",
    },
  },
};

// Models served on Vertex multi-region rep hosts
// (`aiplatform.{us,eu}.rep.googleapis.com`), where the bundled rates carry no
// regional surcharge (`gemini-3.5-transcribe-live` is also served on `global`;
// the other entries return 404 on `global`).
export const GOOGLE_MULTI_REGION_MODELS: Readonly<
  Record<string, readonly ("us" | "eu")[]>
> = {
  "gemini-transcribe-1": ["us", "eu"],
  "gemini-transcribe-live-1": ["us", "eu"],
  "gemini-3.5-transcribe-live": ["us", "eu"],
  "gemini-3.8-live": ["us", "eu"],
};
