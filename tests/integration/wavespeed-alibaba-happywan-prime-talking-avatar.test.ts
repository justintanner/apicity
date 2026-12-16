import { afterEach, describe, expect, it } from "vitest";
import {
  WaveSpeedError,
  type WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest,
} from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_AUDIO,
  WAVESPEED_MAN_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/alibaba-happywan-prime-talking-avatar";

// The cheapest valid request: the man portrait animated at 480p by the
// 5.95 s dialogue clip, the shortest speech fixture, with no prompt. It bills
// the audio's 6 rounded-up seconds at 0.07 USD/s (0.42 USD list; the quote
// applied discount_rate 95 on 2026-12-16).
const PAYLOAD = {
  image: WAVESPEED_MAN_IMAGE,
  audio: WAVESPEED_AUDIO,
  resolution: "480p",
} satisfies WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest;

describe("wavespeed api.v3.alibaba.happywanPrime.talkingAvatar integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "animates the man portrait from the dialogue clip at 480p",
    async () => {
      ctx = setupPolly(recording);
      const talkingAvatar =
        wavespeedClient().api.v3.alibaba.happywanPrime.talkingAvatar;
      expect(talkingAvatar.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        talkingAvatar,
        PAYLOAD,
        recording,
        "alibaba/happywan-prime/talking-avatar"
      );
      expect(prediction.outputs).toHaveLength(1);
      for (const output of prediction.outputs ?? [])
        expect(output).toMatch(/^https:\/\/.+\.mp4$/);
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
