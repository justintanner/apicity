import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalSandAiMagi2TextToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import { ENDPOINT_PRICING_KEYS } from "../../packages/provider/cost/src/endpoint-pricing-keys";

const endpoint = "sand-ai/magi-2/text-to-video";
const base = { prompt: "A cat slowly blinks." };

describe("MAGI-2 text-to-video", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.sandAi.magi2.textToVideo).toBe(
      fal.run.sandAi.magi2.textToVideo
    );
    expect(fal.run.sandAi.magi2.textToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(ENDPOINT_PRICING_KEYS["fal POST sandAi.magi2.textToVideo"]).toBe(
      endpoint
    );
    expect(MODEL_SLUGS.fal[endpoint]).toBe("magi2");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("MAGI-2");
  });

  it("models the queue OpenAPI inputs, order and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "generate_audio",
      "enable_prompt_expansion",
      "seed",
      "enable_safety_checker",
      "aspect_ratio",
    ]);
    expect(schema.parse(base)).toEqual({
      ...base,
      duration: 5,
      generate_audio: true,
      enable_safety_checker: true,
      aspect_ratio: "16:9",
    });
  });

  // Each row matches a free 422 pairing probe run on 2026-12-10: fal refused
  // the invalid values and accepted the valid ones.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    for (const valid of [
      { prompt: "x" },
      { prompt: "p".repeat(15000) },
      { duration: 4 },
      { duration: 30 },
      { seed: 0 },
      { seed: 4294967295 },
      { seed: null },
      { enable_prompt_expansion: null },
      { aspect_ratio: "21:9" },
      { aspect_ratio: "9:16" },
      { generate_audio: false, enable_safety_checker: false },
    ]) {
      expect(schema.safeParse({ ...base, ...valid }).success).toBe(true);
    }
    for (const invalid of [
      { prompt: undefined },
      { prompt: null },
      { prompt: "" },
      { prompt: 5 },
      { prompt: "p".repeat(15001) },
      { duration: 3 },
      { duration: 31 },
      { duration: 4.5 },
      { duration: null },
      { seed: -1 },
      { seed: 4294967296 },
      { seed: 1.5 },
      { aspect_ratio: "2:1" },
      { aspect_ratio: "auto" },
      { aspect_ratio: null },
      { generate_audio: null },
      { generate_audio: "maybe" },
      { enable_prompt_expansion: "maybe" },
      { enable_safety_checker: null },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(schema.safeParse({ ...base, ...invalid }).success).toBe(false);
    }
  });

  // fal bills the requested seconds at $0.10, with or without the generated
  // audio.
  it("prices the shortest, default and longest clips per output second", () => {
    for (const [payload, seconds] of [
      [{ duration: 4 }, 4],
      [{}, 5],
      [{ duration: 30, generate_audio: false }, 30],
    ] as const) {
      const estimate = computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...base, ...payload },
      });
      expect(estimate.usd).toBeCloseTo(0.1 * seconds, 10);
      expect(estimate.breakdown).toMatchObject({
        unit: "seconds",
        units: seconds,
      });
      expect(estimate.warnings).toEqual([]);
    }
  });
});
