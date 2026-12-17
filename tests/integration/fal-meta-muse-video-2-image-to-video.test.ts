import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// tests/fixtures/cat1.jpg at a pinned commit.
const CAT1_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("fal Meta Muse Video 2 image-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-image-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "meta/muse-video-2",
        request_id: "00000000-0000-4000-8000-000000000046",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("animates cat1.jpg for four seconds at 720p", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-image-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // Shortest duration (4 s) at the only resolution (720p); one image and no
    // other optional input.
    const result = await fal.run.meta.museVideo2.imageToVideo({
      prompt: "The cat slowly blinks.",
      image_url: CAT1_URL,
      duration: 4,
      resolution: "720p",
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
