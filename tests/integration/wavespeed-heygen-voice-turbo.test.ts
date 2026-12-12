import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedHeygenVoiceTurboRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/heygen-voice-turbo";

// Minimal TTS request: 6 characters ("Hello.") using the default public voice
// ("Jonah", $0.005 minimum per request at $0.005 per 1,000 characters,
// discount_rate 100).
const PAYLOAD = {
  text: "Hello.",
} satisfies WaveSpeedHeygenVoiceTurboRequest;

describe("wavespeed api.v3.heygen.voice.turbo integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "synthesizes minimal speech with HeyGen Voice Turbo",
    async () => {
      ctx = setupPolly(recording);
      const turbo = wavespeedClient().api.v3.heygen.voice.turbo;
      expect(turbo.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        turbo,
        PAYLOAD,
        recording,
        "heygen/voice/turbo"
      );
      expect(prediction.outputs).toHaveLength(1);
      for (const output of prediction.outputs ?? [])
        expect(output).toMatch(/^https:\/\/.+\.wav$/);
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
