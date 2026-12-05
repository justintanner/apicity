import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingImageV4p0ImageSetRequest } from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const payload = {
  prompt: "Two views of a red paper boat on a pond.",
  num_images: 2,
} satisfies WaveSpeedKwaivgiKlingImageV4p0ImageSetRequest;

describe("WaveSpeed Kling Image 4.0 image set", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a two-image set at the default 2K resolution",
    async () => {
      const recording = "wavespeed/kwaivgi-kling-image-v4-0-image-set";
      ctx = setupPolly(recording);
      const imageSet = wavespeedClient().api.v3.kwaivgi.klingImageV4p0.imageSet;
      expect(imageSet.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        imageSet,
        payload,
        recording,
        "kwaivgi/kling-image-v4.0/image-set"
      );
      const outputUrl = expect.stringMatching(/^https:\/\//);
      expect(result.outputs).toEqual([outputUrl, outputUrl]);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
