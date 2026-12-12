import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalLyria3ProRequestSchema as schema,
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

// Pinned against the live queue OpenAPI read on 2026-12-11 and 2026-12-12
// (sha256 f4604689a493fa1a5e29fa76bff97129e7c82a9d94e912ff20ce20db4ce09687).
const endpoint = "fal-ai/lyria3/pro";
const base = { prompt: "Calm solo piano instrumental" };

describe("fal Google Lyria 3 Pro", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.falAi.lyria3.pro).toBe(fal.run.falAi.lyria3.pro);
    expect(fal.run.falAi.lyria3.pro.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(ENDPOINT_PRICING_KEYS["fal POST falAi.lyria3.pro"]).toBe(endpoint);
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/fal-ai/lyria3/pro",
      asOf: "2026-12-11",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("lyria3pro");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Lyria 3 Pro");
  });

  it("models the queue OpenAPI inputs, order and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "negative_prompt",
      "image_url",
      "enable_safety_checker",
    ]);
    expect(schema.parse(base)).toEqual({
      ...base,
      negative_prompt: "",
      enable_safety_checker: true,
    });
  });

  // Each row matches a free 422 pairing probe run on 2026-12-12: fal refused
  // the invalid values (including any non-empty negative_prompt), accepted the
  // valid ones, and ignored unknown fields.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    for (const valid of [
      { prompt: "x" },
      { prompt: "x".repeat(5000) },
      { negative_prompt: "" },
      { image_url: null },
      { image_url: "" },
      { image_url: "https://example.com/a.png" },
      { enable_safety_checker: true },
      { enable_safety_checker: false },
      { unknown_field: 1 },
    ]) {
      expect(schema.safeParse({ ...base, ...valid }).success).toBe(true);
    }
    for (const invalid of [
      { prompt: undefined },
      { prompt: null },
      { prompt: "" },
      { prompt: 123 },
      { prompt: "x".repeat(5001) },
      { negative_prompt: "no vocals" },
      { negative_prompt: "   " },
      { negative_prompt: null },
      { negative_prompt: 123 },
      { image_url: 123 },
      { enable_safety_checker: null },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(schema.safeParse({ ...base, ...invalid }).success).toBe(false);
    }
  });

  // fal bills a flat $0.08 per generated audio ("audios" unit in pricing API).
  it("prices generation at a flat $0.08 per audio", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: base,
    });
    expect(estimate.usd).toBeCloseTo(0.08, 10);
    expect(estimate.breakdown).toMatchObject({
      unit: "generations",
      units: 1,
    });
    expect(estimate.warnings).toEqual([]);
  });
});
