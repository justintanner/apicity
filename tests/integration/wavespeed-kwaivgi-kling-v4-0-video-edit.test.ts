import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0VideoEditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_VIDEO,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  duration: 3,
  resolution: "720p",
  prompt: "Turn the cat scene into a pencil sketch, preserving the motion.",
} satisfies WaveSpeedKwaivgiKlingV4p0VideoEditRequest;

describe("wavespeed api.v3.kwaivgi.klingV4p0.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "applies a 720p pencil sketch edit to the three-second cat clip",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-v4-0-video-edit");
      const videoEdit = wavespeedClient().api.v3.kwaivgi.klingV4p0.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-v4-0-video-edit",
        "kwaivgi/kling-v4.0/video-edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
