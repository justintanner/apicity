import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/black-forest-labs-flux-3-1-video-video-edit";

// The cheapest valid request: fast mode at 720p on the 3 s cat clip, with no
// optional reference images. WaveSpeed rounds input duration up to whole
// seconds with a 5 s minimum (5-20 s), so a 3 s clip bills 5 s x $0.11 = $0.55
// (discount_rate 100 on 2026-12-16).
const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  prompt: "Make the cat's fur bright orange.",
  resolution: "720p",
  mode: "fast",
} satisfies WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest;

describe("wavespeed api.v3.blackForestLabs.flux3p1Video.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits the cat clip into a 720p fast FLUX 3.1 Video",
    async () => {
      ctx = setupPolly(recording);
      const videoEdit =
        wavespeedClient().api.v3.blackForestLabs.flux3p1Video.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        recording,
        "black-forest-labs/flux-3.1-video/video-edit"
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
