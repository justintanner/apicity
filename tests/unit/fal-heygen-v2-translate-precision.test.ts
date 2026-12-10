import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type FalHeygenV2TranslatePrecisionRequest } from "@apicity/fal";
import { FalHeygenV2TranslatePrecisionRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  video_url: "https://example.com/avatar.mp4",
  output_language: "Spanish",
} satisfies FalHeygenV2TranslatePrecisionRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Translate Precision contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "video_url",
      "output_language",
      "translate_audio_only",
      "speaker_num",
      "enable_dynamic_duration",
      "brand_glossary_id",
      "srt_url",
      "srt_role",
      "enable_caption",
    ]);
    expect(schema.parse(recorded)).toEqual({
      ...recorded,
      translate_audio_only: false,
      enable_dynamic_duration: true,
      enable_caption: false,
    });
    const languages = z.toJSONSchema(schema.shape.output_language).enum;
    expect(languages).toHaveLength(178);
    expect(languages?.[0]).toBe("English");
    // The set is documented, not probe-confirmed: fal's validator let
    // "Klingon" through to its video_url download.
    expect(accepts({ output_language: "Klingon" })).toBe(false);
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ video_url: "v" }).success).toBe(false);
    expect(accepts({ speaker_num: "two" })).toBe(false);
    expect(accepts({ speaker_num: 0 })).toBe(true);
    expect(accepts({ srt_role: "both" })).toBe(false);
    expect(accepts({ srt_role: "output" })).toBe(true);
    expect(accepts({ video_url: "" })).toBe(true);
    expect(
      accepts({
        translate_audio_only: null,
        speaker_num: null,
        enable_dynamic_duration: null,
        brand_glossary_id: null,
        srt_url: null,
        srt_role: null,
      })
    ).toBe(true);
    expect(accepts({ foo: 1 })).toBe(true);
  });
});
