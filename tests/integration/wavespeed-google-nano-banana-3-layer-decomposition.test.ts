import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3LayerDecompositionRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The minimal request: the cat photo at the defaults, four 1k layers
// (0.20 USD list: 4 x 0.05; 0.18 USD at discount_rate 90).
const PAYLOAD = {
  image: WAVESPEED_IMAGE,
} satisfies WaveSpeedGoogleNanoBanana3LayerDecompositionRequest;

describe("wavespeed api.v3.google.nanoBanana3.layerDecomposition integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "splits the cat photo into Nano Banana 3 layers",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-layer-decomposition");
      const layerDecomposition =
        wavespeedClient().api.v3.google.nanoBanana3.layerDecomposition;
      expect(layerDecomposition.schema.safeParse(PAYLOAD).success).toBe(true);

      const prediction = await recordWaveSpeed(
        layerDecomposition,
        PAYLOAD,
        "wavespeed/google-nano-banana-3-layer-decomposition",
        "google/nano-banana-3/layer-decomposition"
      );
      // One output per default layer, the background included.
      expect(prediction.outputs).toHaveLength(4);
      for (const output of prediction.outputs ?? [])
        expect(output).toMatch(/^https:\/\/.+\.png$/);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
