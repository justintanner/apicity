import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanImageToVideoSpicyRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-image-to-video-spicy";

// The cheapest valid request: 2 s at 480p from the cat photo, no prompt
// (0.10 USD list, discount_rate 100 on 2026-12-16).
const PAYLOAD = {
  image: WAVESPEED_IMAGE,
  resolution: "480p",
  duration: 2,
} satisfies WaveSpeedAlibabaHappywanImageToVideoSpicyRequest;

describe("wavespeed api.v3.alibaba.happywan.imageToVideoSpicy integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 2 s 480p HappyWan Spicy video without a prompt",
    async () => {
      ctx = setupPolly(recording);
      const imageToVideoSpicy =
        wavespeedClient().api.v3.alibaba.happywan.imageToVideoSpicy;
      expect(imageToVideoSpicy.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        imageToVideoSpicy,
        PAYLOAD,
        recording,
        "alibaba/happywan/image-to-video-spicy"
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
