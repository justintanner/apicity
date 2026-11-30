import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  images: [WAVESPEED_IMAGE],
  prompt: "The cat in @Image1 slowly blinks.",
  duration: 3,
  resolution: "720p",
} satisfies WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequest;

describe("wavespeed api.v3.kwaivgi.klingV4p0.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a three-second 720p video guided by the cat reference",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-v4-0-reference-to-video");
      const referenceToVideo =
        wavespeedClient().api.v3.kwaivgi.klingV4p0.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-v4-0-reference-to-video",
        "kwaivgi/kling-v4.0/reference-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
