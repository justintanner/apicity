import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { photoUrl, stillUrl } from "../street-scene-helpers";
import { remakePrompt, trimUrl } from "../tiktok-clip-helpers";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// A remake of Thai TikTok footage (ac-4tlztd): the first video edit of its
// kind and the one to copy. The source is a five-second trim of a woman
// jogging in a Bangkok park at sunset; the edit puts the man from a street
// still in her place, in his flip-flops, with the still's monitor lizards on
// the grass behind him. Only the trim's link and where it came from are
// committed (tests/tiktok-clip-helpers.ts).

/**
 * The output follows the 5 s source: 0.63 USD list (0.126 USD per source
 * second). The trim has no sound, so WaveSpeed generates it, and no aspect
 * ratio is sent: the remake keeps the trim's 9:16 frame.
 */
function remakePayload(): WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest {
  return {
    video: trimUrl("parkRunner5s"),
    images: [stillUrl("motorbikeLane"), photoUrl("danang")],
    prompt: remakePrompt("parkRunner", {
      video: "the video",
      still: "@Image1",
      face: "@Image2",
    }),
  };
}

describe("wavespeed api.v3.kwaivgi.klingV4p0Flash.videoEdit tiktok remake", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "puts the man from the street still into a Thai TikTok clip",
    async () => {
      ctx = setupPolly(
        "wavespeed/kwaivgi-kling-v4-0-flash-video-edit-tiktok-remake"
      );
      const videoEdit =
        wavespeedClient().api.v3.kwaivgi.klingV4p0Flash.videoEdit;
      const payload = remakePayload();
      expect(videoEdit.schema.safeParse(payload).success).toBe(true);

      await recordWaveSpeed(
        videoEdit,
        payload,
        "wavespeed/kwaivgi-kling-v4-0-flash-video-edit-tiktok-remake",
        "kwaivgi/kling-v4.0-flash/video-edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
