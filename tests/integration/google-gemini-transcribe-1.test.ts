import { readFileSync } from "node:fs";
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

// Gemini Transcribe 1 on Vertex regional generateContent (multi-region "us",
// routed to aiplatform.us.rep.googleapis.com), transcribing the committed
// 5.95 s 16 kHz mono WAV fixture with word timestamps enabled (ac-tmldgw).
const RECORDING_TRANSCRIBE = "google/gemini-transcribe-1";
const RECORDING_NOT_FOUND = "google/gemini-transcribe-1-not-found";
const DEFAULT_PROJECT = "477314613503";
const LOCATION = "us";

const DIALOG_WAV_BASE64 = readFileSync(
  new URL("../fixtures/dialog-16k-mono.wav", import.meta.url)
).toString("base64");

function shouldUseLiveKey(ctx: PollyContext, recordingName: string): boolean {
  if (ctx.mode === "record" || ctx.mode === "passthrough") return true;
  if (ctx.mode === "record-missing") return !recordingExists(recordingName);
  return false;
}

function apiKeyForMode(ctx: PollyContext, recordingName: string): string {
  if (!shouldUseLiveKey(ctx, recordingName)) return "test-key";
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

const NOT_FOUND_REQUEST: GoogleGenerateContentRequest = {
  contents: [
    {
      role: "user",
      parts: [
        {
          inlineData: {
            mimeType: "audio/wav",
            data: "UklGRg==",
          },
        },
      ],
    },
  ],
  generationConfig: {
    audioTranscriptionConfig: {
      mode: "VERBATIM",
      wordTimestamp: true,
    },
  },
};

const TRANSCRIBE_REQUEST: GoogleGenerateContentRequest = {
  contents: [
    {
      role: "user",
      parts: [
        {
          inlineData: {
            mimeType: "audio/wav",
            data: DIALOG_WAV_BASE64,
          },
        },
      ],
    },
  ],
  generationConfig: {
    audioTranscriptionConfig: {
      mode: "VERBATIM",
      wordTimestamp: true,
    },
  },
};

describe("google Gemini Transcribe 1 regional generateContent", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("returns 404 NOT_FOUND for a bogus transcribe model on the us multi-region route", async () => {
    ctx = setupPolly(RECORDING_NOT_FOUND);
    const google = createGoogle({
      apiKey: apiKeyForMode(ctx, RECORDING_NOT_FOUND),
      timeout: 60000,
    });
    expect(
      GoogleGenerateContentRequestSchema.safeParse(NOT_FOUND_REQUEST).success
    ).toBe(true);

    let caught: unknown;
    try {
      await google.v1.projects.locations.publishers.google.models.generateContent(
        projectForMode(ctx, RECORDING_NOT_FOUND),
        LOCATION,
        "gemini-transcribe-1-bogus",
        NOT_FOUND_REQUEST
      );
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("transcribes a WAV fixture on us rep host with word timestamps and prices the audio tokens", async () => {
    ctx = setupPolly(RECORDING_TRANSCRIBE);
    const google = createGoogle({
      apiKey: apiKeyForMode(ctx, RECORDING_TRANSCRIBE),
      timeout: 120000,
    });
    expect(
      GoogleGenerateContentRequestSchema.safeParse(TRANSCRIBE_REQUEST).success
    ).toBe(true);

    const project = projectForMode(ctx, RECORDING_TRANSCRIBE);
    const result =
      await google.v1.projects.locations.publishers.google.models.generateContent(
        project,
        LOCATION,
        "gemini-transcribe-1",
        TRANSCRIBE_REQUEST
      );

    const parts = result.candidates?.[0]?.content?.parts ?? [];
    expect(parts.length).toBeGreaterThan(0);

    const firstPart = parts[0];
    const audioTx = firstPart?.audioTranscription;
    expect(audioTx?.text).toContain("welcome to the meeting");
    expect(audioTx?.languageCode).toBe("en");
    expect(audioTx?.words?.length).toBeGreaterThan(5);
    expect(audioTx?.words?.[0]).toMatchObject({
      word: expect.any(String),
      startOffset: expect.stringMatching(/^\d+\.\d+s$/),
      endOffset: expect.stringMatching(/^\d+\.\d+s$/),
    });

    const transcript = parts
      .map((part) => part.text ?? part.audioTranscription?.text ?? "")
      .join("")
      .trim();
    expect(transcript).toContain("deliverables");

    const usage = result.usageMetadata;
    const inputTokens = usage?.promptTokenCount ?? 0;
    const outputTokens =
      (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
    const promptDetails = usage?.promptTokensDetails;
    const audioInputTokens = Array.isArray(promptDetails)
      ? promptDetails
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
    expect(audioInputTokens).toBeGreaterThan(0);
    expect(outputTokens).toBeGreaterThan(0);

    const estimate = computeEstimate({
      provider: "google",
      endpoint: "gemini-transcribe-1",
      baseURL: `https://aiplatform.${LOCATION}.rep.googleapis.com/v1/projects/${project}/locations/${LOCATION}`,
      payload: TRANSCRIBE_REQUEST as unknown as Record<string, unknown>,
      costHints: {
        inputTokens,
        outputTokens,
        audioInputTokens,
      },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (inputTokens * 1.25 + outputTokens * 7.5) / 1_000_000,
      12
    );
  }, 120000);
});
