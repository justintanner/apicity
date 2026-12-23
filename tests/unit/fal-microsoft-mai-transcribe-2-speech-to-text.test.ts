import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalMicrosoftMaiTranscribe2SpeechToTextParsedRequest,
  type FalMicrosoftMaiTranscribe2SpeechToTextRequest,
  type FalMicrosoftMaiTranscribe2SpeechToTextRequestInput,
} from "@apicity/fal";
import {
  FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-23
// (MaiTranscribe2SpeechToTextInput, ac-uoee72).
const endpoint = "microsoft/mai-transcribe-2/speech-to-text";
const recorded = {
  audio_url:
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/dialog.mp3",
} satisfies FalMicrosoftMaiTranscribe2SpeechToTextRequest;

describe("Microsoft MAI-Transcribe-2 speech-to-text contract", () => {
  it("mounts the leaf under microsoft.maiTranscribe2 beside its siblings", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { microsoft } = provider.run;
    expect(Object.keys(microsoft).sort()).toEqual([
      "maiImage2p5Pro",
      "maiImage2p7",
      "maiTranscribe2",
    ]);
    expect(Object.keys(microsoft.maiTranscribe2)).toEqual(["speechToText"]);
    expect(microsoft.maiTranscribe2.speechToText).toBe(
      provider.post.run.microsoft.maiTranscribe2.speechToText
    );
    expect(microsoft.maiTranscribe2.speechToText.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalMicrosoftMaiTranscribe2SpeechToTextRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalMicrosoftMaiTranscribe2SpeechToTextRequestInput>().toEqualTypeOf<FalMicrosoftMaiTranscribe2SpeechToTextRequest>();
    expectTypeOf<FalMicrosoftMaiTranscribe2SpeechToTextParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("requires audio_url and applies the documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ audio_url: null }).success).toBe(false);
    expect(schema.parse(recorded)).toEqual({
      audio_url: recorded.audio_url,
      diarize: false,
      timestamps: "segment",
      transcription_style: "verbatim",
      keyterms: [],
    });
    expect(Object.keys(schema.shape)).toEqual([
      "audio_url",
      "language",
      "diarize",
      "timestamps",
      "transcription_style",
      "keyterms",
    ]);
  });

  it("accepts the live enums and bounds and rejects invalid values", () => {
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;
    for (const body of [
      { language: null },
      { language: "en" },
      { language: "yue" },
      { language: "zh" },
      { diarize: true },
      { timestamps: "none" },
      { timestamps: "segment" },
      { timestamps: "word" },
      { transcription_style: "verbatim" },
      { transcription_style: "clean" },
      { keyterms: ["fal", "MAI-Transcribe"] },
      { keyterms: Array.from({ length: 200 }, (_, i) => `term-${i}`) },
    ])
      expect(accepts(body), JSON.stringify(body)).toBe(true);
    for (const body of [
      { language: "en-US" },
      { language: "xx" },
      { diarize: "true" },
      { timestamps: "sentence" },
      { transcription_style: "raw" },
      { keyterms: Array.from({ length: 201 }, (_, i) => `term-${i}`) },
      { keyterms: [123] },
    ])
      expect(accepts(body), JSON.stringify(body)).toBe(false);
  });
});

describe("Microsoft MAI-Transcribe-2 speech-to-text pricing", () => {
  const estimate = (durationSeconds?: number) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload: recorded,
      ...(durationSeconds !== undefined
        ? { costHints: { durationSeconds } }
        : {}),
    });

  it("prices input audio at $0.10 per hour billed per second", () => {
    const oneHour = estimate(3600);
    expect(oneHour.warnings).toEqual([]);
    expect(oneHour.usd).toBeCloseTo(0.1, 10);
    expect(oneHour.breakdown).toEqual({
      units: 3600,
      unit: "seconds",
      perUnitUsd: 0.1 / 3600,
    });

    // Recorded dialog.mp3 (5.95 s) billed x-fal-billable-units 0.0002 ($0.0002,
    // matching $0.0001653 rounded to $0.0001).
    const dialog = estimate(5.95);
    expect(dialog.warnings).toEqual([]);
    expect(dialog.usd).toBeCloseTo((5.95 * 0.1) / 3600, 10);
  });

  it("fails closed when costHints.durationSeconds is omitted", () => {
    const missing = estimate();
    expect(missing.usd).toBe(0);
    expect(missing.warnings.length).toBeGreaterThan(0);
  });

  it("carries the card source, slug and display name", () => {
    expect(falPricing[endpoint]?.source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-23",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("maitranscribe2");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("MAI-Transcribe-2");
  });
});
