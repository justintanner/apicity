import { describe, expect, it } from "vitest";
import { FalSandAiMagi2ReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
const IMG = "https://example.com/ref.png";
const VID = "https://example.com/ref.mp4";
const AUD = "https://example.com/ref.mp3";

describe("MAGI-2 reference-to-video", () => {
  // The OpenAPI documents prompt as optional only when a reference is given.
  // fal's field validation did not report it for an empty body, so the
  // refinement restates the documented rule.
  it("needs a prompt or at least one reference", () => {
    for (const enough of [
      { prompt: "A cat." },
      { reference_image_urls: [IMG] },
      { reference_video_urls: [VID] },
      { reference_audio_urls: [AUD] },
    ]) {
      expect(schema.safeParse(enough).success).toBe(true);
    }
    for (const missing of [
      {},
      { prompt: "" },
      { prompt: null },
      {
        reference_image_urls: [],
        reference_video_urls: [],
        reference_audio_urls: [],
      },
    ]) {
      const result = schema.safeParse(missing);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["prompt"]);
      expect(result.error?.issues[0]?.message).toMatch(
        /prompt is optional only when a reference is given/
      );
    }
  });
});
