import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanPrimeVideoExtendRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-prime-video-extend";

// The cheapest valid request: 2 s of new content after the 3 s cat clip, the
// shortest fixture video, at 480p with no generated audio. It bills 60% of the
// source's 3 s (1.8 s) plus the 2 new seconds (3.8 s total; 0.266 USD list;
// the quote applied discount_rate 95 on 2026-12-16).
const PAYLOAD = {
  prompt: "Continue the scene: the cat slowly blinks.",
  video: WAVESPEED_VIDEO,
  resolution: "480p",
  duration: 2,
  generate_audio: false,
} satisfies WaveSpeedAlibabaHappywanPrimeVideoExtendRequest;

describe("wavespeed api.v3.alibaba.happywanPrime.videoExtend integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "extends the cat clip forward by 2 s at 480p",
    async () => {
      ctx = setupPolly(recording);
      const videoExtend =
        wavespeedClient().api.v3.alibaba.happywanPrime.videoExtend;
      expect(videoExtend.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        videoExtend,
        PAYLOAD,
        recording,
        "alibaba/happywan-prime/video-extend"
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
