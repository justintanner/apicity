import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedGoogleLyria3ProMusicRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/google-lyria-3-pro-music";

// Minimal music request: a short prompt and no reference image. The model
// bills a flat $0.08 per run (discount_rate 100 on 2026-12-12), and the
// optional image does not change the price.
const PAYLOAD = {
  prompt: "Calm piano",
} satisfies WaveSpeedGoogleLyria3ProMusicRequest;

describe("wavespeed api.v3.google.lyria3Pro.music integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one music track with Lyria 3 Pro",
    async () => {
      ctx = setupPolly(recording);
      const music = wavespeedClient().api.v3.google.lyria3Pro.music;
      expect(music.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        music,
        PAYLOAD,
        recording,
        "google/lyria-3-pro/music"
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
