import { describe, expect, it } from "vitest";
import { type FalNanoBanana3SegmentRequest } from "@apicity/fal";
import { FalNanoBanana3SegmentRequestSchema as schema } from "@apicity/fal/zod";
const cat1 =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
// The recorded call: one "cat" cutout from cat1.jpg at 1K, minimal thinking.
const recorded = {
  image_url: cat1,
  objects: ["cat"],
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3SegmentRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 3 segment contract", () => {
  it("bounds objects at ten strings", () => {
    // 10 and an empty list passed, and 11 and a bare string were refused,
    // by fal's validator on 2026-12-09.
    for (const count of [1, 2, 10])
      expect(accepts({ objects: Array(count).fill("cat") })).toBe(true);
    expect(accepts({ objects: [], prompt: "the cat" })).toBe(true);
    for (const objects of [Array(11).fill("cat"), "cat", [1], null])
      expect(accepts({ objects })).toBe(false);
  });
});
