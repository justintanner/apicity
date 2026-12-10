import { describe, expect, it } from "vitest";
import { type FalNanoBanana3SvgLayeringRequest } from "@apicity/fal";
import { FalNanoBanana3SvgLayeringRequestSchema as schema } from "@apicity/fal/zod";
// The recorded call: a short prompt at 1K with minimal thinking, no images.
const recorded = {
  prompt: "A flat icon of a yellow sun above a blue wave",
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3SvgLayeringRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

function urls(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `https://example.com/${index}.png`
  );
}

describe("Nano Banana 3 SVG layering contract", () => {
  it("follows the live field order, requires prompt and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "system_prompt",
      "image_urls",
      "aspect_ratio",
      "resolution",
      "thinking_level",
      "seed",
      "sync_mode",
      "safety_tolerance",
    ]);
    // The default resolution is 1K and the default thinking level is medium,
    // unlike layer decomposition (2K, high).
    expect(schema.parse({ prompt: "abc" })).toEqual({
      prompt: "abc",
      system_prompt: "",
      aspect_ratio: "auto",
      resolution: "1K",
      thinking_level: "medium",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing prompt is what fal's validator refused with a 422 on
    // 2026-12-09.
    const missing = schema.safeParse({ resolution: "1K" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["prompt"],
    ]);
    // fal ignored unknown output_format and background fields in the same
    // probes.
    expect(accepts({ output_format: "gif" })).toBe(true);
    expect(accepts({ background: "sideways" })).toBe(true);
  });

  it("bounds prompt to 3 to 50000 characters and never takes null", () => {
    // 3 and 50000 passed, and 2, 50001 and null were refused, by fal's
    // validator on 2026-12-09.
    expect(accepts({ prompt: "abc" })).toBe(true);
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    for (const prompt of ["ab", "x".repeat(50001), null])
      expect(accepts({ prompt })).toBe(false);
  });

  it("caps system_prompt at 50000 characters and never takes null", () => {
    // 50000 passed, and 50001 and null were refused, on 2026-12-09.
    expect(accepts({ system_prompt: "" })).toBe(true);
    expect(accepts({ system_prompt: "x".repeat(50000) })).toBe(true);
    for (const system_prompt of ["x".repeat(50001), null])
      expect(accepts({ system_prompt })).toBe(false);
  });

  it("takes up to fourteen reference image URLs, never null", () => {
    // 0 and 14 passed, and 15, null, a bare string and a number item were
    // refused, by fal's validator on 2026-12-09.
    for (const image_urls of [[], urls(1), urls(14)])
      expect(accepts({ image_urls })).toBe(true);
    for (const image_urls of [urls(15), null, "https://example.com/0.png", [1]])
      expect(accepts({ image_urls })).toBe(false);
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

  it("accepts the 1K to 8K tiers, never null", () => {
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
    // "7" and the number 4 were refused by fal's validator on 2026-12-09.
    for (const level of ["0", "7", 4, null])
      expect(accepts({ safety_tolerance: level })).toBe(false);
  });

  it("takes an integer or null seed and a boolean sync_mode", () => {
    // seed 1.5 was refused and seed null passed on 2026-12-09.
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    for (const seed of [1.5, "42"]) expect(accepts({ seed })).toBe(false);
    for (const value of [true, false])
      expect(accepts({ sync_mode: value })).toBe(true);
    // "maybe" was refused on 2026-12-09.
    for (const value of ["maybe", 1, null])
      expect(accepts({ sync_mode: value })).toBe(false);
  });
});
