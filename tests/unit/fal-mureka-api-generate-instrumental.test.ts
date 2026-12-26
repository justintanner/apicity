import { describe, expect, it } from "vitest";
import {
  type FalMurekaApiGenerateInstrumentalRequest,
  type FalMurekaApiGenerateInstrumentalResponse,
  type FalMurekaGeneratedSong,
} from "@apicity/fal";
import { FalMurekaApiGenerateInstrumentalRequestSchema as schema } from "@apicity/fal/zod";
import {
  classifyEndpoint,
  classifyEstimate,
  endpointBilling,
  estimateEndpoint,
} from "@apicity/cost";
import { FAL_DYNAMIC_PRICING_ENDPOINTS } from "../../packages/provider/cost/src/pricing/fal";
import { MODEL_DISPLAY } from "../../packages/provider/cost/src/slugs";

// Live OpenAPI 2026-12-21 / 2026-12-23: num_outputs (integer 1-3, default 1,
// "Each is billed separately.") and the songs[] output array (ac-gs5mft).
// Live OpenAPI 2026-12-25 / 2026-12-26: optional nullable duration (integer
// 120-300, mutually exclusive with instrumental_id) (ac-u3tokt).
const endpoint = "mureka/api/generate/instrumental";
const recorded = {
  model: "mureka-7.6",
  prompt: "calm lo-fi piano loop",
} satisfies FalMurekaApiGenerateInstrumentalRequest;
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ ...recorded, ...body }).success;

describe("Mureka instrumental generation", () => {
  it("requires exactly one of prompt or instrumental_id", () => {
    expect(schema.safeParse({ prompt: "calm piano" }).success).toBe(true);
    expect(schema.safeParse({ instrumental_id: "inst-1" }).success).toBe(true);
    expect(schema.safeParse({}).success).toBe(false);
    expect(
      schema.safeParse({ prompt: "calm piano", instrumental_id: "inst-1" })
        .success
    ).toBe(false);
  });

  it("bounds num_outputs to integers from 1 to 3, defaulting to 1", () => {
    expect(schema.parse(recorded).num_outputs).toBe(1);
    for (const num_outputs of [1, 2, 3, undefined]) {
      expect(accepts({ num_outputs })).toBe(true);
    }
    for (const num_outputs of [0, 4, -1, 1.5, "2", null]) {
      expect(accepts({ num_outputs })).toBe(false);
    }
  });

  it("bounds duration to whole seconds from 120 to 300, nullable and optional", () => {
    expect(schema.parse(recorded)).not.toHaveProperty("duration");
    const withDuration = {
      model: "mureka-9.5",
      prompt: "calm lo-fi piano loop",
      duration: 180,
    } satisfies FalMurekaApiGenerateInstrumentalRequest;
    expect(schema.parse(withDuration).duration).toBe(180);
    for (const duration of [120, 240, 300, null, undefined]) {
      expect(accepts({ model: "mureka-9.5", duration })).toBe(true);
    }
    expect(
      schema.safeParse({
        model: "mureka-9.6",
        prompt: "calm piano",
        instrumental_id: null,
        duration: 120,
      }).success
    ).toBe(true);
    for (const duration of [119, 301, 120.5, 0, -120, "180"]) {
      expect(accepts({ model: "mureka-9.5", duration })).toBe(false);
    }
  });

  it("rejects combining duration with instrumental_id", () => {
    const combined = schema.safeParse({
      model: "mureka-9.5",
      instrumental_id: "inst-1",
      duration: 180,
    });
    expect(combined.success).toBe(false);
    expect(combined.error?.issues[0].path).toEqual(["duration"]);
    expect(
      schema.safeParse({
        model: "mureka-9.5",
        instrumental_id: "inst-1",
        duration: null,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        model: "mureka-9.5",
        instrumental_id: "inst-1",
      }).success
    ).toBe(true);
  });

  it("models songs[] and lossless audio fields on the response type", () => {
    const item = {
      song_id: "inst-1",
      audio: { url: "https://fal.media/files/inst-1.mp3" },
      wav_audio: null,
      flac_audio: null,
      duration: 90000,
      lyrics_sections: null,
    } satisfies FalMurekaGeneratedSong;
    const response = {
      ...item,
      songs: [item],
    } satisfies FalMurekaApiGenerateInstrumentalResponse;
    expect(response.songs).toHaveLength(1);
  });

  it("stays on the dynamic pricing list with metered units and prohibitive tier", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).toContain(
      endpoint
    );
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Mureka Instrumental");
    expect(
      endpointBilling("fal", "POST", "mureka.api.generate.instrumental")
    ).toMatchObject({
      kind: "metered",
      unit: "units",
    });
    expect(
      classifyEndpoint("fal", "POST", "mureka.api.generate.instrumental")
    ).toBe("prohibitive");
    for (const num_outputs of [1, 2, 3] as const) {
      const est = estimateEndpoint({
        provider: "fal",
        method: "POST",
        dotPath: "mureka.api.generate.instrumental",
        payload: { ...recorded, num_outputs },
      });
      expect(est.status).toBe("unavailable");
      expect(est.usd).toBe(0);
      expect(est.warnings.length).toBeGreaterThan(0);
      expect(classifyEstimate(est)).toBe("prohibitive");
    }
  });
});
