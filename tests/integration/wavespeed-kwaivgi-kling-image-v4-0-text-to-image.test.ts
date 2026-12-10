import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedKwaivgiKlingImageV4p0TextToImageRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: prompt only. Resolution defaults to 2k
// (0.063 USD), num_images to 1, aspect ratio to 1:1, and format to png.
const PAYLOAD = {
  prompt: "A red paper boat drifts across a calm pond at sunrise.",
} satisfies WaveSpeedKwaivgiKlingImageV4p0TextToImageRequest;

describe("wavespeed api.v3.kwaivgi.klingImageV4p0.textToImage integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a 2k Kling Image 4.0 image from a prompt",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-image-v4-0-text-to-image");
      const textToImage =
        wavespeedClient().api.v3.kwaivgi.klingImageV4p0.textToImage;
      expect(textToImage.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        textToImage,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-image-v4-0-text-to-image",
        "kwaivgi/kling-image-v4.0/text-to-image"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
