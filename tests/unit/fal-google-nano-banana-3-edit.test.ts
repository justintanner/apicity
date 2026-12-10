import { describe, expect, it } from "vitest";
import { type FalNanoBanana3EditRequest } from "@apicity/fal";
import { FalNanoBanana3EditRequestSchema as schema } from "@apicity/fal/zod";
// The recorded call: cat1.jpg at a pinned commit, with the scarf prompt
// reused from tests/integration/fal-google-nano-banana-2-1-edit.test.ts.
const recorded = {
  prompt: "Give the cat in image 1 a small red knitted scarf.",
  image_urls: [
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
  ],
  num_images: 1,
  resolution: "1K",
  thinking_level: "minimal",
} satisfies FalNanoBanana3EditRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Nano Banana 3 edit contract", () => {
  it("enforces background modes and requires PNG for transparent output", () => {
    for (const background of ["auto", "transparent", "opaque"])
      expect(accepts({ background })).toBe(true);
    expect(accepts({ background: "transparent", output_format: "png" })).toBe(
      true
    );
    // Documented, not probe-confirmed: fal's field validation did not report
    // transparent + jpeg on 2026-12-09, so the rule is the card's own words.
    for (const format of ["jpeg", "webp"]) {
      const bad = schema.safeParse({
        ...recorded,
        background: "transparent",
        output_format: format,
      });
      expect(bad.success).toBe(false);
      expect(bad.error?.issues.map((issue) => issue.path)).toEqual([
        ["output_format"],
      ]);
      expect(accepts({ background: "opaque", output_format: format })).toBe(
        true
      );
      expect(accepts({ background: "auto", output_format: format })).toBe(true);
    }
    // "bogus" is the value fal's validator refused with a 422 on 2026-12-09.
    for (const background of ["bogus", "clear", "", null])
      expect(accepts({ background })).toBe(false);
  });

  it("takes a mask only with image_urls, whose first entry is the base image", () => {
    const mask = "https://example.com/mask.png";
    expect(accepts({ mask_url: mask })).toBe(true);
    expect(accepts({ mask_url: null })).toBe(true);
    expect(schema.parse(recorded).mask_url).toBeUndefined();
    expect(accepts({ mask_url: 42 })).toBe(false);
    // Documented, not probe-confirmed: the card names image_urls[0] as the
    // base image the mask matches, and fal's field validation did not report
    // a lone mask on 2026-12-09.
    for (const field of ["video_url", "pdf_url"]) {
      const bad = schema.safeParse({
        ...recorded,
        image_urls: undefined,
        [field]: "https://example.com/input",
        mask_url: mask,
      });
      expect(bad.success).toBe(false);
      expect(bad.error?.issues.map((issue) => issue.path)).toEqual([
        ["mask_url"],
      ]);
    }
    const empty = schema.safeParse({
      ...recorded,
      image_urls: [],
      video_url: "https://example.com/input",
      mask_url: mask,
    });
    expect(empty.error?.issues.map((issue) => issue.path)).toEqual([
      ["mask_url"],
    ]);
  });
});
