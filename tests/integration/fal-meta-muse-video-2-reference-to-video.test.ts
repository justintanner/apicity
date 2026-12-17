import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// tests/fixtures/cat1.jpg at a pinned commit.
const CAT1_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("fal Meta Muse Video 2 reference-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly(
      "fal/meta-muse-video-2-reference-to-video-status-not-found"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "meta/muse-video-2",
        request_id: "00000000-0000-4000-8000-000000000047",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("generates a four-second 720p video guided by cat1.jpg", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-reference-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // Shortest duration (4 s) at the only resolution (720p); one reference
    // image and no voice or music reference.
    const result = await fal.run.meta.museVideo2.referenceToVideo({
      prompt: "The cat from @Image1 slowly blinks.",
      reference_image_urls: [CAT1_URL],
      duration: 4,
      resolution: "720p",
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
