import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedGoogleLyria4MusicRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/google-lyria-4-music";

// Minimal music request: a short instrumental prompt, no reference clip and
// the default MP3 output. The model bills a flat $0.125 per run
// (discount_rate 100 on 2026-12-25); neither optional field changes the price.
const PAYLOAD = {
  prompt:
    "A gentle solo piano piece in a major key. Instrumental only, no vocals.",
} satisfies WaveSpeedGoogleLyria4MusicRequest;

describe("wavespeed api.v3.google.lyria4.music integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one instrumental track with Lyria 4",
    async () => {
      ctx = setupPolly(recording);
      const music = wavespeedClient().api.v3.google.lyria4.music;
      expect(music.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        music,
        PAYLOAD,
        recording,
        "google/lyria-4/music"
      );
      expect(prediction.outputs?.[0]).toMatch(/^https:\/\/.+\.mp3$/);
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
