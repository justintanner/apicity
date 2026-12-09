import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Kling 4.0 Flash text-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a three-second 720p video from a prompt",
    async () => {
      ctx = setupPolly("fal/kling-v4-flash-text-to-video");
      const fal = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await fal.run.kling.v4.flash.textToVideo({
        prompt: "A paper boat drifts across a still pond.",
        duration: 3,
      });
      expect(result.video.url).toMatch(/^https:\/\//);
    },
    scaleTimeout(900000)
  );
});
