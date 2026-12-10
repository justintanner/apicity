import { describe, expect, it } from "vitest";
import { FalSandAiMagi2ImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
const frame = { image_url: "https://example.com/frame.png" };

describe("MAGI-2 image-to-video", () => {
  it("models the queue OpenAPI inputs, order and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "generate_audio",
      "enable_prompt_expansion",
      "seed",
      "enable_safety_checker",
      "image_url",
      "end_image_url",
      "aspect_ratio",
    ]);
    expect(schema.parse(frame)).toEqual({
      ...frame,
      duration: 5,
      generate_audio: true,
      enable_safety_checker: true,
      aspect_ratio: "16:9",
    });
  });

  // Each row matches a free 422 pairing probe run on 2026-12-09: fal refused
  // the invalid values and accepted the valid ones.
  it("accepts and refuses the bounds fal's validator enforced", () => {
    for (const valid of [
      { duration: 4 },
      { duration: 30 },
      { prompt: "p".repeat(15000) },
      { prompt: "" },
      { prompt: null },
      { seed: 0 },
      { seed: 4294967295 },
      { seed: null },
      { end_image_url: null },
      { end_image_url: "https://example.com/last.png" },
      { enable_prompt_expansion: null },
      { aspect_ratio: "21:9" },
      { aspect_ratio: "9:16" },
      { generate_audio: false, enable_safety_checker: false },
    ]) {
      expect(schema.safeParse({ ...frame, ...valid }).success).toBe(true);
    }
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ image_url: null }).success).toBe(false);
    for (const invalid of [
      { duration: 3 },
      { duration: 31 },
      { duration: 4.5 },
      { duration: null },
      { prompt: "p".repeat(15001) },
      { seed: -1 },
      { seed: 4294967296 },
      { seed: 1.5 },
      { aspect_ratio: "2:1" },
      { aspect_ratio: "auto" },
      { aspect_ratio: null },
      { generate_audio: null },
      { generate_audio: "maybe" },
      { enable_prompt_expansion: "maybe" },
      { enable_safety_checker: null },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(schema.safeParse({ ...frame, ...invalid }).success).toBe(false);
    }
  });
});
