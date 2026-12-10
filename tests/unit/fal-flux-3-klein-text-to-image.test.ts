import { describe, expect, it } from "vitest";
import { type FalFlux3KleinTextToImageRequest } from "@apicity/fal";
import {
  FalFlux3KleinTextToImageLoraRequestSchema as loraSchema,
  FalFlux3KleinTextToImageRequestSchema as schema,
} from "@apicity/fal/zod";
const recorded = {
  prompt: "A photo of a cat sitting on a windowsill in soft daylight.",
  enable_prompt_expansion: false,
  seed: 5555,
  num_images: 1,
  output_format: "jpeg",
  image_size: { width: 256, height: 256 },
} satisfies FalFlux3KleinTextToImageRequest;

describe("FLUX 3 Klein text-to-image", () => {
  it("takes the LoRA endpoint's input without loras", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(loraSchema.shape)
        .filter((key) => key !== "loras")
        .sort()
    );
    expect(schema.safeParse({ ...recorded, num_images: 5 }).success).toBe(
      false
    );
  });
});
