import { describe, expect, it } from "vitest";
import { type FalNanoBanana3UpsampleRequest } from "@apicity/fal";
import { FalNanoBanana3UpsampleRequestSchema as schema } from "@apicity/fal/zod";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: cat1.jpg at a pinned commit, upsampled to 2K.
const recorded = {
  image_urls: [cat1],
  resolution: "2K",
} satisfies FalNanoBanana3UpsampleRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 3 upsample contract", () => {
  it("requires image_urls and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "image_urls",
      "resolution",
      "output_format",
      "sync_mode",
      "safety_tolerance",
    ]);
    expect(schema.parse({ image_urls: [cat1] })).toEqual({
      image_urls: [cat1],
      resolution: "2K",
      output_format: "png",
      sync_mode: false,
      safety_tolerance: "4",
    });
    // A missing image_urls is what fal's validator refused with a 422 on
    // 2026-12-09.
    const missing = schema.safeParse({});
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_urls"],
    ]);
    // fal ignored an unknown prompt field in the same probes.
    expect(accepts({ prompt: "sharpen" })).toBe(true);
  });

  it("bounds image_urls at one to fourteen strings", () => {
    // 14 passed and 0 and 15 were refused by fal's validator on 2026-12-09.
    for (const count of [1, 2, 14])
      expect(accepts({ image_urls: Array(count).fill(cat1) })).toBe(true);
    for (const count of [0, 15])
      expect(accepts({ image_urls: Array(count).fill(cat1) })).toBe(false);
    for (const images of [null, cat1, [1], [null]])
      expect(accepts({ image_urls: images })).toBe(false);
  });

  it("accepts only the 2K, 4K and 8K tiers", () => {
    for (const resolution of ["2K", "4K", "8K"])
      expect(accepts({ resolution })).toBe(true);
    // 1K is the value fal's validator refused with a 422 on 2026-12-09:
    // upsampling has no 1K tier.
    for (const resolution of ["1K", "0.5K", "16K", "2k", null])
      expect(accepts({ resolution })).toBe(false);
  });

  it("accepts only the documented output formats", () => {
    for (const format of ["jpeg", "png", "webp"])
      expect(accepts({ output_format: format })).toBe(true);
    // gif is the value fal's validator refused with a 422 on 2026-12-09.
    for (const format of ["gif", "jpg", null])
      expect(accepts({ output_format: format })).toBe(false);
  });

  it("accepts safety_tolerance as the strings 1 to 6", () => {
    for (const level of ["1", "2", "3", "4", "5", "6"])
      expect(accepts({ safety_tolerance: level })).toBe(true);
    // "7" is the value fal's validator refused with a 422 on 2026-12-09.
    for (const level of ["0", "7", 4, null])
      expect(accepts({ safety_tolerance: level })).toBe(false);
  });

  it("takes sync_mode as a boolean", () => {
    for (const value of [true, false])
      expect(accepts({ sync_mode: value })).toBe(true);
    for (const value of ["true", 1, null])
      expect(accepts({ sync_mode: value })).toBe(false);
  });
});
