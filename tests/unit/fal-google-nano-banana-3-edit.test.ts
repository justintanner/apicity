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

  it("accepts image_size presets, explicit pixel objects within area/aspect bounds, and null", () => {
    expect(schema.parse(recorded).image_size).toBeUndefined();
    expect(schema.parse({ ...recorded, image_size: null }).image_size).toBe(
      null
    );

    const presets = [
      "square_hd",
      "square",
      "portrait_4_3",
      "portrait_16_9",
      "landscape_4_3",
      "landscape_16_9",
    ] as const;
    for (const preset of presets) {
      const typed = {
        ...recorded,
        image_size: preset,
      } satisfies FalNanoBanana3EditRequest;
      expect(schema.parse(typed).image_size).toBe(preset);
    }

    for (const invalidPreset of ["auto", "auto_2K", "1024x1024", "", 1024]) {
      expect(accepts({ image_size: invalidPreset })).toBe(false);
    }

    // Object defaults (512x512 = 262,144 px, ratio 1:1) and partial overrides.
    expect(schema.parse({ ...recorded, image_size: {} }).image_size).toEqual({
      width: 512,
      height: 512,
    });
    const partial = {
      ...recorded,
      image_size: { width: 1024 },
    } satisfies FalNanoBanana3EditRequest;
    expect(schema.parse(partial).image_size).toEqual({
      width: 1024,
      height: 512,
    });
    expect(
      schema.parse({ ...recorded, image_size: { height: 1024 } }).image_size
    ).toEqual({
      width: 512,
      height: 1024,
    });

    const explicit = {
      ...recorded,
      image_size: { width: 1024, height: 1024 },
    } satisfies FalNanoBanana3EditRequest;
    expect(schema.parse(explicit).image_size).toEqual({
      width: 1024,
      height: 1024,
    });

    const nullableTyped = {
      ...recorded,
      image_size: null,
    } satisfies FalNanoBanana3EditRequest;
    expect(schema.parse(nullableTyped).image_size).toBe(null);

    // Area bounds: 512*512 = 262,144 .. 2048*2048 = 4,194,304 pixels.
    expect(accepts({ image_size: { width: 512, height: 512 } })).toBe(true);
    expect(accepts({ image_size: { width: 512, height: 511 } })).toBe(false);
    expect(accepts({ image_size: { width: 2048, height: 2048 } })).toBe(true);
    expect(accepts({ image_size: { width: 2048, height: 2049 } })).toBe(false);

    // Aspect ratio bounds: 1:8 (0.125) .. 8:1 (8), including sides > 2048.
    expect(accepts({ image_size: { width: 1456, height: 182 } })).toBe(true);
    expect(accepts({ image_size: { width: 1457, height: 182 } })).toBe(false);
    expect(accepts({ image_size: { width: 182, height: 1456 } })).toBe(true);
    expect(accepts({ image_size: { width: 182, height: 1457 } })).toBe(false);
    expect(accepts({ image_size: { width: 4096, height: 512 } })).toBe(true);
    expect(accepts({ image_size: { width: 4097, height: 512 } })).toBe(false);
    expect(accepts({ image_size: { width: 5792, height: 724 } })).toBe(true);
    expect(accepts({ image_size: { width: 5793, height: 724 } })).toBe(false);
    expect(accepts({ image_size: { width: 724, height: 5792 } })).toBe(true);
    expect(accepts({ image_size: { width: 724, height: 5793 } })).toBe(false);

    // Integer and ImageSize component side bounds (0 < side <= 14142).
    expect(accepts({ image_size: { width: 512.5, height: 1024 } })).toBe(false);
    expect(accepts({ image_size: { width: 0, height: 1024 } })).toBe(false);
    expect(accepts({ image_size: { width: -512, height: 1024 } })).toBe(false);
    expect(accepts({ image_size: { width: 14143, height: 1024 } })).toBe(false);
  });

  it("rejects combining image_size with mask_url", () => {
    const mask = "https://example.com/mask.png";
    for (const image_size of ["square_hd", { width: 1024, height: 1024 }, {}]) {
      const bad = schema.safeParse({
        ...recorded,
        mask_url: mask,
        image_size,
      });
      expect(bad.success).toBe(false);
      expect(bad.error?.issues.map((issue) => issue.path)).toEqual([
        ["image_size"],
      ]);
    }
    expect(accepts({ mask_url: mask, image_size: null })).toBe(true);
    expect(accepts({ mask_url: null, image_size: "square_hd" })).toBe(true);
    expect(
      accepts({ mask_url: null, image_size: { width: 1024, height: 1024 } })
    ).toBe(true);
  });
});
