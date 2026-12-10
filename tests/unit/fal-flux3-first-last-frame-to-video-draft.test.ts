import { describe, expect, it } from "vitest";
import { FalFlux3FirstLastFrameToVideoDraftRequestSchema as schema } from "@apicity/fal/zod";

describe("FLUX 3 first-last-frame-to-video draft", () => {
  it("uses five-second defaults and validates numeric duration boundaries", () => {
    expect(
      schema.parse({
        prompt: "A paper boat",
        end_image_url: "https://example.com/man.jpg",
        start_image_url: "data:image/jpeg;base64,aaaa",
      })
    ).toEqual({
      prompt: "A paper boat",
      end_image_url: "https://example.com/man.jpg",
      start_image_url: "data:image/jpeg;base64,aaaa",
      duration: 5,
      aspect_ratio: "auto",
      generate_audio: true,
      safety_tolerance: 2,
    });
    for (const duration of [5, 20]) {
      expect(
        schema.safeParse({
          prompt: "boat",
          end_image_url: "https://example.com/man.jpg",
          start_image_url: "https://example.com/cat.jpg",
          duration,
        }).success
      ).toBe(true);
    }
    for (const duration of [4, 21, 5.5, "5", "auto"]) {
      expect(
        schema.safeParse({
          prompt: "boat",
          end_image_url: "https://example.com/man.jpg",
          start_image_url: "https://example.com/cat.jpg",
          duration,
        }).success
      ).toBe(false);
    }
    expect(
      schema.safeParse({
        prompt: "boat",
        end_image_url: "https://example.com/man.jpg",
        start_image_url: "https://example.com/cat.jpg",
        safety_tolerance: 5,
      }).success
    ).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: "cat" }).success).toBe(false);
    for (const imageField of ["start_image_url", "end_image_url"]) {
      expect(
        schema.safeParse({
          prompt: "cat",
          [imageField]: "https://example.com/frame.jpg",
        }).success
      ).toBe(false);
    }
    expect(Object.keys(schema.shape)).not.toContain("resolution");
  });
});
