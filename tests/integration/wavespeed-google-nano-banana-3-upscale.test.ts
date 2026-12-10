import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3UpscaleRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The minimal request: the cat photo at the defaults, one 2k PNG
// (0.06 USD list; 0.054 USD at discount_rate 90).
const PAYLOAD = {
  image: WAVESPEED_IMAGE,
} satisfies WaveSpeedGoogleNanoBanana3UpscaleRequest;

describe("wavespeed api.v3.google.nanoBanana3.upscale integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "upscales the cat photo with Nano Banana 3",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-upscale");
      const upscale = wavespeedClient().api.v3.google.nanoBanana3.upscale;
      expect(upscale.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        upscale,
        PAYLOAD,
        "wavespeed/google-nano-banana-3-upscale",
        "google/nano-banana-3/upscale"
      );
      // One upscaled image, a PNG at the default output_format.
      expect(prediction.outputs).toHaveLength(1);
      for (const output of prediction.outputs ?? [])
        expect(output).toMatch(/^https:\/\/.+\.png$/);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
