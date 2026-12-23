import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: 4 s at 720p with the cat photo as the one
// reference, no audio (0.64 USD list / 0.576 USD at discount_rate 90). 2.6
// has no 480p tier.
const PAYLOAD = {
  prompt:
    "The cat from @Image 1 walks across a sunny kitchen floor and sits down.",
  reference_images: [WAVESPEED_IMAGE],
  resolution: "720p",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequest;

describe("wavespeed api.v3.bytedance.seedance2p6Flash.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "turns the cat photo reference into a 4 s 720p video",
    async () => {
      ctx = setupPolly(
        "wavespeed/bytedance-seedance-2-6-flash-reference-to-video"
      );
      const referenceToVideo =
        wavespeedClient().api.v3.bytedance.seedance2p6Flash.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        "wavespeed/bytedance-seedance-2-6-flash-reference-to-video",
        "bytedance/seedance-2.6-flash/reference-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
