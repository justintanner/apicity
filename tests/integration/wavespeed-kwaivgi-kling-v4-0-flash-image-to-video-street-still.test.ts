import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { stillClipPrompt, stillUrl } from "../street-scene-helpers";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

// A video from a street still (ac-4tlztd): the first of its kind and the one
// to copy. The soi's still is the first frame, so the man, the street and the
// monitor lizards are in the picture before the prompt starts, and the prompt
// is the soi's wordless beat: a long, careful wai for two lizards.

/**
 * Five seconds, 0.47 USD list (0.094 USD/s). No aspect ratio: the clip keeps
 * the still's 4:5 frame.
 */
function clipPayload(): WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequest {
  return {
    image: stillUrl("soiAlley"),
    prompt: stillClipPrompt("soiAlley"),
    duration: 5,
  };
}

describe("wavespeed api.v3.kwaivgi.klingV4p0Flash.imageToVideo street still", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "plays the soi's wordless beat from its still for five seconds",
    async () => {
      ctx = setupPolly(
        "wavespeed/kwaivgi-kling-v4-0-flash-image-to-video-street-still"
      );
      const imageToVideo =
        wavespeedClient().api.v3.kwaivgi.klingV4p0Flash.imageToVideo;
      const payload = clipPayload();
      expect(imageToVideo.schema.safeParse(payload).success).toBe(true);

      await recordWaveSpeed(
        imageToVideo,
        payload,
        "wavespeed/kwaivgi-kling-v4-0-flash-image-to-video-street-still",
        "kwaivgi/kling-v4.0-flash/image-to-video"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
