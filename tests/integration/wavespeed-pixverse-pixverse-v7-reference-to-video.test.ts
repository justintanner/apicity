import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedPixversePixverseV7ReferenceToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/pixverse-pixverse-v7-reference-to-video";

// The cheapest valid request: 3 s (the minimum) at 480p from one reference
// image of the cat, no reference video and no audio (0.12 USD list,
// discount_rate 100 on 2026-12-16). Reference images do not bill.
const PAYLOAD = {
  prompt: "@cat slowly blinks.",
  images: [{ image: WAVESPEED_IMAGE, ref_name: "cat" }],
  resolution: "480p",
  duration: 3,
  generate_audio_switch: false,
} satisfies WaveSpeedPixversePixverseV7ReferenceToVideoRequest;

describe("wavespeed api.v3.pixverse.pixverseV7.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "renders a 3 s 480p PixVerse V7 video from one cat reference image",
    async () => {
      ctx = setupPolly(recording);
      const referenceToVideo =
        wavespeedClient().api.v3.pixverse.pixverseV7.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        recording,
        "pixverse/pixverse-v7/reference-to-video"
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
