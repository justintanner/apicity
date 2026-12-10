import { describe, expect, it } from "vitest";
import { FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// 55b0d86a711ebd1d894e4d0f08c61e2f1f35cc5f6ab1e0d5597a32725de2c810, equal to
// the 2026-10-05 capture) and the five unbilled 422 probes of the same day,
// which showed that upstream requires `prompt` alone, bounds it at 4096
// characters, takes `duration` as an integer from 1 to 15, and closes
// `resolution` and `aspect_ratio` to the documented values.
const endpoint = "xai/grok-imagine-video/v1.5/text-to-video";
const input = { prompt: "A red fox runs through fresh snow." };

describe("xAI Grok Imagine Video 1.5 text-to-video contract", () => {
  it("requires only the prompt and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      duration: 6,
      resolution: "720p",
      aspect_ratio: "16:9",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ duration: 1 }).success).toBe(false);
  });

  it("caps the prompt at 4,096 characters, with no documented minimum", () => {
    expect(schema.safeParse({ prompt: "" }).success).toBe(true);
    expect(schema.safeParse({ prompt: "p".repeat(4096) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "p".repeat(4097) }).success).toBe(false);
  });

  it.each([1, 6, 15])("accepts duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(true)
  );

  it.each([0, 16, 1.5, "6", null])("rejects duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(false)
  );

  it.each(["480p", "720p", "1080p"])("accepts resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );

  it.each(["480P", "1080P", "4K", "auto", ""])(
    "rejects resolution %s",
    (resolution) =>
      expect(schema.safeParse({ ...input, resolution }).success).toBe(false)
  );

  it.each(["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "21:9", "5:2"])(
    "accepts aspect ratio %s",
    (aspect_ratio) =>
      expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(true)
  );

  it.each(["9:21", "auto", "16:10", "", null])(
    "rejects aspect ratio %s",
    (aspect_ratio) =>
      expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(false)
  );

  it("strips an image URL, which this endpoint does not document", () => {
    const parsed = schema.parse({
      ...input,
      image_url: "https://example.com/first.jpg",
    });
    expect(parsed).not.toHaveProperty("image_url");
  });

  it("describes every documented field without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "aspect_ratio",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/xai/grok-imagine-video/v1.5/text-to-video",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "grokimgv1p5"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Grok Imagine Video 1.5"
    );
  });
});
