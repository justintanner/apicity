import { describe, expect, it } from "vitest";
import { FalFlux3TextToImageRequestSchema as schema } from "@apicity/fal/zod";
describe("FLUX 3 text-to-image", () => {
  it("requires no reference image and applies defaults", () =>
    expect(schema.parse({ prompt: "Fox" })).toEqual({
      prompt: "Fox",
      aspect_ratio: "auto",
      resolution: "1k",
      enable_prompt_expansion: false,
      safety_tolerance: 2,
      output_format: "jpeg",
      sync_mode: false,
      version: "latest",
    }));
  it("omits the edit-only image field from the request schema", () =>
    expect(schema.shape).not.toHaveProperty("image_urls"));
  it.each(["512sq", "768sq", "1k", "1.5k", "2k", "4k"])(
    "supports resolution%s",
    (resolution) =>
      expect(schema.safeParse({ prompt: "Fox", resolution }).success).toBe(true)
  );
  it("rejects unsupported output controls", () => {
    expect(schema.safeParse({ prompt: "Fox", resolution: "8k" }).success).toBe(
      false
    );
    expect(
      schema.safeParse({ prompt: "Fox", safety_tolerance: 5 }).success
    ).toBe(false);
  });
});
