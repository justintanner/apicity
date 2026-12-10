import { describe, expect, it } from "vitest";
import { type FalOpenaiGptImage2p5SunburstEditRequest } from "@apicity/fal";
import { FalOpenaiGptImage2p5SunburstEditRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt: "A red balloon.",
  image_urls: [
    "https://storage.googleapis.com/falserverless/example_inputs/nano-banana-edit-input.png",
  ],
  quality: "low",
} satisfies FalOpenaiGptImage2p5SunburstEditRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("GPT Image 2.5 Sunburst edit contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_urls",
      "mask_url",
      "image_size",
      "background",
      "quality",
      "num_images",
      "output_format",
      "output_compression",
      "sync_mode",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The prompt for image generation"
    );
    expect(schema.shape.image_urls.description).toBe(
      "The URLs of the images to use as a reference for the generation. A maximum of 16 images are allowed."
    );
    expect(schema.shape.mask_url.description).toBe(
      "The URL of the mask image to use for the generation. This indicates what part of the image to edit."
    );
    expect(schema.shape.image_size.description).toBe(
      "The size of the generated image. Use 'auto' to infer from input images."
    );
    expect(schema.shape.background.description).toBe(
      "Background for the generated image"
    );
    expect(schema.shape.quality.description).toBe(
      "Quality for the generated image. Higher settings increase detail, latency, and token usage. Use 'auto' to let the model choose."
    );
    expect(schema.shape.num_images.description).toBe(
      "Number of images to generate"
    );
    expect(schema.shape.output_format.description).toBe(
      "Output format for the images"
    );
    expect(schema.shape.output_compression.description).toBe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    );
    expect(schema.shape.sync_mode.description).toBe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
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

  it("accepts a null mask_url", () => {
    expect(accepts({ mask_url: null })).toBe(true);
  });

  it("accepts the documented background values", () => {
    expect(accepts({ background: "auto" })).toBe(true);
    expect(accepts({ background: "transparent" })).toBe(true);
    expect(accepts({ background: "opaque" })).toBe(true);
    expect(accepts({ background: "not-a-documented-value" })).toBe(false);
    expect(accepts({ background: null })).toBe(false);
  });

  it("accepts the documented quality values", () => {
    expect(accepts({ quality: "auto" })).toBe(true);
    expect(accepts({ quality: "low" })).toBe(true);
    expect(accepts({ quality: "medium" })).toBe(true);
    expect(accepts({ quality: "high" })).toBe(true);
    expect(accepts({ quality: "xhigh" })).toBe(true);
    expect(accepts({ quality: "max" })).toBe(true);
    expect(accepts({ quality: "not-a-documented-value" })).toBe(false);
    expect(accepts({ quality: null })).toBe(false);
  });

  it("bounds the num_images number", () => {
    expect(accepts({ num_images: 1 })).toBe(true);
    expect(accepts({ num_images: 0 })).toBe(false);
    expect(accepts({ num_images: 10 })).toBe(true);
    expect(accepts({ num_images: 11 })).toBe(false);
  });

  it("accepts the documented output_format values", () => {
    expect(accepts({ output_format: "jpeg" })).toBe(true);
    expect(accepts({ output_format: "png" })).toBe(true);
    expect(accepts({ output_format: "webp" })).toBe(true);
    expect(accepts({ output_format: "not-a-documented-value" })).toBe(false);
    expect(accepts({ output_format: null })).toBe(false);
  });

  it("accepts a null output_compression", () => {
    expect(accepts({ output_compression: null })).toBe(true);
  });

  it("bounds the output_compression number", () => {
    expect(accepts({ output_compression: 0 })).toBe(true);
    expect(accepts({ output_compression: -1 })).toBe(false);
    expect(accepts({ output_compression: 100 })).toBe(true);
    expect(accepts({ output_compression: 101 })).toBe(false);
  });
});
