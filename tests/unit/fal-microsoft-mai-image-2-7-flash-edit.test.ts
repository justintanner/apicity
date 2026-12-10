import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type FalMicrosoftMaiImage2p7FlashEditRequest } from "@apicity/fal";
import {
  FalMicrosoftMaiImage2p7FlashEditRequestSchema as schema,
  FalMicrosoftMaiImage2p7EditRequestSchema,
} from "@apicity/fal/zod";
// The recording sends tests/fixtures/cat1.jpg as a data URL; a short URL
// stands in for it here, since these checks never reach fal.
const recorded = {
  prompt: "Add a small red bow tie to the cat.",
  image_urls: ["https://example.com/cat1.jpg"],
} satisfies FalMicrosoftMaiImage2p7FlashEditRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MAI-Image-2.7 Flash edit contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_urls",
      "image_size",
      "resolution",
      "background",
      "output_format",
      "sync_mode",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The instruction describing how to edit the input images."
    );
    expect(schema.shape.image_urls.description).toBe(
      "The URLs of the images to edit or reference (up to 5)."
    );
    expect(schema.shape.image_size.description).toBe(
      "The size of the edited image. If not set, the model picks a size close to the input. Each side must be at least 768 pixels and the total pixel count at most 4,194,304 (2048x2048). Custom sizes are rounded down to a multiple of 16."
    );
    expect(schema.shape.resolution.description).toBe(
      'Resolution of preset image sizes: "1K" (about 1 megapixel) or "2K" (each side doubled). Ignored for custom sizes.'
    );
    expect(schema.shape.background.description).toBe(
      'Use "transparent" for a transparent background (requires png or webp output).'
    );
    expect(schema.shape.output_format.description).toBe(
      "The format of the edited image."
    );
    expect(schema.shape.sync_mode.description).toBe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    );
  });

  it("reuses the 2.7 edit shape as its own schema object", () => {
    expect(schema).not.toBe(FalMicrosoftMaiImage2p7EditRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(
      Object.keys(FalMicrosoftMaiImage2p7EditRequestSchema.shape)
    );
    expect(z.toJSONSchema(schema)).toEqual(
      z.toJSONSchema(FalMicrosoftMaiImage2p7EditRequestSchema)
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires the documented fields", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    const without_image_urls = { ...recorded } as Record<string, unknown>;
    delete without_image_urls.image_urls;
    expect(schema.safeParse(without_image_urls).success).toBe(false);
    const without_prompt = { ...recorded } as Record<string, unknown>;
    delete without_prompt.prompt;
    expect(schema.safeParse(without_prompt).success).toBe(false);
  });

  it("bounds prompt", () => {
    expect(accepts({ prompt: "x".repeat(0) })).toBe(false);
    expect(accepts({ prompt: "x".repeat(1) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(32000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(32001) })).toBe(false);
  });

  it("takes one to five image_urls", () => {
    const urls = (n: number) =>
      Array.from({ length: n }, (_, i) => `https://example.com/${i}.png`);
    expect(accepts({ image_urls: urls(0) })).toBe(false);
    expect(accepts({ image_urls: urls(1) })).toBe(true);
    expect(accepts({ image_urls: urls(5) })).toBe(true);
    expect(accepts({ image_urls: urls(6) })).toBe(false);
  });

  it("accepts the documented image_size presets, a custom size and null", () => {
    for (const preset of [
      "square_hd",
      "portrait_4_3",
      "landscape_4_3",
      "portrait_3_2",
      "landscape_3_2",
      "portrait_16_9",
      "landscape_16_9",
    ]) {
      expect(accepts({ image_size: preset }), preset).toBe(true);
    }
    expect(accepts({ image_size: "square" })).toBe(false);
    expect(accepts({ image_size: "auto" })).toBe(false);
    expect(accepts({ image_size: null })).toBe(true);
    expect(schema.parse(recorded).image_size).toBeUndefined();
    expect(accepts({ image_size: { width: 1024, height: 768 } })).toBe(true);
    expect(accepts({ image_size: { width: 0, height: 768 } })).toBe(false);
    expect(accepts({ image_size: { width: 14142, height: 768 } })).toBe(true);
    expect(accepts({ image_size: { width: 14143, height: 768 } })).toBe(false);
    expect(accepts({ image_size: { width: 1024.5, height: 768 } })).toBe(false);
  });

  // The 768-pixel side minimum, the 4,194,304-pixel cap and the transparent
  // background's png/webp rule are prose in the descriptions. Free 422
  // pairing probes on 2026-11-20 drew no field error for any of them, so
  // the schema mirrors the OpenAPI and leaves them to fal.
  it("leaves the documented-only size and background rules to fal", () => {
    expect(accepts({ image_size: { width: 512, height: 1024 } })).toBe(true);
    expect(accepts({ image_size: { width: 2048, height: 2064 } })).toBe(true);
    expect(accepts({ background: "transparent", output_format: "jpeg" })).toBe(
      true
    );
  });

  it("accepts the documented resolution values", () => {
    expect(accepts({ resolution: "1K" })).toBe(true);
    expect(accepts({ resolution: "2K" })).toBe(true);
    expect(accepts({ resolution: "4K" })).toBe(false);
    expect(accepts({ resolution: null })).toBe(false);
    expect(schema.parse(recorded).resolution).toBe("1K");
  });

  it("accepts the documented background values", () => {
    expect(accepts({ background: "opaque" })).toBe(true);
    expect(accepts({ background: "transparent" })).toBe(true);
    expect(accepts({ background: "auto" })).toBe(false);
    expect(accepts({ background: null })).toBe(false);
    expect(schema.parse(recorded).background).toBe("opaque");
  });

  it("accepts the documented output_format values", () => {
    expect(accepts({ output_format: "jpeg" })).toBe(true);
    expect(accepts({ output_format: "png" })).toBe(true);
    expect(accepts({ output_format: "webp" })).toBe(true);
    expect(accepts({ output_format: "gif" })).toBe(false);
    expect(accepts({ output_format: null })).toBe(false);
    expect(schema.parse(recorded).output_format).toBe("png");
  });

  it("defaults sync_mode to false", () => {
    expect(schema.parse(recorded).sync_mode).toBe(false);
    expect(accepts({ sync_mode: true })).toBe(true);
    expect(accepts({ sync_mode: "yes" })).toBe(false);
  });
});
