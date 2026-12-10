import { describe, expect, it } from "vitest";
import { FalOpenaiGptImage2RequestSchema as schema } from "@apicity/fal/zod";
const pin = {
  prompt: "A blue ceramic cup on a white table.",
  quality: "low",
  num_images: 1,
  image_size: { width: 1024, height: 640 },
};

describe("fal GPT Image 2", () => {
  it("enforces concrete dimensions, area and aspect ratio", () => {
    for (const image_size of [
      { width: 1024, height: 640 },
      { width: 3840, height: 2160 },
      { width: 1536, height: 512 },
    ])
      expect(schema.safeParse({ ...pin, image_size }).success).toBe(true);
    for (const image_size of [
      { width: 1023, height: 640 },
      { width: 3856, height: 2160 },
      { width: 512, height: 512 },
      { width: 3840, height: 2176 },
      { width: 2048, height: 512 },
    ])
      expect(schema.safeParse({ ...pin, image_size }).success).toBe(false);
  });
});
