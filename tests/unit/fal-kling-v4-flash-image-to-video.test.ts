import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalKlingV4FlashImageToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "kling/v4/flash/image-to-video";
const frame = { start_image_url: "https://example.com/frame.png" };

describe("Kling 4.0 Flash image-to-video", () => {
  it("exposes the same request schema through both run aliases and the registry", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.post.run.kling.v4.flash.imageToVideo).toBe(
      fal.run.kling.v4.flash.imageToVideo
    );
    expect(fal.run.kling.v4.flash.imageToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
  });

  it("models the Flash inputs and defaults from the queue OpenAPI", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "start_image_url",
      "duration",
      "resolution",
    ]);
    expect(schema.parse(frame)).toEqual({
      ...frame,
      duration: 5,
      resolution: "720p",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(
      schema.safeParse({ ...frame, duration: 3, prompt: null }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...frame, duration: 20, prompt: "p".repeat(26000) })
        .success
    ).toBe(true);
    for (const invalid of [
      { duration: 2 },
      { duration: 3.5 },
      { duration: 21 },
      { resolution: "1080p" },
      { prompt: "p".repeat(26001) },
    ]) {
      expect(schema.safeParse({ ...frame, ...invalid }).success).toBe(false);
    }
  });

  it("prices the shortest, default and longest clips per output second", () => {
    for (const [payload, seconds] of [
      [{ duration: 3 }, 3],
      [{}, 5],
      [{ resolution: "720p", duration: 20 }, 20],
    ] as const) {
      const estimate = computeEstimate({ provider: "fal", endpoint, payload });
      expect(estimate.usd).toBeCloseTo(0.094 * seconds, 10);
      expect(estimate.breakdown).toMatchObject({
        unit: "seconds",
        units: seconds,
      });
      expect(estimate.warnings).toEqual([]);
    }
  });
});
