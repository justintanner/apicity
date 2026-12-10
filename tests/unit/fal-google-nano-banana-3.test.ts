import { describe, expect, it } from "vitest";
import { type FalNanoBanana3TextToImageRequest } from "@apicity/fal";
import { FalNanoBanana3TextToImageRequestSchema as schema } from "@apicity/fal/zod";
// The recorded call. The prompt is the repo's house prompt, reused from
// tests/integration/fal-google-nano-banana-2-1.test.ts and others.
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  num_images: 1,
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3TextToImageRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 3 text-to-image contract", () => {
  it("enforces background modes and requires PNG for transparent output", () => {
    for (const background of ["auto", "transparent", "opaque"])
      expect(accepts({ background })).toBe(true);
    expect(accepts({ background: "transparent", output_format: "png" })).toBe(
      true
    );
    for (const format of ["jpeg", "webp"]) {
      const bad = schema.safeParse({
        ...recorded,
        background: "transparent",
        output_format: format,
      });
      expect(bad.success).toBe(false);
      expect(bad.error?.issues[0]?.path).toEqual(["output_format"]);
      expect(accepts({ background: "opaque", output_format: format })).toBe(
        true
      );
      expect(accepts({ background: "auto", output_format: format })).toBe(true);
    }
    // "bogus" is the value fal's validator refused with a 422 on 2026-12-09.
    for (const background of ["bogus", "clear", "", null])
      expect(accepts({ background })).toBe(false);
  });
});
