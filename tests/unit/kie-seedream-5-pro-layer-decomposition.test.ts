import { describe, expect, it } from "vitest";
import { SeedreamProLayerDecompositionRequestSchema } from "@apicity/kie/zod";

const IMAGE_URL = "https://example.com/source.webp";

describe("KIE Seedream 5 Pro layer decomposition contract", () => {
  it.each([
    {
      name: "missing image_url",
      input: { prompt: "Separate the subject" },
    },
    {
      name: "plural image_urls",
      input: { image_urls: [IMAGE_URL] },
    },
    {
      name: "array image_url",
      input: { image_url: [IMAGE_URL] },
    },
    {
      name: "unsupported size",
      input: { image_url: IMAGE_URL, size: "4K" },
    },
    {
      name: "unsupported output format",
      input: { image_url: IMAGE_URL, output_format: "jpg" },
    },
    {
      name: "overlong prompt",
      input: { image_url: IMAGE_URL, prompt: "x".repeat(5001) },
    },
  ])("rejects $name locally", ({ input }) => {
    expect(
      SeedreamProLayerDecompositionRequestSchema.safeParse({
        model: "seedream/5-pro-layer-decomposition",
        input,
      }).success
    ).toBe(false);
  });
});
