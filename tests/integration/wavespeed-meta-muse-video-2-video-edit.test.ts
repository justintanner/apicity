import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMetaMuseVideo2VideoEditRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/meta-muse-video-2-video-edit";

// The cheapest valid request: the 3 s cat clip (billed at the 4 s minimum for
// the source and for the edit) with a prompt and no references (recorded
// 2026-12-17 at the old 0.09 USD/s rate = 0.72 USD; WaveSpeed cut list to
// 0.08 USD/s = 0.64 USD on 2026-12-18, references add no charge,
// discount_rate 100).
const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  prompt:
    "Make @Video1 look like a watercolor painting; keep the motion the same.",
} satisfies WaveSpeedMetaMuseVideo2VideoEditRequest;

describe("wavespeed api.v3.meta.museVideo2.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits a 3 s clip with Muse Video 2",
    async () => {
      ctx = setupPolly(recording);
      const videoEdit = wavespeedClient().api.v3.meta.museVideo2.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        recording,
        "meta/muse-video-2/video-edit"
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
