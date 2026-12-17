import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxTurboReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-31 (sha256
// 97502d6895ddc31ca4b703478e2541faf76daf683ec5930e44ff9a20ddee929c) and the
// unbilled 422 probes of the same day: upstream requires `prompt` alone,
// refuses a whitespace-only prompt, takes four expansion modes, checks each
// reference condition's type and URL, and refuses a non-null `image_url`.
// The two refinements restate the field descriptions.
const endpoint = "minimax/h3-max-turbo/reference-to-video";
const input = { prompt: "Image 1 is the cat. The cat slowly blinks." };
const image = "https://example.com/reference.jpg";
const video = "https://example.com/motion.mp4";
const audio = "https://example.com/voice.mp3";

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...input, ...body }).success;
}

describe("MiniMax H3 Max Turbo reference-to-video contract", () => {
  it("takes an ordered reference list of up to 12 typed conditions", () => {
    const conditions = [
      { type: "image", url: image },
      { type: "video", url: video },
      { type: "audio", url: audio },
    ];
    expect(accepts({ reference_conditions: conditions })).toBe(true);
    expect(
      accepts({
        reference_conditions: Array.from({ length: 12 }, () => conditions[0]),
      })
    ).toBe(true);
    expect(
      accepts({
        reference_conditions: Array.from({ length: 13 }, () => conditions[0]),
      })
    ).toBe(false);
    expect(
      accepts({ reference_conditions: [{ type: "bogus", url: image }] })
    ).toBe(false);
    expect(
      accepts({ reference_conditions: [{ type: "image", url: "" }] })
    ).toBe(false);
    expect(accepts({ reference_conditions: [{ type: "image" }] })).toBe(false);
  });

  it("describes every documented field, in upstream's order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "reference_image_urls",
      "reference_video_urls",
      "reference_audio_urls",
      "duration",
      "resolution",
      "seed",
      "enable_safety_checker",
      "sync_mode",
      "prompt_expansion_mode",
      "aspect_ratio",
      "reference_conditions",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  // The card re-read on 2026-12-17 returned the per-second rates to
  // $0.05/$0.08/$0.16 (up from 2026-12-11's $0.025/$0.04/$0.08) and set
  // the reference-token overage to $0.02 per 1,000 (was $0.024). The
  // pricing API ($0.05/s) and the 2026-10-31 2 s 480P recording (2 units,
  // $0.10) now agree with the card.
  it("quotes the requested seconds at the 2026-12-17 card rates", () => {
    for (const [resolution, duration, usd, perUnitUsd] of [
      ["480P", 2, 0.1, 0.05],
      ["768P", 5, 0.4, 0.08],
      ["1080P", 15, 2.4, 0.16],
    ] as const) {
      const result = computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...input, duration, resolution },
      });
      expect(result.usd, resolution).toBeCloseTo(usd, 12);
      expect(result.breakdown, resolution).toEqual({
        units: duration,
        unit: "seconds",
        perUnitUsd,
      });
      expect(result.rateAsOf, resolution).toBe("2026-12-17");
      expect(result.warnings, resolution).toEqual([
        "fal 'minimax/h3-max-turbo/reference-to-video': prices the requested seconds only; the output can run about 0.7 s longer, and reference tokens beyond the included 4,096 ($0.02 per 1,000) are not counted, so this estimate is a lower bound",
      ]);
    }
  });

  it("keeps the H3 Max sibling on its own unchanged card", () => {
    const sibling = computeEstimate({
      provider: "fal",
      endpoint: "minimax/h3-max/reference-to-video",
      payload: { ...input, duration: 2, resolution: "480P" },
    });
    expect(sibling.usd).toBeCloseTo(0.1, 12);
    expect(sibling.rateAsOf).toBe("2026-11-09");
    expect(sibling.warnings[0]).toContain("($0.02 per 1,000)");
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Turbo Reference To Video"
    );
  });
});
