import { describe, expect, it } from "vitest";
import { type FalIdeogramVectorImageToVectorRequest } from "@apicity/fal";
import { FalIdeogramVectorImageToVectorRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 91c773e92a8764a6ddbdec3d4c5e2076aa5bb97459f55d50f66f1dbda3ff18d9).
const endpoint = "ideogram/vector/image-to-vector";
const recorded = {
  image_url:
    "https://v3b.fal.media/files/b/0aaf7eca/YdKOoA8T48QoJMIc7Sflb_apicity-cat1.jpg",
} satisfies FalIdeogramVectorImageToVectorRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Ideogram Vector image-to-vector contract", () => {
  it("describes the documented fields in order with the mode default", () => {
    expect(Object.keys(schema.shape)).toEqual(["image_url", "mode"]);
    expect(schema.parse(recorded)).toEqual({ ...recorded, mode: "default" });
    expect(schema.shape.image_url.description).toBe(
      "The image to convert to SVG. JPEG, PNG or WebP, max 50MB."
    );
  });

  it("requires image_url, closes mode and refuses undeclared fields", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ mode: "simple" })).toBe(true);
    expect(accepts({ mode: "detailed" })).toBe(false);
    expect(accepts({ num_images: 2 })).toBe(false);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/ideogram/vector/image-to-vector",
      asOf: "2026-10-23",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "ideovector"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Ideogram Vector"
    );
  });
});
