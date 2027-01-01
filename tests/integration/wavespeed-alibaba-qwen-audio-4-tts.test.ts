import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaQwenAudio4TtsRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-qwen-audio-4-tts";
const payload = {
  text: "Welcome to Apicity.",
} satisfies WaveSpeedAlibabaQwenAudio4TtsRequest;

describe("wavespeed api.v3.alibaba.qwenAudio4.tts integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "synthesizes a WAV file with the default preset voice",
    async () => {
      ctx = setupPolly(recording);
      const { tts } = wavespeedClient().api.v3.alibaba.qwenAudio4;
      expect(tts.schema.parse(payload)).toEqual(payload);
      const prediction = await recordWaveSpeed(
        tts,
        payload,
        recording,
        "alibaba/qwen-audio-4/tts"
      );
      expect(prediction.outputs).toHaveLength(1);
      expect(prediction.outputs?.[0]).toMatch(/^https:\/\/.+\.wav$/);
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
