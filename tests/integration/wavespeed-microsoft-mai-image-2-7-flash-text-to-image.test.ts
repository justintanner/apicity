import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequest } from "@apicity/wavespeed";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const recording = "wavespeed/microsoft-mai-image-2-7-flash-text-to-image";
const payload = {
  prompt: "A red paper boat floating on a pond.",
} satisfies WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequest;

describe("wavespeed api.v3.microsoft.maiImage2p7Flash.textToImage integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates one image at the default resolution",
    async () => {
      ctx = setupPolly(recording);
      const generate =
        wavespeedClient().api.v3.microsoft.maiImage2p7Flash.textToImage;
      expect(generate.schema.safeParse(payload).success).toBe(true);
      const result = await recordWaveSpeed(
        generate,
        payload,
        recording,
        "microsoft/mai-image-2.7-flash/text-to-image"
      );
      expect(result.outputs).toHaveLength(1);
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
