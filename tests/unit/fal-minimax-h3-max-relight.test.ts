import { describe, expect, it } from "vitest";
import { type FalMinimaxH3MaxRelightRequest } from "@apicity/fal";
import { FalMinimaxH3MaxRelightRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-15
// (sha256 64357740e7d598378b8e14a81afc273e34c1456f9a2da4974a758e9460eeff2e)
// and the free 422 probes of the same day.
const endpoint = "minimax/h3-max/relight";
// The recorded call. The integration test sends tests/fixtures/seedance-ref.mp4
// and tests/fixtures/studio-bg.jpg as data URLs; short URLs stand in here.
const recorded = {
  video_url: "https://example.com/seedance-ref.mp4",
  reference_image_url: "https://example.com/studio-bg.jpg",
  resolution: "480P",
  aspect_ratio: "adaptive",
} satisfies FalMinimaxH3MaxRelightRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MiniMax H3 Max relight contract", () => {
  it("requires both URLs and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "video_url",
      "reference_image_url",
      "resolution",
      "aspect_ratio",
      "seed",
      "enable_safety_checker",
      "sync_mode",
    ]);
    const urls = {
      video_url: recorded.video_url,
      reference_image_url: recorded.reference_image_url,
    };
    expect(schema.parse(urls)).toEqual({
      ...urls,
      resolution: "768P",
      aspect_ratio: "16:9",
      enable_safety_checker: true,
      sync_mode: false,
    });
    // fal's validator answered a body without them with one "missing" error
    // for each URL (free 422 probe, 2026-10-15).
    const missing = schema.safeParse({});
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["video_url"],
      ["reference_image_url"],
    ]);
  });

  it("refuses undocumented fields, as the strict upstream input does", () => {
    // fal's validator answered an unknown field with extra_forbidden on
    // 2026-10-15; the OpenAPI sets additionalProperties to false.
    expect(accepts({ unknown_field: true })).toBe(false);
  });

  it.each(["video_url", "reference_image_url"])(
    "takes %s as a non-empty string",
    (field) => {
      // fal's validator refused "" and passed "   " on 2026-10-15.
      for (const value of ["   ", "https://example.com/a", "data:x"])
        expect(accepts({ [field]: value })).toBe(true);
      for (const value of ["", null, 1, []])
        expect(accepts({ [field]: value })).toBe(false);
    }
  );

  it("accepts only the documented resolutions, case-sensitively", () => {
    for (const resolution of ["480P", "768P", "1080P", "2K"])
      expect(accepts({ resolution })).toBe(true);
    // "1440P" and "480p" are the values fal's validator refused on 2026-10-15.
    for (const resolution of ["1440P", "480p", "4K", null])
      expect(accepts({ resolution })).toBe(false);
  });

  it("accepts only the documented aspect ratios", () => {
    for (const ratio of [
      "adaptive",
      "21:9",
      "16:9",
      "4:3",
      "1:1",
      "3:4",
      "9:16",
    ])
      expect(accepts({ aspect_ratio: ratio })).toBe(true);
    // "2:1" and "auto" are the values fal's validator refused on 2026-10-15.
    for (const ratio of ["2:1", "auto", "", null])
      expect(accepts({ aspect_ratio: ratio })).toBe(false);
  });

  it("takes an integer or null seed", () => {
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    expect(schema.parse(recorded).seed).toBeUndefined();
    for (const seed of [1.5, "42", {}]) expect(accepts({ seed })).toBe(false);
  });

  it.each(["enable_safety_checker", "sync_mode"])(
    "takes %s as a boolean",
    (field) => {
      for (const value of [true, false])
        expect(accepts({ [field]: value })).toBe(true);
      for (const value of ["true", 1, null, {}])
        expect(accepts({ [field]: value })).toBe(false);
    }
  );

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/minimax/h3-max/relight",
      asOf: "2026-10-15",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("h3mrl");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Relight"
    );
  });
});
