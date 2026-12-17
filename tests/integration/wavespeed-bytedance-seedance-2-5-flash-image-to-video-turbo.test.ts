import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/bytedance-seedance-2-5-flash-image-to-video-turbo";

// The cheapest valid request: 4 s at 720p (the lowest published tier) from
// the cat photo, generate_audio=false (0.56 USD list / 0.504 USD at
// discount_rate 90 on 2026-12-17).
const PAYLOAD = {
  prompt: "The cat slowly blinks and turns its head toward the window.",
  image: WAVESPEED_IMAGE,
  resolution: "720p",
  duration: 4,
  generate_audio: false,
} satisfies WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequest;

describe("wavespeed api.v3.bytedance.seedance2p5Flash.imageToVideoTurbo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 4 s 720p Seedance 2.5 Flash Turbo video",
    async () => {
      ctx = setupPolly(recording);
      const imageToVideoTurbo =
        wavespeedClient().api.v3.bytedance.seedance2p5Flash.imageToVideoTurbo;
      expect(imageToVideoTurbo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        imageToVideoTurbo,
        PAYLOAD,
        recording,
        "bytedance/seedance-2.5-flash/image-to-video-turbo"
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
