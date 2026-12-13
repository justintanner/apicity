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

const RECORDING_NAME = "google/gemini-4-neon-xhigh";

function shouldUseLiveKey(ctx: PollyContext): boolean {
  if (ctx.mode === "record" || ctx.mode === "passthrough") return true;
  if (ctx.mode === "record-missing") return !recordingExists(RECORDING_NAME);
  return false;
}

function apiKeyForMode(ctx: PollyContext): string {
  if (!shouldUseLiveKey(ctx)) return "test-key";
  const key = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GOOGLE_API_KEY is required to record Google HARs");
  }
  return key;
}

describe("google generateContent: gemini-4-neon", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("thinks at XHIGH and prices the usage at the Neon rate", async () => {
    ctx = setupPolly(RECORDING_NAME);
    const google = createGoogle({
      apiKey: apiKeyForMode(ctx),
      timeout: 180000,
    });

    const request: GoogleGenerateContentRequest = {
      contents: [
        {
          role: "user",
          parts: [{ text: "What is 17 * 23? Reply with the number only." }],
        },
      ],
      generationConfig: {
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: "XHIGH" },
      },
    };
    expect(GoogleGenerateContentRequestSchema.safeParse(request).success).toBe(
      true
    );

    const result = await google.v1.publishers.google.models.generateContent(
      "gemini-4-neon",
      request
    );

    const text = result.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought && typeof part.text === "string")
      .map((part) => part.text)
      .join("");
    expect(text).toContain("391");

    const usage = result.usageMetadata;
    const inputTokens = usage?.promptTokenCount ?? 0;
    const outputTokens =
      (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
    expect(inputTokens).toBeGreaterThan(0);
    expect(usage?.thoughtsTokenCount).toBeGreaterThan(0);

    const estimate = computeEstimate({
      provider: "google",
      endpoint: "gemini-4-neon",
      payload: request as unknown as Record<string, unknown>,
      costHints: {
        inputTokens,
        outputTokens,
        cacheReadInputTokens: usage?.cachedContentTokenCount ?? 0,
      },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (inputTokens * 3 + outputTokens * 15) / 1_000_000,
      12
    );
  }, 180000);
});
