import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedMurekaAiMurekaV9p5PromptToSongRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/mureka-ai-mureka-v9-5-prompt-to-song";

// Minimal prompt-only song request: a short description and the default
// output format (mp3). The model is flat-priced at $0.75 per song
// (discount_rate 100 on 2026-12-12), so no optional input changes the bill.
const PAYLOAD = {
  prompt: "Calm pop song",
} satisfies WaveSpeedMurekaAiMurekaV9p5PromptToSongRequest;

describe("wavespeed api.v3.murekaAi.murekaV9p5.promptToSong integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one song from a prompt with Mureka V9.5",
    async () => {
      ctx = setupPolly(recording);
      const promptToSong =
        wavespeedClient().api.v3.murekaAi.murekaV9p5.promptToSong;
      expect(promptToSong.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        promptToSong,
        PAYLOAD,
        recording,
        "mureka-ai/mureka-v9.5/prompt-to-song"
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
