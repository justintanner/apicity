import { afterEach, describe, expect, it } from "vitest";
import { type WaveSpeedMicrosoftMaiImage2p7FlashEditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_IMAGE,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The cheapest valid request: one cat photo (0.0129 USD list: 0.0103 base
// plus 0.0026 for the one input image).
const PAYLOAD = {
  prompt: "Give the cat a small blue knitted scarf.",
  images: [WAVESPEED_IMAGE],
} satisfies WaveSpeedMicrosoftMaiImage2p7FlashEditRequest;

describe("wavespeed api.v3.microsoft.maiImage2p7Flash.edit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits the cat photo with MAI-Image-2.7-Flash",
    async () => {
      ctx = setupPolly("wavespeed/microsoft-mai-image-2-7-flash-edit");
      const edit = wavespeedClient().api.v3.microsoft.maiImage2p7Flash.edit;
      expect(edit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        edit,
        PAYLOAD,
        "wavespeed/microsoft-mai-image-2-7-flash-edit",
        "microsoft/mai-image-2.7-flash/edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
