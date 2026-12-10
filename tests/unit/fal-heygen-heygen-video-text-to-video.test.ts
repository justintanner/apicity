import { describe, expect, it } from "vitest";
import { type FalHeygenHeygenVideoTextToVideoRequest } from "@apicity/fal";
import { FalHeygenHeygenVideoTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 32f6a4ab26aebcb0d97234366f2ac872045fa5eff5ecd430b6cf3a5285e4629d),
// with duration's maximum re-read on 2026-11-25 (5 to 30 seconds; sha256
// cba0da0a7241a60402346f87c687f681c238e97af6cf46016cf4ec48fda572c7).
const endpoint = "heygen/heygen-video/text-to-video";
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  duration: 5,
  resolution: "480p",
  prompt_enhancement: "disabled",
} satisfies FalHeygenHeygenVideoTextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Video text-to-video contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "prompt_enhancement",
      "seed",
      "aspect_ratio",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ prompt: "x" })).toEqual({
      prompt: "x",
      duration: 5,
      resolution: "768p",
      prompt_enhancement: "turbo",
      aspect_ratio: "16:9",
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
    expect(accepts({ aspect_ratio: "21:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "2:1" })).toBe(false);
    expect(accepts({ seed: 4294967295 })).toBe(true);
    expect(accepts({ seed: 4294967296 })).toBe(false);
    expect(accepts({ seed: null })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/heygen/heygen-video/text-to-video",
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
