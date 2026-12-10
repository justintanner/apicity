import { describe, expect, it } from "vitest";
import { type FalViduQ4ImageToVideoRequest } from "@apicity/fal";
import { FalViduQ4ImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-15
// (sha256 6d9c73eca933c4393df207f09673c106c7d141ee3c8f051ff1439ba18ba8acb8)
// and the free 422 probes of the same day.
const endpoint = "fal-ai/vidu/q4/image-to-video";
// The recorded call. The integration test sends tests/fixtures/cat1.jpg as a
// data URL with the prompt from tests/integration/kie-vidu-q4-image-to-video.test.ts;
// a short URL stands in for the image here.
const recorded = {
  image_url: "https://example.com/cat1.jpg",
  prompt:
    "The white cat looks toward the camera, blinks slowly, and gently tilts its head.",
  duration: 3,
  resolution: "540p",
} satisfies FalViduQ4ImageToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Vidu Q4 image-to-video contract", () => {
  it("requires only image_url and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_url",
      "duration",
      "seed",
      "resolution",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ image_url: recorded.image_url })).toEqual({
      prompt: "",
      image_url: recorded.image_url,
      duration: 5,
      resolution: "720p",
      enable_safety_checker: true,
    });
    // fal's validator answered a body without image_url with one "missing"
    // error for image_url alone (free 422 probe, 2026-10-15).
    const missing = schema.safeParse({});
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["image_url"],
    ]);
    for (const imageUrl of [null, 1, {}])
      expect(accepts({ image_url: imageUrl })).toBe(false);
    // The same probe series showed an undocumented field is ignored.
    expect(accepts({ unknown_field: true })).toBe(true);
  });

  it("bounds prompt at five thousand characters", () => {
    for (const prompt of ["", "a", "a".repeat(5000)])
      expect(accepts({ prompt })).toBe(true);
    // 5001 characters is the value fal's validator refused on 2026-10-15.
    for (const prompt of ["a".repeat(5001), null, 1])
      expect(accepts({ prompt })).toBe(false);
  });

  it("bounds duration at three to sixteen whole seconds", () => {
    for (const duration of [3, 5, 16]) expect(accepts({ duration })).toBe(true);
    // 2, 17 and 3.5 are the values fal's validator refused on 2026-10-15.
    for (const duration of [2, 17, 3.5, "5", null])
      expect(accepts({ duration })).toBe(false);
  });

  it("accepts only the documented resolutions, case-sensitively", () => {
    for (const resolution of ["540p", "720p", "1080p", "2K", "4K"])
      expect(accepts({ resolution })).toBe(true);
    // "2k" and "8K" are the values fal's validator refused on 2026-10-15.
    for (const resolution of ["2k", "8K", "480p", "1080P", null])
      expect(accepts({ resolution })).toBe(false);
  });

  it("takes an integer or null seed", () => {
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    expect(schema.parse(recorded).seed).toBeUndefined();
    for (const seed of [1.5, "42", {}]) expect(accepts({ seed })).toBe(false);
  });

  it("takes enable_safety_checker as a boolean", () => {
    for (const value of [true, false])
      expect(accepts({ enable_safety_checker: value })).toBe(true);
    for (const value of ["true", 1, null, {}])
      expect(accepts({ enable_safety_checker: value })).toBe(false);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/fal-ai/vidu/q4/image-to-video",
      asOf: "2026-11-16",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "viduq4"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Vidu Q4"
    );
  });
});
