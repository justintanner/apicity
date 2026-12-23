import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedBytedanceSeedance2p6ImageToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: 4 s at 720p from the cat photo, no audio
// (1.52 USD list / 1.368 USD at discount_rate 90). 2.6 has no 480p tier.
const PAYLOAD = {
  prompt: "The cat slowly blinks and turns its head toward the window.",
  image: WAVESPEED_IMAGE,
  resolution: "720p",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p6ImageToVideoRequest;

describe("wavespeed api.v3.bytedance.seedance2p6.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 4 s 720p Seedance 2.6 video",
    async () => {
      ctx = setupPolly("wavespeed/bytedance-seedance-2-6-image-to-video");
      const imageToVideo =
        wavespeedClient().api.v3.bytedance.seedance2p6.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        "wavespeed/bytedance-seedance-2-6-image-to-video",
        "bytedance/seedance-2.6/image-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
