import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0VideoExtendRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_VIDEO,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  duration: 3,
  resolution: "720p",
  prompt: "Continue the clip as the cat slowly turns toward the camera.",
} satisfies WaveSpeedKwaivgiKlingV4p0VideoExtendRequest;

describe("wavespeed api.v3.kwaivgi.klingV4p0.videoExtend integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "extends the cat clip with three seconds of 720p video",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-v4-0-video-extend");
      const videoExtend =
        wavespeedClient().api.v3.kwaivgi.klingV4p0.videoExtend;
      expect(videoExtend.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        videoExtend,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-v4-0-video-extend",
        "kwaivgi/kling-v4.0/video-extend"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
