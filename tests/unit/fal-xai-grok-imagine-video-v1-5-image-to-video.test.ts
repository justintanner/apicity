import { describe, expect, it } from "vitest";
import { FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// 3f06be653d95086ff8776a5e764402b2d96fb717cc2858ff582ec34614b4f684, equal to
// the 2026-10-05 capture) and the six unbilled 422 probes of the same day,
// which showed that upstream requires `prompt` and `image_url`, bounds the
// prompt at 4096 characters, takes `duration` as an integer from 1 to 15,
// closes `resolution` to the documented values, and checks `image_url` only
// as a string.
const endpoint = "xai/grok-imagine-video/v1.5/image-to-video";
const input = {
  prompt: "The fox turns its head toward the camera.",
  image_url: "https://example.com/first.jpg",
};

describe("xAI Grok Imagine Video 1.5 image-to-video contract", () => {
  it("requires the prompt and the image and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      duration: 6,
      resolution: "720p",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: input.prompt }).success).toBe(false);
    expect(schema.safeParse({ image_url: input.image_url }).success).toBe(
      false
    );
  });

  it("caps the prompt at 4,096 characters, with no documented minimum", () => {
    expect(schema.safeParse({ ...input, prompt: "" }).success).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(4096) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(4097) }).success
    ).toBe(false);
  });

  it.each([
    "https://example.com/first.png",
    "data:image/png;base64,iVBORw0KGgo=",
  ])("accepts image URL %s", (image_url) =>
    expect(schema.safeParse({ ...input, image_url }).success).toBe(true)
  );

  it.each([123, null, ["https://example.com/first.jpg"]])(
    "rejects image URL %s",
    (image_url) =>
      expect(schema.safeParse({ ...input, image_url }).success).toBe(false)
  );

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

  it("strips an aspect ratio, which this endpoint does not document", () => {
    const parsed = schema.parse({ ...input, aspect_ratio: "9:16" });
    expect(parsed).not.toHaveProperty("aspect_ratio");
  });

  it("describes every documented field without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "image_url",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/xai/grok-imagine-video/v1.5/image-to-video",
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
