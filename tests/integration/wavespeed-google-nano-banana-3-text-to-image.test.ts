import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3TextToImageRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: one 1k image with no search (0.05 USD list,
// 0.045 USD at discount_rate 90).
const PAYLOAD = {
  prompt: "A red paper boat drifts across a calm pond at sunrise.",
  resolution: "1k",
} satisfies WaveSpeedGoogleNanoBanana3TextToImageRequest;

describe("wavespeed api.v3.google.nanoBanana3.textToImage integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "draws a 1k Nano Banana 3 image",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-text-to-image");
      const textToImage =
        wavespeedClient().api.v3.google.nanoBanana3.textToImage;
      expect(textToImage.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        textToImage,
        PAYLOAD,
        "wavespeed/google-nano-banana-3-text-to-image",
        "google/nano-banana-3/text-to-image"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
