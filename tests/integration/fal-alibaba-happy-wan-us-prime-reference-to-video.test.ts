import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal HappyWan Prime US reference-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly(
      "fal/alibaba-happy-wan-us-prime-reference-to-video-status-not-found"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "alibaba/happy-wan",
        request_id: "00000000-0000-4000-8000-000000000010",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  // The cheapest tier and the shortest duration. One reference image (the
  // cat fixture, pinned at ba051bee) is the only optional input: the card
  // bills reference images at nothing, and no reference video is sent, so
  // only the two output seconds bill.
  it("generates two seconds at 480p from one reference image", async () => {
    ctx = setupPolly("fal/alibaba-happy-wan-us-prime-reference-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    const result = await fal.run.alibaba.happyWan.us.prime.referenceToVideo({
      prompt: "Image 1 slowly blinks.",
      reference_image_urls: [
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
      ],
      resolution: "480p",
      duration: 2,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.duration).toBeGreaterThan(0);
  }, 2400000);
});
