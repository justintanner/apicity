import { describe, expect, it } from "vitest";
import { FalFlux3EditImageRequestSchema as schema } from "@apicity/fal/zod";
const input = {
  prompt: "Watercolor",
  image_urls: ["https://example.com/image.png"],
};
describe("FLUX3 edit image", () => {
  it("applies documented defaults", () =>
    expect(schema.parse(input)).toEqual({
      ...input,
      aspect_ratio: "auto",
      resolution: "1k",
      enable_prompt_expansion: false,
      safety_tolerance: 2,
      output_format: "jpeg",
      sync_mode: false,
      version: "latest",
    }));
  it.each([1, 10])("accepts%s references", (count) =>
    expect(
      schema.safeParse({
        ...input,
        image_urls: Array(count).fill("data:image/png;base64,AA=="),
      }).success
    ).toBe(true)
  );
  it.each([0, 11])("rejects%s references", (count) =>
    expect(
      schema.safeParse({ ...input, image_urls: Array(count).fill("image") })
        .success
    ).toBe(false)
  );
  it.each(["512sq", "768sq", "1k", "1.5k", "2k", "4k"])(
    "accepts resolution%s",
    (resolution) =>
      expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );
  it.each([-1, 1.5, 5])("rejects safety tolerance%s", (safety_tolerance) =>
    expect(schema.safeParse({ ...input, safety_tolerance }).success).toBe(false)
  );
  it("supports sync data URI mode", () =>
    expect(
      schema.parse({ ...input, sync_mode: true, output_format: "png" })
        .sync_mode
    ).toBe(true));
  it("requires the documented version", () =>
    expect(schema.safeParse({ ...input, version: "invalid" }).success).toBe(
      false
    ));
});
