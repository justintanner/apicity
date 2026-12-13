import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedElevenlabsMusicRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/elevenlabs-music";

// Minimal instrumental music request: 5,000 ms (minimum allowed length) with
// force_instrumental: true ($0.05 at $0.01/s prorated per millisecond,
// discount_rate 100 on 2026-12-13).
const PAYLOAD = {
  prompt: "Calm piano",
  music_length_ms: 5000,
  force_instrumental: true,
} satisfies WaveSpeedElevenlabsMusicRequest;

describe("wavespeed api.v3.elevenlabs.music integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a minimal instrumental track with Eleven Music",
    async () => {
      ctx = setupPolly(recording);
      const music = wavespeedClient().api.v3.elevenlabs.music;
      expect(music.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        music,
        PAYLOAD,
        recording,
        "elevenlabs/music"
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
