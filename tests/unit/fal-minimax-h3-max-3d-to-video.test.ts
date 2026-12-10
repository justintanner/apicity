import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxThreeDToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-07 (sha256
// f2ad4912ad21b695f9d274a8daa1492b2f9750de387ceae17c4cf86ab0c5a937) and the
// unbilled 422 probes of the same day, which showed that upstream requires
// `video_url` alone, refuses unknown fields, takes integers only for
// `max_generated_reference_images`, accepts a blank Scene Intent, and refuses
// any media URL that is not "an HTTPS URL without credentials or fragments".
const endpoint = "minimax/h3-max/3d-to-video";
const input = { video_url: "https://example.com/previs.mp4" };
const image = "https://example.com/reference.jpg";

function urls(url: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${url}?n=${i}`);
}

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...input, ...body }).success;
}

describe("MiniMax H3 Max 3D-to-video contract", () => {
  it("requires only the video and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      max_generated_reference_images: 2,
      resolution: "768P",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ reference_image_urls: [image] }).success).toBe(
      false
    );
  });

  it("refuses the siblings' fields, which the closed input does not document", () => {
    for (const extra of [
      { duration: 5 },
      { prompt_expansion_mode: "disabled" },
      { seed: 1 },
      { aspect_ratio: "16:9" },
    ]) {
      expect(accepts(extra), JSON.stringify(extra)).toBe(false);
    }
  });

  it.each([
    "https://example.com/previs.mp4",
    "https://v3b.fal.media/files/b/0aaaaf78/blender-source.mp4",
    "https://example.com/previs.mp4?token=abc",
    "https://example.com",
    "HTTPS://EXAMPLE.COM/previs.mp4",
  ])("accepts the media URL %s", (url) => {
    expect(accepts({ video_url: url })).toBe(true);
    expect(accepts({ reference_image_urls: [url] })).toBe(true);
  });

  it.each([
    "http://example.com/previs.mp4",
    "https://user:pass@example.com/previs.mp4",
    "https://example.com/previs.mp4#frame",
    "not a url",
    "",
  ])("refuses the media URL %s", (url) => {
    expect(accepts({ video_url: url })).toBe(false);
    expect(accepts({ reference_image_urls: [image, url] })).toBe(false);
  });

  it("takes the Scene Intent as text of at most 2,000 characters, or null", () => {
    for (const prompt of [
      null,
      "",
      "   ",
      "The moving block represents a running person.",
      "p".repeat(2000),
    ]) {
      expect(accepts({ prompt }), String(prompt).slice(0, 20)).toBe(true);
    }
    expect(accepts({ prompt: "p".repeat(2001) })).toBe(false);
    expect(accepts({ prompt: 1 })).toBe(false);
  });

  it("caps the reference images at eight, as a list", () => {
    expect(accepts({ reference_image_urls: [] })).toBe(true);
    expect(accepts({ reference_image_urls: urls(image, 8) })).toBe(true);
    expect(accepts({ reference_image_urls: urls(image, 9) })).toBe(false);
    expect(accepts({ reference_image_urls: image })).toBe(false);
    expect(accepts({ reference_image_urls: [1] })).toBe(false);
  });

  it.each([1, 2, 8])("accepts %s new reference images", (count) =>
    expect(accepts({ max_generated_reference_images: count })).toBe(true)
  );

  it.each([0, 9, 1.5, "2", true])("rejects %s new reference images", (count) =>
    expect(accepts({ max_generated_reference_images: count })).toBe(false)
  );

  it.each(["480P", "768P", "1080P"])("accepts resolution %s", (resolution) =>
    expect(accepts({ resolution })).toBe(true)
  );

  it.each(["720P", "2K", "480p", ""])("rejects resolution %s", (resolution) =>
    expect(accepts({ resolution })).toBe(false)
  );

  it("describes every documented field, in upstream's order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "video_url",
      "prompt",
      "reference_image_urls",
      "max_generated_reference_images",
      "resolution",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("quotes a duration hint at the card rate, at least 5 seconds", () => {
    const hinted = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...input, resolution: "480P" },
      costHints: { durationSeconds: 8 },
    });
    expect(hinted.usd).toBeCloseTo(0.4, 12);
    expect(hinted.breakdown).toMatchObject({
      units: 8,
      unit: "seconds",
      perUnitUsd: 0.05,
    });
    expect(hinted.warnings).toEqual([
      "fal 'minimax/h3-max/3d-to-video': prices the hinted seconds only, at least 5; reference tokens for the input video and images are not counted, and generated reference images are not counted when none are supplied, so this estimate is a lower bound",
    ]);

    const clamped = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...input, resolution: "480P" },
      costHints: { durationSeconds: 3 },
    });
    expect(clamped.breakdown.units).toBe(5);
    expect(clamped.usd).toBeCloseTo(0.25, 12);

    const withImages = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...input,
        resolution: "480P",
        reference_image_urls: [image],
      },
      costHints: { durationSeconds: 8 },
    });
    expect(withImages.usd).toBeCloseTo(0.4, 12);
    expect(withImages.warnings[0]).not.toContain("generated reference");
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max 3D To Video"
    );
  });
});
