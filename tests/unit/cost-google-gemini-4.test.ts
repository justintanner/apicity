import { describe, it, expect } from "vitest";
import {
  computeEstimate,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  PRICING,
} from "@apicity/cost";
import { GOOGLE_INTERACTION_MODELS } from "@apicity/google";

// Vertex AI pricing (https://cloud.google.com/vertex-ai/generative-ai/pricing),
// Gemini 4, Standard PayGo, global, read 2026-12-13 (ac-5sbh2r). Argon's and
// Carbon's introductory $2 / $0.10 / $10 ended 2026-11-30; from 2026-12-01
// both bill the Cyber Permissive rate.
const GEMINI_4_RATES: ReadonlyArray<
  readonly [model: string, input: number, cacheRead: number, output: number]
> = [
  ["gemini-4-neon", 3, 0.15, 15],
  ["gemini-4-hydrogen", 1.5, 0.075, 7.5],
  ["gemini-4-carbon", 4, 0.2, 20],
  ["gemini-4-carbon-cyber-permissive", 4, 0.2, 20],
  ["gemini-4-argon", 4, 0.2, 20],
  ["gemini-4-argon-cyber-permissive", 4, 0.2, 20],
];

describe("cost: Vertex Gemini 4 standard rates", () => {
  it.each(GEMINI_4_RATES)(
    "prices %s at $%s in / $%s cache read / $%s out per 1M",
    (model, input, cacheRead, output) => {
      const inputTokens = 1_000_000;
      const cacheReadInputTokens = 200_000;
      const outputTokens = 100_000;
      const estimate = computeEstimate({
        provider: "google",
        endpoint: model,
        payload: { model },
        costHints: { inputTokens, cacheReadInputTokens, outputTokens },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(
        ((inputTokens - cacheReadInputTokens) * input +
          cacheReadInputTokens * cacheRead +
          outputTokens * output) /
          1_000_000,
        9
      );
      const entry = PRICING.google[model];
      expect(entry.source.asOf).toBe("2026-12-13");
    }
  );

  it("no longer quotes Argon at its expired introductory rate", () => {
    const estimate = computeEstimate({
      provider: "google",
      endpoint: "gemini-4-argon",
      payload: { model: "gemini-4-argon" },
      costHints: {
        inputTokens: 1_000_000,
        cacheReadInputTokens: 0,
        outputTokens: 1_000_000,
      },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(24, 9);
    expect(estimate.usd).not.toBeCloseTo(12, 9);
  });

  it("prices every Gemini 4 model the Interactions API lists", () => {
    const gemini4 = GOOGLE_INTERACTION_MODELS.filter((m) =>
      m.startsWith("gemini-4-")
    );
    for (const model of gemini4) {
      expect(PRICING.google[model], model).toBeDefined();
      expect(
        (MODEL_SLUGS.google as Record<string, string>)[model],
        model
      ).toBeDefined();
      expect(
        (MODEL_DISPLAY.google as Record<string, string>)[model],
        model
      ).toBeDefined();
    }
  });
});
