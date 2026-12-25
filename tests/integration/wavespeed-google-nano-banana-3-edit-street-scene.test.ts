import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedGoogleNanoBanana3EditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  photoUrl,
  scenePhotoPrompt,
  type StreetId,
} from "../street-scene-helpers";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// The street-scene stills: the man from danang.jpg in each of the eight
// streets, water monitor lizards behind him, as a 4:5 Instagram photo. The
// flooded street was the first (ac-jahq9y); the other seven followed
// (ac-4tlztd), so every street has a still for a video recording to start
// from.

/**
 * One 4:5 photo at 1k. 0.044 USD list: 0.04 for the image plus 0.002 for each
 * of the two inputs.
 */
function stillPayload(street: StreetId): WaveSpeedGoogleNanoBanana3EditRequest {
  return {
    prompt: scenePhotoPrompt(street),
    images: [photoUrl("danang"), photoUrl(street)],
    aspect_ratio: "4:5",
    resolution: "1k",
  };
}

async function recordStill(street: StreetId, recording: string): Promise<void> {
  const edit = wavespeedClient().api.v3.google.nanoBanana3.edit;
  const payload = stillPayload(street);
  expect(edit.schema.safeParse(payload).success).toBe(true);

  await recordWaveSpeed(edit, payload, recording, "google/nano-banana-3/edit");
}

describe("wavespeed api.v3.google.nanoBanana3.edit street scene", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "puts the man from danang.jpg into the flooded street as a 4:5 photo",
    async () => {
      ctx = setupPolly("wavespeed/google-nano-banana-3-edit-street-scene");
      await recordStill(
        "floodStreet",
        "wavespeed/google-nano-banana-3-edit-street-scene"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him in the cracked soi",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-soi-alley"
      );
      await recordStill(
        "soiAlley",
        "wavespeed/google-nano-banana-3-edit-street-scene-soi-alley"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him in the soi under the wires",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-soi-wires"
      );
      await recordStill(
        "soiWires",
        "wavespeed/google-nano-banana-3-edit-street-scene-soi-wires"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him at the edge of the puddle",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-soi-puddle"
      );
      await recordStill(
        "soiPuddle",
        "wavespeed/google-nano-banana-3-edit-street-scene-soi-puddle"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him in the flooded soi in the rain",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-flood-soi"
      );
      await recordStill(
        "floodSoi",
        "wavespeed/google-nano-banana-3-edit-street-scene-flood-soi"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him knee-deep in the flooded alley",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-flood-alley"
      );
      await recordStill(
        "floodAlley",
        "wavespeed/google-nano-banana-3-edit-street-scene-flood-alley"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him on the footbridge over the flooded main road",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-flood-sukhumvit"
      );
      await recordStill(
        "floodSukhumvit",
        "wavespeed/google-nano-banana-3-edit-street-scene-flood-sukhumvit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );

  it(
    "puts him on the sidewalk beside the parked motorbikes",
    async () => {
      ctx = setupPolly(
        "wavespeed/google-nano-banana-3-edit-street-scene-motorbike-lane"
      );
      await recordStill(
        "motorbikeLane",
        "wavespeed/google-nano-banana-3-edit-street-scene-motorbike-lane"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
