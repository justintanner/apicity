import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal HappyWan Prime text-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing queue request", async () => {
    ctx = setupPolly(
      "fal/alibaba-happy-wan-prime-text-to-video-status-not-found"
    );
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    await expect(
      fal.v1.queue.status({
        endpoint_id: "alibaba/happy-wan",
        request_id: "00000000-0000-4000-8000-000000000006",
      })
    ).rejects.toMatchObject({ status: 404, body: { status: "NOT_FOUND" } });
  });

  it("generates two seconds at 480p from a prompt", async () => {
    ctx = setupPolly("fal/alibaba-happy-wan-prime-text-to-video");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // The cheapest tier and the shortest duration; no optional input.
    const result = await fal.run.alibaba.happyWan.prime.textToVideo({
      prompt: "A cat slowly blinks.",
      resolution: "480p",
      duration: 2,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.duration).toBeGreaterThan(0);
  }, 2400000);

  it("generates two seconds at 4k from a prompt", async () => {
    ctx = setupPolly("fal/alibaba-happy-wan-prime-text-to-video-4k");
    const fal = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 2400000,
    });
    // Minimal call on the new 4k tier: shortest duration, hdr omitted, prompt only.
    const result = await fal.run.alibaba.happyWan.prime.textToVideo({
      prompt: "A cat slowly blinks.",
      resolution: "4k",
      duration: 2,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.duration).toBeGreaterThan(0);
  }, 2400000);
});
