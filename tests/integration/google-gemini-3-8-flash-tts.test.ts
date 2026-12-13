import { describe, it, expect, afterEach } from "vitest";
import {
  recordingExists,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";
import {
  createGoogle,
  GoogleGenerateContentRequestSchema,
  type GoogleGenerateContentRequest,
} from "@apicity/google";
import { computeEstimate } from "@apicity/cost";

// Gemini 3.8 Flash TTS on the Vertex global generateContent route, with the
// request the Vertex model page's REST sample sends: responseModalities
// ["AUDIO"] and speechConfig.voiceConfig.voice (ac-xlh5x3).
const RECORDING_SPEECH = "google/gemini-3-8-flash-tts";
const RECORDING_NOT_FOUND = "google/gemini-3-8-flash-tts-not-found";
const DEFAULT_PROJECT = "477314613503";

function shouldUseLiveKey(ctx: PollyContext, recordingName: string): boolean {
  if (ctx.mode === "record" || ctx.mode === "passthrough") return true;
  if (ctx.mode === "record-missing") return !recordingExists(recordingName);
  return false;
}

function apiKeyForMode(ctx: PollyContext, recordingName: string): string {
  if (!shouldUseLiveKey(ctx, recordingName)) return "test-key";
  // Vertex global route only: GOOGLE_API_KEY, never the Gemini API key.
  const key = process.env.GOOGLE_API_KEY;
  if (!key) {
    throw new Error("GOOGLE_API_KEY is required to record Google HARs");
  }
  return key;
}

function projectForMode(ctx: PollyContext, recordingName: string): string {
  if (!shouldUseLiveKey(ctx, recordingName)) return DEFAULT_PROJECT;
  return process.env.GOOGLE_CLOUD_PROJECT ?? DEFAULT_PROJECT;
}

const REQUEST: GoogleGenerateContentRequest = {
  contents: [{ role: "user", parts: [{ text: "Hello." }] }],
  generationConfig: {
    responseModalities: ["AUDIO"],
    speechConfig: { voiceConfig: { voice: "Kore" } },
  },
};

describe("google Gemini 3.8 Flash TTS global generateContent", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("returns 404 NOT_FOUND for a bogus TTS model on the global project route", async () => {
    ctx = setupPolly(RECORDING_NOT_FOUND);
    const google = createGoogle({
      apiKey: apiKeyForMode(ctx, RECORDING_NOT_FOUND),
      timeout: 60000,
    });

    let caught: unknown;
    try {
      await google.v1.projects.locations.global.publishers.google.models.generateContent(
        projectForMode(ctx, RECORDING_NOT_FOUND),
        "gemini-3.8-flash-tts-bogus",
        REQUEST
      );
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("speaks a one-word prompt in a prebuilt voice and prices the audio tokens", async () => {
    ctx = setupPolly(RECORDING_SPEECH);
    const google = createGoogle({
      apiKey: apiKeyForMode(ctx, RECORDING_SPEECH),
      timeout: 120000,
    });
    expect(GoogleGenerateContentRequestSchema.safeParse(REQUEST).success).toBe(
      true
    );

    const result =
      await google.v1.projects.locations.global.publishers.google.models.generateContent(
        projectForMode(ctx, RECORDING_SPEECH),
        "gemini-3.8-flash-tts",
        REQUEST
      );

    const audio = result.candidates?.[0]?.content?.parts?.find(
      (part) => part.inlineData !== undefined
    )?.inlineData;
    expect(audio?.mimeType).toMatch(/^audio\//);
    expect(audio?.data.length).toBeGreaterThan(1000);

    const usage = result.usageMetadata;
    const inputTokens = usage?.promptTokenCount ?? 0;
    const outputTokens =
      (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
    const details = usage?.candidatesTokensDetails;
    const audioOutputTokens = Array.isArray(details)
      ? details
          .filter(
            (item: { modality?: string; tokenCount?: number }) =>
              item.modality === "AUDIO"
          )
          .reduce(
            (sum: number, item: { tokenCount?: number }) =>
              sum + (item.tokenCount ?? 0),
            0
          )
      : 0;
    expect(inputTokens).toBeGreaterThan(0);
    expect(audioOutputTokens).toBeGreaterThan(0);

    const estimate = computeEstimate({
      provider: "google",
      endpoint: "gemini-3.8-flash-tts",
      payload: REQUEST as unknown as Record<string, unknown>,
      costHints: {
        inputTokens,
        outputTokens,
        audioInputTokens: 0,
        audioOutputTokens,
      },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (inputTokens * 0.5 + outputTokens * 9) / 1_000_000,
      12
    );
  }, 120000);
});
