import { describe, expect, it } from "vitest";
import { type FalPixelcutLoopingVideoRequest } from "@apicity/fal";
import { FalPixelcutLoopingVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { estimateEndpoint } from "../../packages/provider/cost/src/estimate-endpoint";
const endpoint = "pixelcut/looping-video";
const payload = {
  image_url: "data:image/jpeg;base64,Y2F0",
  duration: 5,
  resolution: "480p",
} satisfies FalPixelcutLoopingVideoRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Pixelcut Looping Video", () => {
  it("requires image_url and applies all documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(valid({ image_url: {} })).toBe(false);
    expect(schema.parse({ image_url: payload.image_url })).toEqual({
      image_url: payload.image_url,
      prompt: "",
      duration: 5,
      resolution: "1080p",
      motion: "subtle",
      include_audio: false,
    });
    // Input does not declare minLength or additionalProperties:false.
    expect(valid({ image_url: "", extra: true })).toBe(true);
    for (const key of [
      "image_url",
      "prompt",
      "duration",
      "resolution",
      "motion",
      "include_audio",
    ])
      expect(valid({ [key]: null })).toBe(false);
  });
  it("bounds duration to integer seconds 5 through 15", () => {
    for (const duration of [5, 10, 15]) expect(valid({ duration })).toBe(true);
    for (const duration of [4, 16, 5.5, "5"])
      expect(valid({ duration })).toBe(false);
  });
  it("bounds the optional prompt to 4000 characters", () => {
    for (const prompt of ["", "x".repeat(4000)])
      expect(valid({ prompt })).toBe(true);
    for (const prompt of [1, "x".repeat(4001)])
      expect(valid({ prompt })).toBe(false);
  });
  it("takes the fixed resolutions, motion styles and audio boolean", () => {
    for (const resolution of ["480p", "768p", "1080p"])
      expect(valid({ resolution })).toBe(true);
    expect(valid({ resolution: "720p" })).toBe(false);
    for (const motion of ["subtle", "spin"])
      expect(valid({ motion })).toBe(true);
    expect(valid({ motion: "pan" })).toBe(false);
    for (const include_audio of [true, false])
      expect(valid({ include_audio })).toBe(true);
    expect(valid({ include_audio: "true" })).toBe(false);
  });
});

describe("Pixelcut Looping Video pricing", () => {
  // Both GET /v1/models/pricing (unit_price 0.04/s) and the llms.txt card read
  // 2026-12-24 cut all three resolution tiers by 50%.
  it("prices all three resolution tiers at the 2026-12-24 card rates", () => {
    for (const [resolution, perUnitUsd] of [
      ["480p", 0.04],
      ["768p", 0.08],
      ["1080p", 0.16],
    ] as const) {
      for (const duration of [5, 15]) {
        const result = computeEstimate({
          provider: "fal",
          endpoint,
          payload: { image_url: payload.image_url, resolution, duration },
        });
        expect(result.usd, `${resolution}/${duration}s`).toBeCloseTo(
          duration * perUnitUsd,
          12
        );
        expect(result.breakdown, `${resolution}/${duration}s`).toEqual({
          units: duration,
          unit: "seconds",
          perUnitUsd,
        });
        expect(result.rateAsOf, `${resolution}/${duration}s`).toBe(
          "2026-12-24"
        );
        expect(result.warnings, `${resolution}/${duration}s`).toEqual([]);
      }
    }
  });

  it("defaults to 5 s at 1080p ($0.80) and ignores motion and audio", () => {
    const base = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath: "pixelcut.loopingVideo",
      payload: { image_url: payload.image_url },
    });
    expect(base.status).toBe("priced");
    expect(base.usd).toBeCloseTo(0.8, 12);
    expect(base.breakdown).toEqual({
      units: 5,
      unit: "seconds",
      perUnitUsd: 0.16,
    });
    expect(base.rateAsOf).toBe("2026-12-24");

    const withOptions = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath: "pixelcut.loopingVideo",
      payload: {
        image_url: payload.image_url,
        motion: "spin",
        include_audio: true,
      },
    });
    expect(withOptions.status).toBe("priced");
    expect(withOptions.usd).toBeCloseTo(0.8, 12);
    expect(withOptions.breakdown).toEqual(base.breakdown);
  });

  it("fails closed on an unlisted resolution", () => {
    const result = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath: "pixelcut.loopingVideo",
      payload: { image_url: payload.image_url, resolution: "720p" },
    });
    expect(result.status).toBe("unavailable");
    expect(result.usd).toBe(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
