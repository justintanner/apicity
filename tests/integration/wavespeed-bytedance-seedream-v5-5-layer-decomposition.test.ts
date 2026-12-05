import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequest } from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/bytedance-seedream-v5-5-layer-decomposition";
const payload = {
  image: WAVESPEED_IMAGE,
  max_images: 2,
} satisfies WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequest;

describe("wavespeed api.v3.bytedance.seedreamV5p5.layerDecomposition integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "splits the source photo into a base and a layer at the minimum limit",
    async () => {
      ctx = setupPolly(recording);
      const generate =
        wavespeedClient().api.v3.bytedance.seedreamV5p5.layerDecomposition;
      expect(generate.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        generate,
        payload,
        recording,
        "bytedance/seedream-v5.5/layer-decomposition"
      );
      expect(result.outputs).toEqual([
        expect.stringMatching(/^https:\/\//),
        expect.stringMatching(/^https:\/\//),
      ]);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
