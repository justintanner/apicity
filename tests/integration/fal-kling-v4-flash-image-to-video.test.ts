import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Kling 4.0 Flash image-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("returns 404 for an unknown request under the shared Kling v4 app", async () => {
    ctx = setupPolly("fal/kling-v4-text-to-image-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const status = fal.v1.queue.status({
      endpoint_id: "kling/v4",
      request_id: "00000000-0000-4000-8000-000000000000",
    });
    await expect(status).rejects.toBeInstanceOf(FalError);
    await expect(status).rejects.toMatchObject({
      status: 404,
      body: { status: "NOT_FOUND" },
    });
  });

  it(
    "animates one start image for three seconds at the default 720p",
    async () => {
      ctx = setupPolly("fal/kling-v4-flash-image-to-video");
      const fal = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const result = await fal.run.kling.v4.flash.imageToVideo({
        start_image_url:
          "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
        duration: 3,
      });
      expect(result.video.url).toMatch(/^https:\/\//);
    },
    scaleTimeout(900000)
  );
});
