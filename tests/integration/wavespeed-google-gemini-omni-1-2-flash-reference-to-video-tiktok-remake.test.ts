import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { photoUrl, stillUrl } from "../street-scene-helpers";
import { remakePrompt, trimUrl } from "../tiktok-clip-helpers";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// A remake of Thai TikTok footage by reference (ac-4tlztd): the first
// reference-to-video recording with a video reference and the one to copy.
// The same clip, still and prompt as the Kling 4.0 Flash video edit
// (wavespeed-kwaivgi-kling-v4-0-flash-video-edit-tiktok-remake.test.ts), so
// the two outputs compare like for like. This endpoint only refers to the
// clip, and limits a reference video to 3 s, so it gets the 2.9 s trim.

/** Five seconds at 720p in the trim's 9:16 frame: 0.35 USD list (0.07 USD/s). */
function remakePayload(): WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequest {
  return {
    prompt: remakePrompt("parkRunner", {
      video: "<VIDEO_REF_0>",
      still: "<IMAGE_REF_0>",
      face: "<IMAGE_REF_1>",
    }),
    images: [stillUrl("motorbikeLane"), photoUrl("danang")],
    reference_videos: [trimUrl("parkRunner3s")],
    aspect_ratio: "9:16",
    resolution: "720p",
    duration: 5,
  };
}

describe("wavespeed api.v3.google.geminiOmni1p2Flash.referenceToVideo tiktok remake", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "remakes a Thai TikTok clip with the man from the street still",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-gemini-omni-1-2-flash-reference-to-video-tiktok-remake"
      );
      const referenceToVideo =
        wavespeedClient().api.v3.google.geminiOmni1p2Flash.referenceToVideo;
      const payload = remakePayload();
      expect(referenceToVideo.schema.safeParse(payload).success).toBe(true);

      await recordWaveSpeed(
        referenceToVideo,
        payload,
        "wavespeed/google-gemini-omni-1-2-flash-reference-to-video-tiktok-remake",
        "google/gemini-omni-1.2-flash/reference-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
