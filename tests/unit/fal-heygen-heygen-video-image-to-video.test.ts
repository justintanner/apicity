import { describe, expect, it } from "vitest";
import { type FalHeygenHeygenVideoImageToVideoRequest } from "@apicity/fal";
import { FalHeygenHeygenVideoImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 2b872b7c7eb6bae233b43ad3ccaeb18f372ff6465154e563aca1896ac9068c21),
// with duration's maximum re-read on 2026-11-25 (5 to 30 seconds; sha256
// 55aeeab43497bc6467b7c18276853832d35a7bd609c1568551f737fcfe335d61).
const endpoint = "heygen/heygen-video/image-to-video";
const recorded = {
  prompt: "The cat waves once, then holds still.",
  image_url: "https://example.com/cat1.jpg",
  duration: 5,
  resolution: "480p",
  prompt_enhancement: "disabled",
} satisfies FalHeygenHeygenVideoImageToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Video image-to-video contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "prompt_enhancement",
      "seed",
      "image_url",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ prompt: "x", image_url: "u" })).toEqual({
      prompt: "x",
      image_url: "u",
      duration: 5,
      resolution: "768p",
      prompt_enhancement: "turbo",
      enable_safety_checker: true,
    });
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ generate_audio: false })).toBe(false);
    expect(accepts({ prompt: "" })).toBe(false);
    expect(accepts({ prompt: "   " })).toBe(true);
    expect(accepts({ duration: 4 })).toBe(false);
    expect(accepts({ duration: 5.5 })).toBe(false);
    expect(accepts({ resolution: "2k" })).toBe(true);
    expect(accepts({ resolution: "4k" })).toBe(false);
    expect(accepts({ prompt_enhancement: "ultraquality" })).toBe(true);
    expect(accepts({ prompt_enhancement: "max" })).toBe(false);
    expect(accepts({ aspect_ratio: "16:9" })).toBe(false);
    expect(accepts({ image_url: "" })).toBe(true);
    expect(schema.safeParse({ prompt: "x" }).success).toBe(false);
    expect(accepts({ seed: 4294967295 })).toBe(true);
    expect(accepts({ seed: 4294967296 })).toBe(false);
    expect(accepts({ seed: null })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/heygen/heygen-video/image-to-video",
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
