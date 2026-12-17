import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording =
  "wavespeed/black-forest-labs-flux-3-1-video-reference-to-video";

// The cheapest valid request: fast mode at 720p for the 5 s minimum, with the
// cat photo as the one reference image. WaveSpeed bills 5 s x $0.11 = $0.55
// (discount_rate 100 on 2026-12-17); references add no charge.
const PAYLOAD = {
  prompt:
    "The cat from image 1 slowly blinks and tilts its head as soft sunlight shifts across the room.",
  images: [WAVESPEED_IMAGE],
  resolution: "720p",
  duration: 5,
  mode: "fast",
} satisfies WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequest;

describe("wavespeed api.v3.blackForestLabs.flux3p1Video.referenceToVideo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "renders a 5 s 720p fast FLUX 3.1 Video from the cat photo as a reference",
    async () => {
      ctx = setupPolly(recording);
      const referenceToVideo =
        wavespeedClient().api.v3.blackForestLabs.flux3p1Video.referenceToVideo;
      expect(referenceToVideo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        referenceToVideo,
        PAYLOAD,
        recording,
        "black-forest-labs/flux-3.1-video/reference-to-video"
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
