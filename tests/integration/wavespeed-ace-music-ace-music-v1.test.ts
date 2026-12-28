import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAceMusicAceMusicV1Request,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/ace-music-ace-music-v1";

// The shortest vocal request. Omitting lyrics generates an instrumental.
const PAYLOAD = {
  prompt:
    "Warm indie folk, fingerpicked acoustic guitar, brushed snare and a soft female vocal",
  lyrics:
    "[Verse]\nRain taps the awning, the last bus rolls by\nI fold up the map and follow the sky",
  duration: 30,
  output_format: "mp3",
} satisfies WaveSpeedAceMusicAceMusicV1Request;

describe("wavespeed api.v3.aceMusic.aceMusicV1 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one vocal song with ACE Music v1",
    async () => {
      ctx = setupPolly(recording);
      const { aceMusicV1 } = wavespeedClient().api.v3.aceMusic;
      expect(aceMusicV1.schema.parse(PAYLOAD)).toEqual(PAYLOAD);

      const prediction = await recordWaveSpeed(
        aceMusicV1,
        PAYLOAD,
        recording,
        "ace-music/ace-music-v1"
      );
      expect(prediction.outputs).toHaveLength(1);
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
