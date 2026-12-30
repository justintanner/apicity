import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalGoogleLyria4ParsedRequest,
  type FalGoogleLyria4Request,
  type FalGoogleLyria4RequestInput,
  type FalGoogleLyria4Response,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalGoogleLyria4RequestSchema as schema,
} from "@apicity/fal/zod";
import {
  classifyEndpoint,
  classifyEstimate,
  endpointBilling,
  estimateEndpoint,
} from "@apicity/cost";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  FAL_DYNAMIC_PRICING_ENDPOINTS,
  fal as falPricing,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-12-30
// (sha256 2dcf3577f1f01791a980e8cb46bae4a972a8152bb1c02ef5a5eb6ef51dc1bbca, ac-0esd9g).
const endpoint = "google/lyria-4";
const recorded = {
  prompt: "Calm solo piano. Instrumental only, no vocals.",
} satisfies FalGoogleLyria4Request;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;

describe("Google Lyria 4 contract", () => {
  it("mounts the leaf beside Lyria 3.5 in the google namespace", () => {
    const { run, post } = createFal({ apiKey: "test-key" });
    const { lyria4, lyria3p5 } = run.google;
    expect(lyria4).toBe(post.run.google.lyria4);
    expect(lyria4).not.toBe(lyria3p5);
    expect(lyria4.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalGoogleLyria4Request>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalGoogleLyria4RequestInput>().toEqualTypeOf<FalGoogleLyria4Request>();
    expectTypeOf<FalGoogleLyria4ParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    expectTypeOf<FalGoogleLyria4Response["lyrics"]>().toEqualTypeOf<
      string | null | undefined
    >();
  });

  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "output_format",
      "enable_safety_checker",
    ]);
    expect(schema.parse(recorded)).toEqual({
      ...recorded,
      output_format: "mp3",
      enable_safety_checker: true,
    });
  });

  it("enforces the field rules confirmed in free 422 probes", () => {
    for (const body of [
      { prompt: "a" },
      { prompt: "   " },
      { prompt: "a".repeat(5000) },
      { output_format: "mp3" },
      { output_format: "wav" },
      { enable_safety_checker: false },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(true);
    }
    for (const body of [
      { prompt: undefined },
      { prompt: null },
      { prompt: "" },
      { prompt: 7 },
      { prompt: "a".repeat(5001) },
      { output_format: "ogg" },
      { output_format: null },
      { enable_safety_checker: "maybe" },
      { enable_safety_checker: null },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(false);
    }
  });
});

describe("Google Lyria 4 pricing", () => {
  const estimate = (payload: Record<string, unknown>) =>
    computeEstimate({ provider: "fal", endpoint, payload });

  it("prices every track at a flat $0.10", () => {
    for (const body of [
      {},
      { output_format: "wav" },
      { enable_safety_checker: false },
      { prompt: "A 5-minute orchestral suite. Instrumental only, no vocals." },
    ]) {
      expect(estimate({ ...recorded, ...body })).toMatchObject({
        usd: 0.1,
        warnings: [],
        breakdown: { units: 1, unit: "generations", perUnitUsd: 0.1 },
      });
    }
  });

  it("is statically priced with the card source, billing, tier and names", () => {
    const dotPath = "google.lyria4";
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(falPricing[endpoint].source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-30",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe(
      MODEL_SLUGS.wavespeed["google/lyria-4/music"]
    );
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Lyria 4");
    expect(endpointBilling("fal", "POST", dotPath)).toMatchObject({
      kind: "metered",
      unit: "generations",
    });
    expect(classifyEndpoint("fal", "POST", dotPath)).toBe("prohibitive");
    const track = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload: recorded,
    });
    expect(track.usd).toBe(0.1);
    expect(classifyEstimate(track)).toBe("expensive");
  });
});
