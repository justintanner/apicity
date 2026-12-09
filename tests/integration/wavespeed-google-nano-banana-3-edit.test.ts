import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3EditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: a 1k edit of the cat photo with no search
// (0.055 USD list: 0.05 for the image plus 0.005 for the one input; 0.0495
// USD at discount_rate 90).
const PAYLOAD = {
  prompt: "Give the cat a small red knitted scarf.",
  images: [WAVESPEED_IMAGE],
  resolution: "1k",
} satisfies WaveSpeedGoogleNanoBanana3EditRequest;

describe("wavespeed api.v3.google.nanoBanana3.edit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits the cat photo into a 1k Nano Banana 3 image",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-edit");
      const edit = wavespeedClient().api.v3.google.nanoBanana3.edit;
      expect(edit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        edit,
        PAYLOAD,
        "wavespeed/google-nano-banana-3-edit",
        "google/nano-banana-3/edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
