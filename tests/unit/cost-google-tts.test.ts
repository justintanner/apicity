import { describe, it, expect } from "vitest";
import {
  computeEstimate,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  PRICING,
} from "@apicity/cost";

// Vertex AI pricing (https://cloud.google.com/vertex-ai/generative-ai/pricing),
// Gemini 3.8 Flash TTS, read 2026-12-11 and 2026-12-13 (ac-xlh5x3):
// $0.50/1M text input and $9.00/1M audio output tokens through 2026-12-31,
// a promotion; $1.00 / $18.00 from 2027-01-01.
const payload = {
  contents: [{ role: "user", parts: [{ text: "Hello." }] }],
  generationConfig: {
    responseModalities: ["AUDIO"],
    speechConfig: { voiceConfig: { voice: "Kore" } },
  },
};

describe("cost: Vertex Gemini 3.8 Flash TTS", () => {
  it("prices text input and audio output at the promotional rates", () => {
    const estimate = computeEstimate({
      provider: "google",
      endpoint: "gemini-3.8-flash-tts",
      payload,
      costHints: {
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        audioInputTokens: 0,
        audioOutputTokens: 1_000_000,
      },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(0.5 + 9, 9);
    expect(estimate.notes?.join(" ")).toContain("text-input/audio-output");
    expect(PRICING.google["gemini-3.8-flash-tts"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.5, output: 9 },
      modalityRates: { audio: { output: 9 } },
      source: { asOf: "2026-12-11" },
    });
  });

  it("asks for the audio output count instead of guessing it", () => {
    const estimate = computeEstimate({
      provider: "google",
      endpoint: "gemini-3.8-flash-tts",
      payload,
      costHints: { inputTokens: 2, outputTokens: 21 },
    });
    // An unpriced estimate is usd 0 with the reason in warnings.
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings.join(" ")).toContain(
      "costHints.audioOutputTokens"
    );
  });

  it("shares the kie slug and display name", () => {
    expect(MODEL_SLUGS.google["gemini-3.8-flash-tts"]).toBe(
      MODEL_SLUGS.kie["google/gemini-3-8-flash-tts"]
    );
    expect(MODEL_DISPLAY.google["gemini-3.8-flash-tts"]).toBe(
      "Gemini 3.8 Flash TTS"
    );
  });
});
