import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/wavespeed-ai-minimax-h3-image-to-video";

// The cheapest valid request: 3 s at 480p from the cat photo (0.12 USD list,
// 50% payable = 0.06 USD on 2026-12-17).
const PAYLOAD = {
  prompt: "The cat slowly blinks and turns its head toward the window.",
  image: WAVESPEED_IMAGE,
  resolution: "480p",
  duration: 3,
} satisfies WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequest;

describe("wavespeed api.v3.wavespeedAi.minimaxH3.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 3 s 480p open-weights MiniMax H3 video",
    async () => {
      ctx = setupPolly(recording);
      const imageToVideo =
        wavespeedClient().api.v3.wavespeedAi.minimaxH3.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        recording,
        "wavespeed-ai/minimax-h3/image-to-video"
      );
      expect(prediction.outputs).toHaveLength(1);
      for (const output of prediction.outputs ?? [])
        expect(output).toMatch(/^https:\/\/.+\.mp4$/);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it("replays WaveSpeed's 404 for an unknown prediction", async () => {
    ctx = setupPolly("wavespeed/prediction-not-found");
    const error = await wavespeedClient()
      .api.v3.predictions.result("00000000000000000000000000000000")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WaveSpeedError);
    expect(error).toMatchObject({ status: 404, code: 404 });
  });
});
