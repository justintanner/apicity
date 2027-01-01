import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  setupPolly,
  setupPollyByStoredBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { retiredInputPath } from "../retired-input-helpers";

describe("fal HappyWan Prime US extend-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly(
      "fal/alibaba-happy-wan-us-prime-extend-video-status-not-found"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "alibaba/happy-wan",
        request_id: "00000000-0000-4000-8000-000000000013",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("extends the three-second cat clip by two seconds at 480p", async () => {
    ctx = setupPollyByStoredBody("fal/alibaba-happy-wan-us-prime-extend-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cat1-derived 3 s clip (720x960, 24 fps, no audio) at 480p, the
    // cheapest tier, extended by the 2 s minimum. The source and the new
    // segment both bill; the output is only the new segment.
    const source = readFileSync(retiredInputPath("cat1-kling-o3-3s.mp4"));
    const result = await fal.run.alibaba.happyWan.us.prime.extendVideo({
      prompt: "Continue the shot as the cat looks up at the camera.",
      video_url: `data:video/mp4;base64,${source.toString("base64")}`,
      resolution: "480p",
      duration: 2,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.duration).toBeGreaterThan(0);
  }, 2400000);
});
