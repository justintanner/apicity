import { describe, expect, it } from "vitest";
import { type FalGeminiOmniFlashV1p2UpscaleRequest } from "@apicity/fal";
import { FalGeminiOmniFlashV1p2UpscaleRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11 (sha256
// 51d3827b0f3ae4c125616ce0044add99adf771b6cfa129c8d585e5cb2d00131e, equal to
// the 2026-11-11 survey copy): only `video_url` is required, beside a target
// `resolution` of 720p, 1080p or 4k.
const endpoint = "google/gemini-omni-flash/v1.2/upscale";
// The owned 3 s, 360p output of the recorded 1.2 text-to-video call.
const recorded = {
  video_url:
    "https://v3b.fal.media/files/b/0ab20aa6/_-uXxPeQ4CvqA-usGco3f_cccfda385c03442bb5fe74b45beb3a8d.mp4",
  resolution: "720p",
} satisfies FalGeminiOmniFlashV1p2UpscaleRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Google Gemini Omni Flash 1.2 upscale contract", () => {
  it("requires only the source video and defaults the target to 1080p", () => {
    expect(schema.parse({ video_url: recorded.video_url })).toStrictEqual({
      video_url: recorded.video_url,
      resolution: "1080p",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ resolution: "720p" }).success).toBe(false);
  });

  it("describes the two documented fields in order, with no prompt", () => {
    expect(Object.keys(schema.shape)).toEqual(["video_url", "resolution"]);
    expect(schema.shape.video_url.description).toBe(
      "URL of the video to upscale. Must be at most 15 seconds long."
    );
    expect(schema.shape.resolution.description).toBe(
      "The target resolution of the upscaled video. Must be higher than the source video's resolution."
    );
  });

  it.each(["720p", "1080p", "4k"])("accepts target resolution %s", (r) =>
    expect(accepts({ resolution: r })).toBe(true)
  );

  it("closes the target to the documented values", () => {
    expect(accepts({ resolution: "360p" })).toBe(false);
    expect(accepts({ resolution: "4K" })).toBe(false);
    expect(accepts({ resolution: "1440p" })).toBe(false);
    expect(accepts({ video_url: 1 })).toBe(false);
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Gemini Omni 1.2 Flash Upscale"
    );
  });
});
