import { describe, expect, it } from "vitest";
import { type FalMinimaxH3ReferenceToVideoLoraRequest } from "@apicity/fal";
import { FalMinimaxH3ReferenceToVideoLoraRequestSchema as schema } from "@apicity/fal/zod";
const minimal = {
  prompt: "Image 1 is the cat. The cat blinks.",
  loras: [{ path: "https://example.com/lora.safetensors" }],
} satisfies FalMinimaxH3ReferenceToVideoLoraRequest;

describe("MiniMax H3 reference-to-video LoRA", () => {
  it("accepts optional modalities and enforces the combined reference cap", () => {
    expect(schema.parse(minimal)).toMatchObject({
      duration: 5,
      resolution: "2K",
      aspect_ratio: "adaptive",
      loras: [{ scale: 1 }],
    });
    expect(
      schema.safeParse({
        ...minimal,
        reference_audio_urls: ["https://example.com/audio.wav"],
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...minimal,
        reference_image_urls: ["data:image/jpeg;base64,aaaa"],
      }).success
    ).toBe(true);
    const references = {
      ...minimal,
      reference_image_urls: Array<string>(9).fill(
        "https://example.com/cat.jpg"
      ),
      reference_video_urls: Array<string>(3).fill(
        "https://example.com/video.mp4"
      ),
    };
    expect(schema.safeParse(references).success).toBe(true);
    expect(
      schema.safeParse({
        ...references,
        reference_audio_urls: ["https://example.com/audio.wav"],
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...minimal,
        reference_image_urls: Array<string>(10).fill(
          "https://example.com/cat.jpg"
        ),
      }).success
    ).toBe(false);
    expect(schema.safeParse({ ...minimal, loras: [] }).success).toBe(false);
    expect(schema.safeParse({ ...minimal, duration: 4 }).success).toBe(false);
    expect(schema.safeParse({ ...minimal, duration: 15 }).success).toBe(true);
    expect(schema.safeParse({ ...minimal, resolution: "480p" }).success).toBe(
      false
    );
  });
});
