import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalMurekaGeneratedSong,
  type FalMurekaV9p6GenerateInstrumentalParsedRequest,
  type FalMurekaV9p6GenerateInstrumentalRequest,
  type FalMurekaV9p6GenerateInstrumentalRequestInput,
  type FalMurekaV9p6GenerateInstrumentalResponse,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalMurekaV9p6GenerateInstrumentalRequestSchema as schema,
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

// Pinned against the live queue OpenAPI read on 2026-12-28
// (sha256 b5358a8d0a88c8ca1ddf9ace74bc457044216c8646a9894b6178759155af6463, ac-5cvfuf).
const endpoint = "mureka/v9.6/generate/instrumental";
const recorded = {
  prompt: "Calm lo-fi hip hop beat with soft piano",
  num_outputs: 1,
  output_format: "mp3",
} satisfies FalMurekaV9p6GenerateInstrumentalRequest;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;
const firstIssue = (body: Record<string, unknown>) =>
  schema.safeParse(body).error?.issues[0];

describe("Mureka V9.6 instrumental contract", () => {
  it("mounts the leaf beside song in the version namespace", () => {
    const { run, post } = createFal({ apiKey: "test-key" });
    const { instrumental, song } = run.mureka.v9p6.generate;
    expect(instrumental).toBe(post.run.mureka.v9p6.generate.instrumental);
    expect(instrumental).not.toBe(run.mureka.api.generate.instrumental);
    expect(instrumental).not.toBe(song);
    expect(instrumental.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalMurekaV9p6GenerateInstrumentalRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalMurekaV9p6GenerateInstrumentalRequestInput>().toEqualTypeOf<FalMurekaV9p6GenerateInstrumentalRequest>();
    expectTypeOf<FalMurekaV9p6GenerateInstrumentalParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    expectTypeOf<
      FalMurekaV9p6GenerateInstrumentalResponse["songs"]
    >().toEqualTypeOf<FalMurekaGeneratedSong[] | undefined>();
  });

  it("describes the documented fields in order, without a model field", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "instrumental_id",
      "enable_safety_checker",
      "num_outputs",
      "output_format",
      "duration",
    ]);
    expect(schema.parse({ prompt: "calm piano" })).toEqual({
      prompt: "calm piano",
      enable_safety_checker: true,
      num_outputs: 1,
      output_format: "mp3",
    });
  });

  it("enforces the field rules confirmed in free 422 probes", () => {
    for (const body of [
      { prompt: "a".repeat(1024) },
      { num_outputs: 3 },
      { output_format: "wav" },
      { output_format: "flac" },
      { duration: 120 },
      { duration: 300 },
      { duration: null },
      { enable_safety_checker: false },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(true);
    }
    for (const body of [
      { prompt: "" },
      { prompt: "a".repeat(1025) },
      { num_outputs: 0 },
      { num_outputs: 4 },
      { num_outputs: 1.5 },
      { num_outputs: null },
      { output_format: "ogg" },
      { duration: 119 },
      { duration: 301 },
      { duration: 150.5 },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(false);
    }
    expect(schema.safeParse({ instrumental_id: "" }).success).toBe(false);
  });

  it("requires exactly one of prompt or instrumental_id", () => {
    for (const body of [
      { prompt: "calm piano" },
      { prompt: "calm piano", instrumental_id: null },
      { instrumental_id: "inst-1" },
      { instrumental_id: "inst-1", prompt: null },
    ]) {
      expect(schema.safeParse(body).success, JSON.stringify(body)).toBe(true);
    }
    for (const body of [
      {},
      { prompt: null, instrumental_id: null },
      { prompt: "calm piano", instrumental_id: "inst-1" },
    ]) {
      expect(firstIssue(body), JSON.stringify(body)).toMatchObject({
        path: ["prompt"],
        message: "Provide exactly one of prompt or instrumental_id.",
      });
    }
  });

  it("rejects a duration combined with an uploaded reference", () => {
    const reference = { instrumental_id: "inst-1" };
    expect(firstIssue({ ...reference, duration: 180 })).toMatchObject({
      path: ["duration"],
    });
    expect(schema.safeParse({ ...reference, duration: null }).success).toBe(
      true
    );
    expect(accepts({ duration: 180 })).toBe(true);
  });
});

describe("Mureka V9.6 instrumental pricing", () => {
  const estimate = (payload: Record<string, unknown>) =>
    computeEstimate({ provider: "fal", endpoint, payload });

  it("prices every track at a flat $0.15", () => {
    // The recorded call billed 30 units of $0.005.
    expect(estimate(recorded)).toMatchObject({
      usd: 0.15,
      warnings: [],
      breakdown: { units: 1, unit: "generations", perUnitUsd: 0.15 },
    });
    // The card's own example: two tracks cost $0.30.
    for (const source of [
      { prompt: "calm piano", duration: 300 },
      { instrumental_id: "inst-1" },
    ]) {
      expect(estimate(source).usd).toBe(0.15);
      for (const num_outputs of [1, 2, 3]) {
        const result = estimate({ ...source, num_outputs });
        expect(result.usd).toBeCloseTo(0.15 * num_outputs, 10);
        expect(result.breakdown.units).toBe(num_outputs);
        expect(result.warnings).toEqual([]);
      }
    }
  });

  it("fails closed on an invalid num_outputs", () => {
    for (const num_outputs of [0, 4, -1, 1.5, "2", null]) {
      const invalid = estimate({ ...recorded, num_outputs });
      expect(invalid.usd).toBe(0);
      expect(invalid.warnings.length).toBeGreaterThan(0);
    }
  });

  it("is statically priced with the card source, billing, tier and names", () => {
    const dotPath = "mureka.v9p6.generate.instrumental";
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(falPricing[endpoint].source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-28",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("mureka");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Mureka V9.6 Instrumental");
    expect(endpointBilling("fal", "POST", dotPath)).toMatchObject({
      kind: "metered",
      unit: "units",
    });
    expect(classifyEndpoint("fal", "POST", dotPath)).toBe("prohibitive");
    const dearest = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload: { ...recorded, num_outputs: 3 },
    });
    expect(dearest.usd).toBeCloseTo(0.45, 10);
    expect(classifyEstimate(dearest)).toBe("expensive");
  });
});
