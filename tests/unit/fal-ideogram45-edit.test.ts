import { describe, expect, it } from "vitest";
import { FalIdeogramV4p5EditRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
const endpoint = "ideogram/v4.5/edit";
const base = {
  prompt: "Add a welcome sign",
  image_url: "https://example.com/image.png",
};
describe("Ideogram 4.5 edit", () => {
  it("limits reference images according to mask presence", () => {
    const refs = Array<string>(4).fill(base.image_url);
    expect(
      schema.safeParse({ ...base, reference_image_urls: refs }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...base,
        reference_image_urls: [...refs, base.image_url],
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...base, reference_image_urls: refs, mask_url: null })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...base,
        reference_image_urls: refs,
        mask_url: base.image_url,
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...base,
        reference_image_urls: refs.slice(1),
        mask_url: base.image_url,
      }).success
    ).toBe(true);
  });
  it("preserves geometry for masked and high-precision edits", () => {
    for (const mode of [
      { mask_url: base.image_url },
      { edit_precision: "high" },
    ]) {
      expect(schema.safeParse({ ...base, ...mode }).success).toBe(true);
      expect(
        schema.safeParse({ ...base, ...mode, image_size: "square_hd" }).success
      ).toBe(false);
    }
  });
  it("defaults omitted custom dimensions and permits nullable seed", () => {
    expect(
      schema.parse({ ...base, image_size: {}, seed: null }).image_size
    ).toEqual({ width: 512, height: 512 });
  });
  it.each([0, 9, 1.5])("rejects image count %s", (num_images) => {
    expect(schema.safeParse({ ...base, num_images }).success).toBe(false);
  });
  it("estimates one medium image by default", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: base }).usd
    ).toBe(0.06);
  });
});
