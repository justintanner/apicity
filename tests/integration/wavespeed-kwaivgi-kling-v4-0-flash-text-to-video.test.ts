import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  prompt: "A red paper boat drifts across a calm pond.",
  duration: 3,
} satisfies WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequest;

describe("wavespeed api.v3.kwaivgi.klingV4p0Flash.textToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a three-second 720p clip of a paper boat",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-v4-0-flash-text-to-video");
      const textToVideo =
        wavespeedClient().api.v3.kwaivgi.klingV4p0Flash.textToVideo;
      expect(textToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        textToVideo,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-v4-0-flash-text-to-video",
        "kwaivgi/kling-v4.0-flash/text-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
