import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanImageToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-image-to-video";

// The cheapest valid request: 2 s at 480p from the cat photo, no audio
// (0.10 USD list; the quote applied discount_rate 95 on 2026-12-15).
const PAYLOAD = {
  prompt: "The cat blinks and looks toward the window.",
  image: WAVESPEED_IMAGE,
  resolution: "480p",
  duration: 2,
  generate_audio: false,
} satisfies WaveSpeedAlibabaHappywanImageToVideoRequest;

describe("wavespeed api.v3.alibaba.happywan.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 2 s 480p HappyWan video",
    async () => {
      ctx = setupPolly(recording);
      const imageToVideo =
        wavespeedClient().api.v3.alibaba.happywan.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        recording,
        "alibaba/happywan/image-to-video"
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
