import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { describe, expect, it } from "vitest";
import { type FalPixverseMusicVideoVibemvRequest } from "@apicity/fal";
import { FalPixverseMusicVideoVibemvRequestSchema as schema } from "@apicity/fal/zod";
const endpoint = "pixverse/music-video/vibemv";
const payload = {
  audio_url: "data:audio/wav;base64,UklGRg==",
} satisfies FalPixverseMusicVideoVibemvRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

const MUSIC_STYLES = [
  "Pop",
  "Rock",
  "Hip Hop",
  "R&B",
  "Jazz",
  "Reggae",
  "Country",
  "Folk",
  "Electronic",
  "Classical",
  "Soul",
  "Funk",
  "Metal",
  "Ambient",
  "Others",
];
const STYLES = [
  "Custom",
  "Cinematic",
  "Lo-fi",
  "Dreamscape",
  "Woolen Felt",
  "Candy",
  "Golden Age",
  "Voxel",
  "Retro Game",
  "Claymation",
  "Woodland Tale",
  "Impressionism",
  "Decadence",
  "Futuristic",
  "Chromatic Clash",
  "Holiday",
];

describe("PixVerse VibeMV music video", () => {
  it("requires audio_url and applies all documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(valid({ audio_url: {} })).toBe(false);
    expect(valid({ audio_url: null })).toBe(false);
    expect(schema.parse(payload)).toEqual({
      audio_url: payload.audio_url,
      style: "Cinematic",
      aspect_ratio: "16:9",
      resolution: "720p",
      lip_sync_switch: false,
      enable_safety_checker: true,
    });
    // Input declares no minLength and no additionalProperties:false.
    expect(valid({ audio_url: "", extra: true })).toBe(true);
    for (const key of [
      "style",
      "aspect_ratio",
      "resolution",
      "lip_sync_switch",
      "enable_safety_checker",
    ])
      expect(valid({ [key]: null })).toBe(false);
  });
  it("accepts null or omission for the optional nullable fields", () => {
    for (const key of [
      "image_url",
      "style_image_url",
      "music_style",
      "lyrics",
    ]) {
      expect(valid({ [key]: null })).toBe(true);
      expect(valid({ [key]: undefined })).toBe(true);
    }
    expect(
      valid({
        image_url: "https://example.com/singer.jpg",
        style_image_url: "https://example.com/style.jpg",
        style: "Custom",
      })
    ).toBe(true);
    for (const key of ["image_url", "style_image_url"])
      expect(valid({ [key]: 1 })).toBe(false);
  });
  it("takes exactly the fifteen music styles and sixteen visual styles", () => {
    for (const music_style of MUSIC_STYLES)
      expect(valid({ music_style })).toBe(true);
    for (const music_style of ["pop", "Blues", ""])
      expect(valid({ music_style })).toBe(false);
    for (const style of STYLES) expect(valid({ style })).toBe(true);
    for (const style of ["cinematic", "Anime", ""])
      expect(valid({ style })).toBe(false);
  });
  it("takes the fixed aspect ratios, resolutions and booleans", () => {
    for (const aspect_ratio of ["16:9", "9:16", "1:1", "4:3", "3:4"])
      expect(valid({ aspect_ratio })).toBe(true);
    expect(valid({ aspect_ratio: "21:9" })).toBe(false);
    for (const resolution of ["720p", "1080p"])
      expect(valid({ resolution })).toBe(true);
    for (const resolution of ["480p", "4k"])
      expect(valid({ resolution })).toBe(false);
    for (const key of ["lip_sync_switch", "enable_safety_checker"]) {
      expect(valid({ [key]: true })).toBe(true);
      expect(valid({ [key]: false })).toBe(true);
      expect(valid({ [key]: "true" })).toBe(false);
    }
  });
  it("bounds lyrics to 5000 characters", () => {
    for (const lyrics of ["", "x".repeat(5000)])
      expect(valid({ lyrics })).toBe(true);
    for (const lyrics of [1, "x".repeat(5001)])
      expect(valid({ lyrics })).toBe(false);
  });
});

describe("PixVerse VibeMV pricing", () => {
  const estimate = (extra: Record<string, unknown>, durationSeconds?: number) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...payload, ...extra },
      ...(durationSeconds === undefined
        ? {}
        : { costHints: { durationSeconds } }),
    });
  it("applies the 10-second minimum and the 6-minute maximum", () => {
    expect(estimate({}, 3).usd).toBeCloseTo(0.6, 10);
    expect(estimate({}, 360).usd).toBeCloseTo(21.6, 10);
    expect(estimate({ resolution: "1080p" }, 400).usd).toBeCloseTo(32.4, 10);
  });
  it("fails closed without the input-length hint", () => {
    const result = estimate({});
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain("costHints.durationSeconds");
  });
});
