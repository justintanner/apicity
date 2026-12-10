import { describe, expect, it } from "vitest";
import { type FalNanoBanana3VideoToImageRequest } from "@apicity/fal";
import { FalNanoBanana3VideoToImageRequestSchema as schema } from "@apicity/fal/zod";
const clip =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: one image from the 3 s cat1 clip at 1K with minimal
// thinking.
const recorded = {
  prompt: "A movie poster of this cat.",
  video_url: clip,
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3VideoToImageRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 3 video to image contract", () => {
  it("follows the live field order, requires prompt and video_url and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "num_images",
      "seed",
      "aspect_ratio",
      "output_format",
      "safety_tolerance",
      "sync_mode",
      "image_urls",
      "video_url",
      "system_prompt",
      "resolution",
      "limit_generations",
      "enable_web_search",
      "thinking_level",
    ]);
    // The default resolution is 1K and the default thinking level is medium.
    expect(schema.parse({ prompt: "abc", video_url: clip })).toEqual({
      prompt: "abc",
      num_images: 1,
      aspect_ratio: "auto",
      output_format: "png",
      safety_tolerance: "4",
      sync_mode: false,
      video_url: clip,
      system_prompt: "",
      resolution: "1K",
      limit_generations: true,
      enable_web_search: false,
      thinking_level: "medium",
    });
    // A missing prompt and a missing video_url are what fal's validator
    // refused with a 422 on 2026-12-09.
    const missing = schema.safeParse({ resolution: "1K" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["prompt"],
      ["video_url"],
    ]);
    for (const value of [null, 42])
      expect(accepts({ video_url: value })).toBe(false);
    // fal ignored unknown background and enable_image_search fields in the
    // same probes.
    expect(accepts({ background: "sideways" })).toBe(true);
    expect(accepts({ enable_image_search: "maybe" })).toBe(true);
  });

  it("bounds prompt to 3-50000 and system_prompt to 50000 characters, never null", () => {
    // The bounds passed, and one character past them and null were refused,
    // on 2026-12-09.
    for (const prompt of ["abc", "x".repeat(50000)])
      expect(accepts({ prompt })).toBe(true);
    for (const prompt of ["ab", "x".repeat(50001), null])
      expect(accepts({ prompt })).toBe(false);
    for (const system_prompt of ["", "x".repeat(50000)])
      expect(accepts({ system_prompt })).toBe(true);
    for (const system_prompt of ["x".repeat(50001), null])
      expect(accepts({ system_prompt })).toBe(false);
  });

  it("takes 1 to 4 images and up to 14 reference image_urls", () => {
    // num_images 4 passed, and 0, 5, 1.5 and null were refused, on
    // 2026-12-09.
    for (const num_images of [1, 4]) expect(accepts({ num_images })).toBe(true);
    for (const num_images of [0, 5, 1.5, null])
      expect(accepts({ num_images })).toBe(false);
    // 14 and an empty list passed, and 15 and null were refused.
    for (const count of [0, 1, 14])
      expect(accepts({ image_urls: Array(count).fill(cat1) })).toBe(true);
    expect(accepts({ image_urls: Array(15).fill(cat1) })).toBe(false);
    expect(accepts({ image_urls: null })).toBe(false);
    expect(accepts({ image_urls: [42] })).toBe(false);
  });

  it("accepts the fifteen aspect ratios or null", () => {
    for (const aspect_ratio of [
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
      null,
    ])
      expect(accepts({ aspect_ratio })).toBe(true);
    // "2:1" is the value fal's validator refused with a 422 on 2026-12-09.
    expect(accepts({ aspect_ratio: "2:1" })).toBe(false);
  });

  it("accepts the three output formats and the 1K to 8K tiers, never null", () => {
    for (const output_format of ["jpeg", "png", "webp"])
      expect(accepts({ output_format })).toBe(true);
    // "gif" and null were refused on 2026-12-09.
    for (const output_format of ["gif", null])
      expect(accepts({ output_format })).toBe(false);
    // 8K passed, and 16K and null were refused, on 2026-12-09.
    for (const resolution of ["1K", "2K", "4K", "8K"])
      expect(accepts({ resolution })).toBe(true);
    for (const resolution of ["16K", "2k", null])
      expect(accepts({ resolution })).toBe(false);
  });

  it("accepts the three thinking levels or null", () => {
    for (const thinking_level of ["minimal", "medium", "high", null])
      expect(accepts({ thinking_level })).toBe(true);
    // "max" is the value fal's validator refused with a 422 on 2026-12-09.
    expect(accepts({ thinking_level: "max" })).toBe(false);
  });

  it("accepts safety_tolerance as the strings 1 to 6", () => {
    for (const level of ["1", "2", "3", "4", "5", "6"])
      expect(accepts({ safety_tolerance: level })).toBe(true);
    // "7" was refused on 2026-12-09. fal coerced the number 4, but the
    // OpenAPI types the field as a string enum, and the schema follows it.
    for (const level of ["0", "7", 4, null])
      expect(accepts({ safety_tolerance: level })).toBe(false);
  });

  it("takes an integer or null seed and boolean switches, never null", () => {
    // seed 1.5 was refused and seed null passed on 2026-12-09.
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    for (const seed of [1.5, "42"]) expect(accepts({ seed })).toBe(false);
    // "maybe" was refused for all three, and null for limit_generations.
    for (const key of ["sync_mode", "limit_generations", "enable_web_search"]) {
      for (const value of [true, false])
        expect(accepts({ [key]: value })).toBe(true);
      for (const value of ["maybe", 1, null])
        expect(accepts({ [key]: value })).toBe(false);
    }
  });
});
