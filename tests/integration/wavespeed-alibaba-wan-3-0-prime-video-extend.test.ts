import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaWan3p0PrimeVideoExtendRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-wan-3-0-prime-video-extend";

// The cheapest valid request: 2 s of new content appended to the 3 s cat clip
// at 480p with no generated audio (0.14 USD list; the quote applied
// discount_rate 90 on 2026-12-17 for 0.126 USD payable; retained source
// duration is not billed).
const PAYLOAD = {
  prompt: "Continue the scene: the cat slowly blinks.",
  video: WAVESPEED_VIDEO,
  resolution: "480p",
  duration: 2,
  generate_audio: false,
} satisfies WaveSpeedAlibabaWan3p0PrimeVideoExtendRequest;

describe("wavespeed api.v3.alibaba.wan3p0Prime.videoExtend integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "extends the cat clip by 2 s at 480p",
    async () => {
      ctx = setupPolly(recording);
      const videoExtend =
        wavespeedClient().api.v3.alibaba.wan3p0Prime.videoExtend;
      expect(videoExtend.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        videoExtend,
        PAYLOAD,
        recording,
        "alibaba/wan-3.0-prime/video-extend"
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
