import { describe, expect, it } from "vitest";
import { FalSeedreamV55LayerizeRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import type { CostHints } from "../../packages/provider/cost/src/types";

const endpoint = "bytedance/seedream/v5.5/layerize";
const URL_SAMPLE = "https://example.com/source.png";

function estimate(payload: Record<string, unknown>, costHints?: CostHints) {
  return computeEstimate({
    provider: "fal",
    endpoint,
    payload,
    ...(costHints ? { costHints } : {}),
  });
}

describe("fal Seedream 5.5 Layerize", () => {
  it("keeps image_size as the closed four-tier enum and max_images in [2, 100]", () => {
    const valid = (fields: Record<string, unknown>) =>
      schema.safeParse({ image_url: URL_SAMPLE, ...fields }).success;

    for (const image_size of ["auto", "auto_1K", "auto_1.5K", "auto_2K"]) {
      expect(valid({ image_size })).toBe(true);
    }
    expect(valid({ image_size: "auto_4K" })).toBe(false);
    expect(valid({ image_size: "square_hd" })).toBe(false);
    expect(valid({ image_size: { width: 1024, height: 1024 } })).toBe(false);

    expect(valid({ max_images: 2 })).toBe(true);
    expect(valid({ max_images: 100 })).toBe(true);
    expect(valid({ max_images: 1 })).toBe(false);
    expect(valid({ max_images: 101 })).toBe(false);
    expect(valid({ max_images: 2.5 })).toBe(false);
    expect(valid({ max_images: "3" })).toBe(false);

    expect(valid({ output_format: "jpeg" })).toBe(true);
    expect(valid({ output_format: "png" })).toBe(true);
    expect(valid({ output_format: "webp" })).toBe(false);
    expect(valid({ enable_text_recognition: true })).toBe(true);

    for (const field of Object.values(schema.shape)) {
      const description = field.description ?? "";
      expect(description.length).toBeGreaterThan(0);
      expect(description).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it.each([
    [
      "auto_1K, max_images 2, outputImages 2 (planned recording)",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      { outputImages: 2 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "auto_1.5K, outputImages 3 (card example)",
      { image_url: URL_SAMPLE, image_size: "auto_1.5K" },
      { outputImages: 3 },
      0.102,
      3,
      0.03,
      0,
    ],
    [
      "auto_2K, outputImages 3 (card example)",
      { image_url: URL_SAMPLE, image_size: "auto_2K" },
      { outputImages: 3 },
      0.1335,
      3,
      0.0405,
      0,
    ],
    [
      "auto_1K, max_images 2, no hints (count bound)",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      undefined,
      0.072,
      2,
      0.03,
      1,
    ],
    [
      "auto_2K, default cap, no hints (count bound)",
      { image_url: URL_SAMPLE, image_size: "auto_2K" },
      undefined,
      1.227,
      30,
      0.0405,
      1,
    ],
    [
      "image_url only, default request, no hints (count + rate bound)",
      { image_url: URL_SAMPLE },
      undefined,
      1.227,
      30,
      0.0405,
      2,
    ],
    [
      "auto, max_images 6, outputImages 6 (rate bound)",
      { image_url: URL_SAMPLE, image_size: "auto", max_images: 6 },
      { outputImages: 6 },
      0.255,
      6,
      0.0405,
      1,
    ],
    [
      "image_url only, outputImages 3, source 1776x998",
      { image_url: URL_SAMPLE },
      { outputImages: 3, inputWidth: 1776, inputHeight: 998 },
      0.102,
      3,
      0.03,
      0,
    ],
    [
      "auto, max_images 6, outputImages 6, source 2512x1680 (fal page sample)",
      { image_url: URL_SAMPLE, image_size: "auto", max_images: 6 },
      { outputImages: 6, inputWidth: 2512, inputHeight: 1680 },
      0.255,
      6,
      0.0405,
      0,
    ],
    [
      "image_url only, boundary 1740x1500 = 2,610,000",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1740, inputHeight: 1500 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "image_url only, boundary 1741x1500 = 2,611,500",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1741, inputHeight: 1500 },
      0.093,
      2,
      0.0405,
      0,
    ],
    [
      "image_url only, small source 843x461",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 843, inputHeight: 461 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "image_url only, source 768x1024 (cat1.jpg), no count (count bound)",
      { image_url: URL_SAMPLE },
      { inputWidth: 768, inputHeight: 1024 },
      0.912,
      30,
      0.03,
      1,
    ],
    [
      "auto_1K, max_images 2, outputImages 2, large source 4000x3000 (tier wins)",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      { outputImages: 2, inputWidth: 4000, inputHeight: 3000 },
      0.072,
      2,
      0.03,
      0,
    ],
    [
      "auto_1K, outputImages 1 (base image only)",
      { image_url: URL_SAMPLE, image_size: "auto_1K" },
      { outputImages: 1 },
      0.042,
      1,
      0.03,
      0,
    ],
    [
      "auto_2K, max_images 100, no hints (count bound)",
      { image_url: URL_SAMPLE, image_size: "auto_2K", max_images: 100 },
      undefined,
      4.062,
      100,
      0.0405,
      1,
    ],
  ] as [
    string,
    Record<string, unknown>,
    CostHints | undefined,
    number,
    number,
    number,
    number,
  ][])(
    "prices %s",
    (_label, payload, costHints, usd, units, perUnitUsd, warningCount) => {
      const result = estimate(payload, costHints);
      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown.units).toBe(units);
      expect(result.breakdown.perUnitUsd).toBe(perUnitUsd);
      expect(result.breakdown.extraUsd).toBe(0.012);
      expect(result.warnings).toHaveLength(warningCount);
    }
  );

  it.each([
    [
      "lone inputWidth",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1000 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "lone inputHeight",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputHeight: 1000 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "non-integer inputHeight",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 1000, inputHeight: 10.5 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "zero inputWidth",
      { image_url: URL_SAMPLE },
      { outputImages: 2, inputWidth: 0, inputHeight: 1000 },
      ["costHints.inputWidth", "costHints.inputHeight"],
    ],
    [
      "outputImages above max_images",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 2 },
      { outputImages: 3 },
      ["costHints.outputImages"],
    ],
    [
      "outputImages 0",
      { image_url: URL_SAMPLE, image_size: "auto_1K" },
      { outputImages: 0 },
      ["costHints.outputImages"],
    ],
    [
      "fractional outputImages",
      { image_url: URL_SAMPLE, image_size: "auto_1K" },
      { outputImages: 1.5 },
      ["costHints.outputImages"],
    ],
    [
      "max_images 1",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 1 },
      undefined,
      ["max_images"],
    ],
    [
      "max_images 101",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: 101 },
      undefined,
      ["max_images"],
    ],
    [
      "string max_images",
      { image_url: URL_SAMPLE, image_size: "auto_1K", max_images: "3" },
      undefined,
      ["max_images"],
    ],
    [
      "image_size auto_4K",
      { image_url: URL_SAMPLE, image_size: "auto_4K" },
      { outputImages: 2 },
      ["image_size"],
    ],
    [
      "image_size square_hd",
      { image_url: URL_SAMPLE, image_size: "square_hd" },
      { outputImages: 2 },
      ["image_size"],
    ],
    [
      "image_size custom object",
      { image_url: URL_SAMPLE, image_size: { width: 1024, height: 1024 } },
      { outputImages: 2 },
      ["image_size"],
    ],
    [
      "missing image_url",
      { image_size: "auto_1K" },
      { outputImages: 2 },
      ["image_url"],
    ],
  ] as [string, Record<string, unknown>, CostHints | undefined, string[]][])(
    "fails closed for %s",
    (_label, payload, costHints, expectedSubstrings) => {
      const result = estimate(payload, costHints);
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
      const joined = result.warnings.join("\n");
      for (const expected of expectedSubstrings) {
        expect(joined).toContain(expected);
      }
    }
  );
});
