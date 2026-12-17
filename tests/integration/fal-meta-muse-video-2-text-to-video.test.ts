import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Meta Muse Video 2 text-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-text-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "meta/muse-video-2",
        request_id: "00000000-0000-4000-8000-000000000032",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("generates four seconds at 720p from a prompt", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-text-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // Shortest duration (4 s) at the only resolution (720p); no optional input.
    const result = await fal.run.meta.museVideo2.textToVideo({
      prompt: "A cat slowly blinks.",
      duration: 4,
      resolution: "720p",
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
