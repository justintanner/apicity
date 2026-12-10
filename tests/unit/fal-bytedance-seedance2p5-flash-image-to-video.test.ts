import { describe, expect, it } from "vitest";
import { type FalBytedanceSeedance2p5FlashImageToVideoRequest } from "@apicity/fal";
import { FalBytedanceSeedance2p5FlashImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
const CAT =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
const recorded = {
  prompt: "The cat blinks slowly and turns its head toward the camera.",
  image_url: CAT,
  resolution: "480p",
  duration: "4",
} satisfies FalBytedanceSeedance2p5FlashImageToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Seedance 2.5 Flash image-to-video contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_url",
      "end_image_url",
      "resolution",
      "duration",
      "aspect_ratio",
      "generate_audio",
      "bitrate_mode",
      "codec",
      "output_format",
      "return_last_frame",
      "end_user_id",
    ]);
    expect(schema.parse({ image_url: CAT })).toMatchObject({
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
      output_format: "mp4",
      return_last_frame: false,
    });
  });

  it("accepts the live enums and rejects what Flash does not offer", () => {
    for (const body of [
      { resolution: "720p" },
      { duration: "auto" },
      { duration: "30" },
      { output_format: "mov" },
      { return_last_frame: true },
      { codec: "H265", bitrate_mode: "high" },
      { end_image_url: CAT },
      { prompt: null },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(true);
    }
    for (const body of [
      { resolution: "1080p" },
      { resolution: "4k" },
      { duration: "3" },
      { duration: 4 },
      { output_format: "webm" },
      { aspect_ratio: "16:9" },
      { image_url: undefined },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(false);
    }
  });
});
