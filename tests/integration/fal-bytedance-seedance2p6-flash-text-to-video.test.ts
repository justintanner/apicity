import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  type FalBytedanceSeedance2p6FlashTextToVideoRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Seedance 2.6 Flash text-to-video", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The cheapest call: the shortest duration (4 s) at the lowest resolution
  // (720p), prompt only.
  it("generates 4 s at 720p from a prompt", async () => {
    ctx = setupPolly("fal/bytedance-seedance2p6-flash-text-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 1800000,
    });
    const payload = {
      prompt: "A paper boat drifts across a still pond.",
      resolution: "720p",
      duration: "4",
      aspect_ratio: "16:9",
    } satisfies FalBytedanceSeedance2p6FlashTextToVideoRequest;
    expect(
      provider.run.bytedance.seedance2p6.flash.textToVideo.schema.safeParse(
        payload
      ).success
    ).toBe(true);
    const result =
      await provider.run.bytedance.seedance2p6.flash.textToVideo(payload);
    expect(result.video.url).toMatch(/^https?:\/\//);
    expect(typeof result.seed).toBe("number");
  }, 1800000);
});
