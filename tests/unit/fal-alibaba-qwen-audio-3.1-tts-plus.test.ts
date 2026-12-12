import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalAlibabaQwenAudio3p1TtsPlusRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import { ENDPOINT_PRICING_KEYS } from "../../packages/provider/cost/src/endpoint-pricing-keys";

// Pinned against the live queue OpenAPI read on 2026-12-11
// (sha256 1b05e7d96cfe427ccd35b64b1e197bd6b94f1679b394c38aae8f5014d07f2bee).
const endpoint = "alibaba/qwen-audio-3.1-tts/plus";
const base = { text: "Hello." };

describe("Alibaba Qwen-Audio-3.1-TTS Plus", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.alibaba.qwenAudio3p1Tts.plus).toBe(
      fal.run.alibaba.qwenAudio3p1Tts.plus
    );
    expect(fal.run.alibaba.qwenAudio3p1Tts.plus.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(ENDPOINT_PRICING_KEYS["fal POST alibaba.qwenAudio3p1Tts.plus"]).toBe(
      endpoint
    );
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/alibaba/qwen-audio-3.1-tts/plus",
      asOf: "2026-12-11",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("qwenaudio3p1ttsplus");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Qwen-Audio-3.1-TTS-Plus");
  });

  it("models the queue OpenAPI inputs, order and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "text",
      "voice",
      "language",
      "instruction",
      "enable_safety_checker",
    ]);
    expect(schema.parse(base)).toEqual({
      ...base,
      voice: "longanhuan_v3.1",
      language: "Auto",
      enable_safety_checker: true,
    });
  });

  it("closes voice to the four Plus system voices", () => {
    expect(z.toJSONSchema(schema.shape.voice).enum).toEqual([
      "longanhuan_v3.1",
      "longanlingxin_v3.1",
      "longanfengyue_v3.1",
      "xunanchuan_v3.1",
    ]);
  });

  // Each row matches a free 422 pairing probe run on 2026-12-11: fal refused
  // the invalid values, accepted the valid ones, and ignored unknown fields.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    for (const valid of [
      { text: "x" },
      { text: "x".repeat(20000) },
      { voice: "longanhuan_v3.1" },
      { voice: "longanlingxin_v3.1" },
      { voice: "longanfengyue_v3.1" },
      { voice: "xunanchuan_v3.1" },
      { language: "Auto" },
      { language: "English" },
      { language: "Shanghainese" },
      { instruction: null },
      { instruction: "" },
      { instruction: "Speak warmly and a little slower." },
      { instruction: "a".repeat(1000) },
      { enable_safety_checker: false },
      { unknown_field: 1 },
    ]) {
      expect(schema.safeParse({ ...base, ...valid }).success).toBe(true);
    }
    for (const invalid of [
      { text: undefined },
      { text: null },
      { text: "" },
      { text: 123 },
      { text: "x".repeat(20001) },
      { voice: null },
      { voice: "not-a-documented-voice" },
      { language: null },
      { language: "not-a-documented-language" },
      { instruction: 123 },
      { instruction: "a".repeat(1001) },
      { enable_safety_checker: null },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(schema.safeParse({ ...base, ...invalid }).success).toBe(false);
    }
  });

  // fal bills $0.03 per 1,000 input characters ($0.00003/char). The recorded
  // 6-character call ("Hello.") billed x-fal-billable-units 0.006 ($0.00018).
  it("prices input text at $0.03 per 1,000 characters", () => {
    for (const [text, expectedUsd] of [
      ["Hello.", 6 * (0.03 / 1_000)],
      ["a".repeat(1_000), 0.03],
      ["a".repeat(20_000), 0.6],
    ] as const) {
      const estimate = computeEstimate({
        provider: "fal",
        endpoint,
        payload: { text },
      });
      expect(estimate.usd).toBeCloseTo(expectedUsd, 10);
      expect(estimate.breakdown).toMatchObject({
        unit: "characters",
        units: text.length,
      });
      expect(estimate.warnings).toEqual([]);
    }
  });
});
