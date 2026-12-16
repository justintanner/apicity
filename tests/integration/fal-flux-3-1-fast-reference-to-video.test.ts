import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal FLUX 3.1 Video Fast reference-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/flux-3-1-fast-reference-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "blackforestlabs/flux-3.1",
        request_id: "00000000-0000-4000-8000-000000000036",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  // The cheapest tier and the shortest duration. The card asks for at least
  // one reference, so the cat fixture (pinned at ba051bee) goes in as the one
  // reference image; no other optional input is sent.
  it("animates the cat reference for five seconds at 720p", async () => {
    ctx = setupPolly("fal/flux-3-1-fast-reference-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    const result = await fal.run.blackforestlabs.flux3p1.fast.referenceToVideo({
      prompt: "The cat from image 1 slowly blinks.",
      image_urls: [
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
      ],
      resolution: "720p",
      duration: 5,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
