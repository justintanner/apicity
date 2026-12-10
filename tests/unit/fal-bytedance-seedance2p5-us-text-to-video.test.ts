import { describe, expect, it } from "vitest";
import { type FalBytedanceSeedance2p5UsTextToVideoRequest } from "@apicity/fal";
import { FalBytedanceSeedance2p5UsTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  prompt:
    "A white odd-eyed cat blinks slowly and tilts its head, soft breeze through fur, cinematic close-up.",
  resolution: "480p",
  duration: "4",
  aspect_ratio: "1:1",
  generate_audio: false,
} satisfies FalBytedanceSeedance2p5UsTextToVideoRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Bytedance Seedance 2.5 US text-to-video", () => {
  it("requires the prompt and applies all documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(valid({ prompt: undefined })).toBe(false);
    expect(valid({ prompt: null })).toBe(false);
    expect(valid({ prompt: 1 })).toBe(false);
    expect(schema.parse({ prompt: payload.prompt })).toEqual({
      prompt: payload.prompt,
      resolution: "720p",
      draft: false,
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
    });
    for (const key of [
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
  it("accepts null or omission for the optional end user id", () => {
    expect(valid({ end_user_id: null })).toBe(true);
    expect(valid({ end_user_id: undefined })).toBe(true);
    expect(valid({ end_user_id: "user-1" })).toBe(true);
    expect(valid({ end_user_id: 1 })).toBe(false);
  });
  it("leaves the input open, as upstream does not close it", () => {
    expect(valid({ seed: 7 })).toBe(true);
  });
});
