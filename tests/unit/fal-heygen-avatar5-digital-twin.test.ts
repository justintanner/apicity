import { describe, expect, it } from "vitest";
import { type FalHeygenAvatar5DigitalTwinRequest } from "@apicity/fal";
import { FalHeygenAvatar5DigitalTwinRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  prompt: "A red panda waves once, then holds still.",
} satisfies FalHeygenAvatar5DigitalTwinRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Avatar 5 digital twin contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "avatar",
      "prompt",
      "voice",
      "audio_url",
      "fit",
      "remove_background",
      "background",
      "watermark",
      "caption",
      "output_format",
      "resolution",
      "aspect_ratio",
      "enable_safety_checker",
    ]);
    expect(schema.parse(recorded)).toEqual({
      ...recorded,
      avatar: "Abigail Sofa Front",
      voice: "Warm Pro Narrator",
      fit: "cover",
      remove_background: false,
      caption: false,
      output_format: "mp4",
      resolution: "720p",
      aspect_ratio: "16:9",
      enable_safety_checker: true,
    });
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(true);
    expect(accepts({ avatar: "Any Avatar V Name" })).toBe(true);
    expect(accepts({ fit: "stretch" })).toBe(false);
    expect(accepts({ output_format: "gif" })).toBe(false);
    expect(accepts({ output_format: "webm" })).toBe(true);
    expect(accepts({ resolution: "360p" })).toBe(false);
    expect(accepts({ resolution: "4k" })).toBe(true);
    expect(accepts({ background: { type: "video", value: "u" } })).toBe(false);
    expect(accepts({ background: { type: "image", value: "u" } })).toBe(true);
    expect(accepts({ watermark: { scale: 1 } })).toBe(false);
    expect(accepts({ watermark: { image_url: "u", scale: 0 } })).toBe(false);
    expect(accepts({ watermark: { image_url: "u", scale: 2 } })).toBe(true);
    expect(accepts({ watermark: { image_url: "u", scale: 2.5 } })).toBe(false);
    expect(accepts({ watermark: { image_url: "u", opacity: -0.1 } })).toBe(
      false
    );
    expect(
      accepts({ watermark: { image_url: "u", placement: "center" } })
    ).toBe(false);
    expect(
      accepts({
        avatar: null,
        prompt: null,
        voice: null,
        audio_url: null,
        background: null,
        watermark: null,
      })
    ).toBe(true);
    expect(accepts({ foo: 1 })).toBe(true);
  });
});
