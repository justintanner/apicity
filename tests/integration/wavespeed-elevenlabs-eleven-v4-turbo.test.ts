import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedElevenlabsElevenV4TurboRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/elevenlabs-eleven-v4-turbo";

// Minimal TTS request: 6 characters ("Hello.") with the default preset voice
// "Alicia". Billed $0.00024 on 2026-12-12, at $0.04 per 1,000 characters; the
// list rate has been $0.06 since 2026-12-21.
const PAYLOAD = {
  text: "Hello.",
  voice_id: "Alicia",
} satisfies WaveSpeedElevenlabsElevenV4TurboRequest;

describe("wavespeed api.v3.elevenlabs.elevenV4Turbo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "synthesizes minimal speech with Eleven v4 Turbo",
    async () => {
      ctx = setupPolly(recording);
      const elevenV4Turbo = wavespeedClient().api.v3.elevenlabs.elevenV4Turbo;
      expect(elevenV4Turbo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        elevenV4Turbo,
        PAYLOAD,
        recording,
        "elevenlabs/eleven-v4-turbo"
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
