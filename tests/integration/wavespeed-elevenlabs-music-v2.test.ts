import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedElevenlabsMusicV2Request,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/elevenlabs-music-v2";

// Minimal instrumental music request: 3,000 ms (the minimum length) with
// force_instrumental: true ($0.75: one started minute at $0.75/min,
// discount_rate 100 on 2026-12-13).
const PAYLOAD = {
  prompt: "Calm piano",
  music_length_ms: 3000,
  force_instrumental: true,
} satisfies WaveSpeedElevenlabsMusicV2Request;

describe("wavespeed api.v3.elevenlabs.musicV2 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a minimal instrumental track with Eleven Music v2",
    async () => {
      ctx = setupPolly(recording);
      const musicV2 = wavespeedClient().api.v3.elevenlabs.musicV2;
      expect(musicV2.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        musicV2,
        PAYLOAD,
        recording,
        "elevenlabs/music-v2"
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
