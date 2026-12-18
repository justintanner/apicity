import { describe, expect, it } from "vitest";
import { type FalKreaV3TextToImageRequest } from "@apicity/fal";
import { FalKreaV3TextToImageRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-29
// (sha256 347a03eddc1f1385a22e32ea9d6f6217e970da6890d8a630978fbb19cc24ff42)
// and widened on 2026-12-18 to accept reasoning_level "high" under the
// per-image card ($0.03 at 1K, $0.06 above 1K, high +$0.02).
const endpoint = "krea/v3/text-to-image";
const recorded = {
  prompt: "A red ceramic cup on a wooden table",
  image_size: { width: 1024, height: 1024 },
  reasoning_level: "low",
} satisfies FalKreaV3TextToImageRequest;

const sizeWarning =
  "fal 'krea/v3/text-to-image': image_size is omitted, auto, or unrecognized; pass an explicit size to select the 1K ($0.03) or above-1K ($0.06) tier";

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Krea 3 text-to-image contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "model",
      "image_size",
      "reasoning_level",
      "negative_prompt",
      "seed",
      "output_format",
      "sync_mode",
      "enable_safety_checker",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "Description of the image to generate."
    );
    expect(schema.shape.model.description).toBe(
      "Model variant: berry favors quality, jam favors speed."
    );
    expect(schema.shape.image_size.description).toBe(
      "Output size, rounded up to multiples of 16, at most 4,220,160 total pixels (1680×2512). auto lets the prompt expander pick the aspect ratio at about 2048×2048."
    );
    expect(schema.shape.reasoning_level.description).toBe(
      "How much effort the prompt expander spends reasoning about the given prompt. Higher reasoning effort means slower generation time. medium is Krea's fast mode and high is Krea's high mode (low is retained for backwards compatibility). Output costs $0.03 at 1K and $0.06 above 1K per image; high adds $0.02 per image."
    );
    expect(schema.shape.negative_prompt.description).toBe(
      "What to keep out of the image. Used by berry only."
    );
    expect(schema.shape.seed.description).toBe(
      "Latent noise seed. Use a new seed when editing a previous output again."
    );
    expect(schema.shape.output_format.description).toBe("Output image format.");
    expect(schema.shape.sync_mode.description).toBe(
      "Return images as data URIs instead of saving them in request history."
    );
    expect(schema.shape.enable_safety_checker.description).toBe(
      "Check output images for unsafe content. Disabling requires account authorization."
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires only prompt", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    expect(schema.safeParse({ prompt: "A cup" }).success).toBe(true);
    const without = { ...recorded } as Record<string, unknown>;
    delete without.prompt;
    expect(schema.safeParse(without).success).toBe(false);
    expect(accepts({ prompt: "" })).toBe(false);
    expect(accepts({ prompt: "a" })).toBe(true);
    expect(accepts({ prompt: "a".repeat(5000) })).toBe(true);
    expect(accepts({ prompt: "a".repeat(5001) })).toBe(false);
    expect(accepts({ negative_prompt: "a".repeat(1024) })).toBe(true);
    expect(accepts({ negative_prompt: "a".repeat(1025) })).toBe(false);
    expect(accepts({ seed: null })).toBe(true);
    expect(accepts({ seed: 1.5 })).toBe(false);
  });

  it("accepts the documented enums and image sizes", () => {
    expect(accepts({ model: "berry" })).toBe(true);
    expect(accepts({ model: "jam" })).toBe(true);
    expect(accepts({ model: "not-a-documented-value" })).toBe(false);
    expect(accepts({ reasoning_level: "low" })).toBe(true);
    expect(accepts({ reasoning_level: "medium" })).toBe(true);
    expect(accepts({ reasoning_level: "high" })).toBe(true);
    expect(accepts({ reasoning_level: "ultra" })).toBe(false);
    expect(accepts({ output_format: "png" })).toBe(true);
    expect(accepts({ output_format: "jpeg" })).toBe(true);
    expect(accepts({ output_format: "webp" })).toBe(false);
    expect(accepts({ image_size: "square_hd" })).toBe(true);
    expect(accepts({ image_size: "auto" })).toBe(true);
    expect(accepts({ image_size: "not-a-documented-value" })).toBe(false);
    expect(accepts({ image_size: { width: 1024, height: 1024 } })).toBe(true);
    expect(accepts({ image_size: { width: 0, height: 1024 } })).toBe(false);
    expect(accepts({ image_size: { width: 14142, height: 1 } })).toBe(true);
    expect(accepts({ image_size: { width: 14143, height: 1 } })).toBe(false);
  });

  it("prices 1K, above-1K, high reasoning, and presets, and leaves auto unpriced", () => {
    const medium1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, reasoning_level: "medium" },
    });
    expect(medium1k.usd).toBeCloseTo(0.03, 8);
    expect(medium1k.breakdown).toMatchObject({ units: 1, unit: "images" });
    expect(medium1k.warnings).toEqual([]);

    const omitted = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt: recorded.prompt, image_size: recorded.image_size },
    });
    expect(omitted.usd).toBeCloseTo(0.03, 8);
    expect(omitted.warnings).toEqual([]);

    const high1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, reasoning_level: "high" },
    });
    expect(high1k.usd).toBeCloseTo(0.05, 8);
    expect(high1k.breakdown).toMatchObject({ units: 1, unit: "images" });
    expect(high1k.warnings).toEqual([]);

    const preset = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, image_size: "square_hd" },
    });
    expect(preset.usd).toBeCloseTo(0.03, 8);
    expect(preset.warnings).toEqual([]);

    const below1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...recorded,
        image_size: { width: 768, height: 1024 },
      },
    });
    expect(below1k.usd).toBeCloseTo(0.03, 8);
    expect(below1k.warnings).toEqual([]);

    const above1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...recorded,
        reasoning_level: "medium",
        image_size: { width: 1025, height: 1024 },
      },
    });
    expect(above1k.usd).toBeCloseTo(0.06, 8);
    expect(above1k.warnings).toEqual([]);

    const highAbove1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...recorded,
        reasoning_level: "high",
        image_size: { width: 2048, height: 2048 },
      },
    });
    expect(highAbove1k.usd).toBeCloseTo(0.08, 8);
    expect(highAbove1k.warnings).toEqual([]);

    const auto = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, image_size: "auto" },
    });
    expect(auto.usd).toBe(0);
    expect(auto.warnings).toEqual([sizeWarning]);
    expect(auto.breakdown).toEqual({});

    const unknown = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, reasoning_level: "ultra" },
    });
    expect(unknown.usd).toBe(0);
    expect(unknown.warnings.join(" ")).toMatch(
      /reasoning_level 'ultra' is not a priced tier/
    );
    expect(unknown.breakdown).toEqual({});
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/krea/v3/text-to-image",
      asOf: "2026-12-18",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("krea3");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Krea 3"
    );
  });
});
