import { describe, expect, it } from "vitest";
import { type FalHeygenHeygenVideoReferenceToVideoRequest } from "@apicity/fal";
import { FalHeygenHeygenVideoReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 851444de7b5a9fca64f2e0884f9ca58bea71b0dad031e7394a9811056abd074d),
// with duration's maximum re-read on 2026-11-25 (5 to 30 seconds; sha256
// 101dbb959290d787746b1eb9d6e2c9bd06474ce6826dd859d67c238f7d0a24a0).
const endpoint = "heygen/heygen-video/reference-to-video";
const recorded = {
  prompt: "The cat from the reference image waves once, then holds still.",
  reference_image_urls: ["https://example.com/cat1.jpg"],
  duration: 5,
  resolution: "480p",
  prompt_enhancement: "disabled",
} satisfies FalHeygenHeygenVideoReferenceToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Video reference-to-video contract", () => {
  it("requires a reference image or video, as fal's field validator does", () => {
    const result = schema.safeParse({
      prompt: "x",
      reference_audio_urls: ["https://example.com/a.mp3"],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["reference_video_urls"],
        message: "At least one reference image or video is required",
      }),
    ]);
    expect(
      schema.safeParse({ prompt: "x", reference_image_urls: [] }).success
    ).toBe(false);
    expect(
      schema.safeParse({ prompt: "x", reference_video_urls: ["v"] }).success
    ).toBe(true);
    expect(accepts({ seed: 4294967295 })).toBe(true);
    expect(accepts({ seed: 4294967296 })).toBe(false);
    expect(accepts({ seed: null })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/heygen/heygen-video/reference-to-video",
      asOf: "2026-12-09",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "heygenvideo"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "HeyGen Video"
    );
  });
});
