import { describe, expect, it } from "vitest";
import { type FalKlingVideoV3TurboProTextToVideoRequest } from "@apicity/fal";
import { FalKlingVideoV3TurboProTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08
// (sha256 cba18c45da7f9c3cb4e6e5799d9d831b6eb2527448b562ba6bf48760b2eb4723).
const endpoint = "fal-ai/kling-video/v3/turbo/pro/text-to-video";
const recorded = {
  prompt: "A lioness and her cubs in warm grass, camera drifting closer.",
  duration: "3",
  aspect_ratio: "16:9",
} satisfies FalKlingVideoV3TurboProTextToVideoRequest;

describe("Kling v3 Turbo Pro text-to-video contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "multi_prompt",
      "aspect_ratio",
      "duration",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "Text prompt to generate the video with. For best results keep the prompt under 2500 characters. Mutually exclusive with `multi_prompt`."
    );
    expect(schema.shape.multi_prompt.description).toBe(
      "Multi-shot storyboard (1-6 shots). Each shot has its own prompt and duration; the total duration must not exceed 15s. Mutually exclusive with `prompt`."
    );
    expect(schema.shape.aspect_ratio.description).toBe(
      "The aspect ratio (width:height) of the generated video."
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
      url: "https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/text-to-video",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "kling3tp"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Kling v3 Turbo Pro"
    );
  });
});
