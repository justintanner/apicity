import { describe, expect, it } from "vitest";
import { type FalNanoBanana3DensePerceptionRequest } from "@apicity/fal";
import { FalNanoBanana3DensePerceptionRequestSchema as schema } from "@apicity/fal/zod";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: the metric depth of cat1.jpg at 1K with minimal
// thinking.
const recorded = {
  image_url: cat1,
  task: "metric_depth",
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3DensePerceptionRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 3 dense perception contract", () => {
  it("follows the live field order, requires image_url and task and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "image_url",
      "task",
      "target",
      "prompt",
      "aspect_ratio",
      "resolution",
      "thinking_level",
      "seed",
      "sync_mode",
      "safety_tolerance",
    ]);
    // The default resolution is 2K and the default thinking level is high,
    // which the card recommends for dense perception.
    expect(schema.parse({ image_url: cat1, task: "surface_normals" })).toEqual({
      image_url: cat1,
      task: "surface_normals",
      target: "",
      prompt: "",
      aspect_ratio: "auto",
      resolution: "2K",
      thinking_level: "high",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing image_url and a missing task are what fal's validator
    // refused with a 422 on 2026-12-09.
    const missing = schema.safeParse({ resolution: "1K" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_url"],
      ["task"],
    ]);
    expect(accepts({ image_url: null })).toBe(false);
    // fal ignored unknown output_format and background fields in the same
    // probes.
    expect(accepts({ output_format: "gif" })).toBe(true);
    expect(accepts({ background: "sideways" })).toBe(true);
  });

  it("takes one of the three tasks, never null", () => {
    for (const task of [
      "instance_segmentation",
      "metric_depth",
      "surface_normals",
    ])
      expect(accepts({ task })).toBe(true);
    // "depth" and null were refused by fal's validator on 2026-12-09.
    for (const task of ["depth", null]) expect(accepts({ task })).toBe(false);
  });

  it("caps target at 5000 and prompt at 50000 characters, never null", () => {
    // The bounds passed, and one character more and null were refused, on
    // 2026-12-09.
    expect(accepts({ target: "x".repeat(5000) })).toBe(true);
    for (const target of ["x".repeat(5001), null])
      expect(accepts({ target })).toBe(false);
    expect(
      accepts({ task: "instance_segmentation", target: "cat", prompt: "" })
    ).toBe(true);
    expect(accepts({ prompt: "x".repeat(50000) })).toBe(true);
    for (const prompt of ["x".repeat(50001), null])
      expect(accepts({ prompt })).toBe(false);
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
