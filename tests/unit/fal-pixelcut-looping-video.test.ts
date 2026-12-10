import { describe, expect, it } from "vitest";
import { type FalPixelcutLoopingVideoRequest } from "@apicity/fal";
import { FalPixelcutLoopingVideoRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  image_url: "data:image/jpeg;base64,Y2F0",
  duration: 5,
  resolution: "480p",
} satisfies FalPixelcutLoopingVideoRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Pixelcut Looping Video", () => {
  it("requires image_url and applies all documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(valid({ image_url: {} })).toBe(false);
    expect(schema.parse({ image_url: payload.image_url })).toEqual({
      image_url: payload.image_url,
      prompt: "",
      duration: 5,
      resolution: "1080p",
      motion: "subtle",
      include_audio: false,
    });
    // Input does not declare minLength or additionalProperties:false.
    expect(valid({ image_url: "", extra: true })).toBe(true);
    for (const key of [
      "image_url",
      "prompt",
      "duration",
      "resolution",
      "motion",
      "include_audio",
    ])
      expect(valid({ [key]: null })).toBe(false);
  });
  it("bounds duration to integer seconds 5 through 15", () => {
    for (const duration of [5, 10, 15]) expect(valid({ duration })).toBe(true);
    for (const duration of [4, 16, 5.5, "5"])
      expect(valid({ duration })).toBe(false);
  });
  it("bounds the optional prompt to 4000 characters", () => {
    for (const prompt of ["", "x".repeat(4000)])
      expect(valid({ prompt })).toBe(true);
    for (const prompt of [1, "x".repeat(4001)])
      expect(valid({ prompt })).toBe(false);
  });
  it("takes the fixed resolutions, motion styles and audio boolean", () => {
    for (const resolution of ["480p", "768p", "1080p"])
      expect(valid({ resolution })).toBe(true);
    expect(valid({ resolution: "720p" })).toBe(false);
    for (const motion of ["subtle", "spin"])
      expect(valid({ motion })).toBe(true);
    expect(valid({ motion: "pan" })).toBe(false);
    for (const include_audio of [true, false])
      expect(valid({ include_audio })).toBe(true);
    expect(valid({ include_audio: "true" })).toBe(false);
  });
});
