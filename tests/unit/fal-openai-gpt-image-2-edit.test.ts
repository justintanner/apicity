import { describe, expect, it } from "vitest";
import { FalOpenaiGptImage2EditRequestSchema as schema } from "@apicity/fal/zod";
const request = {
  prompt: "Add a blue bow tie.",
  image_urls: ["https://example.com/cat.jpg"],
};

describe("fal GPT Image 2 edit", () => {
  it("defaults edit sizing to auto and exposes the upstream mask field", () => {
    expect(schema.parse(request)).toEqual({
      ...request,
      image_size: "auto",
      background: "auto",
      quality: "high",
      num_images: 1,
      output_format: "png",
      sync_mode: false,
      enable_safety_checker: true,
    });
    expect(schema.safeParse({ prompt: "cat" }).success).toBe(false);
    expect(schema.safeParse({ ...request, mask_url: null }).success).toBe(true);
    expect(
      schema.safeParse({ ...request, mask_url: "https://example.com/mask.png" })
        .success
    ).toBe(true);
    expect(Object.keys(schema.shape)).not.toContain("mask_image_url");
    expect(
      schema.safeParse({
        ...request,
        image_urls: Array(16).fill("https://example.com/cat.jpg"),
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...request,
        image_urls: Array(17).fill("https://example.com/cat.jpg"),
      }).success
    ).toBe(false);
  });
});
