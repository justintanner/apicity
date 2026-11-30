import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedSandAiMagi2ReferenceToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  prompt: "Show the cat from the reference image slowly blinking.",
  images: [WAVESPEED_IMAGE],
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedSandAiMagi2ReferenceToVideoRequest;

describe("wavespeed api.v3.sandAi.magi2.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a four-second silent video guided by the cat reference",
    async () => {
      ctx = setupPolly("wavespeed/sand-ai-magi-2-reference-to-video");
      const referenceToVideo =
        wavespeedClient().api.v3.sandAi.magi2.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        "wavespeed/sand-ai-magi-2-reference-to-video",
        "sand-ai/magi-2/reference-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
