import { describe, expect, it } from "vitest";
import {
  Ltx25FastAudioToVideoInputSchema,
  Ltx25FastAudioToVideoRequestSchema,
} from "../../packages/provider/kie/src/zod";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// LTX 2.5 Fast audio-to-video, from
// https://docs.kie.ai/market/ltx/2-5-fast-audio-to-video as read on 2026-11-19
// and re-read on 2026-11-20 (ac-ium3f4).
const model = "ltx/2-5-fast-audio-to-video";
const audio_url = "https://example.com/voice.mp3";

const parse = (input: Record<string, unknown>) =>
  Ltx25FastAudioToVideoRequestSchema.safeParse({ model, input });

describe("LTX 2.5 Fast audio-to-video request schema", () => {
  it("has no aspect_ratio: the image sets it, else 16:9", () => {
    expect(Object.keys(Ltx25FastAudioToVideoInputSchema.shape).sort()).toEqual([
      "audio_url",
      "duration",
      "fps",
      "image_url",
      "prompt",
      "resolution",
      "seed",
    ]);
  });

  it.each([1.99, 0, -1, 20.01, "2"])("rejects duration %j", (duration) => {
    expect(parse({ audio_url, prompt: "x", duration }).success).toBe(false);
  });

  it.each([30, "24"])("rejects fps %j", (fps) => {
    expect(parse({ audio_url, prompt: "x", fps }).success).toBe(false);
  });

  it.each([-1, 2147483648, 1.5])("rejects seed %j", (seed) => {
    expect(parse({ audio_url, prompt: "x", seed }).success).toBe(false);
  });
});

describe("LTX 2.5 Fast audio-to-video descriptor", () => {
  const fields = modelInputSchemas[model].fields;

  it("describes every schema field, with the documented bounds and defaults", () => {
    expect(modelInputSchemas[model].type).toBe("video");
    expect(Object.keys(fields).sort()).toEqual(
      Object.keys(Ltx25FastAudioToVideoInputSchema.shape).sort()
    );
    expect(fields.audio_url).toMatchObject({ type: "string", required: true });
    expect(fields.image_url).toMatchObject({ type: "string" });
    expect(fields.image_url).not.toHaveProperty("required");
    expect(fields.prompt).toMatchObject({ required: true, maxLength: 5000 });
    expect(fields.resolution).toMatchObject({
      enum: ["720p", "1080p", "1440p"],
      default: "1080p",
    });
    expect(fields.fps).toMatchObject({ enum: [24, 25, 48, 50], default: 24 });
    expect(fields.duration).toEqual(
      expect.objectContaining({ type: "number", minimum: 2, maximum: 20 })
    );
    expect(fields.duration).not.toHaveProperty("default");
    expect(fields.seed).toMatchObject({ minimum: 0, maximum: 2147483647 });
  });
});
