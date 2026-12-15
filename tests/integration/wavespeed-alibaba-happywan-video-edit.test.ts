import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanVideoEditRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
  WAVESPEED_VIDEO,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-video-edit";

// The cheapest valid request: a 480p edit of the 3 s cat clip, the shortest
// fixture video, keeping its (silent) audio track. It bills the 3 input
// seconds twice, as input and as output (0.30 USD list; the quote applied
// discount_rate 95 on 2026-12-15).
const PAYLOAD = {
  prompt: "Make the cat's fur bright orange.",
  video: WAVESPEED_VIDEO,
  resolution: "480p",
  generate_audio: false,
} satisfies WaveSpeedAlibabaHappywanVideoEditRequest;

describe("wavespeed api.v3.alibaba.happywan.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits the cat clip into a 480p HappyWan video",
    async () => {
      ctx = setupPolly(recording);
      const videoEdit = wavespeedClient().api.v3.alibaba.happywan.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        recording,
        "alibaba/happywan/video-edit"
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
