import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal FLUX 3.1 Video Fast text-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly("fal/flux-3-1-fast-text-to-video-status-not-found");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "blackforestlabs/flux-3.1",
        request_id: "00000000-0000-4000-8000-000000000034",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("generates five seconds at 720p from a prompt", async () => {
    ctx = setupPolly("fal/flux-3-1-fast-text-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cheapest tier and the shortest duration; no optional input.
    const result = await fal.run.blackforestlabs.flux3p1.fast.textToVideo({
      prompt: "A cat slowly blinks.",
      resolution: "720p",
      duration: 5,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
  }, 2400000);
});
