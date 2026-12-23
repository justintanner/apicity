import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_VIDEO,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: 4 new seconds at 720p after the 3 s cat clip,
// no audio (0.665 USD list / 0.5985 USD at discount_rate 90). 2.6 has no 480p
// tier.
const PAYLOAD = {
  prompt: "The cat stands up, stretches and walks out of the frame.",
  video: WAVESPEED_VIDEO,
  resolution: "720p",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequest;

describe("wavespeed api.v3.bytedance.seedance2p6Flash.videoExtend integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "adds 4 s to the 3 s cat clip at 720p",
    async () => {
      ctx = setupPolly("wavespeed/bytedance-seedance-2-6-flash-video-extend");
      const videoExtend =
        wavespeedClient().api.v3.bytedance.seedance2p6Flash.videoExtend;
      expect(videoExtend.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        videoExtend,
        PAYLOAD,
        "wavespeed/bytedance-seedance-2-6-flash-video-extend",
        "bytedance/seedance-2.6-flash/video-extend"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
