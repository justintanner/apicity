import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// tests/fixtures/cat1.jpg at a pinned commit.
const CAT1_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("fal PixVerse V7 image-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/pixverse-v7-image-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "pixverse/v7",
        request_id: "00000000-0000-4000-8000-000000000008",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("animates the cat for three seconds at 480p", async () => {
    ctx = setupPolly("fal/pixverse-v7-image-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cheapest tier and the shortest duration; no prompt or other
    // optional input.
    const result = await fal.run.pixverse.v7.imageToVideo({
      image_url: CAT1_URL,
      resolution: "480p",
      duration: 3,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
