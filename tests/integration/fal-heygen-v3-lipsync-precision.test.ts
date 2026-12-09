import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createFal,
  type FalHeygenV3LipsyncPrecisionRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

// The source video is our own fal-ai/heygen/avatar4/image-to-video recording
// (tests/fixtures/cat1.jpg speaking the house prompt).
const AVATAR4_VIDEO_URL =
  "https://v3b.fal.media/files/b/0aaf8622/62FTWTu-9SFpD5P1Vh3Bm_0IjiKdRc.mp4";

describe("fal HeyGen Lipsync Precision", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPolly("fal/heygen-v3-lipsync-precision");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it(
    "lip-syncs our avatar video to our HeyGen Voice audio",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const input = {
        video_url: AVATAR4_VIDEO_URL,
        // Our own heygen/heygen-voice recording (2.90 s).
        audio_url:
          "https://v3b.fal.media/files/b/0aaf7c7f/k4ZZrI81q1gsEsdnPUCWC_v3lOq760.wav",
      } satisfies FalHeygenV3LipsyncPrecisionRequest;
      expect(
        provider.run.heygen.v3.lipsync.precision.schema.safeParse(input).success
      ).toBe(true);
      const result = await provider.run.heygen.v3.lipsync.precision(input);
      expect(result.video.url).toMatch(/^https:\/\//);
    },
    scaleTimeout(900000)
  );
});
