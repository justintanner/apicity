import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanPrimeVideoEditRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-prime-video-edit";

// The cheapest valid request: a 480p edit of the 3 s cat clip, the shortest
// fixture video, keeping its (silent) audio track. It bills the 3 input
// seconds at 0.6 times the output rate as input and once as output, 4.8 s at
// 0.07 USD (0.336 USD list; the quote applied discount_rate 95 on
// 2026-12-16).
const PAYLOAD = {
  prompt: "Make the cat's fur bright orange.",
  video: WAVESPEED_VIDEO,
  resolution: "480p",
  generate_audio: false,
} satisfies WaveSpeedAlibabaHappywanPrimeVideoEditRequest;

describe("wavespeed api.v3.alibaba.happywanPrime.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits the cat clip into a 480p HappyWan Prime video",
    async () => {
      ctx = setupPolly(recording);
      const videoEdit =
        wavespeedClient().api.v3.alibaba.happywanPrime.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        recording,
        "alibaba/happywan-prime/video-edit"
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
