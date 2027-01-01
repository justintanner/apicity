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

describe("fal HappyWan Prime US image-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly(
      "fal/alibaba-happy-wan-us-prime-image-to-video-status-not-found"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "alibaba/happy-wan",
        request_id: "00000000-0000-4000-8000-000000000003",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("animates the first frame for two seconds at 480p", async () => {
    ctx = setupPollyByStoredBody(
      "fal/alibaba-happy-wan-us-prime-image-to-video"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const firstFrame = readFileSync(
      retiredInputPath("legacy/2026-12/cat1.jpg")
    );
    const result = await fal.run.alibaba.happyWan.us.prime.imageToVideo({
      prompt: "The cat slowly blinks.",
      start_image_url: `data:image/jpeg;base64,${firstFrame.toString("base64")}`,
      resolution: "480p",
      duration: 2,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.duration).toBeGreaterThan(0);
  }, 900000);
});
