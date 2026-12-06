import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedBlackForestLabsFlux3p1ImageEditRequest,
} from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/black-forest-labs-flux-3-1-image-edit";
const payload = {
  prompt: "Give the cat a small red knitted scarf.",
  images: [WAVESPEED_IMAGE],
  mode: "fast",
} satisfies WaveSpeedBlackForestLabsFlux3p1ImageEditRequest;

describe("wavespeed api.v3.blackForestLabs.flux3p1Image.edit integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits one image in fast mode at the default 1k resolution",
    async () => {
      ctx = setupPolly(recording);
      const edit = wavespeedClient().api.v3.blackForestLabs.flux3p1Image.edit;
      expect(edit.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        edit,
        payload,
        recording,
        "black-forest-labs/flux-3.1-image/edit"
      );
      expect(result.outputs).toHaveLength(1);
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
