import { describe, expect, it } from "vitest";
import { createXai } from "@apicity/xai";

const provider = createXai({ apiKey: "sk-test-key" });

function generationPayload(duration: number) {
  return {
    prompt: "A cinematic tracking shot through a neon city",
    duration,
  };
}

function imageToVideoPayload(duration: number) {
  return {
    prompt: "Animate the still image",
    image: "https://example.com/still.png",
    duration,
  };
}

describe("xAI video duration schemas", () => {
  it.each([0, 6.5, 16])(
    "rejects unsupported generation duration %s",
    (duration) => {
      const result = provider.post.v1.videos.generations.schema.safeParse(
        generationPayload(duration)
      );

      expect(result.success).toBe(false);
    }
  );

  it.each([0, 6.5, 16])(
    "rejects unsupported image-to-video duration %s",
    (duration) => {
      const result =
        provider.post.v1.videos.generations.imageToVideo.schema.safeParse(
          imageToVideoPayload(duration)
        );

      expect(result.success).toBe(false);
    }
  );
});
