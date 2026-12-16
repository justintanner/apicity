import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-prime-reference-to-video";

// The cheapest valid request: 2 s at 480p from one reference image, no
// audio (0.14 USD list; a reference image adds nothing, and the quote
// applied discount_rate 95 on 2026-12-16).
const PAYLOAD = {
  prompt: "Image 1 is a cat. The cat slowly blinks.",
  reference_images: [WAVESPEED_IMAGE],
  resolution: "480p",
  duration: 2,
  generate_audio: false,
} satisfies WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest;

describe("wavespeed api.v3.alibaba.happywanPrime.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a 2 s 480p HappyWan Prime video from a reference image",
    async () => {
      ctx = setupPolly(recording);
      const referenceToVideo =
        wavespeedClient().api.v3.alibaba.happywanPrime.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        recording,
        "alibaba/happywan-prime/reference-to-video"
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
