import { describe, expect, it } from "vitest";
import { type FalMicrosoftMaiImage2p7TextToImageRequest } from "@apicity/fal";
import { FalMicrosoftMaiImage2p7TextToImageRequestSchema as schema } from "@apicity/fal/zod";
// The recorded request: a prompt and nothing else.
const recorded = {
  prompt: "A ceramic teapot beside a sunlit window.",
} satisfies FalMicrosoftMaiImage2p7TextToImageRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MAI-Image-2.7 text-to-image contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_size",
      "resolution",
      "background",
      "output_format",
      "sync_mode",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The text prompt to generate an image from."
    );
    expect(schema.shape.image_size.description).toBe(
      "The size of the generated image. Each side must be at least 768 pixels and the total pixel count at most 4,194,304 (2048x2048). Custom sizes are rounded down to a multiple of 16."
    );
    expect(schema.shape.resolution.description).toBe(
      'Resolution of preset image sizes: "1K" (about 1 megapixel) or "2K" (each side doubled). Ignored for custom sizes.'
    );
    expect(schema.shape.background.description).toBe(
      'Use "transparent" for a transparent background (requires png or webp output).'
    );
    expect(schema.shape.output_format.description).toBe(
      "The format of the generated image."
    );
    expect(schema.shape.sync_mode.description).toBe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires only the prompt", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    expect(schema.safeParse({}).success).toBe(false);
    expect("image_urls" in schema.shape).toBe(false);
  });

  it("bounds prompt", () => {
    expect(accepts({ prompt: "x".repeat(0) })).toBe(false);
    expect(accepts({ prompt: "x".repeat(1) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(32000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(32001) })).toBe(false);
  });

  it("accepts the documented image_size presets and a custom size, defaulting to square_hd", () => {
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
    expect(accepts({ image_size: null })).toBe(false);
    expect(schema.parse(recorded).image_size).toBe("square_hd");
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
