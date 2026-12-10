import { describe, expect, it } from "vitest";
import { FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";

describe("Seedance 2.5 Flash reference-to-video", () => {
  it("applies the Flash defaults and accepts the documented options", () => {
    expect(schema.parse({})).toEqual({
      task: "reference",
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
      output_format: "mp4",
      return_last_frame: false,
    });
    for (const task of ["auto", "reference", "editing", "extension"]) {
      expect(
        schema.safeParse({
          prompt: null,
          task,
          resolution: "480p",
          duration: "30",
          aspect_ratio: "3:4",
          codec: "H265",
          output_format: "mov",
          return_last_frame: true,
          seed: null,
          end_user_id: null,
        }).success
      ).toBe(true);
    }
    for (const payload of [
      { resolution: "1080p" },
      { duration: "3" },
      { output_format: "webm" },
      { seed: 1.5 },
    ]) {
      expect(schema.safeParse(payload).success).toBe(false);
    }
  });

  it.each([
    ["image_urls", 10],
    ["video_urls", 5],
    ["audio_urls", 5],
  ] as const)("accepts up to the documented %s limit", (field, limit) => {
    const urls = Array<string>(limit).fill("https://example.com/reference");
    expect(schema.safeParse({ [field]: urls }).success).toBe(true);
    expect(schema.safeParse({ [field]: [...urls, urls[0]] }).success).toBe(
      false
    );
  });
});
