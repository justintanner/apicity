import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMinimaxH3HighspeedTextToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/minimax-h3-highspeed-text-to-video";

// The cheapest valid request: 4 s at 768p (0.24 USD list, 100% payable on
// 2026-12-17).
const PAYLOAD = {
  prompt: "A red paper boat drifts across a calm pond at sunrise.",
  resolution: "768p",
  duration: 4,
} satisfies WaveSpeedMinimaxH3HighspeedTextToVideoRequest;

describe("wavespeed api.v3.minimax.h3Highspeed.textToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "renders a 4 s 768p MiniMax H3 Highspeed video",
    async () => {
      ctx = setupPolly(recording);
      const textToVideo =
        wavespeedClient().api.v3.minimax.h3Highspeed.textToVideo;
      expect(textToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        textToVideo,
        PAYLOAD,
        recording,
        "minimax/h3-highspeed/text-to-video"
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
