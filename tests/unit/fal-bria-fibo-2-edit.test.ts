import { describe, expect, it } from "vitest";
import { FalBriaFibo2EditRequestSchema as schema } from "@apicity/fal/zod";

const image = "https://example.com/cat.jpg";
describe("Bria Fibo 2 edit contract", () => {
  it("requires one to four reference images", () => {
    expect(schema.safeParse({}).success).toBe(false);
    for (const image_urls of [null, [], [image, image, image, image, image]])
      expect(schema.safeParse({ image_urls }).success).toBe(false);
    for (const image_urls of [[image], [image, image, image, image]])
      expect(schema.safeParse({ image_urls }).success).toBe(true);
  });
  it("matches archived defaults, seed bounds and nullable inputs", () => {
    expect(schema.parse({ image_urls: [image] })).toEqual({
      image_urls: [image],
      seed: 5555,
      sync_mode: false,
    });
    expect(
      schema.safeParse({
        image_urls: [image],
        instruction: null,
        vgl: null,
        mask_url: null,
        aspect_ratio: null,
      }).success
    ).toBe(true);
    for (const seed of [-1, 2147483648, 1.5])
      expect(schema.safeParse({ image_urls: [image], seed }).success).toBe(
        false
      );
    for (const seed of [0, 2147483647])
      expect(schema.safeParse({ image_urls: [image], seed }).success).toBe(
        true
      );
    expect(
      schema.safeParse({ image_urls: [image], aspect_ratio: "21:9" }).success
    ).toBe(true);
    expect(
      schema.safeParse({ image_urls: [image], aspect_ratio: "6:7" }).success
    ).toBe(false);
  });
  it("preserves open VGL edit fields while validating nested known fields", () => {
    const vgl = {
      edit_instruction: "Add a scarf",
      custom_field: { value: 1 },
      objects: [{ relationship: "beside vase" }],
      text_render: [{ text: "CAT" }],
    };
    expect(schema.parse({ image_urls: [image], vgl }).vgl).toMatchObject(vgl);
    for (const invalid of [
      { edit_instruction: 42 },
      { objects: [{}] },
      { text_render: [{}] },
      { lighting: { direction: 42 } },
    ])
      expect(
        schema.safeParse({ image_urls: [image], vgl: invalid }).success
      ).toBe(false);
  });
});
