import { describe, expect, it } from "vitest";
import { type FalKlingVideoV3TurboStandardImageToVideoRequest } from "@apicity/fal";
import { FalKlingVideoV3TurboStandardImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08
// (sha256 241098dfefdebefe28a34cd7ef2b0b3cdd08572deb0a7f4587ff94e2288bc59e).
const endpoint = "fal-ai/kling-video/v3/turbo/standard/image-to-video";
const recorded = {
  prompt: "A lioness and her cubs in warm grass, camera drifting closer.",
  image_url:
    "https://v3b.fal.media/files/b/0a90dfd2/G1zBOgd-17yqZ-2S5TN4j_M3nzt3Sp.png",
  duration: "3",
} satisfies FalKlingVideoV3TurboStandardImageToVideoRequest;

describe("Kling v3 Turbo Standard image-to-video contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "multi_prompt",
      "image_url",
      "duration",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "Optional text prompt. For best results keep the prompt under 2500 characters. Mutually exclusive with `multi_prompt`."
    );
    expect(schema.shape.multi_prompt.description).toBe(
      "Multi-shot storyboard (1-6 shots). Each shot has its own prompt and duration; the total duration must not exceed 15s. Mutually exclusive with `prompt`."
    );
    expect(schema.shape.image_url.description).toBe(
      "First-frame reference image. Formats: .jpg/.jpeg/.png; max 50MB; min 300px per side; aspect ratio within 1:2.5 to 2.5:1."
    );
    expect(schema.shape.duration.description).toBe("Video length in seconds.");
  });

  it("rejects mutually exclusive fields", () => {
    expect(
      schema.safeParse({
        ...recorded,
        multi_prompt: [{ prompt: "shot" }],
        prompt: "shot",
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...recorded, multi_prompt: null, prompt: "shot" })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...recorded,
        multi_prompt: [{ prompt: "shot" }],
        prompt: null,
      }).success
    ).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/image-to-video",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "kling3ts"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Kling v3 Turbo Standard"
    );
  });
});
