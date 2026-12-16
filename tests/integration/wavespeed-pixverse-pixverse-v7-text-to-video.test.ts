import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedPixversePixverseV7TextToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/pixverse-pixverse-v7-text-to-video";

// The cheapest valid request: 3 s (the minimum) at 480p from a prompt, no
// audio (0.12 USD list, discount_rate 100 on 2026-12-16).
const PAYLOAD = {
  prompt: "A cat slowly blinks.",
  resolution: "480p",
  duration: 3,
  generate_audio_switch: false,
} satisfies WaveSpeedPixversePixverseV7TextToVideoRequest;

describe("wavespeed api.v3.pixverse.pixverseV7.textToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a 3 s 480p PixVerse V7 video from a prompt",
    async () => {
      ctx = setupPolly(recording);
      const textToVideo =
        wavespeedClient().api.v3.pixverse.pixverseV7.textToVideo;
      expect(textToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        textToVideo,
        PAYLOAD,
        recording,
        "pixverse/pixverse-v7/text-to-video"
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
