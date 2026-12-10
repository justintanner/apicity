import { describe, expect, it } from "vitest";
import { FalKlingV4FlashTextToVideoRequestSchema as schema } from "@apicity/fal/zod";

describe("Kling 4.0 Flash text-to-video", () => {
  it("describes the prompt, six aspect ratios and 720p duration limits", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "aspect_ratio",
    ]);
    expect(schema.parse({ prompt: "A boat" })).toEqual({
      prompt: "A boat",
      duration: 5,
      resolution: "720p",
      aspect_ratio: "16:9",
    });
    expect(schema.safeParse({}).success).toBe(false);
    for (const aspect_ratio of ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"]) {
      expect(
        schema.safeParse({
          prompt: "x".repeat(26000),
          aspect_ratio,
          duration: 20,
        }).success
      ).toBe(true);
    }
    for (const invalid of [
      { duration: 2 },
      { duration: 21 },
      { duration: 3.5 },
      { prompt: null },
      { prompt: "x".repeat(26001) },
      { resolution: "1080p" },
      { aspect_ratio: "auto" },
    ]) {
      expect(schema.safeParse({ prompt: "x", ...invalid }).success).toBe(false);
    }
  });
});
