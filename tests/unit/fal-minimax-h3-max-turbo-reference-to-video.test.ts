import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxTurboReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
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
