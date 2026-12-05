import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedBytedanceSeedreamV5p5Request } from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/bytedance-seedream-v5-5";
const payload = {
  prompt: "A small lighthouse beside a calm blue sea.",
} satisfies WaveSpeedBytedanceSeedreamV5p5Request;

describe("wavespeed api.v3.bytedance.seedreamV5p5 integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one image at the default resolution",
    async () => {
      ctx = setupPolly(recording);
      const generate = wavespeedClient().api.v3.bytedance.seedreamV5p5;
      expect(generate.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        generate,
        payload,
        recording,
        "bytedance/seedream-v5.5"
      );
      expect(result.outputs).toHaveLength(1);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
