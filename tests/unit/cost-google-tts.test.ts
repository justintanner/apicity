import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import {
  computeEstimate,
  extractActual,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  PRICING,
} from "@apicity/cost";
import { entryToProviderExchange, type HarEntry } from "@apicity/har";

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

  it("derives the recorded Gemini 3.8 Flash TTS AUDIO usage in extractActual", () => {
    const harPath = path.resolve(
      __dirname,
      "../recordings/google_2644829574/gemini-3-8-flash-tts_3557858812/recording.har"
    );
    const har = JSON.parse(readFileSync(harPath, "utf8")) as {
      log: { entries: HarEntry[] };
    };
    const [entry] = har.log.entries;
    if (!entry) throw new Error("missing recorded entry");
    const actual = extractActual(
      entryToProviderExchange(entry, { provider: "google" })
    );
    expect(actual.model).toBe("gemini-3.8-flash-tts");
    expect(actual.warnings).toEqual([]);
    expect(actual.uncoveredCharge).toBeUndefined();
    expect(actual.basis).toBe("derived");
    expect(actual.usage.inputTokens).toBe(2);
    expect(actual.usage.outputTokens).toBe(21);
    expect(actual.usage.audioInputTokens).toBe(0);
    expect(actual.usage.audioOutputTokens).toBe(21);
    expect(actual.derivedUsd).toBeCloseTo(0.00019, 12);
    expect(actual.usd).toBeCloseTo(0.00019, 12);
    expect(actual.notes?.join(" ")).toContain("text-input/audio-output");
  });
});
