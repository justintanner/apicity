import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// tests/fixtures/cat1.jpg at a pinned commit.
const CAT1_URL =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("fal PixVerse V7 reference-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/pixverse-v7-reference-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "pixverse/v7",
        request_id: "00000000-0000-4000-8000-000000000013",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("renders three seconds at 480p from one reference image", async () => {
    ctx = setupPolly("fal/pixverse-v7-reference-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cheapest tier and the shortest duration, from one reference image
    // and no reference video, so only the output seconds bill.
    const result = await fal.run.pixverse.v7.referenceToVideo({
      prompt: "Use @cat as the character reference. The cat slowly blinks.",
      image_references: [{ image_url: CAT1_URL, ref_name: "cat" }],
      resolution: "480p",
      duration: 3,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
