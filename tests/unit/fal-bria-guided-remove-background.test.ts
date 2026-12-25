import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { type FalBriaGuidedRemoveBackgroundRequest } from "@apicity/fal";
import { FalBriaGuidedRemoveBackgroundRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-15
// (sha256 353903ec2cbb67e9e3dac7c1f98d674c803b1d1d728878685a63dcf0974bf16a).
const endpoint = "bria/guided-remove-background";
// The recorded call: our own tests/fixtures/cat2.jpg as a data URL,
// with the prompt reused from fal-bytedance-seedream-v5-pro-layerize.
const recorded = {
  image_url: `data:image/jpeg;base64,${fs
    .readFileSync(
      path.resolve(
        import.meta.dirname,
        "..",
        "fixtures",
        "legacy",
        "2026-12",
        "cat2.jpg"
      )
    )
    .toString("base64")}`,
  prompt: "separate the cat from the background",
} satisfies FalBriaGuidedRemoveBackgroundRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Bria Guided Remove Background contract", () => {
  it("accepts optional nullable prompt and unbounded strings", () => {
    expect(accepts({ prompt: null })).toBe(true);
    expect(accepts({ prompt: "", image_url: "" })).toBe(true);
    expect(accepts({ prompt: 1 })).toBe(false);
    expect(accepts({ image_url: null })).toBe(false);
    expect(accepts({ image_url: {} })).toBe(false);
    expect(accepts({ unknown_field: true })).toBe(true);
  });

  it.each(["autocrop", "sync_mode"])("accepts only boolean %s", (field) => {
    expect(accepts({ [field]: true })).toBe(true);
    expect(accepts({ [field]: false })).toBe(true);
    for (const invalid of [null, "true", 1, {}]) {
      expect(accepts({ [field]: invalid })).toBe(false);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/bria/guided-remove-background",
      asOf: "2026-10-15",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "briagrb"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Bria Guided Remove Background"
    );
  });
});
