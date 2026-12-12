import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMurekaAiMurekaV9GenerateBgmRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/mureka-ai-mureka-v9-generate-bgm";

// Minimal background-music request: a short prompt with the default
// number_of_songs (1) and output_format (mp3). The model bills $0.07 per
// generated track (discount_rate 100 on 2026-12-12), so omitting
// number_of_songs records the cheapest single-track call.
const PAYLOAD = {
  prompt: "Calm piano",
} satisfies WaveSpeedMurekaAiMurekaV9GenerateBgmRequest;

describe("wavespeed api.v3.murekaAi.murekaV9.generateBgm integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one background-music track with Mureka V9",
    async () => {
      ctx = setupPolly(recording);
      const generateBgm =
        wavespeedClient().api.v3.murekaAi.murekaV9.generateBgm;
      expect(generateBgm.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        generateBgm,
        PAYLOAD,
        recording,
        "mureka-ai/mureka-v9/generate-bgm"
      );
      expect(prediction.outputs).toHaveLength(1);
      for (const output of prediction.outputs ?? [])
        expect(output).toMatch(/^https:\/\/.+\.mp3$/);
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
