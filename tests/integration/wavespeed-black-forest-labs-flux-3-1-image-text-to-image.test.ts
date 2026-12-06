import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequest,
} from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/black-forest-labs-flux-3-1-image-text-to-image";
const payload = {
  prompt: "A red ceramic teapot on a wooden table.",
  mode: "fast",
} satisfies WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequest;

describe("wavespeed api.v3.blackForestLabs.flux3p1Image.textToImage integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one image in fast mode at the default 1k resolution",
    async () => {
      ctx = setupPolly(recording);
      const generate =
        wavespeedClient().api.v3.blackForestLabs.flux3p1Image.textToImage;
      expect(generate.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        generate,
        payload,
        recording,
        "black-forest-labs/flux-3.1-image/text-to-image"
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
