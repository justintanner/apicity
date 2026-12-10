import { describe, expect, it } from "vitest";
import { type FalHeygenV3LipsyncPrecisionRequest } from "@apicity/fal";
import { FalHeygenV3LipsyncPrecisionRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  video_url: "https://example.com/avatar.mp4",
  audio_url: "https://example.com/voice.wav",
} satisfies FalHeygenV3LipsyncPrecisionRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Lipsync Precision contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "video_url",
      "audio_url",
      "title",
      "enable_caption",
      "enable_dynamic_duration",
      "disable_music_track",
      "enable_speech_enhancement",
      "start_time",
      "end_time",
    ]);
    expect(schema.parse(recorded)).toEqual({
      ...recorded,
      enable_caption: false,
      enable_dynamic_duration: true,
      disable_music_track: false,
      enable_speech_enhancement: false,
    });
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ video_url: "v" }).success).toBe(false);
    expect(accepts({ start_time: -1 })).toBe(false);
    expect(accepts({ end_time: -2 })).toBe(false);
    expect(accepts({ start_time: 0, end_time: 1.5 })).toBe(true);
    expect(accepts({ enable_caption: "maybe" })).toBe(false);
    expect(accepts({ title: null, start_time: null, end_time: null })).toBe(
      true
    );
    expect(accepts({ video_url: "", audio_url: "" })).toBe(true);
    expect(accepts({ foo: 1 })).toBe(true);
  });
});
