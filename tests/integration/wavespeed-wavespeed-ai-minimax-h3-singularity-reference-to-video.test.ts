import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording =
  "wavespeed/wavespeed-ai-minimax-h3-singularity-reference-to-video";

// The cheapest valid request: 3 s at 480p with the cat photo as the one
// reference (0.15 USD of output plus 0.02 USD for the image = 0.17 USD list,
// 50% payable = 0.085 USD on 2026-12-17).
const PAYLOAD = {
  prompt: "Picture 1 is a cat. The cat slowly blinks.",
  reference_images: [WAVESPEED_IMAGE],
  duration: 3,
  resolution: "480p",
} satisfies WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequest;

describe("wavespeed api.v3.wavespeedAi.minimaxH3Singularity.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "turns the cat photo reference into a 3 s 480p MiniMax H3 Singularity video",
    async () => {
      ctx = setupPolly(recording);
      const referenceToVideo =
        wavespeedClient().api.v3.wavespeedAi.minimaxH3Singularity
          .referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        recording,
        "wavespeed-ai/minimax-h3-singularity/reference-to-video"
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
