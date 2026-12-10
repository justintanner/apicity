import { describe, expect, it } from "vitest";
import { SeedreamFlashImageToImageRequestSchema } from "@apicity/kie/zod";

const model = "seedream/5-flash-image-to-image" as const;
const image = "https://example.com/reference.png";
const schema = SeedreamFlashImageToImageRequestSchema;
const input = {
  prompt: "Restyle the scene as watercolor",
  image_urls: [image],
};

describe("Seedream 5 Flash image-to-image", () => {
  it.each([1, 10])("accepts %i reference images", (count) => {
    expect(
      schema.safeParse({
        model,
        input: {
          ...input,
          image_urls: Array.from({ length: count }, () => image),
        },
      }).success
    ).toBe(true);
  });

  it.each([
    undefined,
    [],
    Array.from({ length: 11 }, () => image),
    ["not a URL"],
  ])("rejects invalid references %j", (image_urls) => {
    expect(
      schema.safeParse({ model, input: { ...input, image_urls } }).success
    ).toBe(false);
  });

  it.each([3, 5000])("accepts %i prompt characters", (length) => {
    expect(
      schema.safeParse({
        model,
        input: { ...input, prompt: "p".repeat(length) },
      }).success
    ).toBe(true);
  });

  it.each([2, 5001])("rejects %i prompt characters", (length) => {
    expect(
      schema.safeParse({
        model,
        input: { ...input, prompt: "p".repeat(length) },
      }).success
    ).toBe(false);
  });

  it.each([
    { size: "4K" },
    { aspect_ratio: "auto" },
    { output_format: "webp" },
  ])("rejects unsupported options %j", (options) => {
    expect(
      schema.safeParse({ model, input: { ...input, ...options } }).success
    ).toBe(false);
  });
});
