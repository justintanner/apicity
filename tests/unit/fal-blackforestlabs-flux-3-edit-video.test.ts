import { describe, expect, it } from "vitest";
import { type FalBlackforestlabsFlux3EditVideoRequest } from "@apicity/fal";
import { FalBlackforestlabsFlux3EditVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08
// (sha256 15115befba2212917f30e6792e1216e68c97023871654b7ac26f337d6fbe2752).
const endpoint = "blackforestlabs/flux-3/edit-video";
const recorded = {
  prompt: "Make it snow heavily; give the scene a cold winter palette.",
  video_url:
    "https://storage.googleapis.com/falserverless/example_inputs/flux-3-red-panda.mp4",
} satisfies FalBlackforestlabsFlux3EditVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("FLUX 3 edit-video contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "safety_tolerance",
      "video_url",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The text prompt describing how to change the input video. The clip is re-rendered preserving motion, timing, and framing."
    );
    expect(schema.shape.safety_tolerance.description).toBe(
      "The safety tolerance level for the generated video. 0 is the strictest and 4 is the most permissive."
    );
    expect(schema.shape.video_url.description).toBe(
      "URL of the input video. MP4, under 50 MB and under 15 seconds."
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
    const without_video_url = { ...recorded } as Record<string, unknown>;
    delete without_video_url.video_url;
    expect(schema.safeParse(without_video_url).success).toBe(false);
  });

  it("bounds prompt", () => {
    expect(accepts({ prompt: "x".repeat(4096) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(4097) })).toBe(false);
  });

  it("bounds the safety_tolerance number", () => {
    expect(accepts({ safety_tolerance: 0 })).toBe(true);
    expect(accepts({ safety_tolerance: -1 })).toBe(false);
    expect(accepts({ safety_tolerance: 4 })).toBe(true);
    expect(accepts({ safety_tolerance: 5 })).toBe(false);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/blackforestlabs/flux-3/edit-video",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("flux3");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "FLUX 3"
    );
  });
});
