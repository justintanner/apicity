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

describe("fal HappyWan Prime US edit-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly(
      "fal/alibaba-happy-wan-us-prime-edit-video-status-not-found"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "alibaba/happy-wan",
        request_id: "00000000-0000-4000-8000-000000000004",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("edits the three-second cat clip at 480p", async () => {
    ctx = setupPollyByStoredBody("fal/alibaba-happy-wan-us-prime-edit-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cat1-derived 3 s clip (720x960, 24 fps, no audio) at 480p, the
    // cheapest tier. The output bills at the output rate and the source at
    // the lower input rate.
    const source = readFileSync(retiredInputPath("cat1-kling-o3-3s.mp4"));
    const result = await fal.run.alibaba.happyWan.us.prime.editVideo({
      prompt: "Make the cat's fur bright orange.",
      video_url: `data:video/mp4;base64,${source.toString("base64")}`,
      resolution: "480p",
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.duration).toBeGreaterThan(0);
  }, 2400000);
});
