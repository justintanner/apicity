import { describe, expect, it } from "vitest";
import { type FalKreaV3EditRequest } from "@apicity/fal";
import { FalKreaV3EditRequestSchema as schema } from "@apicity/fal/zod";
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
// (sha256 5fc40fc471b2be4960ee54eed8fd5993545f9d41096dbe9d83ef61518a74e913).
const endpoint = "krea/v3/edit";
const recorded = {
  prompt: "Keep the cat and soften the background",
  image_urls: ["https://example.com/cat.jpg"],
  image_size: { width: 1024, height: 1024 },
  reasoning_level: "low",
} satisfies FalKreaV3EditRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Krea 3 edit contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_urls",
      "regions",
      "regional_edit",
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
      "Edit instruction. Refer to images as <image-1>, <image-2>, ... and regions as @label. May be omitted when a region has a note."
    );
    expect(schema.shape.image_urls.description).toBe(
      "Reference images to edit or combine (1-8). Order sets the <image-N> tags."
    );
    expect(schema.shape.regions.description).toBe(
      "Bounding boxes on reference images, with optional labels and editing notes. Requires high or ultra reasoning."
    );
    expect(schema.shape.regional_edit.description).toBe(
      "With high or ultra reasoning, true preserves pixels outside the edit regions on the chosen canvas; false disables automatic region cropping and preservation. Omit to retain automatic preservation. With image_size=auto, keeps the canvas dimensions; an explicit image_size preserves the resized input. Billing uses the generated render dimensions. Use PNG for lossless output."
    );
    expect(schema.shape.model.description).toBe(
      "Model variant: berry favors quality, jam favors speed."
    );
    expect(schema.shape.image_size.description).toBe(
      "Output size, rounded up to multiples of 16, at most 4,220,160 total pixels (1680×2512). auto lets the prompt expander pick the aspect ratio at about 2048×2048."
    );
    expect(schema.shape.reasoning_level.description).toBe(
      "How much effort the prompt expander spends reasoning about the given editing task. Higher reasoning effort means slower generation time. medium is Krea's fast mode, high is Krea's high mode, and ultra is Krea's ultra mode (low is retained for backwards compatibility). Output costs $0.03 at 1K and $0.06 above 1K, plus $0.02 at 1K and $0.07 above 1K per reference image. high adds $0.02. ultra adds $0.20, always bills the output at $0.06, and charges $0.07 for each of the first four reference images and $0.02 for each reference past four, at any size."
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
    const region = schema.shape.regions.unwrap().element;
    expect(Object.keys(region.shape)).toEqual([
      "image_idx",
      "x",
      "y",
      "width",
      "height",
      "label",
      "note",
    ]);
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires only image_urls", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    expect(
      schema.safeParse({ image_urls: ["https://example.com/a.png"] }).success
    ).toBe(true);
    const without = { ...recorded } as Record<string, unknown>;
    delete without.image_urls;
    expect(schema.safeParse(without).success).toBe(false);
    expect(accepts({ image_urls: [] })).toBe(false);
    expect(accepts({ image_urls: ["https://example.com/a.png"] })).toBe(true);
    expect(
      accepts({
        image_urls: Array.from(
          { length: 8 },
          () => "https://example.com/a.png"
        ),
      })
    ).toBe(true);
    expect(
      accepts({
        image_urls: Array.from(
          { length: 9 },
          () => "https://example.com/a.png"
        ),
      })
    ).toBe(false);
  });

  it("bounds prompt, negative_prompt, and seed", () => {
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ prompt: "x".repeat(5000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(5001) })).toBe(false);
    expect(accepts({ negative_prompt: "x".repeat(1024) })).toBe(true);
    expect(accepts({ negative_prompt: "x".repeat(1025) })).toBe(false);
    expect(accepts({ seed: 1 })).toBe(true);
    expect(accepts({ seed: null })).toBe(true);
    expect(accepts({ seed: 1.5 })).toBe(false);
  });

  it("bounds regions", () => {
    const region = {
      image_idx: 0,
      x: 0,
      y: 0,
      width: 0.5,
      height: 0.5,
      label: "face",
      note: "soften",
    };
    expect(accepts({ regions: [region] })).toBe(true);
    expect(accepts({ regions: [{ ...region, label: null }] })).toBe(true);
    expect(accepts({ regions: [{ ...region, label: "@face" }] })).toBe(false);
    expect(accepts({ regions: [{ ...region, label: "has space" }] })).toBe(
      false
    );
    expect(accepts({ regions: [{ ...region, x: 1 }] })).toBe(false);
    expect(accepts({ regions: [{ ...region, width: 0 }] })).toBe(false);
    expect(accepts({ regions: [{}] })).toBe(false);
    expect(
      accepts({
        regions: Array.from({ length: 24 }, () => region),
      })
    ).toBe(true);
    expect(
      accepts({
        regions: Array.from({ length: 25 }, () => region),
      })
    ).toBe(false);
    expect(accepts({ regional_edit: null })).toBe(true);
    expect(accepts({ regional_edit: true })).toBe(true);
  });

  it("accepts the documented enums and image sizes", () => {
    expect(accepts({ model: "berry" })).toBe(true);
    expect(accepts({ model: "jam" })).toBe(true);
    expect(accepts({ model: "not-a-documented-value" })).toBe(false);
    expect(accepts({ reasoning_level: "low" })).toBe(true);
    expect(accepts({ reasoning_level: "medium" })).toBe(true);
    expect(accepts({ reasoning_level: "high" })).toBe(true);
    expect(accepts({ reasoning_level: "ultra" })).toBe(true);
    expect(accepts({ reasoning_level: "not-a-documented-value" })).toBe(false);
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

  it("prices 1K, above-1K, high, and ultra tiers, and leaves auto unpriced", () => {
    const low1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: recorded,
    });
    expect(low1k.usd).toBeCloseTo(0.05, 8);
    expect(low1k.breakdown).toMatchObject({
      units: 1,
      unit: "images",
      perUnitUsd: 0.03,
      extraUsd: 0.02,
    });
    expect(low1k.warnings).toEqual([]);

    const high1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, reasoning_level: "high" },
    });
    expect(high1k.usd).toBeCloseTo(0.07, 8);
    expect(high1k.warnings).toEqual([]);

    const above1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...recorded,
        reasoning_level: "medium",
        image_size: { width: 2048, height: 2048 },
        image_urls: ["https://example.com/a.jpg", "https://example.com/b.jpg"],
      },
    });
    expect(above1k.usd).toBeCloseTo(0.2, 8);
    expect(above1k.breakdown).toMatchObject({
      units: 1,
      unit: "images",
      perUnitUsd: 0.06,
      extraUsd: 0.14,
    });
    expect(above1k.warnings).toEqual([]);

    const highAbove1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...recorded,
        reasoning_level: "high",
        image_size: { width: 1025, height: 1024 },
      },
    });
    expect(highAbove1k.usd).toBeCloseTo(0.15, 8);
    expect(highAbove1k.warnings).toEqual([]);

    const ultra1 = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        image_urls: ["https://example.com/cat.jpg"],
        reasoning_level: "ultra",
        image_size: "auto",
      },
    });
    expect(ultra1.usd).toBeCloseTo(0.33, 8);
    expect(ultra1.breakdown).toMatchObject({
      units: 1,
      unit: "images",
      perUnitUsd: 0.06,
      extraUsd: 0.27,
    });
    expect(ultra1.warnings).toEqual([]);

    const ultra4 = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        image_urls: Array.from(
          { length: 4 },
          () => "https://example.com/a.png"
        ),
        reasoning_level: "ultra",
      },
    });
    expect(ultra4.usd).toBeCloseTo(0.54, 8);
    expect(ultra4.warnings).toEqual([]);

    const ultra5 = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        image_urls: Array.from(
          { length: 5 },
          () => "https://example.com/a.png"
        ),
        reasoning_level: "ultra",
      },
    });
    expect(ultra5.usd).toBeCloseTo(0.56, 8);
    expect(ultra5.warnings).toEqual([]);

    const below1k = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        ...recorded,
        image_size: { width: 768, height: 1024 },
      },
    });
    expect(below1k.usd).toBeCloseTo(0.05, 8);
    expect(below1k.warnings).toEqual([]);

    const auto = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, image_size: "auto" },
    });
    expect(auto.usd).toBe(0);
    expect(auto.warnings.join(" ")).toMatch(/image_size is omitted, auto/);
    expect(auto.breakdown).toEqual({});
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/krea/v3/edit",
      asOf: "2026-12-18",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("krea3");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Krea 3 Edit"
    );
  });
});
