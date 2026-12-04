import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalSeedreamV55TextToImageRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "bytedance/seedream/v5.5/text-to-image";
function estimate(payload: Record<string, unknown>) {
  return computeEstimate({ provider: "fal", endpoint, payload });
}

describe("fal Seedream 5.5 text-to-image", () => {
  it("exposes the run and queue schemas with the provider defaults", () => {
    const fal = createFal({ apiKey: "test-key" });
    const leaf = fal.run.bytedance.seedream.v5p5.textToImage;
    expect(fal.post.run.bytedance.seedream.v5p5.textToImage).toBe(leaf);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(schema.parse({ prompt: "Teapot" })).toEqual({
      prompt: "Teapot",
      image_size: "auto_2K",
      num_images: 1,
      output_format: "png",
      watermark: false,
      sync_mode: false,
      enable_safety_checker: true,
      background: "auto",
    });
    expect(estimate({}).usd).toBe(0.0525);
  });

  it("validates custom dimensions, output count, and transparent PNGs", () => {
    const valid = (fields: Record<string, unknown>) =>
      schema.safeParse({ prompt: "Teapot", ...fields }).success;
    expect(valid({ background: "transparent" })).toBe(true);
    expect(valid({ background: "transparent", output_format: "jpeg" })).toBe(
      false
    );
    expect(valid({ image_size: { width: 2048 } })).toBe(true);
    expect(
      valid({ image_size: { width: 3840, height: 240 }, num_images: 6 })
    ).toBe(true);
    expect(valid({ image_size: { width: 3841, height: 240 } })).toBe(false);
    expect(valid({ image_size: { width: 960, height: 959 } })).toBe(false);
    expect(valid({ image_size: { width: 3841, height: 2160 } })).toBe(false);
    expect(valid({ image_size: "auto_4K" })).toBe(false);
    expect(valid({ num_images: 7 })).toBe(false);
  });

  it.each([
    ["auto_1K", 0.03],
    ["auto_1.5K", 0.03],
    ["square_hd", 0.03],
    ["auto_2K", 0.0525],
    [{ width: 2048 }, 0.03],
    [{ width: 2308, height: 1127 }, 0.03],
    [{ width: 522, height: 4983 }, 0.0525],
    [{ width: 2830, height: 1634 }, 0.0525],
    [{ width: 1019, height: 4538 }, 0.1185],
    [{ width: 3840, height: 2160 }, 0.1185],
  ] as const)(
    "prices two outputs at the published rate for %j",
    (image_size, rate) => {
      const result = estimate({ image_size, num_images: 2 });
      expect(result.usd).toBeCloseTo(2 * rate, 10);
      expect(result.warnings).toEqual([]);
    }
  );

  it.each([
    { image_size: "auto_4K" },
    { image_size: "square" },
    { image_size: { width: 32, height: 100000 } },
    { image_size: { width: 3841, height: 2160 } },
    { num_images: 7 },
  ])("returns an unpriced estimate for %j", (payload) => {
    const result = estimate(payload);
    expect(result.usd).toBe(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
