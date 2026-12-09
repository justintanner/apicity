import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalSandAiMagi2ImageToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import { ENDPOINT_PRICING_KEYS } from "../../packages/provider/cost/src/endpoint-pricing-keys";

const endpoint = "sand-ai/magi-2/image-to-video";
const frame = { image_url: "https://example.com/frame.png" };

describe("MAGI-2 image-to-video", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.sandAi.magi2.imageToVideo).toBe(
      fal.run.sandAi.magi2.imageToVideo
    );
    expect(fal.run.sandAi.magi2.imageToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(ENDPOINT_PRICING_KEYS["fal POST sandAi.magi2.imageToVideo"]).toBe(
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
      "image_url",
      "end_image_url",
      "aspect_ratio",
    ]);
    expect(schema.parse(frame)).toEqual({
      ...frame,
      duration: 5,
      generate_audio: true,
      enable_safety_checker: true,
      aspect_ratio: "16:9",
    });
  });

  // Each row matches a free 422 pairing probe run on 2026-12-09: fal refused
  // the invalid values and accepted the valid ones.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    for (const valid of [
      { duration: 4 },
      { duration: 30 },
      { prompt: "p".repeat(15000) },
      { prompt: "" },
      { prompt: null },
      { seed: 0 },
      { seed: 4294967295 },
      { seed: null },
      { end_image_url: null },
      { end_image_url: "https://example.com/last.png" },
      { enable_prompt_expansion: null },
      { aspect_ratio: "21:9" },
      { aspect_ratio: "9:16" },
      { generate_audio: false, enable_safety_checker: false },
    ]) {
      expect(schema.safeParse({ ...frame, ...valid }).success).toBe(true);
    }
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ image_url: null }).success).toBe(false);
    for (const invalid of [
      { duration: 3 },
      { duration: 31 },
      { duration: 4.5 },
      { duration: null },
      { prompt: "p".repeat(15001) },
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
      expect(schema.safeParse({ ...frame, ...invalid }).success).toBe(false);
    }
  });

  // The recorded 4 s call billed x-fal-billable-units 4, and the wallet fell
  // by exactly $0.40.
  it("prices the shortest, default and longest clips per output second", () => {
    for (const [payload, seconds] of [
      [{ duration: 4 }, 4],
      [{}, 5],
      [{ duration: 30, generate_audio: false }, 30],
    ] as const) {
      const estimate = computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...frame, ...payload },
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
