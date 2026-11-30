import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalKlingV4FlashTextToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "kling/v4/flash/text-to-video";

describe("Kling 4.0 Flash text-to-video", () => {
  it("exposes the same schema on both run aliases and in the request registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.run.kling.v4.flash.textToVideo).toBe(
      fal.post.run.kling.v4.flash.textToVideo
    );
    expect(fal.run.kling.v4.flash.textToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
  });

  it("describes the prompt, six aspect ratios and 720p duration limits", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "aspect_ratio",
    ]);
    expect(schema.parse({ prompt: "A boat" })).toEqual({
      prompt: "A boat",
      duration: 5,
      resolution: "720p",
      aspect_ratio: "16:9",
    });
    expect(schema.safeParse({}).success).toBe(false);
    for (const aspect_ratio of ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"]) {
      expect(
        schema.safeParse({
          prompt: "x".repeat(26000),
          aspect_ratio,
          duration: 20,
        }).success
      ).toBe(true);
    }
    for (const invalid of [
      { duration: 2 },
      { duration: 21 },
      { duration: 3.5 },
      { prompt: null },
      { prompt: "x".repeat(26001) },
      { resolution: "1080p" },
      { aspect_ratio: "auto" },
    ]) {
      expect(schema.safeParse({ prompt: "x", ...invalid }).success).toBe(false);
    }
  });

  it("prices output seconds at the published Flash rate", () => {
    for (const [payload, seconds] of [
      [{ duration: 3 }, 3],
      [{}, 5],
      [{ duration: 20, resolution: "720p" }, 20],
    ] as const) {
      const quote = computeEstimate({ provider: "fal", endpoint, payload });
      expect(quote.usd).toBeCloseTo(seconds * 0.094, 10);
      expect(quote.breakdown).toMatchObject({
        unit: "seconds",
        units: seconds,
      });
      expect(quote.warnings).toEqual([]);
    }
  });
});
