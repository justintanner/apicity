import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedBytedanceSeedance2p6VideoEditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_VIDEO,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: the 3 s cat clip at 720p, billed as the 4 s
// minimum, keeping its own audio (1.84 USD list / 1.656 USD at discount_rate
// 90). 2.6 has no 480p tier.
const PAYLOAD = {
  prompt:
    "Make the video look like a watercolor painting; keep the cat's motion the same.",
  video: WAVESPEED_VIDEO,
  resolution: "720p",
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p6VideoEditRequest;

describe("wavespeed api.v3.bytedance.seedance2p6.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "restyles the 3 s cat clip at 720p",
    async () => {
      ctx = setupPolly("wavespeed/bytedance-seedance-2-6-video-edit");
      const videoEdit =
        wavespeedClient().api.v3.bytedance.seedance2p6.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        "wavespeed/bytedance-seedance-2-6-video-edit",
        "bytedance/seedance-2.6/video-edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
