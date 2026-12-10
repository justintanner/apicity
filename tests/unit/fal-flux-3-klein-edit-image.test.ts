import { describe, expect, it } from "vitest";
import { type FalFlux3KleinEditImageRequest } from "@apicity/fal";
import {
  FalFlux3KleinEditImageLoraRequestSchema as loraSchema,
  FalFlux3KleinEditImageRequestSchema as schema,
} from "@apicity/fal/zod";
const recorded = {
  image_urls: ["data:image/jpeg;base64,/9j/4AAQ"],
  prompt: "Make the photo black and white.",
  enable_prompt_expansion: false,
  seed: 5555,
  num_images: 1,
  output_format: "jpeg",
  image_size: { width: 256, height: 256 },
} satisfies FalFlux3KleinEditImageRequest;

describe("FLUX 3 Klein edit-image", () => {
  it("takes the LoRA endpoint's input without loras", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(loraSchema.shape)
        .filter((key) => key !== "loras")
        .sort()
    );
    expect(schema.safeParse({ ...recorded, image_urls: [] }).success).toBe(
      false
    );
  });
});
