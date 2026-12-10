import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3TextToVectorRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The minimal request: a prompt alone (one SVG at a flat 0.16 USD list,
// 0.144 USD at discount_rate 90; reference images and the aspect ratio add
// nothing).
const PAYLOAD = {
  prompt: 'A minimalist flat logo of a sitting cat above the word "apicity".',
} satisfies WaveSpeedGoogleNanoBanana3TextToVectorRequest;

describe("wavespeed api.v3.google.nanoBanana3.textToVector integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "draws a Nano Banana 3 SVG",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-text-to-vector");
      const textToVector =
        wavespeedClient().api.v3.google.nanoBanana3.textToVector;
      expect(textToVector.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        textToVector,
        PAYLOAD,
        "wavespeed/google-nano-banana-3-text-to-vector",
        "google/nano-banana-3/text-to-vector"
      );
      expect(prediction.outputs).toHaveLength(1);
      expect(prediction.outputs?.[0]).toMatch(/\.svg(\?|$)/);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
