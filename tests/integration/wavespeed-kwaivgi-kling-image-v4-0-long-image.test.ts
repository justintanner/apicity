import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingImageV4p0LongImageRequest } from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const payload = {
  prompt:
    "Design a short product page for a framed print of the cat in <<<image_1>>>.",
  page_type: "ecommerce",
  length: "short",
  images: [WAVESPEED_IMAGE],
} satisfies WaveSpeedKwaivgiKlingImageV4p0LongImageRequest;

describe("WaveSpeed Kling Image 4.0 long image", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a short ecommerce page from a product photo at the default 1K width",
    async () => {
      const recording = "wavespeed/kwaivgi-kling-image-v4-0-long-image";
      ctx = setupPolly(recording);
      const longImage =
        wavespeedClient().api.v3.kwaivgi.klingImageV4p0.longImage;
      expect(longImage.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        longImage,
        payload,
        recording,
        "kwaivgi/kling-image-v4.0/long-image"
      );
      const outputUrl = expect.stringMatching(/^https:\/\//);
      expect(result.outputs).toEqual([outputUrl]);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
