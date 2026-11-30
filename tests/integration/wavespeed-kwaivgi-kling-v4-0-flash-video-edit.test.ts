import { afterEach, describe, expect, it } from "vitest";
import type { WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest } from "@apicity/wavespeed";

import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  recordWaveSpeed,
  wavespeedClient,
  WAVESPEED_VIDEO,
  WAVESPEED_TEST_TIMEOUT_MS,
} from "../wavespeed-helpers";

const PAYLOAD = {
  video: WAVESPEED_VIDEO,
  prompt: "Render the cat as a watercolor painting, preserving its motion.",
} satisfies WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest;

describe("wavespeed api.v3.kwaivgi.klingV4p0Flash.videoEdit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "applies a watercolor edit to the three-second cat clip",
    async () => {
      ctx = setupPolly("wavespeed/kwaivgi-kling-v4-0-flash-video-edit");
      const videoEdit =
        wavespeedClient().api.v3.kwaivgi.klingV4p0Flash.videoEdit;
      expect(videoEdit.schema.safeParse(PAYLOAD).success).toBe(true);

      await recordWaveSpeed(
        videoEdit,
        PAYLOAD,
        "wavespeed/kwaivgi-kling-v4-0-flash-video-edit",
        "kwaivgi/kling-v4.0-flash/video-edit"
      );
    },
    WAVESPEED_TEST_TIMEOUT_MS
  );
});
