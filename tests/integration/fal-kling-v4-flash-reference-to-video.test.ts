import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Kling 4.0 Flash reference-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "generates a three-second 720p video from one reference image",
    async () => {
      ctx = setupPolly("fal/kling-v4-flash-reference-to-video");
      const fal = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await fal.run.kling.v4.flash.referenceToVideo({
        prompt: "The cat in @Image1 blinks and turns toward the camera.",
        image_urls: [
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
        ],
        duration: 3,
      });
      expect(result.video.url).toMatch(/^https:\/\//);
    },
    scaleTimeout(900000)
  );
});
