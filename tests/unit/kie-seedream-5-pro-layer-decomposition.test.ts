import { describe, expect, it } from "vitest";

import {
  createKie,
  type SeedreamProLayerDecompositionParsedRequest,
  type SeedreamProLayerDecompositionRequestInput,
} from "@apicity/kie";
import {
  MediaGenerationRequestSchema,
  SeedreamProLayerDecompositionRequestSchema,
} from "@apicity/kie/zod";

const IMAGE_URL = "https://example.com/source.webp";

describe("KIE Seedream 5 Pro layer decomposition contract", () => {
  const provider = createKie({ apiKey: "test-key" });

  it("accepts automatic requests and materializes documented defaults", () => {
    const request: SeedreamProLayerDecompositionRequestInput = {
      model: "seedream/5-pro-layer-decomposition",
      input: { image_url: IMAGE_URL },
    };

    const parsed: SeedreamProLayerDecompositionParsedRequest =
      SeedreamProLayerDecompositionRequestSchema.parse(request);

    expect(parsed.input).toMatchObject({
      image_url: IMAGE_URL,
      size: "auto",
      output_format: "jpeg",
    });
    expect(MediaGenerationRequestSchema.safeParse(request).success).toBe(true);
    expect(
      provider.post.api.v1.jobs.createTask.schema.safeParse(request).success
    ).toBe(true);
  });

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
