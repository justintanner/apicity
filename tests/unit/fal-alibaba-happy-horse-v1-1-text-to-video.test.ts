import { describe, expect, it } from "vitest";
import { type FalAlibabaHappyHorseV1p1TextToVideoRequest } from "@apicity/fal";
import { FalAlibabaHappyHorseV1p1TextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08
// (sha256 6ef799aab74dd454c97802c98b8e8151130e7b09ad878eb7457bc5a091688955).
const endpoint = "alibaba/happy-horse/v1.1/text-to-video";
const recorded = {
  prompt: "A horse walks through warm grass.",
  resolution: "720p",
  duration: 3,
} satisfies FalAlibabaHappyHorseV1p1TextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Happy Horse 1.1 text-to-video contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "aspect_ratio",
      "resolution",
      "duration",
      "seed",
      "enable_safety_checker",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "Text prompt describing the desired video. Max 2500 characters."
    );
    expect(schema.shape.aspect_ratio.description).toBe(
      "Aspect ratio of the generated video."
    );
    expect(schema.shape.resolution.description).toBe(
      "Output video resolution tier."
    );
    expect(schema.shape.duration.description).toBe(
      "Output video duration in seconds (3-15)."
    );
    expect(schema.shape.seed.description).toBe(
      "Random seed for reproducibility (0-2147483647)."
    );
    expect(schema.shape.enable_safety_checker.description).toBe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires the documented fields", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    const without_prompt = { ...recorded } as Record<string, unknown>;
    delete without_prompt.prompt;
    expect(schema.safeParse(without_prompt).success).toBe(false);
  });

  it("bounds prompt", () => {
    expect(accepts({ prompt: "x".repeat(0) })).toBe(false);
    expect(accepts({ prompt: "x".repeat(1) })).toBe(true);
  });

  it("accepts the documented aspect_ratio values", () => {
    expect(accepts({ aspect_ratio: "16:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "9:16" })).toBe(true);
    expect(accepts({ aspect_ratio: "1:1" })).toBe(true);
    expect(accepts({ aspect_ratio: "4:3" })).toBe(true);
    expect(accepts({ aspect_ratio: "3:4" })).toBe(true);
    expect(accepts({ aspect_ratio: "21:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "9:21" })).toBe(true);
    expect(accepts({ aspect_ratio: "5:4" })).toBe(true);
    expect(accepts({ aspect_ratio: "4:5" })).toBe(true);
    expect(accepts({ aspect_ratio: "not-a-documented-value" })).toBe(false);
    expect(accepts({ aspect_ratio: null })).toBe(false);
  });

  it("accepts the documented resolution values", () => {
    expect(accepts({ resolution: "720p" })).toBe(true);
    expect(accepts({ resolution: "1080p" })).toBe(true);
    expect(accepts({ resolution: "not-a-documented-value" })).toBe(false);
    expect(accepts({ resolution: null })).toBe(false);
  });

  it("accepts the documented duration values", () => {
    expect(accepts({ duration: 3 })).toBe(true);
    expect(accepts({ duration: 4 })).toBe(true);
    expect(accepts({ duration: 5 })).toBe(true);
    expect(accepts({ duration: 6 })).toBe(true);
    expect(accepts({ duration: 7 })).toBe(true);
    expect(accepts({ duration: 8 })).toBe(true);
    expect(accepts({ duration: 9 })).toBe(true);
    expect(accepts({ duration: 10 })).toBe(true);
    expect(accepts({ duration: 11 })).toBe(true);
    expect(accepts({ duration: 12 })).toBe(true);
    expect(accepts({ duration: 13 })).toBe(true);
    expect(accepts({ duration: 14 })).toBe(true);
    expect(accepts({ duration: 15 })).toBe(true);
    expect(accepts({ duration: "not-a-documented-value" })).toBe(false);
    expect(accepts({ duration: null })).toBe(false);
  });

  it("accepts a null seed", () => {
    expect(accepts({ seed: null })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/alibaba/happy-horse/v1.1/text-to-video",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("hh11");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Happy Horse 1.1"
    );
  });
});
