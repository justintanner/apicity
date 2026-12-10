import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  FAL_DYNAMIC_PRICING_ENDPOINTS,
  fal as pricing,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_SLUGS,
  MODEL_DISPLAY,
} from "../../packages/provider/cost/src/slugs";
import { describe, expect, it } from "vitest";
import { type FalBytedanceSeedance2p5UsImageToVideoRequest } from "@apicity/fal";
import { FalBytedanceSeedance2p5UsImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
const endpoint = "bytedance/seedance-2.5/us/image-to-video";
const payload = {
  prompt:
    "A white odd-eyed cat blinks slowly and tilts its head, soft breeze through fur, cinematic close-up.",
  image_url: "https://example.com/cat.jpg",
  resolution: "480p",
  duration: "4",
  aspect_ratio: "auto",
  generate_audio: false,
} satisfies FalBytedanceSeedance2p5UsImageToVideoRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Bytedance Seedance 2.5 US image-to-video", () => {
  it("requires only the image and applies all documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    for (const image_url of [undefined, null, 7])
      expect(valid({ image_url })).toBe(false);
    expect(schema.parse({ image_url: payload.image_url })).toEqual({
      image_url: payload.image_url,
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
  it("takes an optional nullable prompt and end frame", () => {
    for (const prompt of [undefined, null, "turn toward the camera"])
      expect(valid({ prompt })).toBe(true);
    expect(valid({ prompt: 1 })).toBe(false);
    for (const end_image_url of [
      undefined,
      null,
      "https://example.com/end.jpg",
    ])
      expect(valid({ end_image_url })).toBe(true);
    expect(valid({ end_image_url: 7 })).toBe(false);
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
  it("holds aspect_ratio to the documented const auto", () => {
    // fal's validator accepted "1:1" in a free probe, but the published
    // Input declares const "auto" ("Always auto for image-to-video").
    expect(valid({ aspect_ratio: "auto" })).toBe(true);
    expect(valid({ aspect_ratio: undefined })).toBe(true);
    for (const aspect_ratio of ["1:1", "16:9", "Auto"])
      expect(valid({ aspect_ratio })).toBe(false);
  });
  it("takes two bitrate modes, three codecs and a boolean generate_audio", () => {
    for (const bitrate_mode of ["standard", "high"])
      expect(valid({ bitrate_mode })).toBe(true);
    expect(valid({ bitrate_mode: "low" })).toBe(false);
    for (const codec of ["auto", "H264", "H265"])
      expect(valid({ codec })).toBe(true);
    for (const codec of ["h264", "VP9"]) expect(valid({ codec })).toBe(false);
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

describe("Bytedance Seedance 2.5 US image-to-video pricing", () => {
  it("prices declared tokens for an adaptive output", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS as readonly string[]).not.toContain(
      endpoint
    );
    expect(pricing[endpoint]).toBeDefined();
    expect(Object.keys(MODEL_SLUGS.fal)).toContain(endpoint);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload,
        costHints: { videoOutputTokens: 1000 },
      }).usd
    ).toBeCloseTo(0.0214);
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Seedance 2.5 US"
    );
    expect(computeEstimate({ provider: "fal", endpoint, payload }).usd).toBe(0);
  });
});
