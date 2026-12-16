import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedPixversePixverseV7ImageToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/pixverse-pixverse-v7-image-to-video";

// The cheapest valid request: 3 s (the minimum) at 480p from the cat photo,
// no audio (0.12 USD list, discount_rate 100 on 2026-12-16).
const PAYLOAD = {
  prompt: "The cat slowly blinks.",
  image: WAVESPEED_IMAGE,
  resolution: "480p",
  duration: 3,
  generate_audio_switch: false,
} satisfies WaveSpeedPixversePixverseV7ImageToVideoRequest;

describe("wavespeed api.v3.pixverse.pixverseV7.imageToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the cat photo into a 3 s 480p PixVerse V7 video",
    async () => {
      ctx = setupPolly(recording);
      const imageToVideo =
        wavespeedClient().api.v3.pixverse.pixverseV7.imageToVideo;
      expect(imageToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        imageToVideo,
        PAYLOAD,
        recording,
        "pixverse/pixverse-v7/image-to-video"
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
