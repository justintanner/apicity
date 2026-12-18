import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMetaMuseVideo2ReferenceToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/meta-muse-video-2-reference-to-video";

// The cheapest valid request: 4 s (the minimum) from one reference image and
// no audio, at the default 16:9 (recorded 2026-12-17 at the old 0.09 USD/s
// rate = 0.36 USD; WaveSpeed cut list to 0.08 USD/s = 0.32 USD on 2026-12-18,
// references add no charge, discount_rate 100).
const PAYLOAD = {
  prompt: "The cat in @Image1 slowly blinks.",
  reference_images: [WAVESPEED_IMAGE],
  duration: 4,
} satisfies WaveSpeedMetaMuseVideo2ReferenceToVideoRequest;

describe("wavespeed api.v3.meta.museVideo2.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a 4 s Muse Video 2 video from a reference image",
    async () => {
      ctx = setupPolly(recording);
      const referenceToVideo =
        wavespeedClient().api.v3.meta.museVideo2.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        recording,
        "meta/muse-video-2/reference-to-video"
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
