import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: 4 s at 720p from the cat photo, no audio (0.64
// USD list / 0.576 USD at discount_rate 90). 2.6 has no 480p tier.
const PAYLOAD = {
  prompt: "The cat slowly blinks and turns its head toward the window.",
  image: WAVESPEED_IMAGE,
  resolution: "720p",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequest;

describe("wavespeed api.v3.bytedance.seedance2p6Flash.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 4 s 720p video",
    async () => {
      ctx = setupPolly("wavespeed/bytedance-seedance-2-6-flash-image-to-video");
      const imageToVideo =
        wavespeedClient().api.v3.bytedance.seedance2p6Flash.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        "wavespeed/bytedance-seedance-2-6-flash-image-to-video",
        "bytedance/seedance-2.6-flash/image-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
