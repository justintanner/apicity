import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedElevenlabsScribeV2Request,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  WAVESPEED_AUDIO,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/elevenlabs-scribe-v2";

// Minimal STT request: 5.95 s spoken English dialogue (dialog.mp3) with no
// optional inputs (~$0.000993 at $0.01/min proportional, discount_rate 100).
const PAYLOAD = {
  audio: WAVESPEED_AUDIO,
} satisfies WaveSpeedElevenlabsScribeV2Request;

describe("wavespeed api.v3.elevenlabs.scribeV2 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "transcribes minimal spoken audio with Scribe v2",
    async () => {
      ctx = setupPolly(recording);
      const scribeV2 = wavespeedClient().api.v3.elevenlabs.scribeV2;
      expect(scribeV2.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        scribeV2,
        PAYLOAD,
        recording,
        "elevenlabs/scribe-v2",
        { expectUrlOutput: false }
      );
      expect(prediction.outputs).toHaveLength(1);
      const output = prediction.outputs?.[0] as {
        text?: string;
        language_code?: string;
        language_probability?: number;
        audio_duration_secs?: number;
        transcription_id?: string;
        words?: Array<{
          text?: string;
          type?: string;
          start?: number;
          end?: number;
        }>;
      };
      expect(output).toMatchObject({
        language_code: "eng",
        transcription_id: expect.any(String),
        text: expect.stringMatching(/Hello.*meeting/i),
      });
      expect(output.audio_duration_secs).toBeCloseTo(5.952, 2);
      expect(Array.isArray(output.words)).toBe(true);
      expect((output.words ?? []).length).toBeGreaterThan(0);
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
