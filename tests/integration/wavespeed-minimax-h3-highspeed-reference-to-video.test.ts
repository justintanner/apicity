import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMinimaxH3HighspeedReferenceToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/minimax-h3-highspeed-reference-to-video";

// The cheapest valid request: 4 s at 768p with the cat photo as the one
// reference (0.24 USD list, 100% payable on 2026-12-17: the first five
// reference images add nothing).
const PAYLOAD = {
  prompt: "Image 1 is a cat. The cat slowly blinks.",
  reference_images: [WAVESPEED_IMAGE],
  duration: 4,
  resolution: "768p",
} satisfies WaveSpeedMinimaxH3HighspeedReferenceToVideoRequest;

describe("wavespeed api.v3.minimax.h3Highspeed.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "turns the cat photo reference into a 4 s 768p MiniMax H3 Highspeed video",
    async () => {
      ctx = setupPolly(recording);
      const referenceToVideo =
        wavespeedClient().api.v3.minimax.h3Highspeed.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        recording,
        "minimax/h3-highspeed/reference-to-video"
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
