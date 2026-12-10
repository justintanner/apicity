import { describe, expect, it } from "vitest";
import { type FalBytedanceSeedance2p5UsReferenceToVideoRequest } from "@apicity/fal";
import { FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt:
    "@Image1 follows the gentle head movement from @Video1, cinematic close-up.",
  image_urls: ["https://example.com/cat.jpg"],
  video_urls: ["https://example.com/ref.mp4"],
  resolution: "480p",
  duration: "4",
  aspect_ratio: "1:1",
  generate_audio: false,
} satisfies FalBytedanceSeedance2p5UsReferenceToVideoRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;
const urls = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `https://example.com/${prefix}${i}`);

describe("Bytedance Seedance 2.5 US reference-to-video", () => {
  it("requires nothing and applies all documented defaults", () => {
    expect(schema.parse({})).toEqual({
      task: "reference",
      resolution: "720p",
      draft: false,
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
    });
    for (const key of [
      "task",
      "resolution",
      "draft",
      "duration",
      "aspect_ratio",
      "generate_audio",
      "bitrate_mode",
      "codec",
    ])
      expect(valid({ [key]: null })).toBe(false);
  });
  it("takes an optional nullable prompt, seed and end user id", () => {
    for (const prompt of [undefined, null, "follow the motion"])
      expect(valid({ prompt })).toBe(true);
    expect(valid({ prompt: 1 })).toBe(false);
    for (const seed of [undefined, null, 0, 42])
      expect(valid({ seed })).toBe(true);
    for (const seed of [1.5, "42"]) expect(valid({ seed })).toBe(false);
    for (const end_user_id of [undefined, null, "user-1"])
      expect(valid({ end_user_id })).toBe(true);
    expect(valid({ end_user_id: 1 })).toBe(false);
  });
  it("takes the four task types", () => {
    for (const task of ["auto", "reference", "editing", "extension"])
      expect(valid({ task })).toBe(true);
    for (const task of ["bogus", "Reference"])
      expect(valid({ task })).toBe(false);
  });
  it("caps references at 30 images, 10 videos and 10 audios", () => {
    for (const key of ["image_urls", "video_urls", "audio_urls"]) {
      expect(valid({ [key]: undefined })).toBe(true);
      expect(valid({ [key]: null })).toBe(false);
      expect(valid({ [key]: "https://example.com/a" })).toBe(false);
      expect(valid({ [key]: [7] })).toBe(false);
    }
    // 30 + 10 + 10 is also the documented 50-file total.
    expect(
      valid({
        image_urls: urls("i", 30),
        video_urls: urls("v", 10),
        audio_urls: urls("a", 10),
      })
    ).toBe(true);
    expect(valid({ image_urls: urls("i", 31) })).toBe(false);
    expect(valid({ video_urls: urls("v", 11) })).toBe(false);
    expect(valid({ audio_urls: urls("a", 11) })).toBe(false);
  });
  it("takes 480p through 4k and rejects unknown resolutions", () => {
    for (const resolution of ["480p", "720p", "1080p", "4k"])
      expect(valid({ resolution })).toBe(true);
    for (const resolution of ["8k", "240p", "1440p", 480])
      expect(valid({ resolution })).toBe(false);
  });
  it("bounds duration to auto or the digit strings 4 through 30", () => {
    for (const duration of ["auto", "4", "15", "16", "30"])
      expect(valid({ duration })).toBe(true);
    for (const duration of ["3", "31", "4.5", "4s", 4])
      expect(valid({ duration })).toBe(false);
  });
  it("takes the seven aspect ratios, two bitrate modes and three codecs", () => {
    for (const aspect_ratio of [
      "auto",
      "21:9",
      "16:9",
      "4:3",
      "1:1",
      "3:4",
      "9:16",
    ])
      expect(valid({ aspect_ratio })).toBe(true);
    expect(valid({ aspect_ratio: "2:3" })).toBe(false);
    for (const bitrate_mode of ["standard", "high"])
      expect(valid({ bitrate_mode })).toBe(true);
    expect(valid({ bitrate_mode: "low" })).toBe(false);
    for (const codec of ["auto", "H264", "H265"])
      expect(valid({ codec })).toBe(true);
    for (const codec of ["h264", "VP9"]) expect(valid({ codec })).toBe(false);
  });
  it("takes a boolean generate_audio only", () => {
    for (const generate_audio of [true, false])
      expect(valid({ generate_audio })).toBe(true);
    expect(valid({ generate_audio: "false" })).toBe(false);
  });
  // fal's validator answers a string draft with bool_parsing (free 422
  // probe, 2026-10-31).
  it("takes a boolean draft only", () => {
    for (const draft of [true, false]) expect(valid({ draft })).toBe(true);
    expect(valid({ draft: "true" })).toBe(false);
  });
  it("leaves the input open, as upstream does not close it", () => {
    expect(valid({ fps: 24 })).toBe(true);
  });
});
