import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal PixVerse V7 text-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/pixverse-v7-text-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "pixverse/v7",
        request_id: "00000000-0000-4000-8000-000000000007",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("generates three seconds at 480p from a prompt", async () => {
    ctx = setupPolly("fal/pixverse-v7-text-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cheapest tier and the shortest duration; no optional input.
    const result = await fal.run.pixverse.v7.textToVideo({
      prompt: "A cat slowly blinks.",
      resolution: "480p",
      duration: 3,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
