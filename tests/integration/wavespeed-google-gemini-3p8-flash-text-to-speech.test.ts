import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedGoogleGemini3p8FlashTextToSpeechRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/google-gemini-3p8-flash-text-to-speech";

// Minimal single-speaker TTS request: 6 characters ("Hello.") with the default
// voice (Kore). The model bills $0.05 per 1,000 characters with a
// 1,000-character minimum, so this lists at the $0.05 minimum
// (discount_rate 100 on 2026-12-13).
const PAYLOAD = {
  text: "Hello.",
} satisfies WaveSpeedGoogleGemini3p8FlashTextToSpeechRequest;

describe("wavespeed api.v3.google.gemini3p8Flash.textToSpeech integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "synthesizes minimal speech with Gemini 3.8 Flash TTS",
    async () => {
      ctx = setupPolly(recording);
      const textToSpeech =
        wavespeedClient().api.v3.google.gemini3p8Flash.textToSpeech;
      expect(textToSpeech.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        textToSpeech,
        PAYLOAD,
        recording,
        "google/gemini-3.8-flash/text-to-speech"
      );
      expect(prediction.outputs).toHaveLength(1);
      expect(prediction.outputs?.[0]).toMatch(/^https:\/\//);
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
