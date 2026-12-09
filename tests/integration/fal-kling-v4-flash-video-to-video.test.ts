import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Kling 4.0 Flash video-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits a three-second 720p source at its original duration",
    async () => {
      ctx = setupPolly("fal/kling-v4-flash-video-to-video");
      const fal = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await fal.run.kling.v4.flash.videoToVideo({
        prompt: "Give @Video1 the look of a watercolor painting.",
        video_url:
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
      });
      expect(result.video.url).toMatch(/^https:\/\//);
    },
    scaleTimeout(900000)
  );
});
