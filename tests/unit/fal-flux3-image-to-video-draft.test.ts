import { describe, expect, it } from "vitest";
import { FalFlux3ImageToVideoDraftRequestSchema as schema } from "@apicity/fal/zod";

describe("FLUX 3 image-to-video draft", () => {
  it("uses auto defaults and validates numeric duration boundaries", () => {
    expect(
      schema.parse({
        prompt: "A paper boat",
        image_url: "data:image/jpeg;base64,aaaa",
      })
    ).toEqual({
      prompt: "A paper boat",
      image_url: "data:image/jpeg;base64,aaaa",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      safety_tolerance: 2,
    });
    for (const duration of [5, 20, "auto"]) {
      expect(
        schema.safeParse({
          prompt: "boat",
          image_url: "https://example.com/cat.jpg",
          duration,
        }).success
      ).toBe(true);
    }
    for (const duration of [4, 21, 5.5, "5"]) {
      expect(
        schema.safeParse({
          prompt: "boat",
          image_url: "https://example.com/cat.jpg",
          duration,
        }).success
      ).toBe(false);
    }
    expect(
      schema.safeParse({
        prompt: "boat",
        image_url: "https://example.com/cat.jpg",
        safety_tolerance: 5,
      }).success
    ).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: "cat" }).success).toBe(false);
    expect(Object.keys(schema.shape)).not.toContain("resolution");
  });
});
