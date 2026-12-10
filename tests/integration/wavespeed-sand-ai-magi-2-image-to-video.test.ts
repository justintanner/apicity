import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedSandAiMagi2ImageToVideoRequest } from "@apicity/wavespeed";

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
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedSandAiMagi2ImageToVideoRequest;

describe("wavespeed api.v3.sandAi.magi2.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a four-second silent video",
    async () => {
      ctx = setupPolly("wavespeed/sand-ai-magi-2-image-to-video");
      const imageToVideo = wavespeedClient().api.v3.sandAi.magi2.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        "wavespeed/sand-ai-magi-2-image-to-video",
        "sand-ai/magi-2/image-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
