import { describe, expect, it } from "vitest";
import { type FalGeminiOmniFlashV1p2ReferenceToVideoRequest } from "@apicity/fal";
import { FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11 (sha256
// 804f837794efcde3514911f4b6089a42c04003b194f2077262b28da6d1175570, equal to
// the 2026-11-11 survey copy): only `prompt` is required, at most ten
// reference images and three reference videos, and an integer duration from
// 3 to 15 seconds.
const endpoint = "google/gemini-omni-flash/v1.2/reference-to-video";
// The recording sends tests/fixtures/cat1.jpg as a data URL; a short URL
// stands in for it here, since these checks never reach fal.
const recorded = {
  prompt: "The cat in <IMAGE_REF_0> stretches, then sits still.",
  image_urls: ["https://example.com/cat1.jpg"],
  duration: 3,
  resolution: "360p",
  aspect_ratio: "16:9",
} satisfies FalGeminiOmniFlashV1p2ReferenceToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Google Gemini Omni Flash 1.2 reference-to-video contract", () => {
  it("requires only the prompt and applies the documented defaults", () => {
    expect(schema.parse({ prompt: recorded.prompt })).toStrictEqual({
      prompt: recorded.prompt,
      aspect_ratio: "16:9",
      resolution: "720p",
      duration: 8,
    });
    expect(schema.safeParse({}).success).toBe(false);
  });

  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_urls",
      "reference_video_urls",
      "aspect_ratio",
      "resolution",
      "duration",
    ]);
    expect(schema.shape.image_urls.description).toBe(
      "URLs of up to ten reference images to incorporate."
    );
    expect(schema.shape.reference_video_urls.description).toBe(
      "URLs of up to three reference videos. Each video must be at most 15 seconds long."
    );
  });

  it("caps the prompt at 20,000 characters, with no documented minimum", () => {
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ prompt: "p".repeat(20000) })).toBe(true);
    expect(accepts({ prompt: "p".repeat(20001) })).toBe(false);
  });

  it("holds at most ten reference images and three reference videos", () => {
    const urls = (n: number) =>
      Array.from({ length: n }, (_, i) => `https://example.com/${i}`);
    expect(accepts({ image_urls: urls(10) })).toBe(true);
    expect(accepts({ image_urls: urls(11) })).toBe(false);
    expect(accepts({ reference_video_urls: urls(3) })).toBe(true);
    expect(accepts({ reference_video_urls: urls(4) })).toBe(false);
  });

  it("takes whole seconds from 3 to 15", () => {
    expect(accepts({ duration: 3 })).toBe(true);
    expect(accepts({ duration: 15 })).toBe(true);
    expect(accepts({ duration: 2 })).toBe(false);
    expect(accepts({ duration: 16 })).toBe(false);
    expect(accepts({ duration: 4.5 })).toBe(false);
    expect(accepts({ duration: "3" })).toBe(false);
  });

  it.each(["360p", "720p", "1080p", "4k"])("accepts resolution %s", (r) =>
    expect(accepts({ resolution: r })).toBe(true)
  );

  it("closes resolution and aspect ratio to the documented values", () => {
    expect(accepts({ resolution: "4K" })).toBe(false);
    expect(accepts({ resolution: "480p" })).toBe(false);
    expect(accepts({ aspect_ratio: "9:16" })).toBe(true);
    expect(accepts({ aspect_ratio: "1:1" })).toBe(false);
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Gemini Omni 1.2 Flash"
    );
  });
});
