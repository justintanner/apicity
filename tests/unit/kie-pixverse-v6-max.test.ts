import { describe, it, expect } from "vitest";
import {
  PixverseV6MaxImageToVideoRequestSchema,
  PixverseV6MaxTaskResultJsonSchema,
  PixverseV6MaxTextToVideoRequestSchema,
} from "../../packages/provider/kie/src/zod";

const TEXT = "pixverse-v6-max/text-to-video";
const IMAGE = "pixverse-v6-max/image-to-video";
const FRAME = "https://example.com/first-frame.png";

// The docs' own example payloads (2026-10-25), callBackUrl aside.
const TEXT_INPUT = {
  prompt:
    "A cinematic tracking shot of a skateboarder racing through a neon-lit rainy city at night",
  aspect_ratio: "16:9",
  quality: "720p",
  duration: 5,
  generate_audio_switch: false,
  seed: 123456,
} as const;
const IMAGE_INPUT = {
  prompt: "Use the supplied image as the exact first frame",
  image_urls: [FRAME],
  quality: "720p",
  duration: 5,
  generate_audio_switch: false,
  seed: 123456,
} as const;

const text = (input: Record<string, unknown>) =>
  PixverseV6MaxTextToVideoRequestSchema.safeParse({ model: TEXT, input });
const image = (input: Record<string, unknown>) =>
  PixverseV6MaxImageToVideoRequestSchema.safeParse({ model: IMAGE, input });
const without = (input: Record<string, unknown>, field: string) =>
  Object.fromEntries(Object.entries(input).filter(([key]) => key !== field));

describe("PixVerse V6 Max createTask models", () => {
  it("keeps every field upstream marks required and defaults audio off", () => {
    for (const field of ["prompt", "aspect_ratio", "quality", "duration"]) {
      expect(text(without(TEXT_INPUT, field)).success, field).toBe(false);
    }
    for (const field of ["prompt", "image_urls", "quality", "duration"]) {
      expect(image(without(IMAGE_INPUT, field)).success, field).toBe(false);
    }

    const parsed = text(
      without(without(TEXT_INPUT, "seed"), "generate_audio_switch")
    );
    expect(parsed.success).toBe(true);
    expect(parsed.data?.input.generate_audio_switch).toBe(false);
    expect(parsed.data?.input.seed).toBeUndefined();
    expect(
      image(without(IMAGE_INPUT, "generate_audio_switch")).data?.input
        .generate_audio_switch
    ).toBe(false);
  });

  it.each([
    ["an empty prompt", { prompt: "" }],
    ["a prompt over 5000 characters", { prompt: "x".repeat(5001) }],
    ["an undocumented aspect ratio", { aspect_ratio: "4:5" }],
    ["an undocumented quality", { quality: "2160p" }],
    [
      "upper-case quality, which the cost table cannot select",
      { quality: "720P" },
    ],
    ["a zero duration", { duration: 0 }],
    ["a 16 s duration", { duration: 16 }],
    ["a fractional duration", { duration: 2.5 }],
    ["a string duration", { duration: "5" }],
    ["a negative seed", { seed: -1 }],
    ["a seed above 2147483647", { seed: 2147483648 }],
    ["a string audio switch", { generate_audio_switch: "true" }],
  ])("rejects text-to-video with %s", (_label, patch) => {
    expect(text({ ...TEXT_INPUT, ...patch }).success).toBe(false);
  });

  it("accepts the documented boundaries", () => {
    expect(
      text({ ...TEXT_INPUT, prompt: "x", duration: 1, seed: 0 }).success
    ).toBe(true);
    expect(
      text({
        ...TEXT_INPUT,
        prompt: "x".repeat(5000),
        aspect_ratio: "21:9",
        quality: "1080p",
        duration: 15,
        seed: 2147483647,
      }).success
    ).toBe(true);
    expect(
      image({ ...IMAGE_INPUT, quality: "360p", duration: 1 }).success
    ).toBe(true);
  });

  it.each([
    ["no image", { image_urls: [] }],
    ["two images", { image_urls: [FRAME, FRAME] }],
    ["a bare file name", { image_urls: ["first-frame.png"] }],
    ["a string instead of an array", { image_urls: FRAME }],
    ["an empty prompt", { prompt: "" }],
    ["a 16 s duration", { duration: 16 }],
  ])("rejects image-to-video with %s", (_label, patch) => {
    expect(image({ ...IMAGE_INPUT, ...patch }).success).toBe(false);
  });

  it("accepts an OSS first-frame address, which upstream lists beside HTTP(S)", () => {
    expect(
      image({ ...IMAGE_INPUT, image_urls: ["oss://bucket/first-frame.png"] })
        .success
    ).toBe(true);
  });

  it("validates the task result JSON", () => {
    const clip =
      "https://tempfile.aiquickdraw.com/pixverse-v6/1792749298819-oqsde536h2.mp4";
    expect(
      PixverseV6MaxTaskResultJsonSchema.parse({ resultUrls: [clip] })
    ).toEqual({ resultUrls: [clip] });
    expect(PixverseV6MaxTaskResultJsonSchema.safeParse({}).success).toBe(false);
    expect(
      PixverseV6MaxTaskResultJsonSchema.safeParse({ resultUrls: [] }).success
    ).toBe(false);
  });
});
