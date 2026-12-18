import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMetaMuseVideo2TextToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/meta-muse-video-2-text-to-video";

// The cheapest valid request: 4 s (the minimum) from a prompt, at the
// default 16:9 (recorded 2026-12-17 at the old 0.09 USD/s rate = 0.36 USD;
// WaveSpeed cut list to 0.08 USD/s = 0.32 USD on 2026-12-18, discount_rate 100).
const PAYLOAD = {
  prompt: "A cat slowly blinks.",
  duration: 4,
} satisfies WaveSpeedMetaMuseVideo2TextToVideoRequest;

describe("wavespeed api.v3.meta.museVideo2.textToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a 4 s Muse Video 2 video from a prompt",
    async () => {
      ctx = setupPolly(recording);
      const textToVideo = wavespeedClient().api.v3.meta.museVideo2.textToVideo;
      expect(textToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        textToVideo,
        PAYLOAD,
        recording,
        "meta/muse-video-2/text-to-video"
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
