import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedBytedanceSeedance2p6TextToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: 4 s at 720p from a prompt alone, no audio (1.52
// USD list / 1.368 USD at discount_rate 90). 2.6 has no 480p tier.
const PAYLOAD = {
  prompt:
    "A tabby cat walks along a garden wall at golden hour, slow tracking shot.",
  resolution: "720p",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p6TextToVideoRequest;

describe("wavespeed api.v3.bytedance.seedance2p6.textToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a 4 s 720p video from a prompt",
    async () => {
      ctx = setupPolly("wavespeed/bytedance-seedance-2-6-text-to-video");
      const textToVideo =
        wavespeedClient().api.v3.bytedance.seedance2p6.textToVideo;
      expect(textToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        textToVideo,
        PAYLOAD,
        "wavespeed/bytedance-seedance-2-6-text-to-video",
        "bytedance/seedance-2.6/text-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
