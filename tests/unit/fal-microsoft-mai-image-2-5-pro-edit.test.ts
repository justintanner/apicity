import { describe, expect, it } from "vitest";
import { type FalMicrosoftMaiImage2p5ProEditRequest } from "@apicity/fal";
import { FalMicrosoftMaiImage2p5ProEditRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt: "A red balloon.",
  image_url:
    "https://storage.googleapis.com/falserverless/example_inputs/nano-banana-edit-input.png",
} satisfies FalMicrosoftMaiImage2p5ProEditRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MAI Image 2.5 Pro edit contract", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "num_images",
      "aspect_ratio",
      "output_format",
      "sync_mode",
      "image_url",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The instruction describing how to edit the input image(s)."
    );
    expect(schema.shape.num_images.description).toBe(
      "The number of images to generate."
    );
    expect(schema.shape.aspect_ratio.description).toBe(
      'The aspect ratio of the generated image. Use "auto" to match the input or let the model decide.'
    );
    expect(schema.shape.output_format.description).toBe(
      "The format of the generated image."
    );
    expect(schema.shape.sync_mode.description).toBe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    );
    expect(schema.shape.image_url.description).toBe(
      "The URL of the image to edit. Provide one http(s) or data: URL."
    );
  });

  it("leaves the input open, as upstream does", () => {
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("requires the documented fields", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    const without_prompt = { ...recorded } as Record<string, unknown>;
    delete without_prompt.prompt;
    expect(schema.safeParse(without_prompt).success).toBe(false);
  });

  it("bounds prompt", () => {
    expect(accepts({ prompt: "x".repeat(2) })).toBe(false);
    expect(accepts({ prompt: "x".repeat(3) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(5000) })).toBe(true);
    expect(accepts({ prompt: "x".repeat(5001) })).toBe(false);
  });

  it("bounds the num_images number", () => {
    expect(accepts({ num_images: 1 })).toBe(true);
    expect(accepts({ num_images: 0 })).toBe(false);
    expect(accepts({ num_images: 4 })).toBe(true);
    expect(accepts({ num_images: 5 })).toBe(false);
  });

  it("accepts the documented aspect_ratio values", () => {
    expect(accepts({ aspect_ratio: "auto" })).toBe(true);
    expect(accepts({ aspect_ratio: "1:1" })).toBe(true);
    expect(accepts({ aspect_ratio: "4:3" })).toBe(true);
    expect(accepts({ aspect_ratio: "3:4" })).toBe(true);
    expect(accepts({ aspect_ratio: "16:9" })).toBe(true);
    expect(accepts({ aspect_ratio: "9:16" })).toBe(true);
    expect(accepts({ aspect_ratio: "3:2" })).toBe(true);
    expect(accepts({ aspect_ratio: "2:3" })).toBe(true);
    expect(accepts({ aspect_ratio: "not-a-documented-value" })).toBe(false);
    expect(accepts({ aspect_ratio: null })).toBe(false);
  });

  it("accepts the documented output_format values", () => {
    expect(accepts({ output_format: "jpeg" })).toBe(true);
    expect(accepts({ output_format: "png" })).toBe(true);
    expect(accepts({ output_format: "webp" })).toBe(true);
    expect(accepts({ output_format: "not-a-documented-value" })).toBe(false);
    expect(accepts({ output_format: null })).toBe(false);
  });
});
