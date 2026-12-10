import { describe, expect, it } from "vitest";
import { type FalGeminiOmniFlashV1p2TextToVideoRequest } from "@apicity/fal";
import { FalGeminiOmniFlashV1p2TextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11 (sha256
// 70ab26589e1d0941277201af135bf4e80b1e63548444258e4997ebcf465d7505, equal to
// the 2026-11-11 survey copy): only `prompt` is required, and the duration is
// an integer from 3 to 15 seconds.
const endpoint = "google/gemini-omni-flash/v1.2/text-to-video";
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  duration: 3,
  resolution: "360p",
  aspect_ratio: "16:9",
} satisfies FalGeminiOmniFlashV1p2TextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Google Gemini Omni Flash 1.2 text-to-video contract", () => {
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
      "aspect_ratio",
      "resolution",
      "duration",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The text prompt describing the video you want to generate."
    );
  });

  it("caps the prompt at 20,000 characters, with no documented minimum", () => {
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ prompt: "p".repeat(20000) })).toBe(true);
    expect(accepts({ prompt: "p".repeat(20001) })).toBe(false);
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
