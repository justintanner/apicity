import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedSandAiMagi2TextToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  prompt: "A red paper boat drifts across a calm pond.",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedSandAiMagi2TextToVideoRequest;

describe("wavespeed api.v3.sandAi.magi2.textToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a four-second silent video from a prompt",
    async () => {
      ctx = setupPolly("wavespeed/sand-ai-magi-2-text-to-video");
      const textToVideo = wavespeedClient().api.v3.sandAi.magi2.textToVideo;
      expect(textToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        textToVideo,
        PAYLOAD,
        "wavespeed/sand-ai-magi-2-text-to-video",
        "sand-ai/magi-2/text-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
