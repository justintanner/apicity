import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3EditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { photoUrl, scenePhotoPrompt } from "../street-scene-helpers";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The first street-scene recording (ac-jahq9y): the man from danang.jpg in
// the flooded street, two water monitor lizards swimming behind him, as a 4:5
// Instagram photo. 0.044 USD list at 1k: 0.04 for the image plus 0.002 for
// each of the two inputs.
const PAYLOAD = {
  prompt: scenePhotoPrompt("floodStreet"),
  images: [photoUrl("danang"), photoUrl("floodStreet")],
  aspect_ratio: "4:5",
  resolution: "1k",
} satisfies WaveSpeedGoogleNanoBanana3EditRequest;

describe("wavespeed api.v3.google.nanoBanana3.edit street scene", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "puts the man from danang.jpg into the flooded street as a 4:5 photo",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-edit-street-scene");
      const edit = wavespeedClient().api.v3.google.nanoBanana3.edit;
      expect(edit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        edit,
        PAYLOAD,
        "wavespeed/google-nano-banana-3-edit-street-scene",
        "google/nano-banana-3/edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
