import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0ImageToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  image: WAVESPEED_IMAGE,
  prompt: "The cat slowly blinks.",
  duration: 3,
  resolution: "720p",
} satisfies WaveSpeedKwaivgiKlingV4p0ImageToVideoRequest;

describe("wavespeed api.v3.kwaivgi.klingV4p0.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a three-second 720p video",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-v4-0-image-to-video");
      const imageToVideo =
        wavespeedClient().api.v3.kwaivgi.klingV4p0.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-v4-0-image-to-video",
        "kwaivgi/kling-v4.0/image-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
