import { describe, expect, it } from "vitest";
import { FalBytedanceSeedance2p5FlashTextToVideoRequestSchema as schema } from "@apicity/fal/zod";

describe("Seedance 2.5 Flash text-to-video", () => {
  it("requires a prompt and applies the documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.parse({ prompt: "A paper boat." })).toEqual({
      prompt: "A paper boat.",
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
      output_format: "mp4",
      return_last_frame: false,
    });
    expect(
      schema.safeParse({
        prompt: "A paper boat.",
        resolution: "480p",
        duration: "30",
        aspect_ratio: "21:9",
        generate_audio: false,
        bitrate_mode: "high",
        codec: "H265",
        output_format: "mov",
        return_last_frame: true,
        end_user_id: null,
      }).success
    ).toBe(true);
    for (const payload of [
      { prompt: "A paper boat.", resolution: "1080p" },
      { prompt: "A paper boat.", duration: "3" },
      { prompt: "A paper boat.", aspect_ratio: "5:4" },
      { prompt: "A paper boat.", output_format: "webm" },
      { prompt: "A paper boat.", codec: "h264" },
    ]) {
      expect(schema.safeParse(payload).success).toBe(false);
    }
  });
});
