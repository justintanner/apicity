import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaQwenImage3p5EditRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { photoUrl, scenePhotoPrompt } from "../street-scene-helpers";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-qwen-image-3-5-edit";

// One 4:5 photo at 1k: $0.012 base + $0.008 x 2 input images = $0.028 list.
const PAYLOAD = {
  prompt: scenePhotoPrompt("soiAlley"),
  images: [photoUrl("danang"), photoUrl("soiAlley")],
  aspect_ratio: "4:5",
  resolution: "1k",
} satisfies WaveSpeedAlibabaQwenImage3p5EditRequest;

describe("wavespeed api.v3.alibaba.qwenImage3p5.edit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("replays WaveSpeed's 404 for an unknown prediction", async () => {
    ctx = setupPolly("wavespeed/prediction-not-found");
    const error = await wavespeedClient()
      .api.v3.predictions.result("00000000000000000000000000000000")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WaveSpeedError);
    expect(error).toMatchObject({ status: 404, code: 404 });
  });

  it(
    "edits the man from danang.jpg into the cracked soi with Qwen Image 3.5",
    async () => {
      ctx = setupPolly(recording);
      const { edit } = wavespeedClient().api.v3.alibaba.qwenImage3p5;
      expect(edit.schema.parse(PAYLOAD)).toEqual(PAYLOAD);

      const prediction = await recordWaveSpeed(
        edit,
        PAYLOAD,
        recording,
        "alibaba/qwen-image-3.5/edit"
      );
      expect(prediction.outputs).toHaveLength(1);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
