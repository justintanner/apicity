import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-07 (sha256
// 58864d590b5d4660d62f854943d60c376684ba2a464556aac59df22a1319916d) and the
// unbilled 422 probes of the same day, which showed that upstream requires
// `prompt` alone, refuses a prompt of only whitespace, closes
// `prompt_expansion_mode` and `aspect_ratio`, and bounds the reference lists
// at 9, 3 and 3 items. The cross-field refinements restate the rules the
// field descriptions publish.
const endpoint = "minimax/h3-max/reference-to-video";
const input = { prompt: "Image 1 rides along the forest trail." };
const start = "https://example.com/first.jpg";
const middle = "https://example.com/middle.jpg";
const end = "https://example.com/last.jpg";

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...input, ...body }).success;
}

describe("MiniMax H3 Max reference-to-video contract", () => {
  it.each([0, 0.91, 15.1, "5"])("rejects duration %s", (duration) =>
    expect(accepts({ duration })).toBe(false)
  );

  it.each(["2K", "4K", "720P", "480p"])("rejects resolution %s", (resolution) =>
    expect(accepts({ resolution })).toBe(false)
  );

  it.each(["2:1", "9:21", "auto", ""])(
    "rejects aspect ratio %s",
    (aspect_ratio) => expect(accepts({ aspect_ratio })).toBe(false)
  );

  it("rejects a fractional seed", () =>
    expect(accepts({ seed: 1.5 })).toBe(false));

  it("bounds the middle frame time strictly inside 0 to 15 seconds", () => {
    const framed = {
      image_url: start,
      middle_image_url: middle,
      end_image_url: end,
    };
    for (const time of [0.01, 2.5, 14.99, null]) {
      expect(
        accepts({ ...framed, middle_frame_time: time }),
        String(time)
      ).toBe(true);
    }
    for (const time of [0, -1, 15, 15.5, "2.5"]) {
      expect(
        accepts({ ...framed, middle_frame_time: time }),
        String(time)
      ).toBe(false);
    }
  });

  it("describes every documented field, in upstream's order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "reference_image_urls",
      "reference_video_urls",
      "reference_audio_urls",
      "image_url",
      "middle_image_url",
      "middle_frame_time",
      "end_image_url",
      "duration",
      "resolution",
      "seed",
      "enable_safety_checker",
      "sync_mode",
      "prompt_expansion_mode",
      "aspect_ratio",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Reference To Video"
    );
  });
});
