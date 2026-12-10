import { describe, expect, it } from "vitest";
import { FalLightricksLtx2p5AudioToVideoFastRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// 1e29cb39e37936b085bb840c3e25328c728630b04669f2a981eb128ac2543f25, equal to
// the 2026-10-05 capture, and the pro tier's Input and Output field for field)
// and the seventeen unbilled 422 probes of the same day, which answered as
// they do for the pro tier: upstream requires only `audio_url`, bounds the
// prompt at 1 to 5,000 characters and `guidance_scale` at 1 to 50, closes
// `aspect_ratio` to the documented values, takes null for `image_url`,
// `prompt` and `guidance_scale`, accepts unknown fields, and checks neither
// media URL's form before generation.
const endpoint = "lightricks/ltx-2.5/audio-to-video/fast";
const audio = { audio_url: "https://example.com/speech.wav" };
const input = { ...audio, prompt: "A woman whispering to the microphone" };

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...input, ...body }).success;
}

describe("Lightricks LTX-2.5 audio-to-video fast contract", () => {
  it.each([[["x"]], [5]])("refuses the non-string media URL %j", (url) => {
    expect(accepts({ audio_url: url })).toBe(false);
    expect(accepts({ image_url: url })).toBe(false);
  });

  it.each([0, 0.99, 50.5, "5"])("rejects guidance scale %s", (scale) =>
    expect(accepts({ guidance_scale: scale })).toBe(false)
  );

  it.each(["1:1", "4:3", "AUTO", "", null])(
    "rejects aspect ratio %s",
    (ratio) => expect(accepts({ aspect_ratio: ratio })).toBe(false)
  );

  it("describes every documented field in order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "audio_url",
      "image_url",
      "prompt",
      "guidance_scale",
      "aspect_ratio",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/fast",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "ltx2p5f"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "LTX 2.5 Fast"
    );
  });
});
