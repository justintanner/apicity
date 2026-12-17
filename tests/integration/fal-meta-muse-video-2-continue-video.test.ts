import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Muse Video 2 continue-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-continue-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "meta/muse-video-2",
        request_id: "00000000-0000-4000-8000-000000000045",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  // One input video and the shortest new clip (4 s) at the only resolution
  // (720p). The input is fal's 5.00 s mmaudio sample (854x480, 30 fps), the
  // clip the Muse Video 2 video-to-video recording edits. Both the 5 input
  // seconds and the 4 new seconds bill.
  it("continues the five-second sample clip with a four-second clip", async () => {
    ctx = setupPolly("fal/meta-muse-video-2-continue-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    const result = await fal.run.meta.museVideo2.continueVideo({
      prompt: "The camera slowly pulls back as the light fades to dusk.",
      video_url:
        "https://storage.googleapis.com/falserverless/model_tests/video_models/mmaudio_input.mp4",
      duration: 4,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
