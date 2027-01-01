import { describe, expect, it } from "vitest";
import { z } from "zod";
import { classifyEndpoint, estimateEndpoint, PRICING } from "@apicity/cost";
import {
  createWaveSpeed,
  WaveSpeedAlibabaQwenAudio4TtsRequestSchema,
} from "@apicity/wavespeed";
import evidence from "../fixtures/wavespeed-evidence/alibaba-qwen-audio-4-tts-2026-12-31.json";

const { schema } = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.qwenAudio4
  .tts;
const dotPath = "api.v3.alibaba.qwenAudio4.tts";

const estimate = (payload: Record<string, unknown>) =>
  estimateEndpoint({ provider: "wavespeed", method: "POST", dotPath, payload });

function expand(input: { repeat?: string; count?: number; text?: string }) {
  return input.repeat !== undefined && input.count !== undefined
    ? { text: input.repeat.repeat(input.count) }
    : input;
}

describe("WaveSpeed Qwen Audio 4 TTS", () => {
  it("matches the catalog and leaves all defaults to WaveSpeed", () => {
    const catalog = evidence.request_schema;
    const fields = catalog.properties;
    expect(schema).toBe(WaveSpeedAlibabaQwenAudio4TtsRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        text: {
          minLength: fields.text.minLength,
          maxLength: fields.text.maxLength,
        },
        voice: { enum: fields.voice.enum },
        instruction: { type: "string" },
        language_hints: {
          maxItems: fields.language_hints.maxItems,
          items: { type: "string" },
        },
        duration: { minimum: 0, maximum: 60, multipleOf: fields.duration.step },
        speed: { minimum: 0.5, maximum: 2 },
        pitch: { minimum: 0.5, maximum: 2 },
        volume: { type: "integer", minimum: 0, maximum: 100 },
        format: { enum: fields.format.enum },
        sample_rate: { enum: fields.sample_rate.enum },
      },
    });
    expect(schema.shape.voice.description).toContain(fields.voice.default);
    expect(schema.parse({ text: "Hello" })).toEqual({ text: "Hello" });
  });

  it("allows long instructions and natural pacing", () => {
    const body = { text: "Hi", instruction: "a".repeat(101), duration: 0 };
    expect(schema.parse(body)).toEqual(body);
  });

  it("enforces preset voices even when the quote service ignores voice", () => {
    const { input, price } = evidence.unvalidated[0];
    expect(schema.safeParse(input).success).toBe(false);
    expect(estimate({ text: input.text }).usd).toBeCloseTo(price, 9);
  });

  it.each([
    { voice: "ethan_v4" },
    { language_hints: ["en", "zh"] },
    { duration: -0.1 },
    { duration: 0.15 },
    { duration: 60.1 },
    { speed: 0.49 },
    { pitch: 2.01 },
    { volume: 0.5 },
    { volume: 101 },
    { format: "ogg" },
    { sample_rate: 32000 },
    { reference_audio: "https://example.com/voice.wav" },
  ])("rejects unsupported options %j", (options) => {
    expect(schema.safeParse({ text: "Hi", ...options }).success).toBe(false);
  });

  it("uses the model page's rate and the tier for the $0.70 maximum", () => {
    expect(evidence.page.price_inputs).toEqual(["text"]);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: evidence.pageUrl,
      asOf: evidence.asOf,
    });
    expect(classifyEndpoint("wavespeed", "POST", dotPath)).toBe("expensive");
    expect(estimate({ text: "汉".repeat(10_000) }).usd).toBeCloseTo(0.7, 9);
  });

  it.each(evidence.quotes)(
    "matches WaveSpeed's exact quote for $input",
    ({ input, price }) => {
      const payload = expand(input);
      expect(schema.parse(payload)).toEqual(payload);
      const result = estimate(payload);
      expect(result).toMatchObject({
        status: "priced",
        billing: { kind: "metered", unit: "characters" },
        currency: evidence.currency,
        breakdown: {
          units: Math.round(price / 0.000035),
          unit: "characters",
          perUnitUsd: 0.000035,
        },
        warnings: [],
      });
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it.each([
    {},
    { text: 1 },
    ...evidence.refused.map(({ input }) => expand(input)),
    { text: "🍜".repeat(19_999) + "汉" },
  ])("rejects and declines to price invalid text #%#", (payload) => {
    expect(schema.safeParse(payload).success).toBe(false);
    expect(estimate(payload).status).toBe("unavailable");
  });
});
