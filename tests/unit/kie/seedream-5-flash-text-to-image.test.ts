import { describe, expect, it } from "vitest";
import { SeedreamFlashTextToImageRequestSchema } from "@apicity/kie/zod";

const model = "seedream/5-flash-text-to-image" as const;
const schema = SeedreamFlashTextToImageRequestSchema;

describe("Seedream 5 Flash text-to-image", () => {
  it.each([3, 5000])("accepts a %i-character prompt", (length) => {
    expect(
      schema.safeParse({ model, input: { prompt: "p".repeat(length) } }).success
    ).toBe(true);
  });

  it.each([0, 2, 5001])("rejects a %i-character prompt", (length) => {
    expect(
      schema.safeParse({ model, input: { prompt: "p".repeat(length) } }).success
    ).toBe(false);
  });

  it.each([
    { size: "4K" },
    { aspect_ratio: "auto" },
    { output_format: "webp" },
    { nsfw_checker: "false" },
  ])("rejects unsupported input %j", (extra) => {
    expect(
      schema.safeParse({ model, input: { prompt: "A blue teapot", ...extra } })
        .success
    ).toBe(false);
  });
});
