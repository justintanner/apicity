import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedBytedanceSeedance2p5FlashMotionControlRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/bytedance-seedance-2-5-flash-motion-control";

// The cheapest valid request: 480p motion control driven by the 3 s cat clip
// (billed at the 4 s minimum), with a character prompt and no optional
// reference images, keeping the input's (silent) audio track. It bills 4 s at
// 0.15 USD/s (0.60 USD list / 0.54 USD at discount_rate 90 on 2026-12-17).
const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  prompt: "A knight in silver armor.",
  resolution: "480p",
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p5FlashMotionControlRequest;

describe("wavespeed api.v3.bytedance.seedance2p5Flash.motionControl integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "transfers motion from the cat clip at 480p",
    async () => {
      ctx = setupPolly(recording);
      const motionControl =
        wavespeedClient().api.v3.bytedance.seedance2p5Flash.motionControl;
      expect(motionControl.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        motionControl,
        PAYLOAD,
        recording,
        "bytedance/seedance-2.5-flash/motion-control"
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
