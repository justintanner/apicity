import { describe, expect, it } from "vitest";
import { type FalKlingV4TextToImageRequest } from "@apicity/fal";
import { FalKlingV4TextToImageRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
// Pinned against the live queue OpenAPI read on 2026-11-20
// (sha256 a6a499f3f677057d97bc6a9cc076c8b801a2323ce8250f85e3a9cf4fa9ad0c74).
const endpoint = "kling/v4/text-to-image";
const recorded = {
  prompt: "A red bow tie on a plain white background.",
} satisfies FalKlingV4TextToImageRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Kling Image 4.0 text-to-image contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "result_type",
      "num_images",
      "series_amount",
      "resolution",
      "aspect_ratio",
      "sync_mode",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
    expect(schema.parse(recorded)).toEqual({
      ...recorded,
      result_type: "single",
      num_images: 1,
      series_amount: 4,
      resolution: "2K",
      aspect_ratio: "auto",
      sync_mode: false,
    });
  });

  it("accepts the documented bounds and strips nothing required", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ prompt: "" })).toBe(false);
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(50001) })).toBe(false);
    expect(accepts({ num_images: 1 })).toBe(true);
    expect(accepts({ num_images: 9 })).toBe(true);
    expect(accepts({ num_images: 0 })).toBe(false);
    expect(accepts({ num_images: 10 })).toBe(false);
    expect(accepts({ series_amount: 2 })).toBe(true);
    expect(accepts({ series_amount: 10 })).toBe(true);
    expect(accepts({ series_amount: "auto" })).toBe(true);
    expect(accepts({ series_amount: 1 })).toBe(false);
    expect(accepts({ series_amount: 11 })).toBe(false);
    expect(accepts({ series_amount: "AUTO" })).toBe(false);
    expect(accepts({ resolution: "2K" })).toBe(true);
    expect(accepts({ resolution: "4K" })).toBe(true);
    expect(accepts({ resolution: "8K" })).toBe(true);
    expect(accepts({ resolution: "1K" })).toBe(false);
    expect(accepts({ aspect_ratio: "21:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "5:4" })).toBe(false);
    expect(accepts({ result_type: "single" })).toBe(true);
    expect(accepts({ result_type: "series" })).toBe(true);
    expect(accepts({ result_type: "batch" })).toBe(false);
    expect(accepts({ sync_mode: true })).toBe(true);
    expect(accepts({ foo: 1 })).toBe(true);
  });

  function quote(payload: Record<string, unknown> = {}, outputImages?: number) {
    return computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, ...payload },
      costHints: { outputImages },
    });
  }

  it("needs the returned count when fal chooses the series length", () => {
    const payload = { result_type: "series", series_amount: "auto" };
    for (const hint of [undefined, 0, 1.5]) {
      expect(quote(payload, hint)).toMatchObject({
        usd: 0,
        warnings: [expect.stringContaining("costHints.outputImages")],
      });
    }
    expect(quote(payload, 7)).toMatchObject({ usd: 7 * 0.063, warnings: [] });
  });

  it.each([
    { resolution: "1K" },
    { resolution: 4 },
    { num_images: 0 },
    { num_images: 10 },
    { num_images: 1.5 },
    { result_type: "series", series_amount: 1 },
    { result_type: "series", series_amount: 11 },
    { result_type: "batch" },
  ])("returns an unpriced estimate for %o", (payload) => {
    expect(quote(payload)).toMatchObject({
      usd: 0,
      warnings: [expect.any(String)],
    });
  });
});
