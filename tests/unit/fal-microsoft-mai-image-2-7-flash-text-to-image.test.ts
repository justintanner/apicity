import { describe, expect, it } from "vitest";
import { FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema as schema } from "@apicity/fal/zod";

describe("MAI-Image-2.7 Flash text-to-image", () => {
  it("enforces the Flash prompt limit and accepts the 2K preset", () => {
    expect(schema.safeParse({ prompt: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "x".repeat(20001) }).success).toBe(false);
    expect(
      schema.safeParse({
        prompt: "x".repeat(20000),
        resolution: "2K",
        image_size: "landscape_16_9",
        background: "transparent",
        output_format: "webp",
        sync_mode: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ prompt: "Teapot", resolution: "4K" }).success
    ).toBe(false);
  });
});
