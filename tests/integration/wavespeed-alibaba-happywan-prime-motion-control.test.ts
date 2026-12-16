import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanPrimeMotionControlRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-prime-motion-control";

// The cheapest valid request: 480p motion control driven by the 3 s cat clip,
// the shortest fixture video, with a character prompt and no optional
// reference images, keeping the input's (silent) audio track. It bills the
// 3 reference seconds at 0.112 USD/s (0.336 USD list; the quote applied
// discount_rate 95 on 2026-12-16).
const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  prompt: "A knight in silver armor.",
  resolution: "480p",
  generate_audio: false,
} satisfies WaveSpeedAlibabaHappywanPrimeMotionControlRequest;

describe("wavespeed api.v3.alibaba.happywanPrime.motionControl integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "transfers motion from the cat clip at 480p",
    async () => {
      ctx = setupPolly(recording);
      const motionControl =
        wavespeedClient().api.v3.alibaba.happywanPrime.motionControl;
      expect(motionControl.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        motionControl,
        PAYLOAD,
        recording,
        "alibaba/happywan-prime/motion-control"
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
