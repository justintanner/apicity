import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalMurekaGeneratedSong,
  type FalMurekaV9p6GenerateSongParsedRequest,
  type FalMurekaV9p6GenerateSongRequest,
  type FalMurekaV9p6GenerateSongRequestInput,
  type FalMurekaV9p6GenerateSongResponse,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalMurekaV9p6GenerateSongRequestSchema as schema,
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
// (sha256 c100980071f8a16332fbc96eadc31b49957eeef9e169ffbdd745083a865b7e81, ac-x1571b).
const endpoint = "mureka/v9.6/generate/song";
const recorded = {
  lyrics: "[verse]\nMorning light filtering through the pine\n",
  prompt: "acoustic pop",
  num_outputs: 1,
  output_format: "mp3",
} satisfies FalMurekaV9p6GenerateSongRequest;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;
const firstIssue = (body: Record<string, unknown>) =>
  schema.safeParse(body).error?.issues[0];

describe("Mureka V9.6 song contract", () => {
  it("mounts the leaf in its own version namespace", () => {
    const { run, post } = createFal({ apiKey: "test-key" });
    const { song } = run.mureka.v9p6.generate;
    expect(song).toBe(post.run.mureka.v9p6.generate.song);
    expect(song).not.toBe(run.mureka.api.generate.song);
    expect(song.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalMurekaV9p6GenerateSongRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalMurekaV9p6GenerateSongRequestInput>().toEqualTypeOf<FalMurekaV9p6GenerateSongRequest>();
    expectTypeOf<FalMurekaV9p6GenerateSongParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
    expectTypeOf<FalMurekaV9p6GenerateSongResponse["songs"]>().toEqualTypeOf<
      FalMurekaGeneratedSong[] | undefined
    >();
  });

  it("describes the documented fields in order, without a model field", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "lyrics",
      "styles",
      "prompt",
      "gender",
      "reference_id",
      "vocal_id",
      "melody_id",
      "num_outputs",
      "output_format",
      "enable_safety_checker",
      "duration",
    ]);
    expect(schema.parse({ lyrics: "words" })).toEqual({
      lyrics: "words",
      num_outputs: 1,
      output_format: "mp3",
      enable_safety_checker: true,
    });
  });

  it("enforces the field rules confirmed in free 422 probes", () => {
    for (const body of [
      { lyrics: "a".repeat(5000) },
      { gender: "female" },
      { gender: null },
      { reference_id: "ref", vocal_id: "voice" },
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
      { lyrics: "" },
      { lyrics: "a".repeat(5001) },
      { prompt: "" },
      { gender: "other" },
      { reference_id: "" },
      { vocal_id: "" },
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
  });

  it("requires a prompt without lyrics and shortens it with lyrics", () => {
    for (const body of [{}, { lyrics: null }, { lyrics: null, prompt: null }]) {
      expect(firstIssue(body)).toMatchObject({ path: ["prompt"] });
    }
    const prompt = (length: number) => "a".repeat(length);
    expect(accepts({ lyrics: null, prompt: prompt(2000) })).toBe(true);
    expect(accepts({ lyrics: null, prompt: prompt(2001) })).toBe(false);
    expect(accepts({ prompt: prompt(1024) })).toBe(true);
    expect(firstIssue({ ...recorded, prompt: prompt(1025) })).toMatchObject({
      path: ["prompt"],
      message: expect.stringContaining("1,024"),
    });
  });

  it("takes styles in prompt mode only and ignores an empty list", () => {
    const styles = ["pop", "r&b", "k-pop", "lo-fi"];
    expect(accepts({ lyrics: null, styles })).toBe(true);
    expect(accepts({ lyrics: null, styles: ["country"] })).toBe(false);
    expect(firstIssue({ ...recorded, styles })).toMatchObject({
      path: ["styles"],
    });
    for (const lyrics of [recorded.lyrics, null]) {
      expect(accepts({ lyrics, styles: [] })).toBe(true);
      expect(accepts({ lyrics, styles: null })).toBe(true);
    }
  });

  it("rejects a melody combined with a prompt, reference or vocal ID", () => {
    const melody = { lyrics: "words", melody_id: "melody" };
    expect(schema.safeParse(melody).success).toBe(true);
    for (const field of ["prompt", "reference_id", "vocal_id"]) {
      expect(firstIssue({ ...melody, [field]: "id" })).toMatchObject({
        path: ["melody_id"],
      });
      expect(schema.safeParse({ ...melody, [field]: null }).success).toBe(true);
    }
  });
});

describe("Mureka V9.6 song pricing", () => {
  const estimate = (payload: Record<string, unknown>) =>
    computeEstimate({ provider: "fal", endpoint, payload });

  it("prices each song at $0.15 with lyrics and $0.50 from a prompt alone", () => {
    // The recorded call billed 30 units of $0.005.
    expect(estimate(recorded)).toMatchObject({
      usd: 0.15,
      warnings: [],
      breakdown: { units: 1, unit: "generations", perUnitUsd: 0.15 },
    });
    // The card's own examples: two songs cost $0.30 or $1.00.
    for (const [mode, rate] of [
      [{ lyrics: "words" }, 0.15],
      [{ prompt: "acoustic pop" }, 0.5],
      [{ prompt: "acoustic pop", lyrics: null }, 0.5],
    ] as const) {
      expect(estimate(mode).usd).toBe(rate);
      for (const num_outputs of [1, 2, 3]) {
        const result = estimate({ ...mode, num_outputs });
        expect(result.usd).toBeCloseTo(rate * num_outputs, 10);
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
    const dotPath = "mureka.v9p6.generate.song";
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(falPricing[endpoint].source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-28",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("mureka");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Mureka V9.6");
    expect(endpointBilling("fal", "POST", dotPath)).toMatchObject({
      kind: "metered",
      unit: "units",
    });
    expect(classifyEndpoint("fal", "POST", dotPath)).toBe("prohibitive");
    const dearest = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload: { prompt: "acoustic pop", num_outputs: 3 },
    });
    expect(dearest.usd).toBe(1.5);
    expect(classifyEstimate(dearest)).toBe("prohibitive");
  });
});
